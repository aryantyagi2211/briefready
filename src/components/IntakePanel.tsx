'use client';

import {
  AlertCircle,
  ArrowRight,
  Lock,
  Loader2,
  ShieldCheck,
  Sparkles,
  UserX,
} from 'lucide-react';
import { SAMPLE_REQUESTS, type SampleRequest } from '@/lib/samples';
import type { WorkTypeSelection } from '@/hooks/useBriefWorkspace';

interface IntakePanelProps {
  requestText: string;
  onRequestTextChange: (value: string) => void;
  workType: WorkTypeSelection;
  onWorkTypeChange: (value: WorkTypeSelection) => void;
  isLoading: boolean;
  error: string | null;
  onAnalyze: () => void;
  onLoadSample: (sample: SampleRequest) => void;
}

const WORK_TYPE_OPTIONS: Array<{ value: WorkTypeSelection; label: string }> = [
  { value: 'auto', label: 'Auto-detect' },
  { value: 'website_app', label: 'Website / App' },
  { value: 'design', label: 'Design' },
  { value: 'content', label: 'Content' },
  { value: 'general', label: 'General' },
];

export function IntakePanel({
  requestText,
  onRequestTextChange,
  workType,
  onWorkTypeChange,
  isLoading,
  error,
  onAnalyze,
  onLoadSample,
}: IntakePanelProps) {
  const charCount = requestText.length;
  const trimmedLen = requestText.trim().length;
  const isLengthValid = trimmedLen >= 5 && trimmedLen <= 8000;

  return (
    <div className="mx-auto w-full max-w-3xl">
      {/* Compact above-the-fold hero */}
      <div className="mb-6 text-center">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Turn vague client messages into{' '}
          <span className="text-blue-600">quote-verified briefs</span>
        </h2>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
          Paste any messy English or Hinglish request. Every confirmed point is
          linked to an exact client quote — unknowns stay marked{' '}
          <span className="font-medium text-slate-800">&ldquo;To be confirmed&rdquo;</span>.
        </p>
      </div>

      {/* Elevated intake card */}
      <section
        aria-label="Client request intake"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
      >
        {/* Work-type selector pills */}
        <div className="mb-5">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Work type
          </p>
          <div
            role="radiogroup"
            aria-label="Select work type"
            className="flex flex-wrap gap-2"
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
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
                    selected
                      ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Textarea */}
        <div className="mb-4">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="client-request-input"
              className="text-sm font-medium text-slate-800"
            >
              Client message (English or Hinglish)
            </label>
            <span
              className={`font-mono text-xs ${
                charCount > 7800 ? 'font-semibold text-amber-700' : 'text-slate-500'
              }`}
            >
              {charCount.toLocaleString()} / 8,000
            </span>
          </div>
          <textarea
            id="client-request-input"
            rows={7}
            maxLength={8000}
            value={requestText}
            onChange={(e) => onRequestTextChange(e.target.value)}
            placeholder="e.g. Bhai ek simple sa modern website chahiye hamari bakery ke liye, menu aur WhatsApp order button lagana hai..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 transition focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
          <p className="mt-1.5 text-xs text-slate-500">
            Minimum 5 characters. WhatsApp chats, emails, and short voice-note
            transcripts work great.
          </p>
        </div>

        {/* One-click sample chips */}
        <div className="mb-5">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Try a sample request
          </p>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_REQUESTS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => onLoadSample(sample)}
                title={sample.description}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
              >
                <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                {sample.title}
              </button>
            ))}
          </div>
        </div>

        {/* Privacy strip */}
        <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
          <span>
            Working record, not legal advice. Phone numbers, emails, and UPI IDs
            are masked before AI analysis.
          </span>
        </div>

        {/* Inline error banner */}
        {error && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {/* Primary CTA */}
        <button
          type="button"
          onClick={onAnalyze}
          disabled={isLoading || !isLengthValid}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Analyzing request...
            </>
          ) : (
            <>
              Analyze Request
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </section>

      {/* 3 compact trust badges below the card */}
      <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          Exact quote verification
        </div>
        <div className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs">
          <Lock className="h-4 w-4 text-blue-600" />
          PII masked before AI
        </div>
        <div className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs">
          <UserX className="h-4 w-4 text-slate-600" />
          Zero login required
        </div>
      </div>
    </div>
  );
}
