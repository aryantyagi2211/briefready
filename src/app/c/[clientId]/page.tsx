'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  Loader2,
  Save,
  ShieldCheck,
} from 'lucide-react';
import {
  PublicClientSessionSchema,
  type PublicClientSession,
} from '@/lib/sessionSchema';

interface DraftAnswer {
  value: string;
  isNotSure: boolean;
}

function ClientAnswerPageInner() {
  const params = useParams<{ clientId: string }>();
  const clientId = params?.clientId ?? '';

  const [session, setSession] = useState<PublicClientSession | null>(null);
  const [drafts, setDrafts] = useState<Record<string, DraftAnswer>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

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

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-2xl px-4 py-4">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-white">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <span className="text-sm font-bold tracking-tight text-slate-900">
              BriefReady
            </span>
          </div>
          <h1 className="mt-2.5 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Review &amp; confirm project details
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Working record, not a legal contract.
          </p>

          {session && sortedQuestions.length > 0 && (
            <div className="mt-3.5">
              <div className="mb-1 flex items-center justify-between text-xs font-medium text-slate-600">
                <span>
                  <span className="font-mono font-semibold text-slate-900">
                    {answeredCount}
                  </span>{' '}
                  of{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {sortedQuestions.length}
                  </span>{' '}
                  answered
                </span>
                <span className="font-mono text-slate-500">{progressPct}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 space-y-5 px-4 py-6 pb-28">
        {isLoading && (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
            Loading project brief...
          </div>
        )}

        {!isLoading && error && !session && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {session && (
          <>
            {/* Confirmation banner */}
            {session.clientConfirmedAt && (
              <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 shadow-sm">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <div>
                  <p className="font-semibold text-emerald-800">
                    Project details confirmed — thank you!
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-emerald-700">
                    Confirmed on{' '}
                    {new Date(session.clientConfirmedAt).toLocaleString()}
                  </p>
                </div>
              </div>
            )}

            {/* Inline status / error */}
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {statusMessage && !session.clientConfirmedAt && (
              <div
                role="status"
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-700"
              >
                {statusMessage}
              </div>
            )}

            {/* Read-only Already Confirmed card */}
            <section
              aria-label="Already confirmed items"
              className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-semibold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Already Confirmed
                </h2>
                <span className="rounded-full border border-emerald-200 bg-white px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-700">
                  {session.brief.confirmed.length}
                </span>
              </div>

              {session.brief.confirmed.length === 0 ? (
                <p className="mt-2.5 text-xs text-emerald-800/80">
                  No items confirmed yet.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {session.brief.confirmed.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-lg border border-emerald-200 bg-white px-3.5 py-2.5 text-sm"
                    >
                      <p className="font-medium text-slate-900">{item.label}</p>
                      {item.clientAnswer ? (
                        <p className="mt-0.5 text-xs font-medium text-emerald-700">
                          Your answer: {item.clientAnswer}
                        </p>
                      ) : (
                        item.note && (
                          <p className="mt-0.5 text-xs text-slate-600">
                            {item.note}
                          </p>
                        )
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Open questions */}
            <section
              aria-label="Questions to answer"
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Quick Questions
                </h2>
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
                  {sortedQuestions.length}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Tap an option, type a short reply, or choose{' '}
                <span className="font-medium text-slate-800">&ldquo;Not sure yet&rdquo;</span>.
              </p>

              {sortedQuestions.length === 0 ? (
                <p className="mt-3 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-500">
                  No open questions remaining. You can confirm the project details
                  below.
                </p>
              ) : (
                <div className="mt-4 space-y-4">
                  {sortedQuestions.map((q, idx) => {
                    const draft = drafts[q.id] ?? { value: '', isNotSure: false };
                    return (
                      <div
                        key={q.id}
                        className="rounded-lg border border-slate-200 bg-slate-50/50 p-4"
                      >
                        <div className="mb-2.5 flex items-start justify-between gap-2">
                          <label
                            htmlFor={`q-input-${q.id}`}
                            className="text-sm font-medium leading-snug text-slate-900"
                          >
                            <span className="font-mono text-slate-500">
                              {idx + 1}.
                            </span>{' '}
                            {q.question}
                          </label>
                          {q.priority === 1 && (
                            <span className="shrink-0 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700">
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
                                  className={`min-h-9 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                                    selected
                                      ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                                      : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50'
                                  }`}
                                >
                                  {opt}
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
                            className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft(q.id, {
                                isNotSure: !draft.isNotSure,
                              })
                            }
                            aria-pressed={draft.isNotSure}
                            className={`inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition ${
                              draft.isNotSure
                                ? 'border-amber-300 bg-amber-50 text-amber-800'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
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
            </section>
          </>
        )}
      </main>

      {/* Sticky bottom action bar */}
      {session && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-2xl flex-col gap-2 px-4 py-3 sm:flex-row">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSubmit(false)}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition hover:bg-slate-50 disabled:opacity-50"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Save Answers
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSubmit(true)}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-50"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Confirm project details
            </button>
          </div>
        </div>
      )}

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
        BriefReady creates a working project record, not a legal contract.
      </footer>
    </div>
  );
}

export default function ClientAnswerPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
          Loading project brief...
        </div>
      }
    >
      <ClientAnswerPageInner />
    </Suspense>
  );
}
