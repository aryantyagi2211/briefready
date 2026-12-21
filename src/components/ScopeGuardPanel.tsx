'use client';

import { useState } from 'react';
import { AlertCircle, Check, Clipboard, Loader2, MessageSquareText, ShieldCheck } from 'lucide-react';
import { ScopeGuardResultSchema, type ScopeGuardResult } from '@/lib/scopeGuard';
import type { BriefResult } from '@/lib/schema';

const SAMPLE_MESSAGE =
  'Can we also add live delivery rider tracking and online payment checkout? WhatsApp orders should stay as they are.';

const VERDICT_STYLE = {
  in_scope: {
    label: 'IN SCOPE',
    className: 'bg-emerald-100 text-emerald-900',
    Icon: Check,
  },
  out_of_scope: {
    label: 'OUT OF SCOPE',
    className: 'bg-rose-100 text-rose-900',
    Icon: AlertCircle,
  },
  unclear: {
    label: 'UNCLEAR',
    className: 'bg-amber-100 text-amber-950',
    Icon: AlertCircle,
  },
} as const;

interface ScopeGuardPanelProps {
  brief: BriefResult;
}

export function ScopeGuardPanel({ brief }: ScopeGuardPanelProps) {
  const [message, setMessage] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScopeGuardResult | null>(null);
  const [copiedReply, setCopiedReply] = useState<'warm' | 'swap' | 'firm' | null>(null);

  const handleCheck = async () => {
    setIsChecking(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch('/api/scope-guard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brief, clientMessage: message }),
      });
      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        const detail =
          typeof body === 'object' && body !== null && 'error' in body &&
          typeof body.error === 'string'
            ? body.error
            : 'Could not check this request against scope. Please try again.';
        setError(detail);
        return;
      }
      setResult(ScopeGuardResultSchema.parse(await response.json()));
    } catch (guardError) {
      if (guardError instanceof TypeError) {
        setError('Network error while checking scope. Please try again.');
      } else {
        setError('The scope-check response was invalid. Please try again.');
      }
    } finally {
      setIsChecking(false);
    }
  };

  const copyReply = async (kind: 'warm' | 'swap' | 'firm', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedReply(kind);
      window.setTimeout(
        () => setCopiedReply((current) => (current === kind ? null : current)),
        2000
      );
    } catch {
      setError('Could not access the clipboard. Please copy the reply manually.');
    }
  };

  return (
    <section className="relative paper-sheet-shadow">
      <span aria-hidden="true" className="paper-tape absolute -top-2 left-10 z-10 h-4 w-20 -rotate-2" />
      <div className="paper-sheet space-y-5 p-5 sm:p-8">
        <header className="space-y-2">
          <h2 className="font-[family-name:var(--font-display)] text-3xl text-[#1e1914] sm:text-4xl">
            Scope Guard
          </h2>
          <p className="text-sm leading-relaxed text-[#574e42]">
            Paste a mid-project “small change” ask to compare it with the agreed
            brief and draft a ready-to-send reply.
          </p>
        </header>
        <label htmlFor="scope-guard-message" className="text-xs font-semibold text-[#1e1914]">
          New client message
        </label>
        <textarea
          id="scope-guard-message"
          rows={4}
          maxLength={8000}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="e.g. Can we also add live delivery rider tracking?"
          className="w-full resize-y rounded-md border border-[#d6cbb8] bg-[#f3ece0] p-4 text-sm leading-relaxed text-[#1e1914] placeholder:text-[#756b5e] focus:border-[#8c7f6a] focus:outline-none focus:ring-2 focus:ring-[#ff6b1a]/20"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-xs text-[#574e42]">
            {message.length.toLocaleString()} / 8,000
          </span>
          <button
            type="button"
            onClick={() => {
              setMessage(SAMPLE_MESSAGE);
              setError(null);
            }}
            className="inline-flex items-center gap-2 rounded-md border border-[#d6cbb8] bg-white px-3 py-2 text-xs font-medium text-[#1e1914] transition hover:bg-[#f3ece0]"
          >
            <MessageSquareText className="h-4 w-4" />
            Use sample scope-change message
          </button>
        </div>
        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-md bg-rose-100 p-3 text-sm text-rose-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </p>
        )}
        <button
          type="button"
          disabled={isChecking || message.trim().length < 2}
          onClick={handleCheck}
          className="paper-btn-orange paper-strip inline-flex min-h-11 items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isChecking ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
          Check Against Scope →
        </button>

        {result && (
          <section aria-label="Scope guard results" className="space-y-5">
            {(() => {
              const style = VERDICT_STYLE[result.overallVerdict];
              const VerdictIcon = style.Icon;
              return (
                <div className={`paper-strip flex items-center gap-2 px-4 py-3 text-sm font-bold ${style.className}`}>
                  <VerdictIcon className="h-5 w-5" />
                  {style.label}
                </div>
              );
            })()}

            <div className="space-y-3">
              <h3 className="font-[family-name:var(--font-display)] text-2xl text-[#1e1914]">
                Individual asks
              </h3>
              {result.asks.length === 0 ? (
                <p className="rounded-md bg-[#f3ece0] p-3 text-sm text-[#574e42]">
                  No separate asks were identified in this message.
                </p>
              ) : (
                result.asks.map((ask) => {
                  const style = VERDICT_STYLE[ask.verdict];
                  const VerdictIcon = style.Icon;
                  return (
                    <article key={ask.id} className="space-y-2 rounded-md bg-[#f3ece0] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-sm font-semibold text-[#1e1914]">{ask.ask}</h4>
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold ${style.className}`}>
                          <VerdictIcon className="h-3.5 w-3.5" />
                          {style.label}
                        </span>
                      </div>
                      {ask.askQuote && (
                        <blockquote className="rounded-md bg-[#fbf8f1] p-3 font-mono text-xs leading-relaxed text-[#1e1914]">
                          “{ask.askQuote.text}”
                          <span className={`ml-2 inline-flex items-center gap-1 rounded px-2 py-0.5 font-sans font-semibold ${ask.askQuote.verified ? 'bg-emerald-100 text-emerald-900' : 'bg-rose-100 text-rose-900'}`}>
                            {ask.askQuote.verified ? <Check className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
                            {ask.askQuote.verified ? 'Verified' : 'Unverified'}
                          </span>
                        </blockquote>
                      )}
                      {!ask.askQuote && (
                        <p className="inline-flex items-center gap-1 rounded bg-rose-100 px-2 py-1 text-xs font-semibold text-rose-900">
                          <AlertCircle className="h-3.5 w-3.5" />
                          No client quote verified · Unverified
                        </p>
                      )}
                      {ask.citedLine && (
                        <p className="text-xs leading-relaxed text-[#574e42]">
                          Brief citation ({ask.citedSource ?? 'source unavailable'}):{' '}
                          <span className="font-medium text-[#1e1914]">“{ask.citedLine}”</span>
                          <span className={`ml-2 inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold ${ask.citationVerified ? 'bg-emerald-100 text-emerald-900' : 'bg-rose-100 text-rose-900'}`}>
                            {ask.citationVerified ? <Check className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
                            {ask.citationVerified ? 'Verified' : 'Unverified'}
                          </span>
                        </p>
                      )}
                      {!ask.citedLine && (
                        <p className="inline-flex items-center gap-1 rounded bg-rose-100 px-2 py-1 text-xs font-semibold text-rose-900">
                          <AlertCircle className="h-3.5 w-3.5" />
                          No brief citation provided · Unverified
                        </p>
                      )}
                      <p className="text-xs leading-relaxed text-[#574e42]">{ask.reason}</p>
                    </article>
                  );
                })
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {([
                ['warm', 'Warm', 'bg-emerald-100 text-emerald-950'],
                ['swap', 'Swap', 'bg-amber-100 text-amber-950'],
                ['firm', 'Firm', 'bg-rose-100 text-rose-950'],
              ] as const).map(([key, title, colors]) => (
                <article key={key} className={`flex min-h-44 flex-col justify-between rounded-md p-4 ${colors}`}>
                  <div>
                    <h3 className="font-[family-name:var(--font-display)] text-2xl">{title}</h3>
                    <p className="mt-2 text-xs leading-relaxed">{result.replies[key]}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyReply(key, result.replies[key])}
                    className="mt-4 inline-flex items-center gap-2 self-start text-xs font-semibold underline underline-offset-2"
                  >
                    {copiedReply === key ? <Check className="h-4 w-4" /> : <Clipboard className="h-4 w-4" />}
                    {copiedReply === key ? 'Copied!' : 'Copy reply'}
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </section>
  );
}
