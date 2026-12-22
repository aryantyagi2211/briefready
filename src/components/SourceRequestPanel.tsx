'use client';

import { useEffect, useMemo, useRef } from 'react';
import { AlertTriangle, CheckCircle2, Cpu, FileText, X, XCircle } from 'lucide-react';
import type { ActiveQuote } from '@/hooks/useBriefWorkspace';
import type { BriefResult, VagueTermFlag } from '@/lib/schema';
import { TrustInspectorDrawer } from '@/components/TrustInspectorDrawer';

interface SourceRequestPanelProps {
  brief: BriefResult;
  activeQuote: ActiveQuote | null;
  onClearActiveQuote: () => void;
  sticky?: boolean;
}

interface TextSegment {
  start: number;
  end: number;
  text: string;
  isActiveQuote: boolean;
  vagueFlags: VagueTermFlag[];
}

function buildSegments(
  text: string,
  vagueTerms: VagueTermFlag[],
  activeQuote: ActiveQuote | null
): TextSegment[] {
  const len = text.length;
  const boundaries = new Set<number>([0, len]);

  for (const flag of vagueTerms) {
    if (
      flag.startIndex >= 0 &&
      flag.endIndex <= len &&
      flag.startIndex < flag.endIndex
    ) {
      boundaries.add(flag.startIndex);
      boundaries.add(flag.endIndex);
    }
  }

  const clampedQuote =
    activeQuote &&
    activeQuote.startIndex >= 0 &&
    activeQuote.endIndex <= len &&
    activeQuote.startIndex < activeQuote.endIndex
      ? activeQuote
      : null;

  if (clampedQuote) {
    boundaries.add(clampedQuote.startIndex);
    boundaries.add(clampedQuote.endIndex);
  }

  const sorted = Array.from(boundaries).sort((a, b) => a - b);
  const segments: TextSegment[] = [];

  for (let i = 0; i < sorted.length - 1; i += 1) {
    const start = sorted[i];
    const end = sorted[i + 1];
    if (start >= end) continue;

    const isActiveQuote = Boolean(
      clampedQuote && start >= clampedQuote.startIndex && end <= clampedQuote.endIndex
    );
    const vagueFlags = vagueTerms.filter(
      (f) => start >= f.startIndex && end <= f.endIndex
    );

    segments.push({
      start,
      end,
      text: text.slice(start, end),
      isActiveQuote,
      vagueFlags,
    });
  }

  return segments;
}

export function SourceRequestPanel({
  brief,
  activeQuote,
  onClearActiveQuote,
  sticky = true,
}: SourceRequestPanelProps) {
  const firstActiveRef = useRef<HTMLElement | null>(null);

  const segments = useMemo(
    () => buildSegments(brief.originalRequest, brief.vagueTerms, activeQuote),
    [brief.originalRequest, brief.vagueTerms, activeQuote]
  );

  useEffect(() => {
    if (activeQuote && firstActiveRef.current) {
      firstActiveRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeQuote]);

  const firstActiveIndex = segments.findIndex((seg) => seg.isActiveQuote);

  return (
    <aside
      aria-label="Original client request"
      className={`relative paper-sheet-shadow ${sticky ? 'lg:sticky lg:top-20' : ''}`}
    >
      <span aria-hidden="true" className="paper-tape absolute -top-2 right-6 z-10 h-4 w-16 rotate-2" />
      <div className="paper-sheet p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-slate-500" />
          <h2 className="font-[family-name:var(--font-display)] text-2xl text-[#1e1914]">
            Original Request
          </h2>
        </div>
        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-xs font-medium text-slate-700">
          {brief.workType.replace('_', ' / ')}
        </span>
      </div>

      <div className="pt-4">
        {/* Active quote bar */}
        {activeQuote && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
            <span className="truncate">
              Highlighting: <strong className="font-semibold">{activeQuote.label}</strong>
            </span>
            <button
              type="button"
              onClick={onClearActiveQuote}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-blue-200 bg-white px-2 py-0.5 text-xs font-medium text-blue-700 transition hover:bg-blue-100"
            >
              <X className="h-3.5 w-3.5" />
              Clear highlight
            </button>
          </div>
        )}

        {/* Highlighted source text in crisp mono/editorial style */}
        <div className="paper-scrollbar-hidden max-h-[460px] overflow-y-auto whitespace-pre-wrap rounded-md border border-[#d6cbb8] bg-[#f3ece0] p-4 font-mono text-xs leading-relaxed text-[#1e1914]">
          {segments.map((seg, idx) => {
            const hasVague = seg.vagueFlags.length > 0;
            const tooltip = hasVague
              ? seg.vagueFlags.map((f) => `"${f.term}": ${f.prompt}`).join('\n')
              : undefined;

            if (seg.isActiveQuote) {
              return (
                <mark
                  key={`${seg.start}-${seg.end}`}
                  ref={idx === firstActiveIndex ? firstActiveRef : undefined}
                  title={tooltip}
                  className={`rounded-r border-l-4 border-blue-600 bg-blue-100 px-1 py-0.5 text-slate-950 ${
                    hasVague
                      ? 'highlighter-amber'
                      : ''
                  }`}
                >
                  {seg.text}
                </mark>
              );
            }

            if (hasVague) {
              return (
                <span
                  key={`${seg.start}-${seg.end}`}
                  title={tooltip}
                  className="highlighter-amber cursor-help rounded bg-amber-50 px-0.5 transition hover:bg-amber-100"
                >
                  {seg.text}
                </span>
              );
            }

            return <span key={`${seg.start}-${seg.end}`}>{seg.text}</span>;
          })}
        </div>

        <div className="mt-4">
          <TrustInspectorDrawer meta={brief.meta} />
        </div>

        {/* Vague term legend / quick list */}
        {brief.vagueTerms.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 text-xs font-medium text-slate-600">
              Vague terms flagged (hover underlined text above for clarification prompts):
            </p>
            <ul className="flex flex-wrap gap-1.5">
              {brief.vagueTerms.map((flag) => (
                <li
                  key={flag.id}
                  title={flag.prompt}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800"
                >
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  {flag.term}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Bottom 4-pill metrics bar */}
      <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-[#d6cbb8] pt-3 text-xs sm:grid-cols-4">
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5">
          <dt className="flex items-center gap-1 text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            Verified
          </dt>
          <dd className="mt-0.5 font-mono text-sm font-semibold text-emerald-800">
            {brief.meta.verifiedQuoteCount}
          </dd>
        </div>

        <div className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5">
          <dt className="flex items-center gap-1 text-rose-700">
            <XCircle className="h-3.5 w-3.5 shrink-0" />
            Dropped
          </dt>
          <dd className="mt-0.5 font-mono text-sm font-semibold text-rose-800">
            {brief.meta.droppedQuoteCount}
          </dd>
        </div>

        <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5">
          <dt className="flex items-center gap-1 text-amber-800">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            Vague
          </dt>
          <dd className="mt-0.5 font-mono text-sm font-semibold text-amber-900">
            {brief.vagueTerms.length}
          </dd>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
          <dt className="flex items-center gap-1 text-slate-600">
            <Cpu className="h-3.5 w-3.5 shrink-0" />
            Model
          </dt>
          <dd
            className="mt-0.5 truncate font-mono text-xs font-semibold text-slate-800"
            title={brief.meta.modelUsed ?? 'N/A'}
          >
            {brief.meta.modelUsed ?? 'N/A'}
          </dd>
        </div>
      </dl>
      </div>
    </aside>
  );
}
