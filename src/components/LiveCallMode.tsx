'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  CircleHelp,
  Download,
  Headphones,
  Loader2,
  Mic,
  PhoneCall,
  Play,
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
  MAX_VOICE_FILE_BYTES,
  TranscribeResponseSchema,
  validateAudioFile,
  type TranscribeResponse,
  type VoiceSegment,
} from '@/lib/voiceNote';

type CallSource = 'mic' | 'tab';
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

function getAudioContextCtor(): (new () => AudioContext) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function canCaptureDisplayAudio(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getDisplayMedia === 'function' &&
    typeof MediaRecorder !== 'undefined'
  );
}

function pickSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

interface LiveCallModeProps {
  isAnalyzing: boolean;
  onUseTranscript: (
    transcript: string,
    segments: VoiceSegment[],
    audioFile?: File
  ) => void;
  onSwitchToUpload?: () => void;
}

const AUTO_UPDATE_INTERVAL_MS = 15_000;

export function LiveCallMode({
  isAnalyzing,
  onUseTranscript,
  onSwitchToUpload,
}: LiveCallModeProps) {
  // Shared source selection
  const [source, setSource] = useState<CallSource>('mic');
  const [speechSupported, setSpeechSupported] = useState(true);
  const [tabAudioSupported, setTabAudioSupported] = useState(true);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setSpeechSupported(getSpeechRecognitionCtor() !== null);
      setTabAudioSupported(canCaptureDisplayAudio());
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  // Microphone (Speakerphone) Web Speech API state
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const callStartedAtRef = useRef<number | null>(null);
  const isListeningRef = useRef(false);
  const autoIntervalRef = useRef<number | null>(null);
  const coachInFlightRef = useRef(false);
  const coachAbortRef = useRef<AbortController | null>(null);
  const lastCoachedTextRef = useRef('');
  const segmentsRef = useRef<VoiceSegment[]>([]);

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

  // Local call proof recording refs/state (used by Any Call Tab Audio & optional Mic proof)
  const [includeMicInTab, setIncludeMicInTab] = useState(true);
  const [recordMicProof, setRecordMicProof] = useState(false);
  const [isTabRecording, setIsTabRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [recordingBothSides, setRecordingBothSides] = useState(false);
  const [tabNotice, setTabNotice] = useState<string | null>(null);
  const [recordedFile, setRecordedFile] = useState<File | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [isTranscribingCall, setIsTranscribingCall] = useState(false);
  const [callTranscript, setCallTranscript] = useState<TranscribeResponse | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const displayStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);
  const recordedUrlRef = useRef<string | null>(null);
  const proofAudioRef = useRef<HTMLAudioElement | null>(null);
  const autoTranscribeOnStopRef = useRef(false);

  const isAnyActive = isListening || isTabRecording;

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

  const clearRecordedUrl = useCallback(() => {
    if (recordedUrlRef.current) {
      URL.revokeObjectURL(recordedUrlRef.current);
      recordedUrlRef.current = null;
    }
  }, []);

  const teardownMediaResources = useCallback(() => {
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    if (displayStreamRef.current) {
      for (const track of displayStreamRef.current.getTracks()) {
        track.onended = null;
        track.stop();
      }
      displayStreamRef.current = null;
    }
    if (micStreamRef.current) {
      for (const track of micStreamRef.current.getTracks()) {
        track.stop();
      }
      micStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {
        // Ignore close error on already-closed AudioContext
      });
      audioCtxRef.current = null;
    }
    recorderRef.current = null;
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
    if (recorderRef.current && recorderRef.current.state === 'recording' && !isTabRecording) {
      autoTranscribeOnStopRef.current = false;
      try {
        recorderRef.current.stop();
      } catch {
        teardownMediaResources();
      }
    }
  }, [clearAutoTimer, isTabRecording, teardownMediaResources]);

  const transcribeRecordedFile = useCallback(async (file: File) => {
    const check = validateAudioFile(file);
    if (!check.ok) {
      setError(
        check.status === 413
          ? 'Call recording exceeded the 8 MB transcription limit. You can still play or download the full local proof recording below.'
          : check.error
      );
      return;
    }

    setIsTranscribingCall(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('audio', file);
      const response = await fetch('/api/transcribe', {
        method: 'POST',
        body: formData,
      });

      const body = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        setError(
          body?.error || 'Could not transcribe this call recording. You can still download the local proof file.'
        );
        return;
      }

      const parsed = TranscribeResponseSchema.parse(body);
      setCallTranscript(parsed);
    } catch {
      setError('Network error while transcribing the call recording. Your local proof file is still ready to download.');
    } finally {
      setIsTranscribingCall(false);
    }
  }, []);

  const stopTabRecording = useCallback(
    (shouldTranscribe: boolean) => {
      autoTranscribeOnStopRef.current = shouldTranscribe;
      if (recorderRef.current && recorderRef.current.state === 'recording') {
        try {
          recorderRef.current.stop();
          return;
        } catch {
          // Fall through to manual teardown
        }
      }
      teardownMediaResources();
      setIsTabRecording(false);
    },
    [teardownMediaResources]
  );

  const runCoachUpdate = useCallback(async (force = false) => {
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
        setCoachError(body?.error || 'Could not refresh live suggestions right now.');
        return;
      }

      const parsed = BriefResultSchema.parse(await response.json());
      setCoachBrief(parsed);
      lastCoachedTextRef.current = maskedText;
      setLastUpdatedLabel(
        new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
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
  }, []);

  // Auto-update every 15s ONLY while actively listening in mic mode
  useEffect(() => {
    clearAutoTimer();
    if (!isListening || !autoUpdate) return;
    autoIntervalRef.current = window.setInterval(() => {
      void runCoachUpdate(false);
    }, AUTO_UPDATE_INTERVAL_MS);
    return clearAutoTimer;
  }, [autoUpdate, clearAutoTimer, isListening, runCoachUpdate]);

  // Full cleanup on unmount
  useEffect(() => {
    return () => {
      isListeningRef.current = false;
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
          // ignore
        }
      }
      coachAbortRef.current?.abort();
      autoTranscribeOnStopRef.current = false;
      if (recorderRef.current && recorderRef.current.state === 'recording') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      teardownMediaResources();
      clearRecordedUrl();
    };
  }, [clearAutoTimer, clearRecordedUrl, teardownMediaResources]);

  const attachRecorderHandlers = useCallback(
    (recorder: MediaRecorder, mimeType: string, filenameBase: string) => {
      recordedChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const resolvedMime =
          (recorder.mimeType || mimeType || 'audio/webm').split(';')[0]?.trim() ||
          'audio/webm';
        const ext = resolvedMime.includes('ogg')
          ? 'ogg'
          : resolvedMime.includes('mp4')
            ? 'm4a'
            : 'webm';
        const blob = new Blob(recordedChunksRef.current, { type: resolvedMime });
        recordedChunksRef.current = [];
        const shouldTranscribe = autoTranscribeOnStopRef.current;
        autoTranscribeOnStopRef.current = false;

        teardownMediaResources();
        setIsTabRecording(false);

        if (blob.size > 0) {
          clearRecordedUrl();
          const stamp = new Date().toISOString().slice(0, 10);
          const file = new File([blob], `${filenameBase}-${stamp}.${ext}`, {
            type: resolvedMime,
          });
          const nextUrl = URL.createObjectURL(file);
          recordedUrlRef.current = nextUrl;
          setRecordedFile(file);
          setRecordedUrl(nextUrl);

          if (shouldTranscribe) {
            void transcribeRecordedFile(file);
          }
        }
      };
    },
    [clearRecordedUrl, teardownMediaResources, transcribeRecordedFile]
  );

  const startCallMode = async () => {
    setError(null);
    setCoachError(null);
    setTabNotice(null);
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError(
        'Live speech recognition is not supported in this browser. Use Any Call Tab Audio or Upload Audio instead.'
      );
      return;
    }

    if (isListeningRef.current) return;

    // Optional local proof recording via MediaRecorder alongside speakerphone mic
    if (
      recordMicProof &&
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== 'undefined'
    ) {
      try {
        const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micStreamRef.current = micStream;
        const mimeType = pickSupportedRecorderMime();
        const recorder = mimeType
          ? new MediaRecorder(micStream, { mimeType })
          : new MediaRecorder(micStream);
        recorderRef.current = recorder;
        attachRecorderHandlers(recorder, mimeType, 'briefready-mic-proof');
        recorder.start();
      } catch {
        setTabNotice(
          'Optional local proof audio could not start; continuing with live captions.'
        );
      }
    }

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
            'Microphone permission was denied. Allow mic access in your browser settings or use Upload Audio.'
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
          return;
        }
        setError(
          `Speech recognition paused (${event.error}). You can resume listening or analyze what was captured.`
        );
      };

      rec.onend = () => {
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
      teardownMediaResources();
      setError(
        'Could not start live listening. Please check microphone permissions or use Upload Audio.'
      );
    }
  };

  const startTabAudioCapture = async () => {
    setError(null);
    setTabNotice(null);
    setCallTranscript(null);

    if (!canCaptureDisplayAudio()) {
      setError(
        'Tab audio capture is not supported in this browser. Use Microphone (Speakerphone) or Upload Audio instead.'
      );
      return;
    }

    const AudioCtxCtor = getAudioContextCtor();
    if (!AudioCtxCtor) {
      setError('Audio mixing is not supported in this browser. Use Upload Audio instead.');
      return;
    }

    let displayStream: MediaStream;
    try {
      displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
    } catch {
      setError('Tab sharing was cancelled or blocked. Pick any Chrome call tab to start.');
      return;
    }

    // Immediately stop and discard the video track — never display, record, or upload video.
    for (const videoTrack of displayStream.getVideoTracks()) {
      videoTrack.stop();
    }

    const tabAudioTracks = displayStream.getAudioTracks();
    if (tabAudioTracks.length === 0) {
      for (const track of displayStream.getTracks()) {
        track.stop();
      }
      setError(
        "No tab audio detected — pick any Chrome tab and tick 'Share tab audio'."
      );
      return;
    }

    displayStreamRef.current = displayStream;

    let micStream: MediaStream | null = null;
    if (includeMicInTab && navigator.mediaDevices?.getUserMedia) {
      try {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micStreamRef.current = micStream;
      } catch {
        setTabNotice(
          'Microphone access was denied — recording tab audio only (client side).'
        );
      }
    }

    try {
      const audioCtx = new AudioCtxCtor();
      audioCtxRef.current = audioCtx;
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => {
          // ignore
        });
      }

      const destination = audioCtx.createMediaStreamDestination();
      const tabSource = audioCtx.createMediaStreamSource(
        new MediaStream([tabAudioTracks[0]])
      );
      tabSource.connect(destination);

      if (micStream && micStream.getAudioTracks().length > 0) {
        const micSource = audioCtx.createMediaStreamSource(micStream);
        micSource.connect(destination);
        setRecordingBothSides(true);
      } else {
        setRecordingBothSides(false);
      }

      const mimeType = pickSupportedRecorderMime();
      const recorder = mimeType
        ? new MediaRecorder(destination.stream, { mimeType })
        : new MediaRecorder(destination.stream);
      recorderRef.current = recorder;

      clearRecordedUrl();
      setRecordedFile(null);
      setRecordedUrl(null);
      setRecordingSec(0);
      attachRecorderHandlers(recorder, mimeType, 'briefready-call-proof');

      // If the user clicks Chrome's native "Stop sharing", finalize cleanly
      tabAudioTracks[0].onended = () => {
        stopTabRecording(true);
      };

      recorder.start();
      setIsTabRecording(true);
      recTimerRef.current = window.setInterval(() => {
        setRecordingSec((prev) => prev + 1);
      }, 1000);
    } catch {
      teardownMediaResources();
      setIsTabRecording(false);
      setError('Could not start call audio recording. Please try again or upload a recording.');
    }
  };

  const handleClear = () => {
    stopRecognition();
    stopTabRecording(false);
    clearRecordedUrl();
    callStartedAtRef.current = null;
    lastCoachedTextRef.current = '';
    setSegments([]);
    setInterimText('');
    setCoachBrief(null);
    setCoachError(null);
    setError(null);
    setTabNotice(null);
    setLastUpdatedLabel(null);
    setRecordedFile(null);
    setRecordedUrl(null);
    setCallTranscript(null);
    setRecordingSec(0);
  };

  const handleStopAndAnalyzeMic = () => {
    stopRecognition();
    if (!maskedFullSegments || maskedFullSegments.fullTranscript.trim().length < 5) {
      setError('Capture at least a short sentence before analyzing the full brief.');
      return;
    }
    onUseTranscript(
      maskedFullSegments.fullTranscript,
      maskedFullSegments.segments,
      recordedFile ?? undefined
    );
  };

  const downloadProofRecording = () => {
    if (!recordedUrl || !recordedFile) return;
    const link = document.createElement('a');
    link.href = recordedUrl;
    link.download = recordedFile.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const seekProofAudio = (sec: number) => {
    const el = proofAudioRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, sec);
    void el.play().catch(() => {
      // ignore autoplay block
    });
  };

  const readiness = coachBrief ? computeReadiness(coachBrief) : null;
  const topQuestions = coachBrief
    ? [...coachBrief.questions].sort((a, b) => a.priority - b.priority).slice(0, 3)
    : [];

  return (
    <div className="space-y-4">
      {/* Row 2 — Secondary Source pills (disabled while active) */}
      <div className="space-y-2">
        <div
          role="radiogroup"
          aria-label="Live call audio source"
          className="flex flex-wrap items-center gap-2"
        >
          <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
            Source:
          </span>
          <button
            type="button"
            role="radio"
            aria-checked={source === 'mic'}
            disabled={isAnyActive || isTranscribingCall}
            onClick={() => {
              setSource('mic');
              setError(null);
              setTabNotice(null);
            }}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs transition disabled:opacity-60 ${
              source === 'mic'
                ? 'border-blue-400 bg-blue-50 font-medium text-blue-900'
                : 'border-stone-300 bg-white/70 font-medium text-stone-600 hover:bg-white hover:text-stone-900'
            }`}
          >
            <Mic className="h-3.5 w-3.5 shrink-0" />
            <span>Mic (Speakerphone)</span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={source === 'tab'}
            disabled={isAnyActive || isTranscribingCall}
            onClick={() => {
              setSource('tab');
              setError(null);
              setTabNotice(null);
            }}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs transition disabled:opacity-60 ${
              source === 'tab'
                ? 'border-blue-400 bg-blue-50 font-medium text-blue-900'
                : 'border-stone-300 bg-white/70 font-medium text-stone-600 hover:bg-white hover:text-stone-900'
            }`}
          >
            <Headphones className="h-3.5 w-3.5 shrink-0" />
            <span>Call Tab Audio (Headphones)</span>
          </button>
        </div>
        <p className="text-xs leading-relaxed text-[#574e42]">
          {source === 'tab'
            ? 'Works on Meet, Zoom, Teams, or WhatsApp Web — captures both voices locally.'
            : 'Uses your microphone to caption a call on speakerphone with live Ask Next hints.'}
        </p>
      </div>

      {/* ========================= SOURCE 1: MICROPHONE ========================= */}
      {source === 'mic' && (
        <>
          {!speechSupported ? (
            <div
              role="status"
              className="space-y-3 rounded-md border border-amber-300 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950"
            >
              <p className="flex items-start gap-2 font-semibold">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  Live speech recognition is not supported in this browser (for
                  example, Firefox). Use <strong>Any Call Tab Audio</strong> or{' '}
                  <strong>Upload Audio</strong> instead.
                </span>
              </p>
              {onSwitchToUpload && (
                <button
                  type="button"
                  onClick={onSwitchToUpload}
                  className="inline-flex min-h-11 items-center rounded-md border border-amber-400 bg-white px-3.5 py-2 text-xs font-semibold text-[#1e1914] hover:bg-[#fbf8f1]"
                >
                  Go to Upload Audio
                </button>
              )}
            </div>
          ) : (
            <>
              <p className="flex items-start gap-2 rounded-md border border-[#d6cbb8] bg-[#fbf8f1] p-3 text-xs leading-relaxed text-[#574e42]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>
                  Use only with the client&apos;s permission. Live speech runs locally
                  in your browser; text is masked before calling AI.
                </span>
              </p>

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
                      onClick={() => void startCallMode()}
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

              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium text-[#574e42]">
                <input
                  type="checkbox"
                  checked={recordMicProof}
                  disabled={isListening}
                  onChange={(e) => setRecordMicProof(e.target.checked)}
                  className="h-4 w-4 accent-[#ff6b1a]"
                />
                Also record local proof audio clip (never uploaded to server)
              </label>

              {tabNotice && (
                <p className="rounded-md bg-amber-50 p-2.5 text-xs text-amber-950">
                  {tabNotice}
                </p>
              )}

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

              {recordedUrl && recordedFile && (
                <div className="space-y-2 rounded-md border border-[#d6cbb8] bg-[#fbf8f1] p-3">
                  <audio controls src={recordedUrl} preload="metadata" className="w-full" />
                  <button
                    type="button"
                    onClick={downloadProofRecording}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[#8c7f6a] bg-white px-3.5 py-2 text-xs font-semibold text-[#1e1914] hover:bg-[#f3ece0]"
                  >
                    <Download className="h-4 w-4" />
                    Download Call Recording (Proof)
                  </button>
                </div>
              )}

              <button
                type="button"
                disabled={
                  isAnalyzing ||
                  !maskedFullSegments ||
                  maskedFullSegments.fullTranscript.trim().length < 5
                }
                onClick={handleStopAndAnalyzeMic}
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
        </>
      )}

      {/* ====================== SOURCE 2: ANY CALL TAB AUDIO ====================== */}
      {source === 'tab' && (
        <>
          {!tabAudioSupported ? (
            <div
              role="status"
              className="space-y-3 rounded-md border border-amber-300 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950"
            >
              <p className="flex items-start gap-2 font-semibold">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  Tab audio capture requires a desktop Chromium browser (Chrome or
                  Edge). On Safari, Firefox, or mobile, use{' '}
                  <strong>Microphone</strong> or <strong>Upload Audio</strong> instead.
                </span>
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSource('mic')}
                  className="inline-flex min-h-11 items-center rounded-md border border-amber-400 bg-white px-3.5 py-2 text-xs font-semibold text-[#1e1914] hover:bg-[#fbf8f1]"
                >
                  Use Microphone
                </button>
                {onSwitchToUpload && (
                  <button
                    type="button"
                    onClick={onSwitchToUpload}
                    className="inline-flex min-h-11 items-center rounded-md border border-amber-400 bg-white px-3.5 py-2 text-xs font-semibold text-[#1e1914] hover:bg-[#fbf8f1]"
                  >
                    Go to Upload Audio
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <p className="flex items-start gap-2 rounded-md border border-[#d6cbb8] bg-[#fbf8f1] p-3 text-xs leading-relaxed text-[#574e42]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>
                  Use only with the client&apos;s permission. Video is discarded
                  immediately; audio stays local on your device until you click Transcribe.
                </span>
              </p>

              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-semibold text-[#1e1914]">
                <input
                  type="checkbox"
                  checked={includeMicInTab}
                  disabled={isTabRecording || isTranscribingCall}
                  onChange={(e) => setIncludeMicInTab(e.target.checked)}
                  className="h-4 w-4 accent-[#ff6b1a]"
                />
                Also include my microphone (both voices)
              </label>

              <div className="flex flex-wrap items-center gap-2">
                {!isTabRecording ? (
                  <button
                    type="button"
                    disabled={isTranscribingCall || isAnalyzing}
                    onClick={() => void startTabAudioCapture()}
                    className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[#d95108] bg-[#ff6b1a] px-4 py-2 text-xs font-bold text-[#1a120b] transition hover:bg-[#f05e0e] disabled:opacity-50"
                  >
                    <Headphones className="h-4 w-4" />
                    Pick Any Call Tab &amp; Record
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => stopTabRecording(true)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-md border border-rose-400 bg-rose-100 px-4 py-2 text-xs font-bold text-rose-900"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    Stop &amp; Transcribe Call →
                  </button>
                )}

                {recordedFile && !isTabRecording && !isTranscribingCall && (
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

              {isTabRecording && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-md border border-rose-300 bg-rose-50 px-3.5 py-2.5 font-mono text-xs font-semibold text-rose-900"
                >
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-600" />
                  <span>
                    ● Recording {recordingBothSides ? 'both sides' : 'tab audio'} •{' '}
                    {formatTimestamp(recordingSec)} • Local proof only
                  </span>
                </div>
              )}

              {tabNotice && (
                <p className="rounded-md bg-amber-50 p-2.5 text-xs text-amber-950">
                  {tabNotice}
                </p>
              )}

              {error && (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-md bg-rose-100 p-3 text-xs text-rose-900"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </p>
              )}

              {isTranscribingCall && (
                <p
                  role="status"
                  className="flex items-center gap-2 rounded-md border border-[#d6cbb8] bg-[#fbf8f1] p-3 text-xs font-medium text-[#1e1914]"
                >
                  <Loader2 className="h-4 w-4 animate-spin text-[#ff6b1a]" />
                  Uploading call audio → Detecting speakers → Masking PII…
                </p>
              )}

              {recordedUrl && recordedFile && (
                <div className="space-y-3 rounded-md border border-[#d6cbb8] bg-[#fbf8f1] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="truncate font-semibold text-[#1e1914]">
                      Local Call Proof: {recordedFile.name}
                    </span>
                    <span className="font-mono text-[#574e42]">
                      {(recordedFile.size / (1024 * 1024)).toFixed(2)} MB
                    </span>
                  </div>
                  <audio
                    ref={proofAudioRef}
                    controls
                    src={recordedUrl}
                    preload="metadata"
                    className="w-full"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={downloadProofRecording}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[#8c7f6a] bg-white px-3.5 py-2 text-xs font-semibold text-[#1e1914] hover:bg-[#f3ece0]"
                    >
                      <Download className="h-4 w-4" />
                      Download Call Recording (Proof)
                    </button>
                    {!callTranscript &&
                      !isTranscribingCall &&
                      recordedFile.size <= MAX_VOICE_FILE_BYTES && (
                        <button
                          type="button"
                          onClick={() => void transcribeRecordedFile(recordedFile)}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[#d6cbb8] bg-white px-3.5 py-2 text-xs font-semibold text-[#1e1914] hover:bg-[#f3ece0]"
                        >
                          <Mic className="h-4 w-4 text-[#ff6b1a]" />
                          Retry Transcribe
                        </button>
                      )}
                  </div>
                </div>
              )}

              {callTranscript && (
                <div className="space-y-3 rounded-md border border-emerald-200 bg-emerald-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-emerald-950">
                      Call transcript ready ({callTranscript.language})
                    </span>
                    {(() => {
                      const label = formatPiiCountLabel(callTranscript.piiCounts);
                      return label ? (
                        <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-800">
                          {label}
                        </span>
                      ) : null;
                    })()}
                  </div>

                  <div className="flex flex-col gap-2">
                    {callTranscript.segments.map((seg) => (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={() => seekProofAudio(seg.startSec)}
                        className="flex min-h-11 w-full items-start gap-2 rounded-md border border-emerald-200 bg-white px-3 py-2 text-left text-xs leading-relaxed text-[#1e1914] transition hover:border-[#ff6b1a] hover:bg-[#fbf8f1]"
                      >
                        <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded bg-[#f3ece0] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#1e1914]">
                          <Play className="h-3 w-3 fill-current text-[#ff6b1a]" />
                          {formatTimestamp(seg.startSec)}
                        </span>
                        <span className="min-w-0">
                          {seg.speaker && (
                            <span className="mr-1.5 inline-block rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-900">
                              {seg.speaker}
                            </span>
                          )}
                          “{seg.text}”
                        </span>
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() =>
                      onUseTranscript(
                        callTranscript.fullTranscript,
                        callTranscript.segments,
                        recordedFile ?? undefined
                      )
                    }
                    className="paper-btn-orange paper-strip inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold disabled:opacity-50 sm:w-auto"
                  >
                    {isAnalyzing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Masking PII → Checking quotes with AI → Scoring readiness…
                      </>
                    ) : (
                      <>
                        Analyze Full Brief →
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
