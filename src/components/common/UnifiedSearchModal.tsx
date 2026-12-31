import React, { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Compass, FolderLock, Image as ImageIcon, Search, Trophy, X } from 'lucide-react';
import type { FamilyMember, FamilyWorkspace, NavSection } from '../../types';
import { canViewMemory, canViewVaultDoc, getEventDisplayForViewer, isFriendsWorkspace } from '../../utils/helpers';

interface UnifiedSearchModalProps {
  open: boolean;
  onClose: () => void;
  data: FamilyWorkspace;
  viewer: FamilyMember;
  onNavigate: (section: NavSection) => void;
}

export const UnifiedSearchModal: React.FC<UnifiedSearchModalProps> = ({
  open,
  onClose,
  data,
  viewer,
  onNavigate,
}) => {
  const [query, setQuery] = useState('');
  const isFriends = isFriendsWorkspace(data.family);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const albumMap = new Map(data.albums.map((a) => [a.id, a]));
    const out: { id: string; section: NavSection; title: string; subtitle: string; icon: React.ReactNode }[] = [];

    data.events.forEach((ev) => {
      const proj = getEventDisplayForViewer(ev, viewer, data.family);
      if (!proj.visible || proj.redacted) return;
      if (proj.title.toLowerCase().includes(q) || (proj.location || '').toLowerCase().includes(q)) {
        out.push({ id: ev.id, section: 'calendar', title: proj.title, subtitle: `${ev.date} · Event`, icon: <Calendar className="w-4 h-4 text-accent" /> });
      }
    });

    data.tasks
      .filter((t) => t.scope !== 'personal' || t.ownerMemberId === viewer.id)
      .forEach((t) => {
        if (t.title.toLowerCase().includes(q)) {
          out.push({ id: t.id, section: 'tasks', title: t.title, subtitle: `${t.completed ? 'Done' : 'Pending'} · Task`, icon: <CheckCircle2 className="w-4 h-4 text-muted" /> });
        }
      });

    (data.challenges || []).forEach((ch) => {
      if (ch.title.toLowerCase().includes(q) || ch.category.toLowerCase().includes(q)) {
        out.push({ id: ch.id, section: 'challenges', title: ch.title, subtitle: `${ch.mode === 'goal' ? 'Goal' : 'Challenge'} · ${ch.unit}`, icon: <Trophy className="w-4 h-4 text-amberaccent" /> });
      }
    });

    (data.trips || []).forEach((tr) => {
      if (tr.title.toLowerCase().includes(q) || tr.destination.toLowerCase().includes(q)) {
        out.push({ id: tr.id, section: 'trips', title: tr.title, subtitle: `${tr.destination} · Trip`, icon: <Compass className="w-4 h-4 text-blueaccent" /> });
      }
    });

    data.memories
      .filter((m) => canViewMemory(m, m.albumId ? albumMap.get(m.albumId) : undefined, viewer))
      .forEach((m) => {
        if (m.title.toLowerCase().includes(q) || m.caption.toLowerCase().includes(q)) {
          out.push({ id: m.id, section: 'memories', title: m.title, subtitle: `${m.date} · Memory`, icon: <ImageIcon className="w-4 h-4 text-muted" /> });
        }
      });

    // Strict isolation: NEVER search Vault inside a Friends workspace
    if (!isFriends) {
      data.documents
        .filter((d) => canViewVaultDoc(d, viewer, data.family))
        .forEach((d) => {
          if (d.title.toLowerCase().includes(q) || d.category.toLowerCase().includes(q) || d.fileName.toLowerCase().includes(q)) {
            out.push({ id: d.id, section: 'vault', title: d.title, subtitle: `${d.category} · Vault`, icon: <FolderLock className="w-4 h-4 text-muted" /> });
          }
        });
    }

    return out.slice(0, 18);
  }, [data, isFriends, query, viewer]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-start justify-center pt-16 px-4" onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-2xl bg-surface border border-line shadow-panel overflow-hidden animate-subtle"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`Search ${data.family.name}`}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-line">
          <Search className="w-4 h-4 text-muted shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${data.family.name} (${isFriends ? 'Friends' : 'Family'})…`}
            className="flex-1 bg-transparent text-sm text-ink placeholder:text-faint outline-none"
          />
          <button onClick={onClose} className="p-1 text-muted hover:text-ink rounded-lg" aria-label="Close search">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {!query.trim() ? (
            <p className="text-xs text-faint text-center py-6">
              Search events, tasks, challenges, trips, memories{isFriends ? '' : ', and authorized documents'} in {data.family.name}.
            </p>
          ) : results.length === 0 ? (
            <p className="text-xs text-muted text-center py-6">No matching items in {data.family.name}.</p>
          ) : (
            <div className="space-y-0.5">
              {results.map((r) => (
                <button
                  key={`${r.section}-${r.id}`}
                  onClick={() => {
                    onNavigate(r.section);
                    onClose();
                    setQuery('');
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-hoverbg text-left transition"
                >
                  {r.icon}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-ink truncate">{r.title}</div>
                    <div className="text-[11px] text-faint truncate">{r.subtitle}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
