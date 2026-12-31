import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Image as ImageIcon, Play, Plus, Trash2, X } from 'lucide-react';
import type { FamilyMember, FamilyMemory, FamilyWorkspace, MemoryAlbum } from '../../types';
import { canViewMemory, generateId, getOnThisDayMemories, getTodayStr } from '../../utils/helpers';
import { deleteBlob, getBlob, saveBlob } from '../../services/blobStorage';
import { isFirebaseConfigured, uploadBlobToFirebase } from '../../services/firebase';
import { EmptyState, Label, Modal, Panel, Pill, SectionTitle, btnPrimary, btnSecondary, inputCls } from '../common/UIPrimitives';
import { MemoriesExtraPanels } from './MemoriesExtraPanels';

interface MemoriesViewProps {
  data: FamilyWorkspace;
  viewer: FamilyMember;
  onUpdate: (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const PhotoThumb: React.FC<{ storageId?: string; remoteUrl?: string; className?: string }> = ({
  storageId,
  remoteUrl,
  className = 'w-full h-48 object-cover',
}) => {
  const [src, setSrc] = useState<string | null>(remoteUrl || null);

  useEffect(() => {
    if (remoteUrl || !storageId) return;
    let url: string | null = null;
    getBlob(storageId).then((blob) => {
      if (blob) {
        url = URL.createObjectURL(blob);
        setSrc(url);
      }
    });
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [storageId, remoteUrl]);

  if (!src) {
    return (
      <div className="w-full h-48 bg-subtle flex items-center justify-center text-faint">
        <ImageIcon className="w-6 h-6" />
      </div>
    );
  }
  return <img src={src} alt="Family memory" className={className} />;
};

export const MemoriesView: React.FC<MemoriesViewProps> = ({ data, viewer, onUpdate, onToast }) => {
  const today = getTodayStr();
  const [albumFilter, setAlbumFilter] = useState<string>('all');
  const [addModal, setAddModal] = useState(false);
  const [albumModal, setAlbumModal] = useState(false);
  const [slideshow, setSlideshow] = useState<{ items: FamilyMemory[]; index: number } | null>(null);

  // Memory form
  const [mTitle, setMTitle] = useState('');
  const [mCaption, setMCaption] = useState('');
  const [mDate, setMDate] = useState(today);
  const [mLoc, setMLoc] = useState('');
  const [mType, setMType] = useState<FamilyMemory['type']>('photo');
  const [mAlbum, setMAlbum] = useState('');
  const [mVis, setMVis] = useState<FamilyMemory['visibility']>('family');
  const [file, setFile] = useState<File | null>(null);

  // Album form
  const [alTitle, setAlTitle] = useState('');
  const [alLoc, setAlLoc] = useState('');
  const [alVis, setAlVis] = useState<MemoryAlbum['visibility']>('family');

  const albumMap = new Map(data.albums.map((a) => [a.id, a]));
  const visibleMemories = data.memories
    .filter((m) => canViewMemory(m, m.albumId ? albumMap.get(m.albumId) : undefined, viewer))
    .filter((m) => (albumFilter === 'all' ? true : m.albumId === albumFilter))
    .sort((a, b) => b.date.localeCompare(a.date));

  const onThisDay = getOnThisDayMemories(data.memories, data.albums, viewer, today);

  useEffect(() => {
    if (!slideshow) return;
    const timer = window.setInterval(() => {
      setSlideshow((prev) => (prev ? { ...prev, index: (prev.index + 1) % prev.items.length } : null));
    }, 4500);
    return () => window.clearInterval(timer);
  }, [slideshow?.items.length]);

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mTitle.trim()) return;
    const id = generateId('mem');
    let mediaStorageId: string | undefined;
    let remoteUrl: string | undefined;
    let mediaType: string | undefined;

    if (file) {
      mediaType = file.type;
      if (isFirebaseConfigured && !data.family.isSample) {
        try {
          const uploaded = await uploadBlobToFirebase(data.family.id, id, file.name, file);
          mediaStorageId = uploaded.path;
          remoteUrl = uploaded.downloadUrl;
        } catch {
          mediaStorageId = `${data.family.id}_${id}`;
          await saveBlob(mediaStorageId, file);
        }
      } else {
        mediaStorageId = `${data.family.id}_${id}`;
        await saveBlob(mediaStorageId, file);
      }
    }

    const mem: FamilyMemory = {
      id,
      familyId: data.family.id,
      albumId: mAlbum || undefined,
      type: mType,
      title: mTitle.trim(),
      caption: mCaption.trim(),
      date: mDate,
      location: mLoc.trim() || undefined,
      authorMemberId: viewer.id,
      mediaStorageId,
      mediaType,
      remoteUrl,
      visibility: mVis,
      allowedMemberIds: mVis === 'selected' ? [viewer.id] : [],
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({ ...prev, memories: [mem, ...prev.memories] }));
    setMTitle('');
    setMCaption('');
    setMLoc('');
    setFile(null);
    setAddModal(false);
    onToast('Memory added.', 'success');
  };

  const handleCreateAlbum = (e: React.FormEvent) => {
    e.preventDefault();
    if (!alTitle.trim()) return;
    const alb: MemoryAlbum = {
      id: generateId('alb'),
      familyId: data.family.id,
      title: alTitle.trim(),
      location: alLoc.trim() || undefined,
      visibility: alVis,
      allowedMemberIds: [],
      createdByMemberId: viewer.id,
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({ ...prev, albums: [...prev.albums, alb] }));
    setAlTitle('');
    setAlLoc('');
    setAlbumModal(false);
    onToast('Album created.', 'success');
  };

  const handleDelete = async (m: FamilyMemory) => {
    if (m.mediaStorageId && !m.remoteUrl) {
      await deleteBlob(m.mediaStorageId).catch(() => {});
    }
    onUpdate((prev) => ({ ...prev, memories: prev.memories.filter((x) => x.id !== m.id) }));
    onToast('Memory removed.', 'info');
  };

  return (
    <div className="space-y-5 animate-subtle">
      <SectionTitle
        title="Memories"
        subtitle="Shared albums, milestones, On This Day resurfacing, and trip slideshows."
        action={
          <div className="flex gap-2">
            {visibleMemories.length > 0 && (
              <button onClick={() => setSlideshow({ items: visibleMemories, index: 0 })} className={btnSecondary}>
                <Play className="w-3.5 h-3.5" /> Slideshow
              </button>
            )}
            <button onClick={() => setAlbumModal(true)} className={btnSecondary}>New Album</button>
            <button onClick={() => setAddModal(true)} className={btnPrimary}>
              <Plus className="w-4 h-4" /> Add Memory
            </button>
          </div>
        }
      />

      {/* On This Day highlight */}
      {onThisDay.length > 0 && (
        <Panel className="p-5 bg-amberaccent-soft/40 border-amberaccent/20">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <Pill tone="amber">On This Day</Pill>
              <h2 className="text-base font-semibold text-ink mt-2">{onThisDay[0].memory.title}</h2>
              <p className="text-xs text-muted mt-0.5">
                {onThisDay[0].yearsAgo} year{onThisDay[0].yearsAgo > 1 ? 's' : ''} ago today · {onThisDay[0].memory.caption}
              </p>
            </div>
            <button onClick={() => setSlideshow({ items: onThisDay.map((x) => x.memory), index: 0 })} className={btnSecondary}>
              Revisit
            </button>
          </div>
        </Panel>
      )}

      {/* Albums filter */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          onClick={() => setAlbumFilter('all')}
          className={`px-3 py-1.5 rounded-full text-xs font-medium border whitespace-nowrap ${
            albumFilter === 'all' ? 'bg-ink text-bg border-ink' : 'bg-surface border-line text-muted'
          }`}
        >
          All Memories
        </button>
        {data.albums.map((a) => (
          <button
            key={a.id}
            onClick={() => setAlbumFilter(a.id)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border whitespace-nowrap ${
              albumFilter === a.id ? 'bg-accent-soft text-accent border-accent/30' : 'bg-surface border-line text-muted'
            }`}
          >
            {a.title}
          </button>
        ))}
      </div>

      {visibleMemories.length === 0 ? (
        <EmptyState
          showBee
          title="No memories yet"
          description="Upload family photos, preserve trips, and capture milestones."
          actionLabel="Add Memory"
          onAction={() => setAddModal(true)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleMemories.map((m) => (
            <Panel key={m.id} className="overflow-hidden flex flex-col">
              <PhotoThumb storageId={m.mediaStorageId} remoteUrl={m.remoteUrl} />
              <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <Pill>{m.type}</Pill>
                    <span className="text-[11px] text-faint">{m.date}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-ink">{m.title}</h3>
                  {m.caption && <p className="text-xs text-muted mt-1 leading-relaxed">{m.caption}</p>}
                </div>
                <div className="flex items-center justify-between text-[11px] text-faint pt-2 border-t border-line">
                  <span>{m.location || data.members.find((x) => x.id === m.authorMemberId)?.name}</span>
                  {(m.authorMemberId === viewer.id || viewer.role === 'admin') && (
                    <button onClick={() => handleDelete(m)} className="hover:text-danger">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </Panel>
          ))}
        </div>
      )}

      {/* Trip Slideshow Overlay */}
      {slideshow && (() => {
        const cur = slideshow.items[slideshow.index];
        return (
          <div className="fixed inset-0 z-50 bg-black/90 text-white flex flex-col items-center justify-center p-6 animate-subtle">
            <button onClick={() => setSlideshow(null)} className="absolute top-5 right-5 p-2 rounded-full bg-white/10 hover:bg-white/20">
              <X className="w-5 h-5" />
            </button>
            <div className="max-w-3xl w-full space-y-4 text-center">
              <div className="rounded-2xl overflow-hidden bg-white/5">
                <PhotoThumb storageId={cur.mediaStorageId} remoteUrl={cur.remoteUrl} className="w-full max-h-[60vh] object-contain mx-auto" />
              </div>
              <div>
                <p className="text-xs text-white/60">{cur.date}{cur.location ? ` · ${cur.location}` : ''}</p>
                <h3 className="text-xl font-semibold mt-1">{cur.title}</h3>
                {cur.caption && <p className="text-sm text-white/80 mt-1 max-w-lg mx-auto">{cur.caption}</p>}
              </div>
              <div className="flex items-center justify-center gap-4">
                <button
                  onClick={() => setSlideshow({ ...slideshow, index: (slideshow.index - 1 + slideshow.items.length) % slideshow.items.length })}
                  className="p-2 rounded-full bg-white/10 hover:bg-white/20"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <span className="text-xs text-white/70">{slideshow.index + 1} / {slideshow.items.length}</span>
                <button
                  onClick={() => setSlideshow({ ...slideshow, index: (slideshow.index + 1) % slideshow.items.length })}
                  className="p-2 rounded-full bg-white/10 hover:bg-white/20"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Add Memory Modal */}
      <Modal open={addModal} onClose={() => setAddModal(false)} title="Add memory">
        <form onSubmit={handleAddMemory} className="space-y-3.5">
          <div><Label>Title</Label><input className={inputCls} value={mTitle} onChange={(e) => setMTitle(e.target.value)} required /></div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label>Type</Label>
              <select className={inputCls} value={mType} onChange={(e) => setMType(e.target.value as any)}>
                {['photo', 'trip', 'milestone', 'birthday', 'anniversary'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div><Label>Date</Label><input type="date" className={inputCls} value={mDate} onChange={(e) => setMDate(e.target.value)} required /></div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label>Album</Label>
              <select className={inputCls} value={mAlbum} onChange={(e) => setMAlbum(e.target.value)}>
                <option value="">None</option>
                {data.albums.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
              </select>
            </div>
            <div>
              <Label>Privacy</Label>
              <select className={inputCls} value={mVis} onChange={(e) => setMVis(e.target.value as any)}>
                <option value="family">Entire family</option>
                <option value="private">Private</option>
              </select>
            </div>
          </div>
          <div><Label>Location (optional)</Label><input className={inputCls} value={mLoc} onChange={(e) => setMLoc(e.target.value)} /></div>
          <div>
            <Label>Photo (optional)</Label>
            <input type="file" accept="image/*" className="text-xs text-muted" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </div>
          <div><Label>Caption</Label><textarea rows={2} className={inputCls} value={mCaption} onChange={(e) => setMCaption(e.target.value)} /></div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddModal(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Save Memory</button>
          </div>
        </form>
      </Modal>

      {/* Album Modal */}
      <Modal open={albumModal} onClose={() => setAlbumModal(false)} title="Create album">
        <form onSubmit={handleCreateAlbum} className="space-y-3.5">
          <div><Label>Album title</Label><input className={inputCls} value={alTitle} onChange={(e) => setAlTitle(e.target.value)} required /></div>
          <div><Label>Location (optional)</Label><input className={inputCls} value={alLoc} onChange={(e) => setAlLoc(e.target.value)} /></div>
          <div>
            <Label>Visibility</Label>
            <select className={inputCls} value={alVis} onChange={(e) => setAlVis(e.target.value as any)}>
              <option value="family">Entire family</option>
              <option value="private">Private</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAlbumModal(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Create</button>
          </div>
        </form>
      </Modal>

      <MemoriesExtraPanels data={data} viewer={viewer} onUpdate={onUpdate} onToast={onToast} />
    </div>
  );
};
