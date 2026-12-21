'use client';

import { useState } from 'react';
import { ChevronDown, EyeOff, ShieldCheck } from 'lucide-react';
import type { BriefMeta } from '@/lib/schema';

export function TrustInspectorDrawer({ meta }: { meta: BriefMeta }) {
  const [isOpen, setIsOpen] = useState(false);
  const counts = meta.piiCounts;
  const totalMasked = counts
    ? counts.emails + counts.phones + counts.upiIds
    : null;

  return (
    <section className="overflow-hidden rounded-md border border-[#d6cbb8] bg-white/80">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs font-semibold text-[#1e1914] transition hover:bg-[#f3ece0]"
      >
        <span className="inline-flex items-center gap-2">
          <EyeOff className="h-4 w-4 text-emerald-700" />
          See What the AI Saw
          {totalMasked !== null && (
            <span className="font-mono font-medium text-[#574e42]">
              {totalMasked} masked
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>
      {isOpen && (
        <div className="space-y-3 border-t border-[#d6cbb8] bg-[#f3ece0] px-3 py-3">
          <p className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
            <ShieldCheck className="h-4 w-4" />
            Redacted before AI analysis
          </p>
          {counts ? (
            <ul className="flex flex-wrap gap-2 text-xs text-[#574e42]">
              <li className="rounded bg-white/70 px-2 py-1 font-mono">
                [PHONE] {counts.phones}
              </li>
              <li className="rounded bg-white/70 px-2 py-1 font-mono">
                [UPI] {counts.upiIds}
              </li>
              <li className="rounded bg-white/70 px-2 py-1 font-mono">
                [EMAIL] {counts.emails}
              </li>
            </ul>
          ) : (
            <p className="text-xs text-[#574e42]">
              Redaction counts are not available in this older imported brief.
            </p>
          )}
          {meta.maskedPreview ? (
            <div>
              <h3 className="mb-1 text-xs font-semibold text-[#1e1914]">
                Masked request preview
              </h3>
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md bg-[#fbf8f1] p-3 font-mono text-xs leading-relaxed text-[#1e1914]">
                {meta.maskedPreview}
              </pre>
            </div>
          ) : (
            <p className="rounded-md bg-white/70 p-3 text-xs leading-relaxed text-[#574e42]">
              A masked preview was not saved with this brief. Older imports
              remain supported; no preview can be shown for this record.
            </p>
          )}
          <div className="space-y-2 border-t border-[#d6cbb8] pt-2">
            <p className="text-xs font-medium text-[#1e1914]">
              Quote audit: <span className="font-mono">{meta.verifiedQuoteCount}</span> verified
              {' · '}
              <span className="font-mono">{meta.droppedQuotes?.length ?? meta.droppedQuoteCount}</span> dropped
            </p>
            {meta.droppedQuotes && meta.droppedQuotes.length > 0 ? (
              <ul className="space-y-1">
                {meta.droppedQuotes.map((quote, index) => (
                  <li
                    key={`${index}-${quote}`}
                    className="rounded bg-rose-50 px-2 py-1 font-mono text-xs text-rose-900"
                  >
                    <span aria-hidden="true">× </span>
                    <span className="sr-only">Dropped quote: </span>
                    “{quote}”
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-[#574e42]">
                {meta.droppedQuotes
                  ? 'No quote text was dropped.'
                  : 'Dropped quote details are unavailable in this older brief.'}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
