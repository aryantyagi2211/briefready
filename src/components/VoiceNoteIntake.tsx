'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Loader2,
  Mic,
  PhoneCall,
  Play,
  Trash2,
  Upload,
} from 'lucide-react';
import { LiveCallMode } from '@/components/LiveCallMode';
import {
  formatTimestamp,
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

export function VoiceNoteIntake({
  isAnalyzing,
  onUseTranscript,
}: VoiceNoteIntakeProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const [mode, setMode] = useState<'upload' | 'live'>('upload');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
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

  useEffect(() => {
    return () => {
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

  const clearAudio = () => {
    clearObjectUrl();
    setAudioFile(null);
    setAudioUrl(null);
    setTranscriptResult(null);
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
          body?.error || 'Could not transcribe this audio file. Please try again.'
        );
        return;
      }

      const parsed = TranscribeResponseSchema.parse(body);
      setTranscriptResult(parsed);
    } catch {
      setError('Network error while transcribing audio. Please try again.');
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

      {/* 2 crisp mode pills */}
      <div
        role="tablist"
        aria-label="Voice capture mode"
        className="grid grid-cols-1 gap-2 sm:grid-cols-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'upload'}
          onClick={() => {
            setMode('upload');
            setError(null);
          }}
          className={`flex min-h-11 flex-col items-start gap-0.5 rounded-md border px-3.5 py-2.5 text-left transition ${
            mode === 'upload'
              ? 'border-[#1e1914] bg-[#1e1914] text-white'
              : 'border-[#d6cbb8] bg-white text-[#1e1914] hover:bg-[#fbf8f1]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-bold">
            <Upload className="h-3.5 w-3.5" />
            Upload Audio
          </span>
          <span
            className={`text-[11px] leading-snug ${
              mode === 'upload' ? 'text-[#e5dccd]' : 'text-[#574e42]'
            }`}
          >
            Saved WhatsApp voice note or call recording (.mp3, .wav, .m4a, .ogg, .webm, .mp4)
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mode === 'live'}
          onClick={() => {
            setMode('live');
            setError(null);
          }}
          className={`flex min-h-11 flex-col items-start gap-0.5 rounded-md border px-3.5 py-2.5 text-left transition ${
            mode === 'live'
              ? 'border-[#1e1914] bg-[#1e1914] text-white'
              : 'border-[#d6cbb8] bg-white text-[#1e1914] hover:bg-[#fbf8f1]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-bold">
            <PhoneCall className="h-3.5 w-3.5" />
            Live Call
          </span>
          <span
            className={`text-[11px] leading-snug ${
              mode === 'live' ? 'text-[#e5dccd]' : 'text-[#574e42]'
            }`}
          >
            Mic (speakerphone) or ANY browser call tab (Meet, Zoom, Teams, WhatsApp Web) — captures both sides
          </span>
        </button>
      </div>

      {mode === 'live' ? (
        <LiveCallMode
          isAnalyzing={isAnalyzing}
          onUseTranscript={onUseTranscript}
          onSwitchToUpload={() => setMode('upload')}
        />
      ) : (
        <>
          <p className="text-xs leading-relaxed text-[#574e42]">
            Upload a saved voice note or call recording (.mp3, .wav, .m4a, .ogg, .webm, .mp4). Max{' '}
            <strong className="text-[#1e1914]">
              {Math.round(MAX_VOICE_FILE_BYTES / (1024 * 1024))} MB / 3 min
            </strong>
            . Audio stays local in your browser and is never saved to Redis or disk.
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isTranscribing || isAnalyzing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[#8c7f6a] bg-white px-4 py-2 text-xs font-semibold text-[#1e1914] transition hover:bg-[#fbf8f1] disabled:opacity-50"
            >
              <Upload className="h-4 w-4 text-[#ff6b1a]" />
              Upload Audio File
            </button>

            {audioFile && (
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
                    Transcribing audio…
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" />
                    Transcribe Audio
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
                    Masking PII → Checking quotes with AI → Scoring readiness…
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
