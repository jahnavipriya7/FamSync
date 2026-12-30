import React, { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Mic, MicOff, RotateCcw, Send, Square, X } from 'lucide-react';
import type { AIChatMessage, AIProposedAction, FamilyMember, FamilyWorkspace } from '../../types';
import { askFamSyncAI, executeProposedAIAction } from '../../services/aiAssistant';
import { generateId } from '../../utils/helpers';
import { useSpeechRecognition } from '../../hooks/useSpeechRecognition';
import { FamSyncLogoIcon } from '../common/FamSyncLogo';
import { Panel, Pill, SectionTitle, btnPrimary, btnSecondary, inputCls } from '../common/UIPrimitives';

interface AssistantViewProps {
  data: FamilyWorkspace;
  viewer: FamilyMember;
  aiStatus: { hasGeminiKey: boolean; aiService: string };
  onUpdate: (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const PROMPTS = [
  'Add an event for cleaning the bike next Sunday at 6 PM',
  'What is everyone doing tomorrow?',
  'Show upcoming birthdays',
  'Are there any calendar conflicts?',
  'How much did we spend this month?',
];

export const AssistantView: React.FC<AssistantViewProps> = ({ data, viewer, aiStatus, onUpdate, onToast }) => {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [speechLang, setSpeechLang] = useState('en-US');
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const messages = data.aiHistory.filter((m) => m.memberId === viewer.id);

  // Robust Web Speech API hook — live-populates the input field so the user can review & send
  const speech = useSpeechRecognition({
    lang: speechLang,
    onTranscriptChange: (text) => {
      setInput(text);
    },
    onFinalTranscript: (text) => {
      setInput(text);
      // Focus input so user can press Enter or edit before sending
      window.setTimeout(() => inputRef.current?.focus(), 60);
    },
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, busy]);

  const send = async (text: string) => {
    if (speech.isListening) speech.cancel();
    const clean = text.trim();
    if (!clean || busy) return;
    setInput('');
    speech.resetError();

    const userMsg: AIChatMessage = {
      id: generateId('msg'),
      familyId: data.family.id,
      memberId: viewer.id,
      role: 'user',
      content: clean,
      timestamp: new Date().toISOString(),
    };
    onUpdate((prev) => ({ ...prev, aiHistory: [...prev.aiHistory, userMsg] }));
    setBusy(true);
    try {
      const reply = await askFamSyncAI(clean, data, viewer, messages, 'ai');
      const aiMsg: AIChatMessage = {
        id: generateId('msg'),
        familyId: data.family.id,
        memberId: viewer.id,
        role: 'assistant',
        content: reply.reply,
        timestamp: new Date().toISOString(),
        source: reply.source,
        dataCards: reply.dataCards,
        proposedActions: reply.proposedActions,
      };
      onUpdate((prev) => ({ ...prev, aiHistory: [...prev.aiHistory, aiMsg] }));
    } finally {
      setBusy(false);
    }
  };

  const confirmAction = (msgId: string, act: AIProposedAction) => {
    let outcome = { ok: false, message: '' };
    onUpdate((prev) => {
      const res = executeProposedAIAction(prev, act, viewer);
      outcome = { ok: res.ok, message: res.message };
      if (!res.ok) return prev;
      return {
        ...res.next,
        aiHistory: res.next.aiHistory.map((m) =>
          m.id === msgId
            ? {
                ...m,
                proposedActions: m.proposedActions?.map((a) =>
                  a.id === act.id ? { ...a, status: 'confirmed' as const } : a
                ),
              }
            : m
        ),
      };
    });
    onToast(outcome.message || 'Could not execute action.', outcome.ok ? 'success' : 'error');
  };

  const cancelAction = (msgId: string, actId: string) => {
    onUpdate((prev) => ({
      ...prev,
      aiHistory: prev.aiHistory.map((m) =>
        m.id === msgId
          ? { ...m, proposedActions: m.proposedActions?.map((a) => (a.id === actId ? { ...a, status: 'cancelled' } : a)) }
          : m
      ),
    }));
  };

  return (
    <div className="space-y-4 animate-subtle flex flex-col h-[calc(100vh-132px)] min-h-[500px]">
      <SectionTitle
        title="FamBee"
        subtitle="Your friendly family companion for schedules, tasks, timetables, expenses, and household plans."
        action={
          <div className="flex items-center gap-2">
            <select
              value={speechLang}
              onChange={(e) => setSpeechLang(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-line bg-surface text-xs font-medium text-muted outline-none"
              aria-label="Voice recognition language"
              title="Voice recognition language"
            >
              <option value="en-US">English (US)</option>
              <option value="en-IN">English (India)</option>
              <option value="en-GB">English (UK)</option>
            </select>
            <Pill tone={aiStatus.hasGeminiKey ? 'accent' : 'neutral'}>{aiStatus.aiService}</Pill>
          </div>
        }
      />

      <Panel className="flex-1 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-4">
              <FamSyncLogoIcon size={48} />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-ink">Hey! I'm FamBee 🐝. What can I help your family with today?</h2>
                <p className="text-xs text-muted leading-relaxed">
                  Tap the microphone to talk to FamBee naturally, or type a message below. I always confirm before saving changes.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {PROMPTS.map((p) => (
                  <button
                    key={p}
                    onClick={() => send(p)}
                    className="px-3 py-1.5 rounded-full text-xs border border-line bg-subtle/80 hover:border-accent/50 hover:bg-hoverbg text-ink transition"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-[13px] leading-relaxed whitespace-pre-line ${
                    m.role === 'user'
                      ? 'bg-accent text-accent-text'
                      : 'bg-subtle border border-line text-ink'
                  }`}
                >
                  {m.content}
                </div>

                {m.dataCards?.map((card, i) => (
                  <div key={i} className="mt-2 w-full max-w-md rounded-2xl border border-line bg-surface p-3.5 space-y-2 shadow-xs">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{card.title}</div>
                    <div className="divide-y divide-line">
                      {card.items.map((it, idx) => (
                        <div key={idx} className="py-1.5 flex items-baseline justify-between gap-3 text-xs">
                          <span className="text-ink font-medium">{it.label}</span>
                          <span className="text-muted text-right">{it.value}{it.hint ? ` · ${it.hint}` : ''}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                {m.proposedActions?.map((act) => (
                  <div
                    key={act.id}
                    className={`mt-2 w-full max-w-md rounded-2xl border p-3.5 space-y-2 ${
                      act.type.startsWith('delete_')
                        ? 'border-danger/30 bg-danger-soft/60'
                        : 'border-accent/35 bg-accent-soft/45'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-ink">{act.label}</span>
                      {act.status !== 'pending' && (
                        <Pill tone={act.status === 'confirmed' ? 'accent' : 'neutral'}>{act.status}</Pill>
                      )}
                    </div>
                    <p className="text-xs text-muted">{act.summary}</p>
                    {act.status === 'pending' && (
                      <div className="flex gap-2 pt-1">
                        <button onClick={() => confirmAction(m.id, act)} className={btnPrimary}>
                          <Check className="w-3.5 h-3.5" /> Confirm
                        </button>
                        <button onClick={() => cancelAction(m.id, act.id)} className={btnSecondary}>
                          <X className="w-3.5 h-3.5" /> Cancel
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))
          )}
          {busy && (
            <div className="inline-flex items-center gap-2 text-xs text-muted px-3 py-2 rounded-xl bg-subtle border border-line">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
              FamBee is checking your family records…
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Live Voice Status / Error Strip */}
        {(speech.isListening || speech.state === 'error') && (
          <div
            className={`px-4 py-2.5 border-t border-line text-xs flex items-center justify-between gap-3 ${
              speech.state === 'error' ? 'bg-amberaccent-soft text-amberaccent' : 'bg-accent-soft/50 text-ink'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {speech.isListening && (
                <>
                  <span className="w-2 h-2 rounded-full bg-danger shrink-0 animate-pulse" />
                  <span className="font-medium shrink-0">
                    {speech.state === 'transcribing' ? 'Transcribing:' : 'Listening… speak now'}
                  </span>
                  {speech.interim && <span className="text-muted truncate italic">“{speech.interim}”</span>}
                </>
              )}
              {speech.state === 'error' && <span className="leading-snug">{speech.error}</span>}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {speech.isListening && (
                <>
                  <button
                    type="button"
                    onClick={speech.stop}
                    className="px-2.5 py-1 rounded-lg bg-surface border border-line text-[11px] font-medium text-ink hover:bg-hoverbg"
                  >
                    Done
                  </button>
                  <button
                    type="button"
                    onClick={speech.cancel}
                    className="px-2 py-1 rounded-lg text-[11px] font-medium text-muted hover:text-ink"
                  >
                    Cancel
                  </button>
                </>
              )}
              {speech.state === 'error' && (
                <>
                  {speech.supported && (
                    <button
                      type="button"
                      onClick={speech.start}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface border border-line text-[11px] font-medium text-ink hover:bg-hoverbg"
                    >
                      <RotateCcw className="w-3 h-3" /> Retry
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={speech.resetError}
                    className="p-1 rounded-lg hover:bg-black/5"
                    aria-label="Dismiss error"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Composer with Integrated Microphone Control */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="p-3 border-t border-line bg-subtle/60 flex items-center gap-2"
        >
          {!speech.isListening ? (
            <button
              type="button"
              onClick={speech.start}
              disabled={busy}
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition active:scale-95 ${
                speech.supported
                  ? 'bg-surface border-line text-ink hover:border-accent hover:bg-accent-soft/60'
                  : 'bg-subtle border-line text-faint'
              }`}
              title={speech.supported ? 'Talk to FamBee' : 'Speech recognition unsupported in this browser'}
              aria-label="Talk to FamBee"
            >
              {speech.supported ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            </button>
          ) : (
            <button
              type="button"
              onClick={speech.stop}
              className="relative w-10 h-10 rounded-xl bg-danger text-white flex items-center justify-center shrink-0"
              title="Stop listening and keep transcript"
              aria-label="Stop listening"
            >
              <span className="absolute inset-0 rounded-xl bg-danger/40 animate-mic-ring" />
              <Square className="w-3.5 h-3.5 fill-current relative z-10" />
            </button>
          )}

          <input
            ref={inputRef}
            className={inputCls}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              speech.isListening
                ? 'Listening… your words will appear here'
                : 'Ask FamBee anything...'
            }
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className={`${btnPrimary} h-10 px-3.5 shrink-0`}
            aria-label="Send message"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </Panel>
    </div>
  );
};
