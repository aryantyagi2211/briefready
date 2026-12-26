'use client';

import { AlertTriangle, CheckCircle2, CircleHelp, ShieldAlert } from 'lucide-react';
import { computeReadiness } from '@/lib/readiness';
import type { BriefResult } from '@/lib/schema';

export function ReadinessBar({ brief }: { brief: BriefResult }) {
  const readiness = computeReadiness(brief);
  const status = {
    ready: {
      label: 'Ready',
      className: 'bg-emerald-100 text-emerald-800',
      Icon: CheckCircle2,
      bar: 'bg-emerald-500',
    },
    needs_answers: {
      label: 'Needs answers',
      className: 'bg-amber-100 text-amber-900',
      Icon: AlertTriangle,
      bar: 'bg-amber-400',
    },
    blocked: {
      label: 'Blocked',
      className: 'bg-rose-100 text-rose-900',
      Icon: ShieldAlert,
      bar: 'bg-rose-400',
    },
  }[readiness.status];
  const StatusIcon = status.Icon;

  return (
    <section
      aria-label="Scope readiness"
      className="relative paper-sheet-shadow-sm"
    >
      <span
        aria-hidden="true"
        className="paper-tape absolute -top-1.5 left-8 z-10 h-3.5 w-14 -rotate-2"
      />
      <div className="paper-sheet flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <div className="flex min-w-56 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
          <strong className="shrink-0 font-mono text-xs tabular-nums text-[#1e1914]">
            {readiness.score}% Ready
          </strong>
          <div
            role="progressbar"
            aria-label={`Readiness ${readiness.score}%`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={readiness.score}
            className="h-2.5 min-w-16 max-w-44 flex-1 overflow-hidden rounded-full bg-[#f3ece0] p-0.5"
          >
            <div
              className={`h-full rounded-full transition-[width] ${status.bar}`}
              style={{ width: `${readiness.score}%` }}
            />
          </div>
          <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold ${status.className}`}>
            <StatusIcon className="h-3.5 w-3.5" />
            {status.label}
          </span>
          <span className="text-xs leading-snug text-[#574e42]">
            {readiness.summary}
          </span>
        </div>

        <dl className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium">
          <div className="inline-flex items-center gap-1 text-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <dt>Confirmed</dt>
            <dd className="font-mono">{readiness.confirmedCount}</dd>
          </div>
          <div className="inline-flex items-center gap-1 text-amber-900">
            <AlertTriangle className="h-3.5 w-3.5" />
            <dt>Unclear</dt>
            <dd className="font-mono">{readiness.unclearCount}</dd>
          </div>
          <div className="inline-flex items-center gap-1 text-rose-900">
            <CircleHelp className="h-3.5 w-3.5" />
            <dt>Missing</dt>
            <dd className="font-mono">{readiness.missingCount}</dd>
          </div>
          <div className="inline-flex items-center gap-1 text-rose-900">
            <ShieldAlert className="h-3.5 w-3.5" />
            <dt>P1 Open</dt>
            <dd className="font-mono">{readiness.p1OpenCount}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
