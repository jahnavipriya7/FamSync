import { useCallback, useEffect, useRef, useState } from 'react';

export type SpeechState = 'idle' | 'listening' | 'transcribing' | 'error';

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string; confidence?: number };
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onnomatch: (() => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechCtor = new () => SpeechRecognitionInstance;

export function getSpeechRecognitionCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  return (
    (window as any).SpeechRecognition ||
    (window as any).webkitSpeechRecognition ||
    null
  );
}

interface UseSpeechRecognitionOptions {
  lang?: string;
  /** Called live whenever interim or final transcript changes. */
  onTranscriptChange?: (text: string, isFinal: boolean) => void;
  /** Called exactly once when a listening session ends with non-empty text (not cancelled). */
  onFinalTranscript?: (text: string) => void;
}

export function useSpeechRecognition(options: UseSpeechRecognitionOptions = {}) {
  const { lang = 'en-US', onTranscriptChange, onFinalTranscript } = options;

  const [supported] = useState(() => Boolean(getSpeechRecognitionCtor()));
  const [state, setState] = useState<SpeechState>('idle');
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const [permissionHint, setPermissionHint] = useState<'granted' | 'denied' | 'prompt' | 'unknown'>('unknown');

  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const cancelledRef = useRef(false);
  const completedRef = useRef(false);
  const finalTextRef = useRef('');
  const interimTextRef = useRef('');
  const autoStopTimerRef = useRef<number | null>(null);
  const sessionTokenRef = useRef(0);

  // Always keep latest callbacks in refs so recognition listeners never capture stale closures
  const onChangeRef = useRef(onTranscriptChange);
  const onFinalRef = useRef(onFinalTranscript);
  onChangeRef.current = onTranscriptChange;
  onFinalRef.current = onFinalTranscript;

  const clearAutoStop = () => {
    if (autoStopTimerRef.current !== null) {
      window.clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
  };

  const releaseSession = useCallback((abort = false) => {
    clearAutoStop();
    const active = recRef.current;
    recRef.current = null;
    if (active) {
      active.onstart = null;
      active.onresult = null;
      active.onnomatch = null;
      active.onerror = null;
      active.onend = null;
      try {
        if (abort) active.abort();
        else active.stop();
      } catch {
        // already stopped
      }
    }
  }, []);

  // Check current mic permission state passively where browser supports Permissions API
  useEffect(() => {
    if (!navigator.permissions?.query) return;
    let mounted = true;
    navigator.permissions
      .query({ name: 'microphone' as PermissionName })
      .then((status) => {
        if (!mounted) return;
        setPermissionHint(status.state);
        status.onchange = () => mounted && setPermissionHint(status.state);
      })
      .catch(() => {
        // Safari and some browsers do not support querying 'microphone'
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      releaseSession(true);
    };
  }, [releaseSession]);

  const finishSession = useCallback((explicitCancel = false) => {
    clearAutoStop();
    if (completedRef.current) return;
    completedRef.current = true;

    const combined = `${finalTextRef.current} ${interimTextRef.current}`
      .replace(/\s+/g, ' ')
      .trim();

    if (explicitCancel || cancelledRef.current) {
      setState('idle');
      setInterim('');
      return;
    }

    if (combined) {
      setTranscript(combined);
      setInterim('');
      setState('idle');
      onChangeRef.current?.(combined, true);
      onFinalRef.current?.(combined);
    } else {
      setState((prev) => (prev === 'error' ? 'error' : 'idle'));
      setInterim('');
    }
  }, []);

  const stop = useCallback(() => {
    const active = recRef.current;
    if (!active) {
      finishSession(false);
      return;
    }
    try {
      active.stop();
    } catch {
      finishSession(false);
    }
  }, [finishSession]);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    releaseSession(true);
    finalTextRef.current = '';
    interimTextRef.current = '';
    setTranscript('');
    setInterim('');
    setError('');
    setState('idle');
  }, [releaseSession]);

  const resetError = useCallback(() => {
    setError('');
    setState((prev) => (prev === 'error' ? 'idle' : prev));
  }, []);

  const start = useCallback(async () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError('Speech recognition is not supported in this browser. Try Chrome, Edge, or Safari — or type your request directly.');
      setState('error');
      return;
    }

    // Prevent duplicate sessions / InvalidStateError
    releaseSession(true);

    // Pre-flight microphone availability/permission check when possible
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const probeStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        // Release probe track immediately so Web Speech API can claim the mic cleanly
        probeStream.getTracks().forEach((track) => track.stop());
        setPermissionHint('granted');
      } catch (err: any) {
        const name = err?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setPermissionHint('denied');
          setError('Microphone permission was denied. Allow microphone access in your browser site settings, then try again.');
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setError('No microphone was found on this device. Connect a microphone or type your message.');
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          setError('Microphone is currently busy in another app. Close it and try again.');
        } else {
          setError('Could not access the microphone. Check permissions or type your request.');
        }
        setState('error');
        return;
      }
    }

    const myToken = ++sessionTokenRef.current;
    cancelledRef.current = false;
    completedRef.current = false;
    finalTextRef.current = '';
    interimTextRef.current = '';
    setError('');
    setTranscript('');
    setInterim('');
    setState('listening');

    try {
      const rec = new Ctor();
      rec.lang = lang;
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        if (sessionTokenRef.current !== myToken) return;
        setState('listening');
      };

      rec.onresult = (ev: SpeechRecognitionEventLike) => {
        if (sessionTokenRef.current !== myToken || cancelledRef.current) return;

        // Reconstruct cleanly from 0..length-1 so phrases are never dropped or duplicated
        let builtFinal = '';
        let builtInterim = '';
        for (let i = 0; i < ev.results.length; i++) {
          const res = ev.results[i];
          const piece = res[0]?.transcript || '';
          if (res.isFinal) builtFinal += piece + ' ';
          else builtInterim += piece + ' ';
        }

        finalTextRef.current = builtFinal.replace(/\s+/g, ' ').trim();
        interimTextRef.current = builtInterim.replace(/\s+/g, ' ').trim();

        const combined = `${finalTextRef.current} ${interimTextRef.current}`
          .replace(/\s+/g, ' ')
          .trim();

        if (combined) {
          setTranscript(finalTextRef.current);
          setInterim(interimTextRef.current);
          setState('transcribing');
          onChangeRef.current?.(combined, !interimTextRef.current);
        }

        // Gentle auto-stop after 2.6s of silence once speech has been captured
        clearAutoStop();
        if (combined) {
          autoStopTimerRef.current = window.setTimeout(() => {
            if (sessionTokenRef.current === myToken && recRef.current === rec) {
              try {
                rec.stop();
              } catch {
                finishSession(false);
              }
            }
          }, 2600);
        }
      };

      rec.onnomatch = () => {
        if (sessionTokenRef.current !== myToken) return;
        setError('Could not clearly recognize that phrase. Please try speaking again.');
        setState('error');
      };

      rec.onerror = (ev: SpeechRecognitionErrorEventLike) => {
        if (sessionTokenRef.current !== myToken || cancelledRef.current) return;
        clearAutoStop();
        const code = ev?.error || '';
        if (code === 'aborted') return;

        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setPermissionHint('denied');
          setError('Microphone access was blocked by the browser. Allow mic access in site settings and retry.');
          setState('error');
        } else if (code === 'audio-capture') {
          setError('No working microphone was detected. Check your input device or type your message.');
          setState('error');
        } else if (code === 'network') {
          setError('Browser speech service could not connect (common offline or in restricted browsers). Type your message instead.');
          setState('error');
        } else if (code === 'no-speech') {
          // Only show error if nothing at all was captured yet
          const hasText = `${finalTextRef.current} ${interimTextRef.current}`.trim().length > 0;
          if (!hasText) {
            setError('No speech was heard. Tap the microphone and speak close to the mic.');
            setState('error');
          }
        } else {
          setError('Voice recognition stopped unexpectedly. Please try again or type your message.');
          setState('error');
        }
      };

      rec.onend = () => {
        if (sessionTokenRef.current !== myToken) return;
        recRef.current = null;
        finishSession(false);
      };

      recRef.current = rec;
      rec.start();
    } catch {
      recRef.current = null;
      setError('Unable to start speech recognition. Please retry or type your request.');
      setState('error');
    }
  }, [finishSession, lang, releaseSession]);

  return {
    supported,
    state,
    isListening: state === 'listening' || state === 'transcribing',
    transcript,
    interim,
    error,
    permissionHint,
    start,
    stop,
    cancel,
    resetError,
  };
}
