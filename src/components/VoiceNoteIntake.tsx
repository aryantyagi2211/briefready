'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Loader2,
  Mic,
  PhoneCall,
  Play,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { LiveCallMode } from '@/components/LiveCallMode';
import {
  formatTimestamp,
  MAX_VOICE_DURATION_SEC,
  MAX_VOICE_FILE_BYTES,
  TranscribeResponseSchema,
  validateAudioFile,
  type TranscribeResponse,
  type VoiceSegment,
} from '@/lib/voiceNote';

interface VoiceNoteIntakeProps {
  isAnalyzing: boolean;
  onUseTranscript: (
    transcript: string,
    segments: VoiceSegment[],
    audioFile?: File
  ) => void;
}

const ACCEPTED_AUDIO_EXTENSIONS = '.mp3,.wav,.m4a,.ogg,.webm,.mp4,audio/*';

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

export function VoiceNoteIntake({
  isAnalyzing,
  onUseTranscript,
}: VoiceNoteIntakeProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const [mode, setMode] = useState<'upload' | 'record' | 'live'>('upload');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transcriptResult, setTranscriptResult] =
    useState<TranscribeResponse | null>(null);

  const clearObjectUrl = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  };

  const stopTracksAndTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  };

  useEffect(() => {
    return () => {
      stopTracksAndTimer();
      clearObjectUrl();
    };
  }, []);

  const setSelectedFile = (file: File) => {
    const check = validateAudioFile(file);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    clearObjectUrl();
    const nextUrl = URL.createObjectURL(file);
    objectUrlRef.current = nextUrl;
    setAudioFile(file);
    setAudioUrl(nextUrl);
    setTranscriptResult(null);
    setError(null);
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setSelectedFile(file);
  };

  const startRecording = async () => {
    setError(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setError(
        'In-browser recording is not supported on this device. Please upload an audio file instead.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      chunksRef.current = [];

      const mimeType = pickSupportedRecorderMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const resolvedMime = (recorder.mimeType || mimeType || 'audio/webm')
          .split(';')[0]
          ?.trim() || 'audio/webm';
        const ext = resolvedMime.includes('ogg')
          ? 'ogg'
          : resolvedMime.includes('mp4')
            ? 'm4a'
            : 'webm';
        const blob = new Blob(chunksRef.current, { type: resolvedMime });
        chunksRef.current = [];
        stopTracksAndTimer();
        setIsRecording(false);

        if (blob.size > 0) {
          const recordedFile = new File([blob], `voice-note.${ext}`, {
            type: resolvedMime,
          });
          setSelectedFile(recordedFile);
        }
      };

      recorder.start();
      setRecordingSec(0);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecordingSec((prev) => {
          const next = prev + 1;
          if (next >= MAX_VOICE_DURATION_SEC && mediaRecorderRef.current?.state === 'recording') {
            mediaRecorderRef.current.stop();
          }
          return next;
        });
      }, 1000);
    } catch {
      stopTracksAndTimer();
      setIsRecording(false);
      setError(
        'Microphone access was denied or unavailable. Please allow mic access or upload an audio file.'
      );
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    } else {
      stopTracksAndTimer();
      setIsRecording(false);
    }
  };

  const clearAudio = () => {
    if (isRecording) stopRecording();
    clearObjectUrl();
    setAudioFile(null);
    setAudioUrl(null);
    setTranscriptResult(null);
    setRecordingSec(0);
    setError(null);
  };

  const handleTranscribe = async () => {
    if (!audioFile) return;
    setIsTranscribing(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('audio', audioFile);
      const response = await fetch('/api/transcribe', {
        method: 'POST',
        body: formData,
      });

      const body = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        setError(
          body?.error || 'Could not transcribe this voice note. Please try again.'
        );
        return;
      }

      const parsed = TranscribeResponseSchema.parse(body);
      setTranscriptResult(parsed);
    } catch {
      setError('Network error while transcribing voice note. Please try again.');
    } finally {
      setIsTranscribing(false);
    }
  };

  const seekAndPlay = (sec: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, sec);
    void el.play().catch(() => {
      // Browser autoplay restriction ignored
    });
  };

  const sizeMb = audioFile
    ? (audioFile.size / (1024 * 1024)).toFixed(2)
    : null;

  return (
    <div className="space-y-4 rounded-md border border-[#d6cbb8] bg-[#f3ece0] p-4 sm:p-5">
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_AUDIO_EXTENSIONS}
        className="hidden"
        onChange={handleFileChange}
      />

      {/* 3-mode compact pill switcher */}
      <div
        role="tablist"
        aria-label="Voice capture mode"
        className="flex flex-wrap gap-1.5"
      >
        {([
          ['upload', 'Upload Audio', Upload],
          ['record', 'Record Clip', Mic],
          ['live', 'Live Call', PhoneCall],
        ] as const).map(([key, label, Icon]) => {
          const selected = mode === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                if (isRecording && key !== 'record') {
                  stopRecording();
                }
                setMode(key);
                setError(null);
              }}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
                selected
                  ? 'border-[#1e1914] bg-[#1e1914] text-white'
                  : 'border-[#d6cbb8] bg-white text-[#1e1914] hover:bg-[#fbf8f1]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          );
        })}
      </div>

      {mode === 'live' ? (
        <LiveCallMode
          isAnalyzing={isAnalyzing}
          onUseTranscript={onUseTranscript}
          onSwitchMode={(nextMode) => setMode(nextMode)}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs leading-relaxed text-[#574e42]">
              {mode === 'upload'
                ? 'Upload a WhatsApp voice note (.mp3, .wav, .m4a, .ogg, .webm, .mp4).'
                : 'Record a short voice clip right in your browser.'}{' '}
              Max{' '}
              <strong className="text-[#1e1914]">
                {Math.round(MAX_VOICE_FILE_BYTES / (1024 * 1024))} MB / 3 min
              </strong>
              . Audio stays local in your browser and is never saved to disk.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === 'upload' && (
              <button
                type="button"
                disabled={isRecording || isTranscribing || isAnalyzing}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[#8c7f6a] bg-white px-4 py-2 text-xs font-semibold text-[#1e1914] transition hover:bg-[#fbf8f1] disabled:opacity-50"
              >
                <Upload className="h-4 w-4 text-[#ff6b1a]" />
                Upload Audio File
              </button>
            )}

            {mode === 'record' && (!isRecording ? (
              <button
                type="button"
                disabled={isTranscribing || isAnalyzing}
                onClick={() => void startRecording()}
                className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[#d6cbb8] bg-white px-4 py-2 text-xs font-semibold text-[#1e1914] transition hover:bg-[#fbf8f1] disabled:opacity-50"
              >
                <Mic className="h-4 w-4 text-rose-600" />
                Record Voice Note
              </button>
            ) : (
              <button
                type="button"
                onClick={stopRecording}
                className="inline-flex min-h-11 items-center gap-2 rounded-md border border-rose-400 bg-rose-100 px-4 py-2 text-xs font-semibold text-rose-900"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop Recording ({formatTimestamp(recordingSec)})
              </button>
            ))}

            {audioFile && !isRecording && (
              <button
                type="button"
                disabled={isTranscribing || isAnalyzing}
                onClick={clearAudio}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[#d6cbb8] bg-white px-3 py-2 text-xs font-medium text-[#574e42] hover:bg-rose-50 hover:text-rose-800 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            )}
          </div>

          {audioUrl && audioFile && (
            <div className="space-y-3 rounded-md border border-[#d6cbb8] bg-[#fbf8f1] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium text-[#1e1914]">
                  {audioFile.name}
                </span>
                <span className="font-mono text-[#574e42]">{sizeMb} MB</span>
              </div>
              <audio
                ref={audioRef}
                controls
                src={audioUrl}
                className="w-full"
                preload="metadata"
              />
              <button
                type="button"
                disabled={isTranscribing || isAnalyzing}
                onClick={() => void handleTranscribe()}
                className="paper-btn-orange paper-strip inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold disabled:opacity-50 sm:w-auto"
              >
                {isTranscribing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Transcribing voice note...
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" />
                    Transcribe Voice Note
                  </>
                )}
              </button>
            </div>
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

          {transcriptResult && (
            <div className="space-y-3 rounded-md border border-emerald-200 bg-emerald-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-emerald-950">
                  Transcript ready ({transcriptResult.language})
                </span>
                {(() => {
                  const totalPii =
                    transcriptResult.piiCounts.emails +
                    transcriptResult.piiCounts.phones +
                    transcriptResult.piiCounts.upiIds;
                  return totalPii > 0 ? (
                    <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-800">
                      {totalPii} PII item{totalPii === 1 ? '' : 's'} masked
                    </span>
                  ) : null;
                })()}
              </div>

              <div className="flex flex-col gap-2">
                {transcriptResult.segments.map((seg) => (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => seekAndPlay(seg.startSec)}
                    className="flex min-h-11 w-full items-start gap-2 rounded-md border border-emerald-200 bg-white px-3 py-2 text-left text-xs leading-relaxed text-[#1e1914] transition hover:border-[#ff6b1a] hover:bg-[#fbf8f1]"
                  >
                    <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded bg-[#f3ece0] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#1e1914]">
                      <Play className="h-3 w-3 fill-current text-[#ff6b1a]" />
                      {formatTimestamp(seg.startSec)}
                    </span>
                    <span>“{seg.text}”</span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={isAnalyzing || !audioFile}
                onClick={() => {
                  if (!audioFile) return;
                  onUseTranscript(
                    transcriptResult.fullTranscript,
                    transcriptResult.segments,
                    audioFile
                  );
                }}
                className="paper-btn-orange paper-strip inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold disabled:opacity-50 sm:w-auto"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Analyzing transcript...
                  </>
                ) : (
                  <>
                    Analyze This Transcript
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
