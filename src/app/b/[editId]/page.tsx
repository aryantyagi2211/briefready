'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  Loader2,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { BriefBuckets } from '@/components/BriefBuckets';
import { DeliverablesAndExclusions } from '@/components/DeliverablesAndExclusions';
import { QuestionsAndExportBar } from '@/components/QuestionsAndExportBar';
import { SourceRequestPanel } from '@/components/SourceRequestPanel';
import type { ActiveQuote } from '@/hooks/useBriefWorkspace';
import { buildMarkdownBrief } from '@/lib/formatter';
import type { BriefItem, ClientQuestion, ItemStatus } from '@/lib/schema';
import { StoredSessionSchema, type StoredSession } from '@/lib/sessionSchema';

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function SavedBriefPageInner() {
  const params = useParams<{ editId: string }>();
  const router = useRouter();
  const editId = params?.editId ?? '';

  const [session, setSession] = useState<StoredSession | null>(null);
  const [activeQuote, setActiveQuote] = useState<ActiveQuote | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<'client' | 'edit' | null>(null);

  useEffect(() => {
    if (!editId) return;
    let cancelled = false;

    async function load() {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/sessions/${editId}`);
        if (!res.ok) {
          if (!cancelled) {
            setError(
              res.status === 404
                ? 'Saved brief not found or may have been deleted.'
                : 'Unable to load saved brief.'
            );
          }
          return;
        }
        const raw: unknown = await res.json();
        const parsed = StoredSessionSchema.parse(raw);
        if (!cancelled) {
          setSession(parsed);
        }
      } catch {
        if (!cancelled) {
          setError('Could not load saved brief. Please check your connection.');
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
  }, [editId]);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const clientPath = session ? `/c/${session.clientId}` : '';
  const editPath = session ? `/b/${session.editId}` : '';

  const copyLink = async (kind: 'client' | 'edit', path: string) => {
    try {
      await navigator.clipboard.writeText(`${origin}${path}`);
      setCopiedLink(kind);
      setTimeout(() => {
        setCopiedLink((curr) => (curr === kind ? null : curr));
      }, 2000);
    } catch {
      setCopiedLink(null);
    }
  };

  const updateBrief = useCallback(
    (updater: (prev: StoredSession['brief']) => StoredSession['brief']) => {
      setSession((prev) =>
        prev ? { ...prev, brief: updater(prev.brief) } : prev
      );
      setSaveMessage(null);
    },
    []
  );

  const handleSave = async () => {
    if (!session) return;
    setIsSaving(true);
    setError(null);
    setSaveMessage(null);
    try {
      const res = await fetch(`/api/sessions/${editId}/update`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brief: session.brief }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(body.error || 'Could not save changes.');
        return;
      }
      const raw: unknown = await res.json();
      setSession(StoredSessionSchema.parse(raw));
      setSaveMessage('Changes saved!');
    } catch {
      setError('Network error while saving changes.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setIsDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${editId}/delete`, {
        method: 'POST',
      });
      if (!res.ok) {
        setError('Could not delete saved data.');
        setConfirmDelete(false);
        return;
      }
      router.push('/');
    } catch {
      setError('Network error while deleting saved data.');
      setConfirmDelete(false);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDownloadMarkdown = () => {
    if (!session) return;
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      buildMarkdownBrief(session.brief),
      `briefready-${session.brief.workType}-${stamp}.md`,
      'text/markdown;charset=utf-8'
    );
  };

  const handleExportJson = () => {
    if (!session) return;
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      JSON.stringify(session.brief, null, 2),
      `briefready-${session.brief.workType}-${stamp}.json`,
      'application/json'
    );
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs transition hover:bg-blue-700"
              aria-label="Back to BriefReady"
            >
              <ShieldCheck className="h-4 w-4" />
            </Link>
            <div>
              <Link
                href="/"
                className="text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                ← BriefReady
              </Link>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                Agreed Brief
              </h1>
            </div>
          </div>

          {session && (
            <div className="flex flex-wrap items-center gap-2">
              {session.clientConfirmedAt ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Confirmed by client •{' '}
                  {new Date(session.clientConfirmedAt).toLocaleDateString()}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                  <Clock className="h-3.5 w-3.5" />
                  Waiting for client
                </span>
              )}
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-6 sm:px-6">
        {isLoading && (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
            Loading saved brief...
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
            {/* Prominent blue-50 Share & Edit Links card */}
            <section
              aria-label="Share and edit links"
              className="rounded-xl border border-blue-200 bg-blue-50 p-5 shadow-sm"
            >
              <h2 className="mb-3 text-sm font-semibold text-blue-950">
                Share &amp; Edit Links
              </h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700">
                    Shareable Client Answer Link (read-only + answer)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={`${origin}${clientPath}`}
                      className="min-w-0 flex-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() => copyLink('client', clientPath)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                    >
                      {copiedLink === 'client' ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                    <Link
                      href={clientPath}
                      aria-label="Open client answer link"
                      className="inline-flex shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-white p-1.5 text-blue-700 transition hover:bg-blue-100"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700">
                    Private Saved Edit Link (keep this safe)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={`${origin}${editPath}`}
                      className="min-w-0 flex-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() => copyLink('edit', editPath)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                    >
                      {copiedLink === 'edit' ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
              <p className="mt-3 font-mono text-xs text-slate-600">
                Last updated: {new Date(session.updatedAt).toLocaleString()} ·
                Expires: {new Date(session.expiresAt).toLocaleDateString()}
              </p>
            </section>

            {/* Full editable brief workspace (40/60 split on desktop) */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[2fr_3fr] lg:items-start">
              <div>
                <SourceRequestPanel
                  brief={session.brief}
                  activeQuote={activeQuote}
                  onClearActiveQuote={() => setActiveQuote(null)}
                />
              </div>

              <div className="space-y-5">
                <BriefBuckets
                  brief={session.brief}
                  onUpdateItem={(
                    status: ItemStatus,
                    id: string,
                    patch: Partial<Pick<BriefItem, 'label' | 'note'>>
                  ) => {
                    const now = new Date().toISOString();
                    updateBrief((prev) => ({
                      ...prev,
                      [status]: prev[status].map((item) =>
                        item.id === id
                          ? {
                              ...item,
                              ...patch,
                              source: 'freelancer_edit',
                              updatedAt: now,
                            }
                          : item
                      ),
                    }));
                  }}
                  onMoveItem={(fromStatus, toStatus, id) => {
                    if (fromStatus === toStatus) return;
                    const now = new Date().toISOString();
                    updateBrief((prev) => {
                      const target = prev[fromStatus].find((i) => i.id === id);
                      if (!target) return prev;
                      return {
                        ...prev,
                        [fromStatus]: prev[fromStatus].filter((i) => i.id !== id),
                        [toStatus]: [
                          ...prev[toStatus],
                          {
                            ...target,
                            status: toStatus,
                            source: 'freelancer_edit',
                            updatedAt: now,
                          },
                        ],
                      };
                    });
                  }}
                  onAddItem={(status, label, note = 'To be confirmed') => {
                    const trimmed = label.trim();
                    if (!trimmed) return;
                    const now = new Date().toISOString();
                    updateBrief((prev) => ({
                      ...prev,
                      [status]: [
                        ...prev[status],
                        {
                          id: makeId(`item-${status}`),
                          category: 'other',
                          label: trimmed,
                          status,
                          note:
                            note.trim() ||
                            (status === 'missing' ? 'To be confirmed' : ''),
                          quote: null,
                          source: 'freelancer_edit',
                          updatedAt: now,
                        },
                      ],
                    }));
                  }}
                  onDeleteItem={(status, id) =>
                    updateBrief((prev) => ({
                      ...prev,
                      [status]: prev[status].filter((i) => i.id !== id),
                    }))
                  }
                  onSelectQuote={setActiveQuote}
                />

                <DeliverablesAndExclusions
                  brief={session.brief}
                  onToggleDeliverable={(id) =>
                    updateBrief((prev) => ({
                      ...prev,
                      deliverables: prev.deliverables.map((d) =>
                        d.id === id ? { ...d, checked: !d.checked } : d
                      ),
                    }))
                  }
                  onUpdateDeliverable={(id, text) =>
                    updateBrief((prev) => ({
                      ...prev,
                      deliverables: prev.deliverables.map((d) =>
                        d.id === id ? { ...d, text, source: 'freelancer_edit' } : d
                      ),
                    }))
                  }
                  onAddDeliverable={(text) => {
                    const trimmed = text.trim();
                    if (!trimmed) return;
                    updateBrief((prev) => ({
                      ...prev,
                      deliverables: [
                        ...prev.deliverables,
                        {
                          id: makeId('del'),
                          text: trimmed,
                          checked: false,
                          source: 'freelancer_edit',
                        },
                      ],
                    }));
                  }}
                  onDeleteDeliverable={(id) =>
                    updateBrief((prev) => ({
                      ...prev,
                      deliverables: prev.deliverables.filter((d) => d.id !== id),
                    }))
                  }
                  onUpdateExclusion={(id, text) =>
                    updateBrief((prev) => ({
                      ...prev,
                      notIncluded: prev.notIncluded.map((ex) =>
                        ex.id === id ? { ...ex, text } : ex
                      ),
                    }))
                  }
                  onAddExclusion={(text) => {
                    const trimmed = text.trim();
                    if (!trimmed) return;
                    updateBrief((prev) => ({
                      ...prev,
                      notIncluded: [
                        ...prev.notIncluded,
                        {
                          id: makeId('excl'),
                          text: trimmed,
                          includedInDefault: false,
                        },
                      ],
                    }));
                  }}
                  onDeleteExclusion={(id) =>
                    updateBrief((prev) => ({
                      ...prev,
                      notIncluded: prev.notIncluded.filter((ex) => ex.id !== id),
                    }))
                  }
                />

                <QuestionsAndExportBar
                  brief={session.brief}
                  onUpdateQuestion={(
                    id: string,
                    patch: Partial<Pick<ClientQuestion, 'question' | 'priority'>>
                  ) =>
                    updateBrief((prev) => ({
                      ...prev,
                      questions: prev.questions.map((q) =>
                        q.id === id ? { ...q, ...patch } : q
                      ),
                    }))
                  }
                  onAddQuestion={(priority, question) => {
                    const trimmed = question.trim();
                    if (!trimmed) return;
                    updateBrief((prev) => ({
                      ...prev,
                      questions: [
                        ...prev.questions,
                        { id: makeId('q'), priority, question: trimmed },
                      ],
                    }));
                  }}
                  onDeleteQuestion={(id) =>
                    updateBrief((prev) => ({
                      ...prev,
                      questions: prev.questions.filter((q) => q.id !== id),
                    }))
                  }
                  onDownloadMarkdown={handleDownloadMarkdown}
                  onExportJson={handleExportJson}
                  onNewRequest={() => router.push('/')}
                />
              </div>
            </div>

            {/* Bottom utility bar */}
            <section
              aria-label="Brief actions"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleSave}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-50"
                >
                  {isSaving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Save Changes
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  <Download className="h-4 w-4" />
                  Download .md
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  <FileJson className="h-4 w-4" />
                  Export .json
                </button>
                {saveMessage && (
                  <span
                    role="status"
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {saveMessage}
                  </span>
                )}
                {error && (
                  <span className="text-xs font-medium text-rose-700">
                    {error}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {confirmDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
                >
                  {isDeleting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  {confirmDelete
                    ? 'Confirm Delete Forever'
                    : 'Delete Saved Data'}
                </button>
              </div>
            </section>
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
        BriefReady creates a working project record, not a legal contract. Every
        unknown is marked &lsquo;To be confirmed&rsquo;.
      </footer>
    </div>
  );
}

export default function SavedBriefPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
          Loading saved brief...
        </div>
      }
    >
      <SavedBriefPageInner />
    </Suspense>
  );
}
