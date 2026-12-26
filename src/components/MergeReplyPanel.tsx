'use client';

import { useState } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, ClipboardCheck, Loader2, MessageSquareText } from 'lucide-react';
import { MergeResultSchema, type MergeResult } from '@/lib/mergeReply';
import type { BriefResult } from '@/lib/schema';

const SAMPLE_REPLY =
  'Haan, launch 15 Jan tak kar dena. Photos aur menu prices main kal bhej dunga. Revisions baad mein dekh lenge.';

interface MergeReplyPanelProps {
  brief: BriefResult;
  onBriefChange: (brief: BriefResult) => void;
  onJumpToReview: () => void;
  savedBrief?: boolean;
}

export function MergeReplyPanel({
  brief,
  onBriefChange,
  onJumpToReview,
  savedBrief = false,
}: MergeReplyPanelProps) {
  const [replyText, setReplyText] = useState('');
  const [isMerging, setIsMerging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MergeResult | null>(null);

  const handleMerge = async () => {
    setIsMerging(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch('/api/merge-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brief, replyText }),
      });
      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        const message =
          typeof body === 'object' && body !== null && 'error' in body &&
          typeof body.error === 'string'
            ? body.error
            : 'Could not merge the client reply. Please try again.';
        setError(message);
        return;
      }
      const parsed = MergeResultSchema.parse(await response.json());
      onBriefChange(parsed.brief);
      setResult(parsed);
    } catch (mergeError) {
      if (mergeError instanceof TypeError) {
        setError('Network error while merging the client reply. Please try again.');
      } else {
        setError('The merge response was invalid. Your brief was not updated.');
      }
    } finally {
      setIsMerging(false);
    }
  };

  return (
    <section className="relative paper-sheet-shadow">
      <span aria-hidden="true" className="paper-tape absolute -top-2 left-10 z-10 h-4 w-20 -rotate-2" />
      <div className="paper-sheet space-y-5 p-5 sm:p-8">
        <header className="space-y-2">
          <h2 className="font-[family-name:var(--font-display)] text-3xl text-[#1e1914] sm:text-4xl">
            Paste Client Reply
          </h2>
          <p className="text-sm leading-relaxed text-[#574e42]">
            Paste what your client replied on WhatsApp or email. Answers are
            matched to the open items and checked against exact reply quotes.
          </p>
          {savedBrief && (
            <p className="inline-flex items-center gap-2 rounded-md bg-amber-100 px-3 py-2 text-xs font-medium text-amber-950">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Merging updates this page only. Click “Save Changes” to persist it.
            </p>
          )}
        </header>

        <div className="space-y-3">
          <label htmlFor="client-reply" className="text-xs font-semibold text-[#1e1914]">
            Client message (English or Hinglish)
          </label>
          <textarea
            id="client-reply"
            rows={6}
            maxLength={8000}
            value={replyText}
            onChange={(event) => setReplyText(event.target.value)}
            placeholder="Paste the client's WhatsApp or email reply..."
            className="w-full resize-y rounded-md border border-[#d6cbb8] bg-[#f3ece0] p-4 text-sm leading-relaxed text-[#1e1914] placeholder:text-[#756b5e] focus:border-[#8c7f6a] focus:outline-none focus:ring-2 focus:ring-[#ff6b1a]/20"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-xs text-[#574e42]">
              {replyText.length.toLocaleString()} / 8,000
            </span>
            <button
              type="button"
              onClick={() => {
                setReplyText(SAMPLE_REPLY);
                setError(null);
              }}
              className="inline-flex items-center gap-2 rounded-md border border-[#d6cbb8] bg-white px-3 py-2 text-xs font-medium text-[#1e1914] transition hover:bg-[#f3ece0]"
            >
              <MessageSquareText className="h-4 w-4" />
              Use sample Hinglish reply
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-md bg-rose-100 p-3 text-sm text-rose-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </p>
        )}

        <button
          type="button"
          disabled={isMerging || replyText.trim().length < 2}
          onClick={handleMerge}
          className="paper-btn-orange paper-strip inline-flex min-h-11 items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isMerging ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
          {isMerging
            ? 'Masking PII → Matching answers → Verifying reply quotes…'
            : 'Merge Client Reply →'}
        </button>

        {result && (
          <section aria-label="Merge Summary" className="space-y-4 rounded-lg bg-[#f3ece0] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-[family-name:var(--font-display)] text-2xl text-[#1e1914]">
                Merge Summary
              </h3>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
                <CheckCircle2 className="h-4 w-4" />
                Reply processed
              </span>
            </div>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ['Updated', result.mergeSummary.updatedCount],
                ['Newly confirmed', result.mergeSummary.confirmedCount],
                ['Still open', result.mergeSummary.stillOpenCount],
                ['Quotes verified / dropped', `${result.mergeSummary.verifiedQuotes} / ${result.mergeSummary.droppedQuotes}`],
              ].map(([label, value]) => (
                <div key={label} className="rounded-md bg-[#fbf8f1] p-3">
                  <dt className="text-xs text-[#574e42]">{label}</dt>
                  <dd className="mt-1 font-mono text-sm font-semibold text-[#1e1914]">{value}</dd>
                </div>
              ))}
            </dl>
            {result.mergeSummary.replyVagueTerms.length > 0 ? (
              <div className="rounded-md bg-amber-100 p-3 text-xs text-amber-950">
                <p className="font-semibold">Vague terms to clarify</p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {result.mergeSummary.replyVagueTerms.map((term) => (
                    <li key={`${term.id}-${term.startIndex}`}>
                      <strong>{term.term}</strong> — {term.prompt}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-xs text-[#574e42]">No vague terms were flagged in this reply.</p>
            )}
            {result.newVagueTermsNote && (
              <p className="text-xs leading-relaxed text-amber-950">{result.newVagueTermsNote}</p>
            )}
            <button
              type="button"
              onClick={onJumpToReview}
              className="inline-flex items-center gap-2 rounded-md border border-[#8c7f6a] bg-[#fbf8f1] px-3 py-2 text-xs font-semibold text-[#1e1914] hover:bg-white"
            >
              <ClipboardCheck className="h-4 w-4" />
              Back to Brief Review
            </button>
          </section>
        )}
      </div>
    </section>
  );
}
