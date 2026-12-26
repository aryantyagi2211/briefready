'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  CircleHelp,
  Loader2,
  Mic,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { computeReadiness } from '@/lib/readiness';
import { BriefResultSchema, type BriefResult } from '@/lib/schema';
import {
  formatPiiCountLabel,
  formatTimestamp,
  maskLiveTranscriptText,
  maskVoiceTranscript,
  type VoiceSegment,
} from '@/lib/voiceNote';

type SpeechLang = 'en-IN' | 'hi-IN';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

interface LiveCallModeProps {
  isAnalyzing: boolean;
  onUseTranscript: (
    transcript: string,
    segments: VoiceSegment[],
    audioFile?: File
  ) => void;
  onSwitchMode?: (mode: 'upload' | 'record') => void;
}

const AUTO_UPDATE_INTERVAL_MS = 15_000;

export function LiveCallMode({
  isAnalyzing,
  onUseTranscript,
  onSwitchMode,
}: LiveCallModeProps) {
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const callStartedAtRef = useRef<number | null>(null);
  const isListeningRef = useRef(false);
  const autoIntervalRef = useRef<number | null>(null);
  const coachInFlightRef = useRef(false);
  const coachAbortRef = useRef<AbortController | null>(null);
  const lastCoachedTextRef = useRef('');
  const segmentsRef = useRef<VoiceSegment[]>([]);

  const [speechSupported] = useState<boolean>(() =>
    getSpeechRecognitionCtor() !== null
  );
  const [lang, setLang] = useState<SpeechLang>('en-IN');
  const [isListening, setIsListening] = useState(false);
  const [autoUpdate, setAutoUpdate] = useState(true);
  const [segments, setSegments] = useState<VoiceSegment[]>([]);
  const [interimText, setInterimText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [coachBrief, setCoachBrief] = useState<BriefResult | null>(null);
  const [isUpdatingCoach, setIsUpdatingCoach] = useState(false);
  const [coachError, setCoachError] = useState<string | null>(null);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string | null>(null);

  useEffect(() => {
    segmentsRef.current = segments;
  }, [segments]);

  const rawJoinedTranscript = useMemo(() => {
    return segments
      .map((s) => s.text.trim())
      .filter(Boolean)
      .join('\n');
  }, [segments]);

  const maskedPreview = useMemo(
    () => maskLiveTranscriptText(rawJoinedTranscript),
    [rawJoinedTranscript]
  );

  const maskedFullSegments = useMemo(() => {
    if (segments.length === 0) return null;
    return maskVoiceTranscript({
      language: lang === 'hi-IN' ? 'hi' : 'hinglish',
      segments: segments.map((s) => ({
        startSec: s.startSec,
        endSec: s.endSec,
        text: s.text,
      })),
      fullTranscript: rawJoinedTranscript,
    });
  }, [lang, rawJoinedTranscript, segments]);

  const piiBadgeText = formatPiiCountLabel(maskedPreview.piiCounts);

  const clearAutoTimer = useCallback(() => {
    if (autoIntervalRef.current !== null) {
      window.clearInterval(autoIntervalRef.current);
      autoIntervalRef.current = null;
    }
  }, []);

  const stopRecognition = useCallback(() => {
    isListeningRef.current = false;
    setIsListening(false);
    setInterimText('');
    clearAutoTimer();
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onend = null;
      rec.onresult = null;
      rec.onerror = null;
      try {
        rec.stop();
      } catch {
        // Ignore if already stopped
      }
    }
  }, [clearAutoTimer]);

  const runCoachUpdate = useCallback(
    async (force = false) => {
      if (coachInFlightRef.current) return;
      const joined = segmentsRef.current
        .map((s) => s.text.trim())
        .filter(Boolean)
        .join('\n')
        .trim();

      const { maskedText } = maskLiveTranscriptText(joined);
      if (maskedText.length < 5) {
        if (force) {
          setCoachError('Speak a bit more before updating suggestions (at least 5 characters).');
        }
        return;
      }
      if (!force && maskedText === lastCoachedTextRef.current) {
        return;
      }

      const clipped = maskedText.slice(0, 8000);
      coachInFlightRef.current = true;
      setIsUpdatingCoach(true);
      setCoachError(null);

      const controller = new AbortController();
      coachAbortRef.current = controller;

      try {
        const response = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requestText: clipped,
            workType: 'auto',
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as {
            error?: string;
          } | null;
          setCoachError(
            body?.error || 'Could not refresh live suggestions right now.'
          );
          return;
        }

        const parsed = BriefResultSchema.parse(await response.json());
        setCoachBrief(parsed);
        lastCoachedTextRef.current = maskedText;
        setLastUpdatedLabel(
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setCoachError('Network error while updating live suggestions.');
      } finally {
        if (coachAbortRef.current === controller) {
          coachAbortRef.current = null;
        }
        coachInFlightRef.current = false;
        setIsUpdatingCoach(false);
      }
    },
    []
  );

  // Auto-update every 15s ONLY while actively listening and toggled ON
  useEffect(() => {
    clearAutoTimer();
    if (!isListening || !autoUpdate) return;
    autoIntervalRef.current = window.setInterval(() => {
      void runCoachUpdate(false);
    }, AUTO_UPDATE_INTERVAL_MS);
    return clearAutoTimer;
  }, [autoUpdate, clearAutoTimer, isListening, runCoachUpdate]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopRecognition();
      coachAbortRef.current?.abort();
    };
  }, [stopRecognition]);

  const startCallMode = () => {
    setError(null);
    setCoachError(null);
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError(
        'Live speech recognition is not supported in this browser. Use Upload Audio or Record Clip instead.'
      );
      return;
    }

    if (isListeningRef.current) return;

    try {
      const rec = new Ctor();
      rec.lang = lang;
      rec.continuous = true;
      rec.interimResults = true;

      if (callStartedAtRef.current === null) {
        callStartedAtRef.current = Date.now();
      }

      rec.onresult = (event) => {
        const startedAt = callStartedAtRef.current ?? Date.now();
        const elapsedSec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
        let nextInterim = '';
        const newFinals: string[] = [];

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript?.trim() ?? '';
          if (!text) continue;
          if (result.isFinal) {
            newFinals.push(text);
          } else {
            nextInterim = nextInterim ? `${nextInterim} ${text}` : text;
          }
        }

        if (newFinals.length > 0) {
          setSegments((prev) => {
            const updated = [...prev];
            for (const line of newFinals) {
              const last = updated[updated.length - 1];
              const startSec = last ? Math.max(last.endSec, elapsedSec) : elapsedSec;
              const endSec = Math.max(startSec, elapsedSec + 1);
              updated.push({
                id: `live-${updated.length + 1}`,
                startSec,
                endSec,
                text: line,
              });
            }
            return updated;
          });
        }
        setInterimText(nextInterim);
      };

      rec.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setError(
            'Microphone permission was denied. Allow mic access in your browser settings or use Upload Audio / Record Clip.'
          );
          stopRecognition();
          return;
        }
        if (event.error === 'audio-capture') {
          setError('No microphone was detected on this device.');
          stopRecognition();
          return;
        }
        if (event.error === 'no-speech') {
          // Quiet pause — safe to ignore while on a call
          return;
        }
        setError(`Speech recognition paused (${event.error}). You can resume listening or analyze what was captured.`);
      };

      rec.onend = () => {
        // Keep continuous listening alive in Chrome until user clicks Stop
        if (isListeningRef.current) {
          try {
            rec.start();
          } catch {
            stopRecognition();
          }
        }
      };

      recognitionRef.current = rec;
      isListeningRef.current = true;
      setIsListening(true);
      rec.start();
    } catch {
      stopRecognition();
      setError(
        'Could not start live listening. Please check microphone permissions or use Upload Audio / Record Clip.'
      );
    }
  };

  const handleClear = () => {
    stopRecognition();
    callStartedAtRef.current = null;
    lastCoachedTextRef.current = '';
    setSegments([]);
    setInterimText('');
    setCoachBrief(null);
    setCoachError(null);
    setError(null);
    setLastUpdatedLabel(null);
  };

  const handleStopAndAnalyze = () => {
    stopRecognition();
    if (!maskedFullSegments || maskedFullSegments.fullTranscript.trim().length < 5) {
      setError('Capture at least a short sentence before analyzing the full brief.');
      return;
    }
    onUseTranscript(
      maskedFullSegments.fullTranscript,
      maskedFullSegments.segments
    );
  };

  const readiness = coachBrief ? computeReadiness(coachBrief) : null;
  const topQuestions = coachBrief
    ? [...coachBrief.questions].sort((a, b) => a.priority - b.priority).slice(0, 3)
    : [];

  return (
    <div className="space-y-4">
      {!speechSupported ? (
        <div
          role="status"
          className="space-y-3 rounded-md border border-amber-300 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950"
        >
          <p className="flex items-start gap-2 font-semibold">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span>
              Live Call Mode uses the browser Web Speech API, which is not
              supported in this browser (for example, Firefox). Use{' '}
              <strong>Upload Audio</strong> or <strong>Record Clip</strong>{' '}
              instead — both transcribe English and Hinglish cleanly.
            </span>
          </p>
          {onSwitchMode && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onSwitchMode('upload')}
                className="inline-flex min-h-11 items-center rounded-md border border-amber-400 bg-white px-3.5 py-2 text-xs font-semibold text-[#1e1914] hover:bg-[#fbf8f1]"
              >
                Go to Upload Audio
              </button>
              <button
                type="button"
                onClick={() => onSwitchMode('record')}
                className="inline-flex min-h-11 items-center rounded-md border border-amber-400 bg-white px-3.5 py-2 text-xs font-semibold text-[#1e1914] hover:bg-[#fbf8f1]"
              >
                Go to Record Clip
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Consent note */}
          <p className="flex items-start gap-2 rounded-md border border-[#d6cbb8] bg-[#fbf8f1] p-3 text-xs leading-relaxed text-[#574e42]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <span>
              Use only with the client&apos;s permission. Live speech runs locally
              in your browser; text is masked before calling AI.
            </span>
          </p>

          {/* Language toggle & controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="radiogroup"
              aria-label="Live speech language"
              className="flex flex-wrap gap-2"
            >
              {([
                ['en-IN', 'en-IN (English / Hinglish)'],
                ['hi-IN', 'hi-IN (Hindi)'],
              ] as const).map(([value, label]) => {
                const selected = lang === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={isListening}
                    onClick={() => setLang(value)}
                    className={`min-h-11 rounded-md border px-3 py-2 text-xs font-semibold transition disabled:opacity-60 ${
                      selected
                        ? 'border-[#1e1914] bg-[#1e1914] text-white'
                        : 'border-[#d6cbb8] bg-white text-[#1e1914] hover:bg-[#fbf8f1]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isListening ? (
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={startCallMode}
                  className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[#d95108] bg-[#ff6b1a] px-4 py-2 text-xs font-bold text-[#1a120b] transition hover:bg-[#f05e0e] disabled:opacity-50"
                >
                  <PhoneCall className="h-4 w-4" />
                  {segments.length > 0 ? 'Resume Listening' : 'Start Live Call Mode'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopRecognition}
                  className="inline-flex min-h-11 items-center gap-2 rounded-md border border-rose-400 bg-rose-100 px-4 py-2 text-xs font-bold text-rose-900"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  Stop Listening
                </button>
              )}

              {(segments.length > 0 || interimText) && (
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={handleClear}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[#d6cbb8] bg-white px-3 py-2 text-xs font-medium text-[#574e42] hover:bg-rose-50 hover:text-rose-800 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-md bg-rose-100 p-3 text-xs text-rose-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </p>
          )}

          {/* Live transcript box */}
          <div className="space-y-2 rounded-md border border-[#d6cbb8] bg-[#fbf8f1] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1e1914]">
                <Mic
                  className={`h-3.5 w-3.5 ${
                    isListening ? 'animate-pulse text-rose-600' : 'text-[#756b5e]'
                  }`}
                />
                {isListening ? 'Listening live…' : 'Live transcript (masked preview)'}
              </span>
              {piiBadgeText && (
                <span className="rounded-full border border-emerald-200 bg-emerald-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-900">
                  {piiBadgeText}
                </span>
              )}
            </div>

            <div className="max-h-56 space-y-1.5 overflow-y-auto rounded border border-[#e5dccd] bg-white p-3 text-xs leading-relaxed">
              {(!maskedFullSegments || maskedFullSegments.segments.length === 0) &&
                !interimText && (
                  <p className="text-[#756b5e]">
                    Finalized lines will appear here with call timestamps (e.g.{' '}
                    <span className="font-mono">0:04</span>,{' '}
                    <span className="font-mono">0:19</span>).
                  </p>
                )}
              {maskedFullSegments?.segments.map((seg) => (
                <p key={seg.id} className="text-[#1e1914]">
                  <span className="mr-2 inline-block rounded bg-[#f3ece0] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#574e42]">
                    {formatTimestamp(seg.startSec)}
                  </span>
                  {seg.text}
                </p>
              ))}
              {interimText && (
                <p className="italic text-[#756b5e]">
                  {maskLiveTranscriptText(interimText).maskedText}
                </p>
              )}
            </div>
          </div>

          {/* Live "Ask Next" Coach Panel */}
          <div className="space-y-3 rounded-md border border-[#d6cbb8] bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#ff6b1a]" />
                <h3 className="text-sm font-bold text-[#1e1914]">
                  Live &ldquo;Ask Next&rdquo; Coach
                </h3>
              </div>
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium text-[#574e42]">
                <input
                  type="checkbox"
                  checked={autoUpdate}
                  onChange={(e) => setAutoUpdate(e.target.checked)}
                  className="h-4 w-4 accent-[#ff6b1a]"
                />
                Auto-update (15s)
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={isUpdatingCoach || rawJoinedTranscript.length < 5}
                onClick={() => void runCoachUpdate(true)}
                className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[#8c7f6a] bg-[#fbf8f1] px-3.5 py-2 text-xs font-semibold text-[#1e1914] transition hover:bg-[#f3ece0] disabled:opacity-50"
              >
                {isUpdatingCoach ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Masking PII → Refreshing suggestions…
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" />
                    Update Suggestions Now
                  </>
                )}
              </button>
              {lastUpdatedLabel && (
                <span className="font-mono text-[11px] text-[#756b5e]">
                  Updated {lastUpdatedLabel}
                </span>
              )}
            </div>

            {coachError && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-md bg-rose-100 p-2.5 text-xs text-rose-900"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{coachError}</span>
              </p>
            )}

            {readiness && coachBrief ? (
              <div className="space-y-3 rounded-md bg-[#f3ece0] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono font-bold ${
                      readiness.status === 'ready'
                        ? 'bg-emerald-100 text-emerald-900'
                        : readiness.status === 'needs_answers'
                          ? 'bg-amber-100 text-amber-950'
                          : 'bg-rose-100 text-rose-900'
                    }`}
                  >
                    Readiness {readiness.score}%
                  </span>
                  <div className="flex flex-wrap items-center gap-3 font-medium">
                    <span className="inline-flex items-center gap-1 text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Confirmed <strong className="font-mono">{readiness.confirmedCount}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-900">
                      <AlertCircle className="h-3.5 w-3.5" />
                      Unclear <strong className="font-mono">{readiness.unclearCount}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1 text-rose-900">
                      <CircleHelp className="h-3.5 w-3.5" />
                      Missing <strong className="font-mono">{readiness.missingCount}</strong>
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#574e42]">
                    Top 3 Questions to Ask Next
                  </p>
                  {topQuestions.length === 0 ? (
                    <p className="rounded bg-white p-2.5 text-xs text-emerald-800">
                      Looking clear! No urgent open questions right now.
                    </p>
                  ) : (
                    <ol className="space-y-1.5">
                      {topQuestions.map((q) => (
                        <li
                          key={q.id}
                          className="flex items-start gap-2 rounded bg-white p-2.5 text-xs text-[#1e1914]"
                        >
                          <span
                            className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                              q.priority === 1
                                ? 'bg-rose-100 text-rose-900'
                                : 'bg-amber-100 text-amber-950'
                            }`}
                          >
                            P{q.priority}
                          </span>
                          <span>{q.question}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#756b5e]">
                Start speaking or click <strong>Update Suggestions Now</strong> to see live
                Readiness % and prioritized &ldquo;Ask Next&rdquo; questions.
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={isAnalyzing || !maskedFullSegments || maskedFullSegments.fullTranscript.trim().length < 5}
            onClick={handleStopAndAnalyze}
            className="paper-btn-orange paper-strip inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold disabled:opacity-50 sm:w-auto"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Masking PII → Checking quotes with AI → Scoring readiness…
              </>
            ) : (
              <>
                Stop &amp; Analyze Full Brief →
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </>
      )}
    </div>
  );
}
