import React, { useMemo, useState } from 'react';
import { Check, ExternalLink, Gift, Lock, Plus, Trash2 } from 'lucide-react';
import type { FamilyMember, FamilyWorkspace, WishlistCategory, WishlistItem } from '../../types';
import { formatCurrency, generateId } from '../../utils/helpers';
import { getVisibleWishlistItems } from '../../utils/intelligence';
import { EmptyState, Label, Modal, Panel, Pill, SectionTitle, btnPrimary, btnSecondary, inputCls } from '../common/UIPrimitives';

interface WishlistViewProps {
  data: FamilyWorkspace;
  viewer: FamilyMember;
  onUpdate: (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const CATS: WishlistCategory[] = ['product', 'gadget', 'book', 'clothing', 'experience', 'travel', 'activity', 'gift', 'custom'];

export const WishlistView: React.FC<WishlistViewProps> = ({ data, viewer, onUpdate, onToast }) => {
  const [filter, setFilter] = useState<'all' | 'mine' | 'others'>('all');
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<WishlistCategory>('product');
  const [price, setPrice] = useState('');
  const [url, setUrl] = useState('');
  const [occasion, setOccasion] = useState('');
  const [priority, setPriority] = useState<WishlistItem['priority']>('medium');
  const [visibility, setVisibility] = useState<WishlistItem['visibility']>('shared');

  const sym = data.family.currencySymbol;
  const memberMap = useMemo(() => new Map(data.members.map((m) => [m.id, m])), [data.members]);

  const visibleItems = useMemo(() => {
    const projected = getVisibleWishlistItems(data.wishlist || [], viewer);
    if (filter === 'mine') return projected.filter((it) => it.isOwnItem);
    if (filter === 'others') return projected.filter((it) => !it.isOwnItem);
    return projected;
  }, [data.wishlist, filter, viewer]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const item: WishlistItem = {
      id: generateId('wish'),
      familyId: data.family.id,
      ownerMemberId: viewer.id,
      name: name.trim(),
      description: description.trim() || undefined,
      category,
      estimatedPrice: price ? Number(price) : undefined,
      url: url.trim() || undefined,
      occasion: occasion.trim() || undefined,
      priority,
      visibility,
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({ ...prev, wishlist: [item, ...(prev.wishlist || [])] }));
    setName('');
    setDescription('');
    setPrice('');
    setUrl('');
    setOccasion('');
    setModalOpen(false);
    onToast('Added to wishlist.', 'success');
  };

  const toggleReserve = (id: string) => {
    onUpdate((prev) => ({
      ...prev,
      wishlist: (prev.wishlist || []).map((w) => {
        if (w.id !== id || w.ownerMemberId === viewer.id) return w;
        const alreadyMine = w.reservedByMemberId === viewer.id;
        return { ...w, reservedByMemberId: alreadyMine ? undefined : viewer.id };
      }),
    }));
    onToast('Reservation updated privately (hidden from recipient).', 'success');
  };

  const togglePurchased = (id: string) => {
    onUpdate((prev) => ({
      ...prev,
      wishlist: (prev.wishlist || []).map((w) =>
        w.id === id && w.ownerMemberId !== viewer.id ? { ...w, purchased: !w.purchased } : w
      ),
    }));
  };

  return (
    <div className="space-y-5 animate-subtle">
      <SectionTitle
        title="Wishlist"
        subtitle="Share ideas for birthdays, anniversaries, and treats. Gift reservations stay strictly hidden from the recipient."
        action={
          <button onClick={() => setModalOpen(true)} className={btnPrimary}>
            <Plus className="w-4 h-4" /> Add Wish
          </button>
        }
      />

      <div className="inline-flex rounded-xl bg-subtle p-1 border border-line/60">
        {([
          ['all', 'All Visible'],
          ['mine', 'My Wishes'],
          ['others', 'Gift Ideas for Others'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setFilter(id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              filter === id ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {visibleItems.length === 0 ? (
        <EmptyState
          icon={<Gift className="w-5 h-5" />}
          title="No wishlist items yet"
          description="Add a gadget, book, experience, or birthday gift idea."
          actionLabel="Add Wish"
          onAction={() => setModalOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleItems.map((it) => {
            const owner = memberMap.get(it.ownerMemberId);
            const reservedBy = it.reservedByMemberId ? memberMap.get(it.reservedByMemberId) : undefined;
            const iReserved = it.reservedByMemberId === viewer.id;

            return (
              <Panel key={it.id} className="p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap gap-1">
                      <Pill>{it.category}</Pill>
                      <Pill tone={it.priority === 'high' ? 'amber' : 'neutral'}>{it.priority}</Pill>
                      {it.visibility === 'personal' && <Pill tone="blue"><Lock className="w-3 h-3" /> Private</Pill>}
                    </div>
                    {(it.isOwnItem || viewer.role === 'admin') && (
                      <button
                        onClick={() => onUpdate((prev) => ({ ...prev, wishlist: (prev.wishlist || []).filter((x) => x.id !== it.id) }))}
                        className="text-faint hover:text-danger"
                        aria-label="Delete item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-ink">{it.name}</h3>
                    <p className="text-[11px] text-muted mt-0.5">
                      For <strong>{it.isOwnItem ? 'You' : owner?.name || 'Member'}</strong>
                      {it.occasion ? ` · ${it.occasion}` : ''}
                    </p>
                  </div>
                  {it.description && <p className="text-xs text-muted leading-relaxed">{it.description}</p>}
                  <div className="flex items-center justify-between text-xs">
                    {it.estimatedPrice ? (
                      <span className="font-semibold text-ink">{formatCurrency(it.estimatedPrice, sym)}</span>
                    ) : (
                      <span className="text-faint">No price estimate</span>
                    )}
                    {it.url && (
                      <a
                        href={it.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-accent hover:underline"
                      >
                        Link <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Secret Gift Coordination — NEVER shown to recipient */}
                {!it.isOwnItem ? (
                  <div className="pt-2.5 border-t border-line flex flex-wrap items-center justify-between gap-2 text-xs">
                    {it.purchased ? (
                      <Pill tone="accent"><Check className="w-3 h-3" /> Purchased (secret)</Pill>
                    ) : reservedBy ? (
                      <Pill tone="amber">{iReserved ? 'Reserved by you' : `Claimed by ${reservedBy.name}`}</Pill>
                    ) : (
                      <span className="text-faint">Available to claim</span>
                    )}
                    <div className="flex gap-1.5">
                      {(!reservedBy || iReserved) && (
                        <button onClick={() => toggleReserve(it.id)} className={iReserved ? btnSecondary : btnPrimary}>
                          {iReserved ? 'Unreserve' : 'Secret Reserve'}
                        </button>
                      )}
                      {iReserved && (
                        <button onClick={() => togglePurchased(it.id)} className={btnSecondary}>
                          {it.purchased ? 'Undo' : 'Bought'}
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="pt-2.5 border-t border-line text-[11px] text-faint">
                    Reservations are hidden to keep surprises safe.
                  </div>
                )}
              </Panel>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add wishlist item">
        <form onSubmit={handleCreate} className="space-y-3">
          <div><Label>Item / wish name</Label><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Kindle Paperwhite" required /></div>
          <div><Label>Description (optional)</Label><textarea rows={2} className={inputCls} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label>Category</Label>
              <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value as WishlistCategory)}>
                {CATS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div><Label>Est. price ({sym})</Label><input type="number" className={inputCls} value={price} onChange={(e) => setPrice(e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div><Label>Occasion (optional)</Label><input className={inputCls} value={occasion} onChange={(e) => setOccasion(e.target.value)} placeholder="Birthday, Anniversary..." /></div>
            <div>
              <Label>Priority</Label>
              <select className={inputCls} value={priority} onChange={(e) => setPriority(e.target.value as any)}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>
          <div><Label>Product URL (optional)</Label><input type="url" className={inputCls} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." /></div>
          <div>
            <Label>Visibility</Label>
            <select className={inputCls} value={visibility} onChange={(e) => setVisibility(e.target.value as any)}>
              <option value="shared">Shared with {data.family.name}</option>
              <option value="personal">Personal (only me)</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Save Wish</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
