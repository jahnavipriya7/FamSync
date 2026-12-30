import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AIDataCard,
  AIProposedAction,
  FamilyMember,
  FamilyWorkspace,
  NavSection,
} from '../../types';
import {
  SECTION_EXAMPLES,
  SECTION_LABELS,
  askFamSyncAI,
  executeProposedAIAction,
} from '../../services/aiAssistant';
import { useSpeechRecognition } from '../../hooks/useSpeechRecognition';
import { generateId } from '../../utils/helpers';
import { FamSyncLogoIcon } from '../common/FamSyncLogo';
import { Pill, btnPrimary, btnSecondary, inputCls } from '../common/UIPrimitives';

interface VoiceAssistantProps {
  data: FamilyWorkspace;
  viewer: FamilyMember;
  activeSection: NavSection;
  aiStatus: { hasGeminiKey: boolean; aiService: string };
  onUpdate: (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const VoiceAssistant: React.FC<VoiceAssistantProps> = ({
  data,
  viewer,
  activeSection,
  aiStatus,
  onUpdate,
  onToast,
}) => {
  const [open, setOpen] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(true);
  const [speechLang, setSpeechLang] = useState('en-US');
  const [inputText, setInputText] = useState('');

  const [lastReply, setLastReply] = useState<string>('');
  const [lastCards, setLastCards] = useState<AIDataCard[]>([]);
  const [pendingActions, setPendingActions] = useState<AIProposedAction[]>([]);
  const [lastSource, setLastSource] = useState<'gemini-live' | 'local-engine' | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  const stopSpeechOutput = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  const speak = useCallback(
    (text: string) => {
      if (!speakReplies || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const clean = text.replace(/•/g, ', ').replace(/\s+/g, ' ').slice(0, 280);
        const utter = new SpeechSynthesisUtterance(clean);
        utter.rate = 1.02;
        window.speechSynthesis.speak(utter);
      } catch {
        // ignore synthesis errors
      }
    },
    [speakReplies]
  );

  // Live-populate editable input field so user can review/edit or submit immediately
  const speech = useSpeechRecognition({
    lang: speechLang,
    onTranscriptChange: (text) => {
      setInputText(text);
    },
    onFinalTranscript: (text) => {
      setInputText(text);
      window.setTimeout(() => inputRef.current?.focus(), 60);
    },
  });

  useEffect(() => {
    return () => {
      stopSpeechOutput();
    };
  }, []);

  const submitCommand = useCallback(
    async (raw: string) => {
      if (speech.isListening) speech.cancel();
      const clean = raw.trim();
      if (!clean || processing) return;
      setProcessing(true);
      speech.resetError();
      setLastReply('');
      setLastCards([]);
      setPendingActions([]);

      try {
        const userHistory = data.aiHistory.filter((m) => m.memberId === viewer.id);
        const res = await askFamSyncAI(clean, data, viewer, userHistory, activeSection);

        setLastReply(res.reply);
        setLastCards(res.dataCards || []);
        setPendingActions(res.proposedActions || []);
        setLastSource(res.source);

        const now = new Date().toISOString();
        onUpdate((prev) => ({
          ...prev,
          aiHistory: [
            ...prev.aiHistory,
            {
              id: generateId('msg'),
              familyId: prev.family.id,
              memberId: viewer.id,
              role: 'user',
              content: clean,
              timestamp: now,
            },
            {
              id: generateId('msg'),
              familyId: prev.family.id,
              memberId: viewer.id,
              role: 'assistant',
              content: res.reply,
              timestamp: now,
              source: res.source,
              dataCards: res.dataCards,
              proposedActions: res.proposedActions,
            },
          ],
        }));

        speak(res.reply);
      } catch {
        setLastReply('Sorry, FamBee could not connect right now. Please try again.');
      } finally {
        setProcessing(false);
        setInputText('');
      }
    },
    [activeSection, data, onUpdate, processing, speak, speech, viewer]
  );

  const handleConfirm = (act: AIProposedAction) => {
    let outcome = { ok: false, message: '' };
    onUpdate((prev) => {
      const res = executeProposedAIAction(prev, act, viewer);
      outcome = { ok: res.ok, message: res.message };
      if (!res.ok) return prev;
      return {
        ...res.next,
        aiHistory: res.next.aiHistory.map((m) => ({
          ...m,
          proposedActions: m.proposedActions?.map((a) =>
            a.id === act.id ? { ...a, status: 'confirmed' as const } : a
          ),
        })),
      };
    });

    setPendingActions((prev) =>
      prev.map((a) => (a.id === act.id ? { ...a, status: outcome.ok ? 'confirmed' : 'pending' } : a))
    );
    if (outcome.ok) {
      onToast(outcome.message, 'success');
      speak(outcome.message);
    } else {
      onToast(outcome.message || 'Action blocked by permissions.', 'error');
    }
  };

  const handleCancelAction = (actId: string) => {
    setPendingActions((prev) =>
      prev.map((a) => (a.id === actId ? { ...a, status: 'cancelled' } : a))
    );
    onUpdate((prev) => ({
      ...prev,
      aiHistory: prev.aiHistory.map((m) => ({
        ...m,
        proposedActions: m.proposedActions?.map((a) =>
          a.id === actId ? { ...a, status: 'cancelled' as const } : a
        ),
      })),
    }));
  };

  const closePanel = () => {
    speech.cancel();
    stopSpeechOutput();
    setOpen(false);
  };

  const examples = SECTION_EXAMPLES[activeSection] || SECTION_EXAMPLES.ai;

  return (
    <>
      {/* Compact floating pill trigger */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="fixed bottom-20 lg:bottom-5 right-4 lg:right-6 z-40 inline-flex items-center gap-2 pl-2 pr-4 py-2 rounded-full bg-surface border border-line shadow-[0_6px_24px_-8px_rgba(41,39,31,0.16)] hover:border-accent/55 hover:bg-subtle text-ink transition group"
          aria-label="Talk to FamBee"
        >
          <span className="w-8 h-8 rounded-full bg-accent text-accent-text flex items-center justify-center group-hover:scale-105 transition-transform">
            <Mic className="w-4 h-4" />
          </span>
          <span className="text-xs font-medium tracking-tight">Talk to FamBee</span>
        </button>
      )}

      {/* Compact Floating Assistant Sheet */}
      {open && (
        <div
          className="fixed bottom-20 lg:bottom-5 right-3 left-3 sm:left-auto sm:right-6 sm:w-[384px] z-40 bg-surface border border-line rounded-[22px] shadow-[0_24px_60px_-16px_rgba(25,22,15,0.26)] overflow-hidden flex flex-col max-h-[72vh] animate-subtle"
          role="dialog"
          aria-label="FamBee Voice Assistant"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-line flex items-center justify-between gap-2 bg-subtle/60">
            <div className="flex items-center gap-2 min-w-0">
              <FamSyncLogoIcon size={22} />
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  speech.isListening ? 'bg-danger animate-pulse' : 'bg-accent'
                }`}
              />
              <span className="text-xs font-semibold text-ink truncate">FamBee</span>
              <Pill tone="accent" className="shrink-0">{SECTION_LABELS[activeSection]}</Pill>
            </div>
            <div className="flex items-center gap-1">
              <select
                value={speechLang}
                onChange={(e) => setSpeechLang(e.target.value)}
                className="px-1.5 py-1 rounded-lg border border-line bg-surface text-[10px] font-medium text-muted outline-none"
                aria-label="Speech language"
              >
                <option value="en-US">US</option>
                <option value="en-IN">IN</option>
                <option value="en-GB">UK</option>
              </select>
              <button
                onClick={() => {
                  if (speakReplies) stopSpeechOutput();
                  setSpeakReplies(!speakReplies);
                }}
                className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-hoverbg transition"
                title={speakReplies ? 'Mute spoken replies' : 'Speak replies aloud'}
                aria-label="Toggle spoken replies"
              >
                {speakReplies ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={closePanel}
                className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-hoverbg transition"
                aria-label="Close voice assistant"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="p-4 overflow-y-auto flex-1 space-y-3">
            {/* Explicit Push-to-Talk Mic Control */}
            <div className="flex items-center gap-3 p-3 rounded-2xl bg-subtle border border-line">
              {!speech.isListening ? (
                <button
                  onClick={speech.start}
                  disabled={processing}
                  className="w-11 h-11 rounded-full bg-accent text-accent-text flex items-center justify-center shrink-0 hover:brightness-95 active:scale-95 transition disabled:opacity-50"
                  aria-label="Start listening"
                >
                  {speech.supported ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
                </button>
              ) : (
                <button
                  onClick={speech.stop}
                  className="relative w-11 h-11 rounded-full bg-danger text-white flex items-center justify-center shrink-0"
                  aria-label="Stop listening"
                >
                  <span className="absolute inset-0 rounded-full bg-danger/35 animate-mic-ring" />
                  <Square className="w-4 h-4 relative z-10 fill-current" />
                </button>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-ink">
                  {speech.state === 'listening'
                    ? 'FamBee is listening…'
                    : speech.state === 'transcribing'
                    ? 'Transcribing speech…'
                    : processing
                    ? 'FamBee is thinking…'
                    : speech.supported
                    ? 'Talk to FamBee'
                    : 'Type your request below'}
                </div>
                <div className="text-[11px] text-muted truncate mt-0.5">
                  {speech.isListening
                    ? speech.interim || speech.transcript || 'Waiting for voice…'
                    : `Context: ${SECTION_LABELS[activeSection]} · ${aiStatus.hasGeminiKey ? 'Gemini' : 'Local AI'}`}
                </div>
              </div>
              {speech.isListening && (
                <button
                  onClick={speech.cancel}
                  className="text-[11px] font-medium text-muted hover:text-ink px-2 py-1 rounded-lg hover:bg-hoverbg"
                >
                  Cancel
                </button>
              )}
              {processing && <Loader2 className="w-4 h-4 text-accent animate-spin shrink-0" />}
            </div>

            {speech.state === 'error' && (
              <div className="px-3 py-2.5 rounded-xl bg-amberaccent-soft border border-amberaccent/20 text-amberaccent text-[11px] leading-relaxed flex items-start justify-between gap-2">
                <span>{speech.error}</span>
                {speech.supported && (
                  <button
                    onClick={speech.start}
                    className="inline-flex items-center gap-1 font-semibold underline shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" /> Retry
                  </button>
                )}
              </div>
            )}

            {/* Response */}
            {lastReply && (
              <div className="space-y-2.5">
                <div className="p-3 rounded-2xl bg-subtle border border-line text-xs text-ink leading-relaxed whitespace-pre-line">
                  {lastReply}
                  {lastSource && (
                    <div className="text-[10px] text-faint mt-1.5">
                      {lastSource === 'gemini-live' ? 'Gemini 2.5 Flash' : 'Local Grounded Assistant'}
                    </div>
                  )}
                </div>

                {lastCards.map((card, i) => (
                  <div key={i} className="rounded-2xl border border-line bg-surface p-3 space-y-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">{card.title}</div>
                    <div className="divide-y divide-line">
                      {card.items.map((it, idx) => (
                        <div key={idx} className="py-1.5 flex items-baseline justify-between gap-2 text-xs">
                          <span className="text-ink font-medium truncate">{it.label}</span>
                          <span className="text-muted shrink-0 text-right">{it.value}{it.hint ? ` · ${it.hint}` : ''}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                {pendingActions.map((act) => (
                  <div
                    key={act.id}
                    className={`rounded-2xl border p-3 space-y-2 ${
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
                    <p className="text-[11px] text-muted">{act.summary}</p>
                    {act.status === 'pending' && (
                      <div className="flex gap-2">
                        <button onClick={() => handleConfirm(act)} className={btnPrimary}>
                          <Check className="w-3.5 h-3.5" /> Confirm
                        </button>
                        <button onClick={() => handleCancelAction(act.id)} className={btnSecondary}>
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Contextual prompts */}
            {!lastReply && !speech.isListening && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-medium uppercase tracking-wider text-faint">
                  Try in {SECTION_LABELS[activeSection]}
                </div>
                <div className="flex flex-col gap-1.5">
                  {examples.map((ex) => (
                    <button
                      key={ex}
                      onClick={() => submitCommand(ex)}
                      className="text-left px-3 py-2 rounded-xl border border-line bg-bg hover:border-accent/50 hover:bg-subtle text-xs text-ink transition"
                    >
                      “{ex}”
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Review / Manual Text Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitCommand(inputText);
            }}
            className="p-2.5 border-t border-line bg-subtle/60 flex items-center gap-2"
          >
            <input
              ref={inputRef}
              className={`${inputCls} text-xs py-2`}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={`Ask FamBee anything about ${SECTION_LABELS[activeSection].toLowerCase()}...`}
              disabled={processing}
            />
            <button
              type="submit"
              disabled={processing || !inputText.trim()}
              className={`${btnPrimary} px-3 py-2 shrink-0`}
              aria-label="Send command"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
