'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Clock,
  HelpCircle,
  Loader2,
  Lock,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { computeReadiness } from '@/lib/readiness';
import {
  PublicClientSessionSchema,
  type PublicClientSession,
} from '@/lib/sessionSchema';

interface DraftAnswer {
  value: string;
  isNotSure: boolean;
}

const WORK_TYPE_LABELS: Record<string, string> = {
  website_app: 'Website / App',
  design: 'Design & Branding',
  content: 'Content / Video',
  general: 'General Project',
};

function ClientAnswerPageInner() {
  const params = useParams<{ clientId: string }>();
  const clientId = params?.clientId ?? '';

  const [session, setSession] = useState<PublicClientSession | null>(null);
  const [drafts, setDrafts] = useState<Record<string, DraftAnswer>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [showConfirmed, setShowConfirmed] = useState(false);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;

    async function load() {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/client/${clientId}`);
        if (!res.ok) {
          if (!cancelled) {
            setError(
              res.status === 404
                ? 'This brief link was not found or may have been deleted.'
                : 'Unable to load this brief right now.'
            );
          }
          return;
        }
        const raw: unknown = await res.json();
        const parsed = PublicClientSessionSchema.parse(raw);
        if (!cancelled) {
          setSession(parsed);
          const initialDrafts: Record<string, DraftAnswer> = {};
          for (const q of parsed.brief.questions) {
            const existing = parsed.clientAnswers[q.id];
            initialDrafts[q.id] = {
              value: existing?.value ?? '',
              isNotSure: existing?.isNotSure ?? false,
            };
          }
          setDrafts(initialDrafts);
        }
      } catch {
        if (!cancelled) {
          setError('Could not load this brief. Please check your connection.');
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [clientId]);

  const sortedQuestions = useMemo(() => {
    if (!session) return [];
    return [...session.brief.questions].sort((a, b) => a.priority - b.priority);
  }, [session]);

  const answeredCount = useMemo(() => {
    return sortedQuestions.filter((q) => {
      const draft = drafts[q.id];
      return Boolean(draft && (draft.isNotSure || draft.value.trim().length > 0));
    }).length;
  }, [sortedQuestions, drafts]);

  const progressPct =
    sortedQuestions.length > 0
      ? Math.round((answeredCount / sortedQuestions.length) * 100)
      : 100;

  const readiness = useMemo(
    () => (session ? computeReadiness(session.brief) : null),
    [session]
  );

  const updateDraft = (questionId: string, patch: Partial<DraftAnswer>) => {
    setDrafts((prev) => ({
      ...prev,
      [questionId]: {
        value: prev[questionId]?.value ?? '',
        isNotSure: prev[questionId]?.isNotSure ?? false,
        ...patch,
      },
    }));
    setStatusMessage(null);
  };

  const handleSubmit = async (confirm: boolean) => {
    if (!session) return;
    setIsSubmitting(true);
    setError(null);
    setStatusMessage(null);

    const answers = sortedQuestions.map((q) => ({
      questionId: q.id,
      value: drafts[q.id]?.value ?? '',
      isNotSure: drafts[q.id]?.isNotSure ?? false,
    }));

    try {
      const res = await fetch(`/api/client/${clientId}/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers, confirm }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(body.error || 'Could not save your answers. Please try again.');
        return;
      }

      const raw: unknown = await res.json();
      const updated = PublicClientSessionSchema.parse(raw);
      setSession(updated);
      setStatusMessage(
        confirm
          ? 'Thank you! Your project details have been confirmed.'
          : 'Your answers have been saved.'
      );
    } catch {
      setError('Network error while saving answers. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const actionButtons = (
    <>
      <button
        type="button"
        disabled={isSubmitting}
        onClick={() => void handleSubmit(false)}
        className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md border border-[#8c7f6a] bg-white px-4 py-2.5 text-sm font-medium text-[#1e1914] transition hover:bg-[#f3ece0] disabled:opacity-50"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Saving answers → Updating brief…
          </>
        ) : (
          <>
            <Save className="h-4 w-4" />
            Save Answers
          </>
        )}
      </button>
      <button
        type="button"
        disabled={isSubmitting}
        onClick={() => void handleSubmit(true)}
        className="paper-btn-orange paper-strip inline-flex min-h-11 flex-1 items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Confirming answers → Updating brief…
          </>
        ) : (
          <>
            <CheckCircle2 className="h-4 w-4" />
            Confirm project details
          </>
        )}
      </button>
    </>
  );

  return (
    <div className="client-answer-page paper-canvas flex min-h-screen flex-col text-[#1e1914] print:bg-white">
      <header className="mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6 print:max-w-none print:pt-2">
        <div className="paper-sheet-shadow-sm print:shadow-none">
          <div className="paper-sheet flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#ff6b1a] text-white">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <span className="font-[family-name:var(--font-display)] text-2xl text-[#1e1914]">
                  BriefReady
                </span>
                {session && (
                  <span className="rounded-full bg-[#f3ece0] px-2.5 py-0.5 font-mono text-xs font-medium text-[#574e42]">
                    {WORK_TYPE_LABELS[session.brief.workType] ?? session.brief.workType}
                  </span>
                )}
              </div>
              <h1 className="font-[family-name:var(--font-display)] text-3xl leading-tight text-[#1e1914] sm:text-4xl">
                Review &amp; confirm project details
              </h1>
              <p className="text-xs text-[#574e42]">
                Working record, not a legal contract.
              </p>
            </div>

            {session && sortedQuestions.length > 0 && (
              <div className="w-full sm:max-w-xs">
                <div className="mb-1 flex items-center justify-between text-xs font-medium text-[#574e42]">
                  <span>
                    <span className="font-mono font-semibold text-[#1e1914]">
                      {answeredCount}/{sortedQuestions.length}
                    </span>{' '}
                    questions answered
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#f3ece0] p-0.5">
                  <div
                    className="h-full rounded-full bg-[#7be06b] transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-4 px-4 py-5 pb-28 sm:px-6 lg:pb-10 print:max-w-none print:py-4 print:pb-4">
        {isLoading && (
          <div className="paper-sheet flex items-center gap-2 p-6 text-sm text-[#574e42]">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
            Loading project brief...
          </div>
        )}

        {!isLoading && error && !session && (
          <div role="alert" className="flex items-start gap-2.5 rounded-md bg-rose-100 p-4 text-sm text-rose-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {session && readiness && (
          <div className="client-answer-layout grid grid-cols-1 gap-6 lg:grid-cols-[340px_1fr] lg:items-start">
            {/* Left sticky summary rail */}
            <aside className="space-y-4 lg:sticky lg:top-6 print:static print:space-y-3">
              <section
                aria-label="Project summary"
                className="paper-sheet paper-sheet-shadow-sm space-y-3 p-4 sm:p-5 print:shadow-none"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[#574e42]">
                    {WORK_TYPE_LABELS[session.brief.workType] ?? 'Project Brief'}
                  </span>
                  {session.clientConfirmedAt ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-900">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Confirmed
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-950">
                      <Clock className="h-3.5 w-3.5" />
                      Waiting for answers
                    </span>
                  )}
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs font-semibold text-[#1e1914]">
                    <span>Brief readiness</span>
                    <span className="font-mono">{readiness.score}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#f3ece0] p-0.5">
                    <div
                      className={`h-full rounded-full transition-all ${
                        readiness.status === 'ready'
                          ? 'bg-emerald-500'
                          : readiness.status === 'needs_answers'
                            ? 'bg-amber-400'
                            : 'bg-rose-400'
                      }`}
                      style={{ width: `${readiness.score}%` }}
                    />
                  </div>
                  <dl className="mt-2.5 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded bg-emerald-50 px-2 py-1.5">
                      <dt className="text-emerald-800">Confirmed</dt>
                      <dd className="font-mono font-bold text-emerald-900">
                        {readiness.confirmedCount}
                      </dd>
                    </div>
                    <div className="rounded bg-amber-50 px-2 py-1.5">
                      <dt className="text-amber-900">Unclear</dt>
                      <dd className="font-mono font-bold text-amber-950">
                        {readiness.unclearCount}
                      </dd>
                    </div>
                    <div className="rounded bg-rose-50 px-2 py-1.5">
                      <dt className="text-rose-900">Missing</dt>
                      <dd className="font-mono font-bold text-rose-950">
                        {readiness.missingCount}
                      </dd>
                    </div>
                  </dl>
                </div>

                <p className="flex items-center gap-1.5 border-t border-[#e5dccd] pt-3 text-xs text-[#574e42]">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                  <span>No login needed • Contact details hidden</span>
                </p>
              </section>

              <section
                aria-label="Original request preview"
                className="paper-sheet paper-sheet-shadow-sm space-y-2 p-4 print:shadow-none"
              >
                <h2 className="text-xs font-semibold uppercase tracking-wide text-[#574e42]">
                  Original request preview
                </h2>
                <p className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-md border border-[#e5dccd] bg-[#f3ece0] p-3 font-mono text-xs leading-relaxed text-[#1e1914] print:max-h-none print:overflow-visible">
                  {session.brief.originalRequest}
                </p>
              </section>

              {/* Read-only Already Confirmed snapshot (collapsible on mobile, open on desktop) */}
              <section aria-label="Already confirmed items" className="relative paper-sheet-shadow-sm print:shadow-none">
                <span aria-hidden="true" className="paper-tape absolute -top-1.5 right-6 z-10 h-3 w-10 rotate-2 print:hidden" />
                <button
                  type="button"
                  aria-expanded={showConfirmed}
                  onClick={() => setShowConfirmed((visible) => !visible)}
                  className="paper-strip flex w-full items-center justify-between gap-2 bg-emerald-100 px-4 py-3 text-left text-xs font-semibold text-emerald-900 lg:hidden print:hidden"
                >
                  <span className="inline-flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4" />
                    {session.brief.confirmed.length} already confirmed
                  </span>
                  <ChevronDown className={`h-4 w-4 transition-transform ${showConfirmed ? 'rotate-180' : ''}`} />
                </button>
                <div className="hidden items-center gap-2 rounded-t-md bg-emerald-100 px-4 py-2.5 text-xs font-semibold text-emerald-900 lg:flex print:flex">
                  <CheckCircle2 className="h-4 w-4" />
                  Confirmed requirements ({session.brief.confirmed.length})
                </div>

                <div className={`${showConfirmed ? 'block' : 'hidden'} lg:block print:block`}>
                  {session.brief.confirmed.length === 0 ? (
                    <p className="paper-sheet mt-2 p-4 text-xs text-emerald-900 lg:mt-0">
                      No items confirmed yet.
                    </p>
                  ) : (
                    <ul className="paper-sheet mt-2 space-y-2 p-3.5 lg:mt-0">
                      {session.brief.confirmed.map((item) => (
                        <li
                          key={item.id}
                          className="rounded-md bg-white px-3 py-2 text-xs"
                        >
                          <p className="font-medium text-slate-900">{item.label}</p>
                          {item.clientAnswer ? (
                            <p className="mt-0.5 font-medium text-emerald-700">
                              Your answer: {item.clientAnswer}
                            </p>
                          ) : (
                            item.note && (
                              <p className="mt-0.5 text-slate-600">{item.note}</p>
                            )
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            </aside>

            {/* Right main pane: Questions to confirm */}
            <div className="min-w-0 space-y-4">
              {session.clientConfirmedAt && (
                <div className="paper-strip flex items-start gap-3 bg-emerald-100 p-4 text-sm text-emerald-950 paper-sheet-shadow-sm print:shadow-none">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  <div>
                    <p className="font-semibold text-emerald-800">
                      Project details confirmed — thank you!
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-emerald-900">
                      Confirmed on{' '}
                      {new Date(session.clientConfirmedAt).toLocaleString()}
                    </p>
                  </div>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md bg-rose-100 px-3.5 py-2.5 text-sm text-rose-900"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
              {statusMessage && !session.clientConfirmedAt && (
                <div
                  role="status"
                  className="paper-strip bg-emerald-100 px-3.5 py-2.5 text-sm font-medium text-emerald-900"
                >
                  {statusMessage}
                </div>
              )}

              <section
                aria-label="Questions to answer"
                className="paper-sheet paper-sheet-shadow p-4 sm:p-6 print:shadow-none"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-[family-name:var(--font-display)] text-2xl text-[#1e1914] sm:text-3xl">
                    Questions to confirm
                  </h2>
                  <span className="rounded-full bg-[#f3ece0] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#574e42]">
                    {sortedQuestions.length}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#574e42]">
                  Tap an option, type a short reply, or choose{' '}
                  <span className="font-medium text-[#1e1914]">&ldquo;Not sure yet&rdquo;</span>.
                </p>

                {sortedQuestions.length === 0 ? (
                  <p className="mt-4 rounded-md bg-[#f3ece0] px-4 py-3 text-sm text-[#574e42]">
                    No open questions remaining. You can confirm the project details below.
                  </p>
                ) : (
                  <div className="mt-5 space-y-4">
                    {sortedQuestions.map((q, idx) => {
                      const draft = drafts[q.id] ?? { value: '', isNotSure: false };
                      return (
                        <div
                          key={q.id}
                          className="rounded-md bg-[#f3ece0] p-4 sm:p-5"
                        >
                          <div className="mb-3 flex items-start justify-between gap-2">
                            <label
                              htmlFor={`q-input-${q.id}`}
                              className="text-sm font-medium leading-snug text-[#1e1914] sm:text-[15px]"
                            >
                              <span className="font-mono text-slate-500">
                                {idx + 1}.
                              </span>{' '}
                              {q.question}
                            </label>
                            {q.priority === 1 && (
                              <span className="shrink-0 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                                Key
                              </span>
                            )}
                          </div>

                          {q.options && q.options.length > 0 && (
                            <div className="mb-3 flex flex-wrap gap-2">
                              {q.options.map((opt) => {
                                const selected =
                                  !draft.isNotSure && draft.value === opt;
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() =>
                                      updateDraft(q.id, {
                                        value: opt,
                                        isNotSure: false,
                                      })
                                    }
                                    className={`min-h-[44px] rounded-full border px-4 py-2 text-xs font-medium transition ${
                                      selected
                                        ? 'border-[#ff6b1a] bg-[#ff6b1a] text-[#1a120b] shadow-xs'
                                        : 'border-[#d6cbb8] bg-white text-[#1e1914] hover:bg-[#fbf8f1]'
                                    }`}
                                  >
                                    <span className="inline-flex items-center gap-1.5">
                                      {selected && <CheckCircle2 className="h-4 w-4" />}
                                      {opt}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          <div className="flex flex-col gap-2 sm:flex-row">
                            <input
                              id={`q-input-${q.id}`}
                              type="text"
                              value={draft.value}
                              onChange={(e) =>
                                updateDraft(q.id, {
                                  value: e.target.value,
                                  isNotSure: false,
                                })
                              }
                              placeholder={
                                draft.isNotSure
                                  ? 'Optional note about what needs checking...'
                                  : 'Type your answer...'
                              }
                              className="min-h-11 flex-1 rounded-md border border-[#d6cbb8] bg-white px-3.5 py-2 text-sm text-[#1e1914] placeholder:text-[#756b5e] focus:border-[#8c7f6a] focus:outline-none focus:ring-2 focus:ring-[#ff6b1a]/20"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft(q.id, {
                                  isNotSure: !draft.isNotSure,
                                })
                              }
                              aria-pressed={draft.isNotSure}
                              className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-medium transition ${
                                draft.isNotSure
                                  ? 'border-amber-300 bg-amber-100 text-amber-950'
                                  : 'border-[#d6cbb8] bg-white text-[#1e1914] hover:bg-[#fbf8f1]'
                              }`}
                            >
                              <HelpCircle className="h-3.5 w-3.5" />
                              Not sure yet
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Desktop inline action bar (mobile uses fixed bar below) */}
                <div className="mt-6 hidden space-y-2 border-t border-[#e5dccd] pt-5 lg:block print:hidden">
                  <div className="flex gap-3">{actionButtons}</div>
                  <p className="text-center text-xs text-[#574e42]">
                    Save drafts anytime — click Confirm project details when you&apos;re done.
                  </p>
                </div>
              </section>
            </div>
          </div>
        )}
      </main>

      {/* Sticky bottom action bar for mobile/tablet */}
      {session && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[#d6cbb8] bg-[#fbf8f1]/95 px-4 py-2 backdrop-blur shadow-[0_-6px_16px_rgba(30,25,20,0.09)] lg:hidden print:hidden">
          <div className="mx-auto flex max-w-lg flex-col gap-2 sm:flex-row">
            {actionButtons}
          </div>
          <p className="mt-1 text-center text-[11px] text-[#574e42]">
            Save drafts anytime — click Confirm project details when you&apos;re done.
          </p>
        </div>
      )}

      <footer className="py-4 text-center text-xs text-[#574e42] print:hidden">
        BriefReady creates a working project record, not a legal contract.
      </footer>
    </div>
  );
}

export default function ClientAnswerPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#fbf8f1] text-sm text-[#574e42]">
          Loading project brief...
        </div>
      }
    >
      <ClientAnswerPageInner />
    </Suspense>
  );
}
