'use client';

import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Lock,
  Loader2,
  Mic,
  ShieldCheck,
  Sparkles,
  UserX,
} from 'lucide-react';
import { VoiceNoteIntake } from '@/components/VoiceNoteIntake';
import { SAMPLE_REQUESTS, type SampleRequest } from '@/lib/samples';
import type { WorkTypeSelection } from '@/hooks/useBriefWorkspace';
import type { VoiceSegment } from '@/lib/voiceNote';

interface IntakePanelProps {
  requestText: string;
  onRequestTextChange: (value: string) => void;
  workType: WorkTypeSelection;
  onWorkTypeChange: (value: WorkTypeSelection) => void;
  isLoading: boolean;
  error: string | null;
  onAnalyze: () => void;
  onAnalyzeVoiceTranscript?: (
    transcript: string,
    segments: VoiceSegment[],
    audioFile?: File
  ) => void;
  onLoadSample: (sample: SampleRequest) => void;
}

const WORK_TYPE_OPTIONS: Array<{ value: WorkTypeSelection; label: string }> = [
  { value: 'auto', label: 'Auto-detect' },
  { value: 'website_app', label: 'Website / App' },
  { value: 'design', label: 'Design' },
  { value: 'content', label: 'Content' },
  { value: 'general', label: 'General' },
];

const SAMPLE_NOTE_CLASSES = [
  'paper-sample-chip-green',
  'paper-sample-chip-amber',
  'paper-sample-chip-rose',
] as const;

export function IntakePanel({
  requestText,
  onRequestTextChange,
  workType,
  onWorkTypeChange,
  isLoading,
  error,
  onAnalyze,
  onAnalyzeVoiceTranscript,
  onLoadSample,
}: IntakePanelProps) {
  const [intakeMode, setIntakeMode] = useState<'text' | 'voice'>('text');
  const charCount = requestText.length;
  const trimmedLen = requestText.trim().length;
  const isLengthValid = trimmedLen >= 5 && trimmedLen <= 8000;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-3 sm:space-y-4">
      <section className="relative flex flex-col items-center gap-1.5 pt-0 text-center sm:gap-2">
        <div className="relative flex w-full flex-col items-center gap-2 sm:gap-4 xl:flex-row xl:justify-center xl:gap-0">
          <div className="paper-sheet-shadow w-full max-w-[50rem] xl:shrink-0">
            <div className="paper-sheet bg-white px-4 py-3 sm:px-9 sm:py-5">
              <h2 className="text-balance font-[family-name:var(--font-display)] text-2xl leading-tight text-[#1e1914] sm:text-5xl">
                Turn vague client messages
                <br />
                into <span className="highlighter-green inline-block">quote-verified</span>{' '}
                briefs
              </h2>
            </div>
          </div>
          <div className="paper-sheet-shadow relative mt-1 hidden w-44 -rotate-2 self-end sm:mr-4 sm:block xl:-ml-16 xl:mt-4 xl:mr-0 xl:shrink-0 xl:self-start xl:rotate-3">
            <span aria-hidden="true" className="paper-tape absolute -top-2 left-1/2 z-10 h-5 w-20 -translate-x-1/2 -rotate-3" />
            <aside className="paper-sheet paper-sticky-note px-4 py-3 text-left font-[family-name:var(--font-display)] text-2xl leading-tight text-amber-950">
              Clear Brief.<br />Confident Quote.
            </aside>
          </div>
        </div>
        <div className="flex flex-col items-center gap-1">
          <p className="mx-auto w-full max-w-5xl text-xs leading-relaxed text-[#574e42]">
            Paste a client request, get a clear, structured, and verified brief.
          </p>
          <span aria-hidden="true" className="h-0.5 w-24 -rotate-1 bg-[#ff6b1a]" />
        </div>
      </section>

      <section className="relative paper-sheet-shadow">
        <span aria-hidden="true" className="paper-tape absolute -top-2 left-6 z-10 h-5 w-24 -rotate-6" />
        <span aria-hidden="true" className="paper-tape absolute -top-2 right-8 z-10 h-4 w-20 rotate-3" />
        <article
          aria-label="Client request intake"
          className="paper-sheet space-y-3.5 p-4 sm:p-5"
        >
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#574e42]">
            Work type
          </p>
          <div
            role="radiogroup"
            aria-label="Select work type"
            className="flex flex-wrap gap-1 border-b border-[#d6cbb8] pb-3"
          >
            {WORK_TYPE_OPTIONS.map((opt) => {
              const selected = workType === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onWorkTypeChange(opt.value)}
                  className={`rounded-md px-3 py-2 text-xs font-medium transition ${
                    selected
                      ? 'bg-[#1e1914] text-white'
                      : 'border border-[#d6cbb8] bg-[#f3ece0] text-[#1e1914] hover:bg-[#efe4ce]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Input mode toggle: Paste Text vs Voice Note */}
        <div
          role="tablist"
          aria-label="Choose input method"
          className="flex flex-wrap gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={intakeMode === 'text'}
            onClick={() => setIntakeMode('text')}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-semibold transition ${
              intakeMode === 'text'
                ? 'border-[#1e1914] bg-[#1e1914] text-white'
                : 'border-[#d6cbb8] bg-[#f3ece0] text-[#1e1914] hover:bg-[#efe4ce]'
            }`}
          >
            Paste Text
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={intakeMode === 'voice'}
            onClick={() => setIntakeMode('voice')}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-semibold transition ${
              intakeMode === 'voice'
                ? 'border-[#1e1914] bg-[#1e1914] text-white'
                : 'border-[#d6cbb8] bg-[#f3ece0] text-[#1e1914] hover:bg-[#efe4ce]'
            }`}
          >
            <Mic className="h-3.5 w-3.5 text-[#ff6b1a]" />
            Voice Note
          </button>
        </div>

        {intakeMode === 'voice' && onAnalyzeVoiceTranscript ? (
          <VoiceNoteIntake
            isAnalyzing={isLoading}
            onUseTranscript={onAnalyzeVoiceTranscript}
          />
        ) : (
        <>
        {/* Textarea */}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="client-request-input"
              className="text-sm font-medium text-[#1e1914]"
            >
              Client message (English or Hinglish)
            </label>
            <span
              className={`font-mono text-xs ${
                charCount > 7800 ? 'font-semibold text-amber-800' : 'text-[#574e42]'
              }`}
            >
              {charCount.toLocaleString()} / 8,000
            </span>
          </div>
          <textarea
            id="client-request-input"
            rows={3}
            maxLength={8000}
            value={requestText}
            onChange={(e) => onRequestTextChange(e.target.value)}
            placeholder="e.g. Bhai ek simple sa modern website chahiye hamari bakery ke liye, menu aur WhatsApp order button lagana hai..."
            className="w-full rounded-md border border-[#d6cbb8] bg-[#f3ece0] p-3 text-sm leading-relaxed text-[#1e1914] placeholder:text-[#756b5e] transition focus:border-[#8c7f6a] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#ff6b1a]/20"
          />
          <p className="mt-1.5 text-xs text-[#574e42]">
            Minimum 5 characters. WhatsApp chats, emails, and short voice-note
            transcripts work great.
          </p>
        </div>

        {/* One-click sample chips */}
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#574e42]">
            Try a sample request
          </p>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_REQUESTS.map((sample, index) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => onLoadSample(sample)}
                title={sample.description}
                className={`paper-sample-chip ${SAMPLE_NOTE_CLASSES[index % SAMPLE_NOTE_CLASSES.length]}`}
              >
                <Sparkles className="h-4 w-4 text-[#ff6b1a]" />
                {sample.title}
              </button>
            ))}
          </div>
        </div>
        </>
        )}

        {/* Privacy strip */}
        <div className="flex items-start gap-2.5 text-xs leading-relaxed text-[#574e42]">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          <span>
            Working record, not legal advice. Phone numbers, emails, and UPI IDs
            are masked before AI analysis.
          </span>
        </div>

        {/* Inline error banner */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md bg-rose-100 px-3.5 py-2.5 text-sm text-rose-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {/* Primary CTA */}
        {intakeMode === 'text' && (
        <button
          type="button"
          onClick={onAnalyze}
          disabled={isLoading || !isLengthValid}
          className="paper-btn-orange paper-strip inline-flex min-h-11 w-full items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:self-end"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Masking PII → Checking quotes with AI → Scoring readiness…
            </>
          ) : (
            <>
              Analyze Brief →
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
        )}
        </article>
      </section>

      <div className="grid grid-cols-1 gap-6 pt-2 md:grid-cols-2">
        <article className="relative paper-sheet-shadow">
          <div aria-hidden="true" className="paper-sheet absolute inset-0 translate-x-2 translate-y-2 bg-[#7be06b]" />
          <span aria-hidden="true" className="paper-edge-green" />
          <div className="paper-sheet relative space-y-3 p-5">
            <h3 className="paper-tab-green"><ShieldCheck className="h-4 w-4" />Confirmed</h3>
            <p className="text-xs font-medium text-emerald-900">Clear statements linked to exact client words</p>
            <ul className="space-y-2 text-sm text-[#1e1914]">
              <li className="flex gap-2"><ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />Verbatim quote checks</li>
              <li className="flex gap-2"><ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />Client answers can confirm open details</li>
              <li className="flex gap-2"><ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />Exportable project record</li>
            </ul>
          </div>
        </article>
        <article className="relative paper-sheet-shadow">
          <div aria-hidden="true" className="paper-sheet absolute inset-0 translate-x-2 translate-y-2 bg-[#fbbf24]" />
          <span aria-hidden="true" className="paper-edge-amber" />
          <div className="paper-sheet relative space-y-3 p-5">
            <h3 className="paper-tab-amber"><AlertCircle className="h-4 w-4" />Unclear</h3>
            <p className="text-xs font-medium text-amber-950">Ambiguity is surfaced, not silently guessed</p>
            <ul className="space-y-2 text-sm text-[#1e1914]">
              <li className="flex gap-2"><AlertCircle className="h-4 w-4 shrink-0 text-amber-800" />Vague phrases are flagged</li>
              <li className="flex gap-2"><AlertCircle className="h-4 w-4 shrink-0 text-amber-800" />Missing details stay “To be confirmed”</li>
              <li className="flex gap-2"><AlertCircle className="h-4 w-4 shrink-0 text-amber-800" />Prioritized clarification questions</li>
            </ul>
          </div>
        </article>
      </div>

      <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-3">
        <article className="relative -rotate-1 paper-sheet-shadow">
          <div aria-hidden="true" className="paper-sheet absolute inset-0 translate-x-1.5 translate-y-1 bg-[#c7e9ae]" />
          <div className="paper-sheet relative flex min-h-16 items-center justify-center gap-2 px-3 py-3 text-xs font-semibold text-[#1e1914]">
            <ShieldCheck aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-700" />
            Exact quote verification
          </div>
        </article>
        <article className="relative rotate-1 paper-sheet-shadow">
          <div aria-hidden="true" className="paper-sheet absolute inset-0 translate-x-1.5 translate-y-1 bg-[#f5dfa4]" />
          <div className="paper-sheet relative flex min-h-16 items-center justify-center gap-2 px-3 py-3 text-xs font-semibold text-[#1e1914]">
            <Lock aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-700" />
            PII masked before AI
          </div>
        </article>
        <article className="relative -rotate-1 paper-sheet-shadow">
          <div aria-hidden="true" className="paper-sheet absolute inset-0 translate-x-1.5 translate-y-1 bg-[#f2c7bd]" />
          <div className="paper-sheet relative flex min-h-16 items-center justify-center gap-2 px-3 py-3 text-xs font-semibold text-[#1e1914]">
            <UserX aria-hidden="true" className="h-4 w-4 shrink-0 text-[#574e42]" />
            Zero login required
          </div>
        </article>
      </div>
    </div>
  );
}
