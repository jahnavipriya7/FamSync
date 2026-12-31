import React, { useState } from 'react';
import { BookOpen, Briefcase, Check, ExternalLink, GraduationCap, Plus, Trash2 } from 'lucide-react';
import type { CareerMilestone, FamilyMember, FamilyWorkspace, LearningResource, SkillItem } from '../../types';
import { diffDays, generateId, getTodayStr } from '../../utils/helpers';
import { EmptyState, Label, Modal, Panel, Pill, SectionTitle, btnPrimary, btnSecondary, inputCls } from '../common/UIPrimitives';

interface EducationViewProps {
  data: FamilyWorkspace;
  viewer: FamilyMember;
  onUpdate: (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const EducationView: React.FC<EducationViewProps> = ({ data, viewer, onUpdate, onToast }) => {
  const today = getTodayStr();
  const [tab, setTab] = useState<'exams' | 'career' | 'skills' | 'resources'>('exams');
  const [modalOpen, setModalOpen] = useState(false);

  // Career form
  const [cTitle, setCTitle] = useState('');
  const [cType, setCType] = useState<CareerMilestone['type']>('application');
  const [cOrg, setCOrg] = useState('');
  const [cDate, setCDate] = useState(today);

  // Skill form
  const [sName, setSName] = useState('');
  const [sCat, setSCat] = useState<SkillItem['category']>('coding');
  const [sHours, setSHours] = useState('2');

  // Resource form
  const [rTitle, setRTitle] = useState('');
  const [rSubject, setRSubject] = useState('');
  const [rUrl, setRUrl] = useState('');

  // Exam form
  const [aTitle, setATitle] = useState('');
  const [aSubject, setASubject] = useState('');
  const [aType, setAType] = useState<'exam' | 'assignment' | 'project' | 'ptm'>('exam');
  const [aDate, setADate] = useState(today);

  const exams = [...data.academics].sort((a, b) => a.date.localeCompare(b.date));
  const careers = data.careerMilestones || [];
  const skills = data.skills || [];
  const resources = data.learningResources || [];

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === 'exams') {
      if (!aTitle.trim()) return;
      onUpdate((prev) => ({
        ...prev,
        academics: [
          ...prev.academics,
          { id: generateId('ac'), familyId: prev.family.id, memberId: viewer.id, type: aType, subject: aSubject.trim() || 'General', title: aTitle.trim(), date: aDate, completed: false, createdAt: new Date().toISOString() },
        ],
      }));
      setATitle('');
      setASubject('');
    } else if (tab === 'career') {
      if (!cTitle.trim()) return;
      const item: CareerMilestone = { id: generateId('cm'), familyId: data.family.id, memberId: viewer.id, type: cType, title: cTitle.trim(), organization: cOrg.trim() || undefined, targetDate: cDate, status: 'in_progress', createdAt: new Date().toISOString() };
      onUpdate((prev) => ({ ...prev, careerMilestones: [item, ...(prev.careerMilestones || [])] }));
      setCTitle('');
      setCOrg('');
    } else if (tab === 'skills') {
      if (!sName.trim()) return;
      const item: SkillItem = { id: generateId('sk'), familyId: data.family.id, memberId: viewer.id, name: sName.trim(), category: sCat, level: 'beginner', hoursLogged: Number(sHours) || 0, createdAt: new Date().toISOString() };
      onUpdate((prev) => ({ ...prev, skills: [item, ...(prev.skills || [])] }));
      setSName('');
    } else {
      if (!rTitle.trim()) return;
      const item: LearningResource = { id: generateId('lr'), familyId: data.family.id, title: rTitle.trim(), subject: rSubject.trim() || 'General', url: rUrl.trim() || undefined, addedByMemberId: viewer.id, createdAt: new Date().toISOString() };
      onUpdate((prev) => ({ ...prev, learningResources: [item, ...(prev.learningResources || [])] }));
      setRTitle('');
      setRSubject('');
      setRUrl('');
    }
    setModalOpen(false);
    onToast('Saved.', 'success');
  };

  return (
    <div className="space-y-5 animate-subtle">
      <SectionTitle
        title="Education & Career"
        subtitle="Exam countdowns, assignment tracking, career milestones, skill development, and shared learning resources."
        action={
          <button onClick={() => setModalOpen(true)} className={btnPrimary}>
            <Plus className="w-4 h-4" /> Add {tab === 'exams' ? 'Item' : tab === 'career' ? 'Milestone' : tab === 'skills' ? 'Skill' : 'Resource'}
          </button>
        }
      />

      <div className="inline-flex rounded-xl bg-subtle p-1 border border-line/60 flex-wrap">
        {([
          ['exams', 'Exams & Assignments'],
          ['career', 'Career Tracker'],
          ['skills', 'Skills'],
          ['resources', 'Resources'],
        ] as const).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${tab === id ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'exams' && (
        exams.length === 0 ? (
          <EmptyState icon={<GraduationCap className="w-5 h-5" />} title="No exams or assignments" description="Track upcoming tests, submissions, and PTM dates." actionLabel="Add Item" onAction={() => setModalOpen(true)} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {exams.map((a) => {
              const days = diffDays(a.date, today);
              const owner = data.members.find((m) => m.id === a.memberId)?.name || 'Member';
              return (
                <Panel key={a.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 mb-1">
                      <Pill tone={a.type === 'exam' ? 'amber' : 'blue'}>{a.type}</Pill>
                      <Pill>{a.subject}</Pill>
                    </div>
                    <div className={`text-sm font-semibold ${a.completed ? 'line-through text-faint' : 'text-ink'}`}>{a.title}</div>
                    <div className="text-xs text-muted mt-0.5">{owner} · {a.date} ({days < 0 ? 'Past' : days === 0 ? 'Today' : `${days}d left`})</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => onUpdate((prev) => ({ ...prev, academics: prev.academics.map((x) => (x.id === a.id ? { ...x, completed: !x.completed } : x)) }))}
                      className={`w-7 h-7 rounded-lg border flex items-center justify-center ${a.completed ? 'bg-accent border-accent text-accent-text' : 'border-line bg-bg text-muted'}`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => onUpdate((prev) => ({ ...prev, academics: prev.academics.filter((x) => x.id !== a.id) }))} className="text-faint hover:text-danger">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </Panel>
              );
            })}
          </div>
        )
      )}

      {tab === 'career' && (
        careers.length === 0 ? (
          <EmptyState icon={<Briefcase className="w-5 h-5" />} title="No career milestones" description="Track job applications, interviews, and certifications." actionLabel="Add Milestone" onAction={() => setModalOpen(true)} />
        ) : (
          <div className="space-y-2.5">
            {careers.map((c) => (
              <Panel key={c.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <Pill tone="accent">{c.type}</Pill>
                    <Pill>{c.status}</Pill>
                  </div>
                  <div className="text-sm font-semibold text-ink">{c.title}</div>
                  <div className="text-xs text-muted">{c.organization || ''}{c.targetDate ? ` · ${c.targetDate}` : ''}</div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() =>
                      onUpdate((prev) => ({
                        ...prev,
                        careerMilestones: (prev.careerMilestones || []).map((x) =>
                          x.id === c.id ? { ...x, status: x.status === 'completed' ? 'in_progress' : 'completed' } : x
                        ),
                      }))
                    }
                    className={btnSecondary}
                  >
                    {c.status === 'completed' ? 'Reopen' : 'Complete'}
                  </button>
                </div>
              </Panel>
            ))}
          </div>
        )
      )}

      {tab === 'skills' && (
        skills.length === 0 ? (
          <EmptyState icon={<BookOpen className="w-5 h-5" />} title="No skills tracked" description="Log learning progress in coding, languages, music, or sports." actionLabel="Add Skill" onAction={() => setModalOpen(true)} />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {skills.map((s) => (
              <Panel key={s.id} className="p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <Pill>{s.category}</Pill>
                  <button
                    onClick={() =>
                      onUpdate((prev) => ({
                        ...prev,
                        skills: (prev.skills || []).map((x) => (x.id === s.id ? { ...x, hoursLogged: x.hoursLogged + 1 } : x)),
                      }))
                    }
                    className="text-[11px] text-accent font-medium hover:underline"
                  >
                    +1 hr
                  </button>
                </div>
                <div className="text-sm font-semibold text-ink">{s.name}</div>
                <div className="text-xs text-muted">{s.hoursLogged} hrs logged · {s.level}</div>
              </Panel>
            ))}
          </div>
        )
      )}

      {tab === 'resources' && (
        resources.length === 0 ? (
          <EmptyState icon={<BookOpen className="w-5 h-5" />} title="No shared resources" description="Share study notes, PDFs, links, and helpful guides." actionLabel="Add Resource" onAction={() => setModalOpen(true)} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {resources.map((r) => (
              <Panel key={r.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <Pill>{r.subject}</Pill>
                  <div className="text-sm font-semibold text-ink mt-1">{r.title}</div>
                </div>
                {r.url && (
                  <a href={r.url} target="_blank" rel="noreferrer" className="text-xs text-accent inline-flex items-center gap-1 hover:underline">
                    Open <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </Panel>
            ))}
          </div>
        )
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={`Add ${tab}`}>
        <form onSubmit={handleSave} className="space-y-3">
          {tab === 'exams' && (
            <>
              <div><Label>Title</Label><input className={inputCls} value={aTitle} onChange={(e) => setATitle(e.target.value)} required /></div>
              <div className="grid grid-cols-2 gap-2.5">
                <div><Label>Subject</Label><input className={inputCls} value={aSubject} onChange={(e) => setASubject(e.target.value)} /></div>
                <div>
                  <Label>Type</Label>
                  <select className={inputCls} value={aType} onChange={(e) => setAType(e.target.value as any)}>
                    <option value="exam">Exam</option>
                    <option value="assignment">Assignment</option>
                    <option value="project">Project</option>
                    <option value="ptm">PTM</option>
                  </select>
                </div>
              </div>
              <div><Label>Date</Label><input type="date" className={inputCls} value={aDate} onChange={(e) => setADate(e.target.value)} /></div>
            </>
          )}
          {tab === 'career' && (
            <>
              <div><Label>Milestone</Label><input className={inputCls} value={cTitle} onChange={(e) => setCTitle(e.target.value)} placeholder="e.g., AWS Solutions Architect" required /></div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <Label>Type</Label>
                  <select className={inputCls} value={cType} onChange={(e) => setCType(e.target.value as any)}>
                    <option value="application">Application</option>
                    <option value="interview">Interview</option>
                    <option value="certification">Certification</option>
                    <option value="goal">Goal</option>
                    <option value="milestone">Milestone</option>
                  </select>
                </div>
                <div><Label>Target date</Label><input type="date" className={inputCls} value={cDate} onChange={(e) => setCDate(e.target.value)} /></div>
              </div>
              <div><Label>Organization</Label><input className={inputCls} value={cOrg} onChange={(e) => setCOrg(e.target.value)} /></div>
            </>
          )}
          {tab === 'skills' && (
            <>
              <div><Label>Skill name</Label><input className={inputCls} value={sName} onChange={(e) => setSName(e.target.value)} placeholder="e.g., TypeScript, Piano, Spanish" required /></div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <Label>Category</Label>
                  <select className={inputCls} value={sCat} onChange={(e) => setSCat(e.target.value as any)}>
                    <option value="coding">Coding</option>
                    <option value="language">Language</option>
                    <option value="music">Music</option>
                    <option value="sports">Sports</option>
                    <option value="communication">Communication</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>
                <div><Label>Initial hours</Label><input type="number" className={inputCls} value={sHours} onChange={(e) => setSHours(e.target.value)} /></div>
              </div>
            </>
          )}
          {tab === 'resources' && (
            <>
              <div><Label>Resource title</Label><input className={inputCls} value={rTitle} onChange={(e) => setRTitle(e.target.value)} required /></div>
              <div><Label>Subject</Label><input className={inputCls} value={rSubject} onChange={(e) => setRSubject(e.target.value)} /></div>
              <div><Label>URL (optional)</Label><input type="url" className={inputCls} value={rUrl} onChange={(e) => setRUrl(e.target.value)} placeholder="https://..." /></div>
            </>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Save</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
