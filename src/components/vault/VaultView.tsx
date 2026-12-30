import React, { useState } from 'react';
import { Download, FileText, History, Lock, Plus, Search, Trash2, Upload } from 'lucide-react';
import type { DocumentCategory, FamilyMember, FamilyWorkspace, MemberRole, UserAccount, VaultDocument } from '../../types';
import { canViewVaultDoc, diffDays, formatFileSize, generateId, getTodayStr } from '../../utils/helpers';
import { deleteBlob, getBlob, saveBlob } from '../../services/blobStorage';
import { deleteBlobFromFirebase, isFirebaseConfigured, uploadBlobToFirebase } from '../../services/firebase';
import { reauthenticateUser } from '../../services/storage';
import { EmptyState, Label, Modal, Panel, Pill, SectionTitle, btnPrimary, btnSecondary, inputCls } from '../common/UIPrimitives';

interface VaultViewProps {
  data: FamilyWorkspace;
  user: UserAccount;
  viewer: FamilyMember;
  onUpdate: (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const DOC_CATS: DocumentCategory[] = [
  'Identity',
  'Birth Certificate',
  'Passport',
  'Driving Licence',
  'Educational',
  'Insurance',
  'Property',
  'Financial',
  'Medical',
  'Other',
];

export const VaultView: React.FC<VaultViewProps> = ({ data, user, viewer, onUpdate, onToast }) => {
  const today = getTodayStr();
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [uploadModal, setUploadModal] = useState(false);
  const [logDoc, setLogDoc] = useState<VaultDocument | null>(null);
  const [reauthDoc, setReauthDoc] = useState<VaultDocument | null>(null);
  const [reauthPassword, setReauthPassword] = useState('');
  const [reauthError, setReauthError] = useState('');

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('Identity');
  const [ownerId, setOwnerId] = useState(viewer.id);
  const [expiry, setExpiry] = useState('');
  const [sensitive, setSensitive] = useState(true);
  const [roles, setRoles] = useState<MemberRole[]>(['admin', 'adult']);
  const [file, setFile] = useState<File | null>(null);

  const visible = data.documents
    .filter((d) => canViewVaultDoc(d, viewer, data.family))
    .filter((d) => (catFilter === 'All' ? true : d.category === catFilter))
    .filter((d) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return d.title.toLowerCase().includes(q) || d.category.toLowerCase().includes(q) || d.fileName.toLowerCase().includes(q);
    });

  const appendLog = (docId: string, action: 'viewed' | 'downloaded' | 'unlocked') => {
    onUpdate((prev) => ({
      ...prev,
      documents: prev.documents.map((d) =>
        d.id === docId
          ? {
              ...d,
              accessLog: [
                { id: generateId('log'), memberId: viewer.id, memberName: viewer.name, action, timestamp: new Date().toISOString() },
                ...d.accessLog.slice(0, 29),
              ],
            }
          : d
      ),
    }));
  };

  const performDownload = async (doc: VaultDocument) => {
    if (doc.storageBackend === 'sample') {
      appendLog(doc.id, 'viewed');
      return onToast('Sample metadata entry. Upload your own file for real downloads.', 'info');
    }
    if (doc.storageBackend === 'firebase' && doc.downloadUrl) {
      appendLog(doc.id, 'downloaded');
      window.open(doc.downloadUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (!doc.storageRefId) return onToast('File reference unavailable.', 'error');
    const blob = await getBlob(doc.storageRefId);
    if (!blob) return onToast('File not found in storage.', 'error');
    appendLog(doc.id, 'downloaded');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRequestDownload = (doc: VaultDocument) => {
    if (doc.sensitive) {
      setReauthDoc(doc);
      setReauthPassword('');
      setReauthError('');
      return;
    }
    performDownload(doc);
  };

  const handleConfirmReauth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reauthDoc) return;
    const ok = await reauthenticateUser(user, reauthPassword);
    if (!ok) {
      return setReauthError(
        user.id === 'demo-user'
          ? 'Enter at least 4 characters to unlock in demo mode.'
          : 'Incorrect password.'
      );
    }
    appendLog(reauthDoc.id, 'unlocked');
    const target = reauthDoc;
    setReauthDoc(null);
    await performDownload(target);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !file) return onToast('Provide a title and file.', 'error');
    const id = generateId('doc');
    let storageBackend: VaultDocument['storageBackend'] = 'indexeddb';
    let storageRefId = `${data.family.id}_${id}`;
    let downloadUrl: string | undefined;

    if (isFirebaseConfigured && !data.family.isSample) {
      try {
        const up = await uploadBlobToFirebase(data.family.id, id, file.name, file);
        storageBackend = 'firebase';
        storageRefId = up.path;
        downloadUrl = up.downloadUrl;
      } catch {
        await saveBlob(storageRefId, file);
      }
    } else {
      await saveBlob(storageRefId, file);
    }

    const doc: VaultDocument = {
      id,
      familyId: data.family.id,
      title: title.trim(),
      category,
      ownerMemberId: ownerId || undefined,
      fileName: file.name,
      fileType: file.type || 'application/octet-stream',
      fileSize: file.size,
      storageBackend,
      storageRefId,
      downloadUrl,
      expiryDate: expiry || undefined,
      tags: [category.toLowerCase()],
      sensitive,
      accessRoles: Array.from(new Set(['admin', ...roles])),
      allowedMemberIds: [],
      accessLog: [{ id: generateId('log'), memberId: viewer.id, memberName: viewer.name, action: 'uploaded', timestamp: new Date().toISOString() }],
      uploadedByMemberId: viewer.id,
      uploadedAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({ ...prev, documents: [doc, ...prev.documents] }));
    setTitle('');
    setExpiry('');
    setFile(null);
    setUploadModal(false);
    onToast('Document saved securely.', 'success');
  };

  const handleDelete = async (d: VaultDocument) => {
    if (viewer.role !== 'admin' && d.uploadedByMemberId !== viewer.id) return;
    if (d.storageBackend === 'indexeddb' && d.storageRefId) await deleteBlob(d.storageRefId).catch(() => {});
    if (d.storageBackend === 'firebase' && d.storageRefId) await deleteBlobFromFirebase(d.storageRefId).catch(() => {});
    onUpdate((prev) => ({ ...prev, documents: prev.documents.filter((x) => x.id !== d.id) }));
    onToast('Document deleted.', 'info');
  };

  return (
    <div className="space-y-5 animate-subtle">
      <SectionTitle
        title="Document Vault"
        subtitle="Encrypted-ready household repository with expiry reminders, access auditing, and password reauthentication."
        action={
          <button onClick={() => setUploadModal(true)} className={btnPrimary}>
            <Upload className="w-4 h-4" /> Upload
          </button>
        }
      />

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-3.5 h-3.5 text-faint absolute left-3 top-1/2 -translate-y-1/2" />
          <input className={`${inputCls} pl-9`} placeholder="Search documents…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="px-3 py-2 rounded-xl border border-line bg-surface text-xs font-medium text-ink" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
          <option value="All">All categories</option>
          {DOC_CATS.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-5 h-5" />}
          title="No accessible documents"
          description="Upload passports, policies, certificates, property records, or medical files."
          actionLabel="Upload Document"
          onAction={() => setUploadModal(true)}
        />
      ) : (
        <Panel className="divide-y divide-line">
          {visible.map((d) => {
            const expDays = d.expiryDate ? diffDays(d.expiryDate, today) : null;
            return (
              <div key={d.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-subtle text-muted flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-ink truncate">{d.title}</span>
                      <Pill>{d.category}</Pill>
                      {d.sensitive && <Pill tone="amber"><Lock className="w-3 h-3" /> Protected</Pill>}
                      {expDays !== null && expDays <= 45 && (
                        <Pill tone={expDays <= 10 ? 'danger' : 'amber'}>
                          {expDays < 0 ? 'Expired' : `Expires in ${expDays}d`}
                        </Pill>
                      )}
                    </div>
                    <div className="text-xs text-muted mt-0.5">
                      {d.fileName} · {formatFileSize(d.fileSize)}
                      {d.ownerMemberId && ` · ${data.members.find((m) => m.id === d.ownerMemberId)?.name}`}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => setLogDoc(d)} className="p-1.5 rounded-lg text-faint hover:text-ink hover:bg-subtle" title="Access history">
                    <History className="w-4 h-4" />
                  </button>
                  <button onClick={() => handleRequestDownload(d)} className={btnSecondary}>
                    <Download className="w-3.5 h-3.5" /> {d.sensitive ? 'Unlock & Open' : 'Open'}
                  </button>
                  {(viewer.role === 'admin' || d.uploadedByMemberId === viewer.id) && (
                    <button onClick={() => handleDelete(d)} className="p-1.5 text-faint hover:text-danger">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </Panel>
      )}

      {/* Reauthentication Modal */}
      <Modal
        open={Boolean(reauthDoc)}
        onClose={() => setReauthDoc(null)}
        title="Verify identity"
        subtitle={`Re-enter your account password to access "${reauthDoc?.title}". (Native Face ID / Touch ID requires the mobile app.)`}
      >
        <form onSubmit={handleConfirmReauth} className="space-y-3.5">
          {reauthError && <div className="px-3 py-2 rounded-xl bg-danger-soft text-danger text-xs">{reauthError}</div>}
          <div>
            <Label>Account password</Label>
            <input type="password" className={inputCls} value={reauthPassword} onChange={(e) => setReauthPassword(e.target.value)} required autoFocus />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReauthDoc(null)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Verify & Open</button>
          </div>
        </form>
      </Modal>

      {/* Access Audit Modal */}
      <Modal open={Boolean(logDoc)} onClose={() => setLogDoc(null)} title={`Access history · ${logDoc?.title || ''}`}>
        <div className="divide-y divide-line">
          {logDoc?.accessLog.map((l) => (
            <div key={l.id} className="py-2.5 flex justify-between text-xs">
              <span className="text-ink font-medium">{l.memberName} <span className="font-normal text-muted">· {l.action}</span></span>
              <span className="text-faint">{new Date(l.timestamp).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </Modal>

      {/* Upload Modal */}
      <Modal open={uploadModal} onClose={() => setUploadModal(false)} title="Upload document">
        <form onSubmit={handleUpload} className="space-y-3.5">
          <div><Label>Title</Label><input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} required /></div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label>Category</Label>
              <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value as any)}>
                {DOC_CATS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <Label>Owner</Label>
              <select className={inputCls} value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
                {data.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
          </div>
          <div><Label>Expiry date (optional)</Label><input type="date" className={inputCls} value={expiry} onChange={(e) => setExpiry(e.target.value)} /></div>
          <div className="flex flex-wrap gap-3">
            {(['admin', 'adult', 'child'] as MemberRole[]).map((r) => (
              <label key={r} className="inline-flex items-center gap-1.5 text-xs text-muted capitalize cursor-pointer">
                <input
                  type="checkbox"
                  checked={r === 'admin' || roles.includes(r)}
                  disabled={r === 'admin'}
                  onChange={() => setRoles((prev) => prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r])}
                  className="accent-accent"
                />
                {r}
              </label>
            ))}
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
            <input type="checkbox" checked={sensitive} onChange={(e) => setSensitive(e.target.checked)} className="accent-accent" />
            Require password verification before opening
          </label>
          <div>
            <Label>File</Label>
            <input type="file" className="text-xs text-muted" onChange={(e) => setFile(e.target.files?.[0] || null)} required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setUploadModal(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}><Plus className="w-3.5 h-3.5" /> Save</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
