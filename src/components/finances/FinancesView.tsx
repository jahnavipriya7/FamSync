import React, { useState } from 'react';
import { Check, Lock, Plus, Receipt, Repeat, Trash2, Users } from 'lucide-react';
import type { Expense, ExpenseCategory, ExpenseSplitMode, FamilyMember, FamilyWorkspace, SubscriptionItem } from '../../types';
import {
  canAccessFinance,
  canEditFinance,
  computeMonthlyExpenses,
  computeSubscriptionTotals,
  formatCurrency,
  generateId,
  getMonthStr,
  getTodayStr,
} from '../../utils/helpers';
import { calculateExpenseSplits, computeMemberBalances, computeSimplifiedSettlements } from '../../utils/financeSplits';
import { saveBlob } from '../../services/blobStorage';
import { EmptyState, Label, Modal, Panel, Pill, SectionTitle, btnPrimary, btnSecondary, inputCls } from '../common/UIPrimitives';

interface FinancesViewProps {
  data: FamilyWorkspace;
  viewer: FamilyMember;
  onUpdate: (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const EXPENSE_CATS: ExpenseCategory[] = ['Groceries', 'Housing', 'Utilities', 'Education', 'Healthcare', 'Transport', 'Dining', 'Travel', 'Subscriptions', 'Household', 'Other'];

export const FinancesView: React.FC<FinancesViewProps> = ({ data, viewer, onUpdate, onToast }) => {
  const [tab, setTab] = useState<'overview' | 'splits' | 'subscriptions'>('overview');
  const [month, setMonth] = useState(getMonthStr());
  const [txModal, setTxModal] = useState(false);
  const [budgetModal, setBudgetModal] = useState(false);
  const [subModal, setSubModal] = useState(false);

  const [txTitle, setTxTitle] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txType, setTxType] = useState<'expense' | 'income'>('expense');
  const [txCat, setTxCat] = useState<string>('Groceries');
  const [txDate, setTxDate] = useState(getTodayStr());
  const [txBillDue, setTxBillDue] = useState('');
  const [txPaidBy, setTxPaidBy] = useState(viewer.id);
  const [splitMode, setSplitMode] = useState<ExpenseSplitMode>(data.family.workspaceType === 'friends' ? 'equal' : 'none');
  const [splitMemberIds, setSplitMemberIds] = useState<string[]>(data.members.map((m) => m.id));
  const [customSplits, setCustomSplits] = useState<Record<string, string>>({});
  const [pctSplits, setPctSplits] = useState<Record<string, string>>({});
  const [receipt, setReceipt] = useState<File | null>(null);

  const currentBudget = data.budgets.find((b) => b.month === month);
  const [budgetVal, setBudgetVal] = useState(String(currentBudget?.totalLimit || ''));

  const [sName, setSName] = useState('');
  const [sAmount, setSAmount] = useState('');
  const [sFreq, setSFreq] = useState<SubscriptionItem['frequency']>('monthly');
  const [sRenewal, setSRenewal] = useState(getTodayStr());
  const [sCat, setSCat] = useState('Streaming');

  const allowed = canAccessFinance(data.family, viewer.role);
  const canEdit = canEditFinance(data.family, viewer.role);
  const sym = data.family.currencySymbol;

  if (!allowed) {
    return (
      <div className="space-y-4 animate-subtle">
        <SectionTitle title="Finances" subtitle="Household budget, expenses, and recurring subscriptions." />
        <Panel className="p-10 text-center space-y-2">
          <Lock className="w-6 h-6 text-muted mx-auto" />
          <h3 className="text-sm font-semibold text-ink">Restricted access</h3>
          <p className="text-xs text-muted max-w-sm mx-auto">Financial details are visible to adult and administrator members. Permissions can be adjusted in Settings.</p>
        </Panel>
      </div>
    );
  }

  const summary = computeMonthlyExpenses(data, month);
  const subTotals = computeSubscriptionTotals(data.subscriptions);
  const monthTx = data.expenses.filter((e) => e.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date));
  const memberBalances = computeMemberBalances(data.expenses);
  const settlements = computeSimplifiedSettlements(data.expenses);
  const splitTxCount = data.expenses.filter((e) => e.splits && Object.keys(e.splits).length > 0).length;

  const handleRecordSettlement = (fromId: string, toId: string, amount: number) => {
    const fromName = data.members.find((m) => m.id === fromId)?.name || 'Member';
    const toName = data.members.find((m) => m.id === toId)?.name || 'Member';
    const tx: Expense = {
      id: generateId('settle'),
      familyId: data.family.id,
      title: `Settlement: ${fromName} → ${toName}`,
      amount,
      type: 'expense',
      category: 'Other',
      date: getTodayStr(),
      ownerMemberId: fromId,
      isRecurring: false,
      paid: true,
      isSettlement: true,
      settledFromMemberId: fromId,
      settledToMemberId: toId,
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({ ...prev, expenses: [tx, ...prev.expenses] }));
    onToast(`Recorded bookkeeping settlement (${fromName} → ${toName}). No real transfer was initiated.`, 'success');
  };

  const handleSaveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(txAmount);
    if (!txTitle.trim() || !amount || amount <= 0) return onToast('Enter a valid title and amount.', 'error');

    let computedSplits: Record<string, number> | undefined;
    if (txType === 'expense' && splitMode !== 'none') {
      const customNums: Record<string, number> = {};
      const pctNums: Record<string, number> = {};
      splitMemberIds.forEach((id) => {
        customNums[id] = parseFloat(customSplits[id] || '0');
        pctNums[id] = parseFloat(pctSplits[id] || '0');
      });
      const res = calculateExpenseSplits(amount, splitMode, splitMemberIds, customNums, pctNums);
      if (!res.valid) return onToast(res.error || 'Invalid split values.', 'error');
      computedSplits = res.splits;
    }

    let receiptStorageId: string | undefined;
    if (receipt) {
      receiptStorageId = `${data.family.id}_rcpt_${generateId('r')}`;
      await saveBlob(receiptStorageId, receipt);
    }
    const tx: Expense = {
      id: generateId('ex'),
      familyId: data.family.id,
      title: txTitle.trim(),
      amount,
      type: txType,
      category: txCat as any,
      date: txDate,
      ownerMemberId: txPaidBy || viewer.id,
      isRecurring: false,
      billDueDate: txBillDue || undefined,
      paid: !txBillDue,
      receiptStorageId,
      receiptFileName: receipt?.name,
      splitMode: txType === 'expense' ? splitMode : 'none',
      splitMemberIds: txType === 'expense' && splitMode !== 'none' ? splitMemberIds : undefined,
      splits: computedSplits,
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({ ...prev, expenses: [tx, ...prev.expenses] }));
    setTxTitle('');
    setTxAmount('');
    setTxBillDue('');
    setCustomSplits({});
    setPctSplits({});
    setReceipt(null);
    setTxModal(false);
    onToast('Entry saved.', 'success');
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(budgetVal);
    if (!val || val <= 0) return;
    onUpdate((prev) => {
      const exists = prev.budgets.some((b) => b.month === month);
      return {
        ...prev,
        budgets: exists
          ? prev.budgets.map((b) => (b.month === month ? { ...b, totalLimit: val } : b))
          : [...prev.budgets, { id: generateId('bud'), familyId: data.family.id, month, totalLimit: val, categoryLimits: {} }],
      };
    });
    setBudgetModal(false);
    onToast('Budget updated.', 'success');
  };

  const handleSaveSub = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(sAmount);
    if (!sName.trim() || !amt || amt <= 0) return;
    const sub: SubscriptionItem = {
      id: generateId('sub'),
      familyId: data.family.id,
      name: sName.trim(),
      amount: amt,
      frequency: sFreq,
      nextRenewalDate: sRenewal,
      category: sCat,
      responsibleMemberId: viewer.id,
      active: true,
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({ ...prev, subscriptions: [...prev.subscriptions, sub] }));
    setSName('');
    setSAmount('');
    setSubModal(false);
    onToast('Subscription added.', 'success');
  };

  return (
    <div className="space-y-5 animate-subtle">
      <SectionTitle
        title="Finances"
        subtitle="Expenses, budgets, savings goals, and recurring household subscriptions."
        action={
          <div className="flex gap-2 flex-wrap">
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="px-3 py-2 rounded-xl border border-line bg-surface text-xs font-medium text-ink" />
            {canEdit && tab === 'overview' && (
              <>
                <button onClick={() => { setBudgetVal(String(currentBudget?.totalLimit || '')); setBudgetModal(true); }} className={btnSecondary}>Budget</button>
                <button onClick={() => setTxModal(true)} className={btnPrimary}><Plus className="w-4 h-4" /> Add Entry</button>
              </>
            )}
            {canEdit && tab === 'subscriptions' && (
              <button onClick={() => setSubModal(true)} className={btnPrimary}><Plus className="w-4 h-4" /> Add Subscription</button>
            )}
          </div>
        }
      />

      <div className="inline-flex rounded-xl bg-subtle p-1 border border-line/60 flex-wrap">
        <button onClick={() => setTab('overview')} className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${tab === 'overview' ? 'bg-surface text-ink shadow-xs' : 'text-muted'}`}>
          Expenses &amp; Budget
        </button>
        <button onClick={() => setTab('splits')} className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${tab === 'splits' ? 'bg-surface text-ink shadow-xs' : 'text-muted'}`}>
          Splits &amp; Balances ({splitTxCount})
        </button>
        <button onClick={() => setTab('subscriptions')} className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${tab === 'subscriptions' ? 'bg-surface text-ink shadow-xs' : 'text-muted'}`}>
          Subscriptions ({data.subscriptions.filter((s) => s.active).length})
        </button>
      </div>

      {tab === 'splits' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Panel className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-ink">Member Balances</h2>
                <button onClick={() => { setSplitMode('equal'); setTxModal(true); }} className="text-xs font-medium text-accent hover:underline">
                  + Add split expense
                </button>
              </div>
              <div className="divide-y divide-line">
                {data.members.map((m) => {
                  const bal = memberBalances[m.id] || 0;
                  return (
                    <div key={m.id} className="py-2.5 flex items-center justify-between text-xs">
                      <span className="font-medium text-ink">{m.name}</span>
                      <span className={`font-semibold ${bal > 0.01 ? 'text-accent' : bal < -0.01 ? 'text-danger' : 'text-muted'}`}>
                        {bal > 0.01 ? `Owed ${formatCurrency(bal, sym)}` : bal < -0.01 ? `Owes ${formatCurrency(-bal, sym)}` : 'Settled'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </Panel>

            <Panel className="p-5 space-y-3">
              <h2 className="text-sm font-semibold text-ink">Who Owes Whom</h2>
              {settlements.length === 0 ? (
                <div className="py-6 text-center text-xs text-muted">
                  <Users className="w-5 h-5 mx-auto mb-2 text-faint" />
                  Everyone in {data.family.name} is all settled up.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {settlements.map((st, idx) => {
                    const fromName = data.members.find((m) => m.id === st.fromMemberId)?.name || 'Member';
                    const toName = data.members.find((m) => m.id === st.toMemberId)?.name || 'Member';
                    return (
                      <div key={idx} className="p-3 rounded-xl bg-subtle border border-line flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <span className="font-semibold text-ink">{fromName}</span>
                          <span className="text-muted"> owes </span>
                          <span className="font-semibold text-ink">{toName}</span>
                          <div className="text-accent font-semibold mt-0.5">{formatCurrency(st.amount, sym)}</div>
                        </div>
                        {canEdit && (
                          <button
                            onClick={() => handleRecordSettlement(st.fromMemberId, st.toMemberId, st.amount)}
                            className={btnSecondary}
                          >
                            <Check className="w-3.5 h-3.5" /> Record Settled
                          </button>
                        )}
                      </div>
                    );
                  })}
                  <p className="text-[11px] text-faint pt-1">
                    Bookkeeping only — FamSync does not initiate real money transfers.
                  </p>
                </div>
              )}
            </Panel>
          </div>
        </div>
      ) : tab === 'overview' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Panel className="p-4">
              <div className="text-[11px] uppercase tracking-wider text-muted font-medium">Spent</div>
              <div className="text-2xl font-semibold text-ink mt-1">{formatCurrency(summary.totalExpense, sym)}</div>
              <div className="text-xs text-muted mt-0.5">{summary.budgetLimit ? `${summary.budgetPercent}% of budget` : 'No limit set'}</div>
            </Panel>
            <Panel className="p-4">
              <div className="text-[11px] uppercase tracking-wider text-muted font-medium">Income</div>
              <div className="text-2xl font-semibold text-ink mt-1">{formatCurrency(summary.totalIncome, sym)}</div>
              <div className="text-xs text-muted mt-0.5">Recorded in {month}</div>
            </Panel>
            <Panel className="p-4">
              <div className="text-[11px] uppercase tracking-wider text-muted font-medium">Balance</div>
              <div className={`text-2xl font-semibold mt-1 ${summary.net >= 0 ? 'text-accent' : 'text-danger'}`}>{formatCurrency(summary.net, sym)}</div>
              <div className="text-xs text-muted mt-0.5">Subscriptions: {formatCurrency(subTotals.monthlyTotal, sym)}/mo</div>
            </Panel>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Panel className="p-5 lg:col-span-6 space-y-3">
              <h2 className="text-sm font-semibold text-ink">Category Breakdown</h2>
              {summary.byCategory.length === 0 ? (
                <p className="text-xs text-muted py-4">No expenses recorded for {month}.</p>
              ) : (
                <div className="space-y-3">
                  {summary.byCategory.map((c) => (
                    <div key={c.category}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-medium text-ink">{c.category}</span>
                        <span className="text-muted">
                          {formatCurrency(c.amount, sym)}
                          {c.limit ? ` / ${formatCurrency(c.limit, sym)}` : ` (${c.percent}%)`}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-subtle overflow-hidden">
                        <div className="h-full bg-accent rounded-full" style={{ width: `${Math.min(100, c.limit ? Math.round((c.amount / c.limit) * 100) : c.percent)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Panel>

            <Panel className="p-5 lg:col-span-6 space-y-3">
              <h2 className="text-sm font-semibold text-ink">Savings Goals</h2>
              {data.savingsGoals.length === 0 ? (
                <p className="text-xs text-muted py-4">No savings goals configured yet.</p>
              ) : (
                <div className="space-y-3">
                  {data.savingsGoals.map((g) => {
                    const pct = Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100));
                    return (
                      <div key={g.id}>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="font-medium text-ink">{g.title}</span>
                          <span className="text-muted">{formatCurrency(g.currentAmount, sym)} / {formatCurrency(g.targetAmount, sym)}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-subtle overflow-hidden">
                          <div className="h-full bg-blueaccent rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Panel>
          </div>

          <Panel className="divide-y divide-line">
            <div className="px-5 py-3 text-xs font-semibold text-ink">Transactions ({monthTx.length})</div>
            {monthTx.length === 0 ? (
              <div className="p-6"><EmptyState icon={<Receipt className="w-5 h-5" />} title="No entries" description="Log expenses or income for this month." /></div>
            ) : (
              monthTx.map((tx) => (
                <div key={tx.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-ink">{tx.title}</span>
                      <Pill>{tx.category}</Pill>
                      {!tx.paid && tx.billDueDate && <Pill tone="amber">Due {tx.billDueDate}</Pill>}
                    </div>
                    <div className="text-faint mt-0.5">{tx.date} · {data.members.find((m) => m.id === tx.ownerMemberId)?.name}</div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    {!tx.paid && canEdit && (
                      <button
                        onClick={() => onUpdate((prev) => ({ ...prev, expenses: prev.expenses.map((x) => (x.id === tx.id ? { ...x, paid: true } : x)) }))}
                        className="text-accent font-medium hover:underline"
                      >
                        Mark Paid
                      </button>
                    )}
                    <span className={`font-semibold ${tx.type === 'income' ? 'text-accent' : 'text-ink'}`}>
                      {tx.type === 'income' ? '+' : '−'}{formatCurrency(tx.amount, sym)}
                    </span>
                    {canEdit && (
                      <button onClick={() => onUpdate((prev) => ({ ...prev, expenses: prev.expenses.filter((x) => x.id !== tx.id) }))} className="text-faint hover:text-danger">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </Panel>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Panel className="p-4">
              <div className="text-[11px] uppercase tracking-wider text-muted font-medium">Monthly equivalent</div>
              <div className="text-2xl font-semibold text-ink mt-1">{formatCurrency(subTotals.monthlyTotal, sym)}</div>
            </Panel>
            <Panel className="p-4">
              <div className="text-[11px] uppercase tracking-wider text-muted font-medium">Annual projection</div>
              <div className="text-2xl font-semibold text-ink mt-1">{formatCurrency(subTotals.annualTotal, sym)}</div>
            </Panel>
          </div>
          <Panel className="divide-y divide-line">
            {data.subscriptions.length === 0 ? (
              <div className="p-6"><EmptyState icon={<Repeat className="w-5 h-5" />} title="No subscriptions" description="Track internet, streaming, mobile plans, and insurance renewals." /></div>
            ) : (
              data.subscriptions.map((s) => (
                <div key={s.id} className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-ink">{s.name}</span>
                      <Pill>{s.category}</Pill>
                      <Pill tone="blue">{s.frequency}</Pill>
                    </div>
                    <div className="text-muted mt-0.5">Renews {s.nextRenewalDate} · {data.members.find((m) => m.id === s.responsibleMemberId)?.name}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-ink">{formatCurrency(s.amount, sym)}</span>
                    {canEdit && (
                      <button onClick={() => onUpdate((prev) => ({ ...prev, subscriptions: prev.subscriptions.filter((x) => x.id !== s.id) }))} className="text-faint hover:text-danger">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </Panel>
        </div>
      )}

      <Modal open={txModal} onClose={() => setTxModal(false)} title="Add expense or income">
        <form onSubmit={handleSaveTx} className="space-y-3">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-subtle">
            <button type="button" onClick={() => { setTxType('expense'); setTxCat('Groceries'); }} className={`py-1.5 rounded-lg text-xs font-medium ${txType === 'expense' ? 'bg-surface text-ink' : 'text-muted'}`}>Expense</button>
            <button type="button" onClick={() => { setTxType('income'); setTxCat('Salary'); }} className={`py-1.5 rounded-lg text-xs font-medium ${txType === 'income' ? 'bg-surface text-ink' : 'text-muted'}`}>Income</button>
          </div>
          <div><Label>Title</Label><input className={inputCls} value={txTitle} onChange={(e) => setTxTitle(e.target.value)} required /></div>
          <div className="grid grid-cols-2 gap-2.5">
            <div><Label>Amount ({sym})</Label><input type="number" step="0.01" className={inputCls} value={txAmount} onChange={(e) => setTxAmount(e.target.value)} required /></div>
            <div>
              <Label>Category</Label>
              <select className={inputCls} value={txCat} onChange={(e) => setTxCat(e.target.value)}>
                {(txType === 'expense' ? EXPENSE_CATS : ['Salary', 'Other Income']).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div><Label>Date</Label><input type="date" className={inputCls} value={txDate} onChange={(e) => setTxDate(e.target.value)} /></div>
            {txType === 'expense' && <div><Label>Bill due date (opt.)</Label><input type="date" className={inputCls} value={txBillDue} onChange={(e) => setTxBillDue(e.target.value)} /></div>}
          </div>
          <div><Label>Receipt (optional)</Label><input type="file" accept="image/*,application/pdf" className="text-xs text-muted" onChange={(e) => setReceipt(e.target.files?.[0] || null)} /></div>

          {txType === 'expense' && (
            <div className="p-3 rounded-xl bg-subtle border border-line space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <Label>Paid by</Label>
                  <select className={inputCls} value={txPaidBy} onChange={(e) => setTxPaidBy(e.target.value)}>
                    {data.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                </div>
                <div>
                  <Label>Split mode</Label>
                  <select className={inputCls} value={splitMode} onChange={(e) => setSplitMode(e.target.value as ExpenseSplitMode)}>
                    <option value="none">No split (household)</option>
                    <option value="equal">Equal split</option>
                    <option value="custom">Custom amounts</option>
                    <option value="percentage">Percentages (%)</option>
                  </select>
                </div>
              </div>
              {splitMode !== 'none' && (
                <div className="space-y-1.5">
                  <Label>Split between</Label>
                  <div className="space-y-1.5">
                    {data.members.map((m) => {
                      const included = splitMemberIds.includes(m.id);
                      return (
                        <div key={m.id} className="flex items-center justify-between gap-2 text-xs">
                          <label className="inline-flex items-center gap-2 cursor-pointer text-ink">
                            <input
                              type="checkbox"
                              checked={included}
                              onChange={() =>
                                setSplitMemberIds((prev) => included ? prev.filter((x) => x !== m.id) : [...prev, m.id])
                              }
                              className="accent-accent"
                            />
                            {m.name}
                          </label>
                          {included && splitMode === 'custom' && (
                            <input
                              type="number"
                              step="0.01"
                              className="w-24 px-2 py-1 rounded-lg border border-line bg-surface text-xs"
                              placeholder={sym}
                              value={customSplits[m.id] || ''}
                              onChange={(e) => setCustomSplits((prev) => ({ ...prev, [m.id]: e.target.value }))}
                            />
                          )}
                          {included && splitMode === 'percentage' && (
                            <input
                              type="number"
                              step="0.1"
                              className="w-24 px-2 py-1 rounded-lg border border-line bg-surface text-xs"
                              placeholder="%"
                              value={pctSplits[m.id] || ''}
                              onChange={(e) => setPctSplits((prev) => ({ ...prev, [m.id]: e.target.value }))}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTxModal(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Save</button>
          </div>
        </form>
      </Modal>

      <Modal open={budgetModal} onClose={() => setBudgetModal(false)} title={`Monthly budget · ${month}`}>
        <form onSubmit={handleSaveBudget} className="space-y-3">
          <div><Label>Total limit ({sym})</Label><input type="number" className={inputCls} value={budgetVal} onChange={(e) => setBudgetVal(e.target.value)} required /></div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setBudgetModal(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Save</button>
          </div>
        </form>
      </Modal>

      <Modal open={subModal} onClose={() => setSubModal(false)} title="Add subscription">
        <form onSubmit={handleSaveSub} className="space-y-3">
          <div><Label>Service name</Label><input className={inputCls} value={sName} onChange={(e) => setSName(e.target.value)} required /></div>
          <div className="grid grid-cols-2 gap-2.5">
            <div><Label>Amount ({sym})</Label><input type="number" step="0.01" className={inputCls} value={sAmount} onChange={(e) => setSAmount(e.target.value)} required /></div>
            <div>
              <Label>Frequency</Label>
              <select className={inputCls} value={sFreq} onChange={(e) => setSFreq(e.target.value as any)}>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div><Label>Next renewal</Label><input type="date" className={inputCls} value={sRenewal} onChange={(e) => setSRenewal(e.target.value)} /></div>
            <div><Label>Category</Label><input className={inputCls} value={sCat} onChange={(e) => setSCat(e.target.value)} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSubModal(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Add</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
