import type { Expense, ExpenseSplitMode } from '../types/index.ts';

export interface MemberSettlement {
  fromMemberId: string;
  toMemberId: string;
  amount: number;
}

/**
 * Compute per-member owed amounts for an expense according to splitMode.
 * Rounded to 2 decimals with any penny remainder placed on the first member
 * so the sum of splits strictly equals `amount`.
 */
export function calculateExpenseSplits(
  amount: number,
  mode: ExpenseSplitMode,
  memberIds: string[],
  customSplits?: Record<string, number>,
  percentages?: Record<string, number>
): { valid: boolean; error?: string; splits: Record<string, number> } {
  const cleanAmount = Math.round(Number(amount) * 100) / 100;
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
    return { valid: false, error: 'Amount must be greater than zero.', splits: {} };
  }
  if (mode === 'none' || memberIds.length === 0) {
    return { valid: true, splits: {} };
  }

  if (mode === 'equal') {
    const share = Math.floor((cleanAmount / memberIds.length) * 100) / 100;
    const splits: Record<string, number> = {};
    let assigned = 0;
    memberIds.forEach((id, i) => {
      if (i === memberIds.length - 1) {
        splits[id] = Math.round((cleanAmount - assigned) * 100) / 100;
      } else {
        splits[id] = share;
        assigned += share;
      }
    });
    return { valid: true, splits };
  }

  if (mode === 'custom') {
    const splits: Record<string, number> = {};
    let sum = 0;
    for (const id of memberIds) {
      const v = Math.round(Number(customSplits?.[id] || 0) * 100) / 100;
      if (v < 0) return { valid: false, error: 'Custom split amounts cannot be negative.', splits: {} };
      splits[id] = v;
      sum += v;
    }
    if (Math.abs(sum - cleanAmount) > 0.05) {
      return { valid: false, error: `Custom split total (${sum.toFixed(2)}) must equal ${cleanAmount.toFixed(2)}.`, splits: {} };
    }
    return { valid: true, splits };
  }

  if (mode === 'percentage') {
    const pctSum = memberIds.reduce((s, id) => s + Number(percentages?.[id] || 0), 0);
    if (Math.abs(pctSum - 100) > 0.1) {
      return { valid: false, error: `Percentages must sum to 100% (currently ${pctSum.toFixed(1)}%).`, splits: {} };
    }
    const splits: Record<string, number> = {};
    let assigned = 0;
    memberIds.forEach((id, i) => {
      if (i === memberIds.length - 1) {
        splits[id] = Math.round((cleanAmount - assigned) * 100) / 100;
      } else {
        const val = Math.round(((cleanAmount * Number(percentages?.[id] || 0)) / 100) * 100) / 100;
        splits[id] = val;
        assigned += val;
      }
    });
    return { valid: true, splits };
  }

  return { valid: true, splits: {} };
}

/**
 * Compute net balance per member across all split expenses and recorded settlements.
 * Positive balance = others owe this member. Negative = this member owes others.
 */
export function computeMemberBalances(expenses: Expense[]): Record<string, number> {
  const balances: Record<string, number> = {};
  const add = (id: string, delta: number) => {
    balances[id] = Math.round(((balances[id] || 0) + delta) * 100) / 100;
  };

  for (const ex of expenses) {
    if (ex.isSettlement && ex.settledFromMemberId && ex.settledToMemberId) {
      // `from` paid `to`, so `from`'s net rises and `to`'s net drops
      add(ex.settledFromMemberId, ex.amount);
      add(ex.settledToMemberId, -ex.amount);
      continue;
    }

    if (ex.type !== 'expense' || !ex.splits || Object.keys(ex.splits).length === 0) continue;

    // Payer fronted the full amount
    add(ex.ownerMemberId, ex.amount);
    // Each participant owes their split share
    for (const [memberId, owed] of Object.entries(ex.splits)) {
      add(memberId, -owed);
    }
  }

  return balances;
}

/**
 * Greedy minimal-transfer settlement suggestions ("Who owes whom").
 */
export function computeSimplifiedSettlements(expenses: Expense[]): MemberSettlement[] {
  const balances = computeMemberBalances(expenses);
  const creditors = Object.entries(balances)
    .filter(([, b]) => b > 0.01)
    .map(([id, amount]) => ({ id, amount }))
    .sort((a, b) => b.amount - a.amount);
  const debtors = Object.entries(balances)
    .filter(([, b]) => b < -0.01)
    .map(([id, amount]) => ({ id, amount: -amount }))
    .sort((a, b) => b.amount - a.amount);

  const out: MemberSettlement[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amount, creditors[j].amount);
    if (pay > 0.01) {
      out.push({
        fromMemberId: debtors[i].id,
        toMemberId: creditors[j].id,
        amount: Math.round(pay * 100) / 100,
      });
    }
    debtors[i].amount -= pay;
    creditors[j].amount -= pay;
    if (debtors[i].amount <= 0.01) i++;
    if (creditors[j].amount <= 0.01) j++;
  }
  return out;
}
