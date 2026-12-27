'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Link2,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { BriefBuckets } from '@/components/BriefBuckets';
import { DeliverablesAndExclusions } from '@/components/DeliverablesAndExclusions';
import { MergeReplyPanel } from '@/components/MergeReplyPanel';
import { MyBriefsDrawer } from '@/components/MyBriefsDrawer';
import { QuestionsAndExportBar } from '@/components/QuestionsAndExportBar';
import { ReadinessBar } from '@/components/ReadinessBar';
import { ScopeGuardPanel } from '@/components/ScopeGuardPanel';
import { SourceRequestPanel } from '@/components/SourceRequestPanel';
import { WorkspaceTabs, type WorkspaceTab } from '@/components/WorkspaceTabs';
import type { ActiveQuote } from '@/hooks/useBriefWorkspace';
import { buildMarkdownBrief } from '@/lib/formatter';
import { ChangeOrderSchema, formatCurrency, type ChangeOrder } from '@/lib/changeOrder';
import { computeReadiness } from '@/lib/readiness';
import { removeRecentBrief, saveRecentBrief } from '@/lib/localHistory';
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
  const [copiedLink, setCopiedLink] = useState<'client' | 'edit' | string | null>(null);
  const [changeOrders, setChangeOrders] = useState<ChangeOrder[]>([]);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('review');
  const [hasUnsavedEdits, setHasUnsavedEdits] = useState(false);
  const hasUnsavedEditsRef = useRef(false);
  const editRevisionRef = useRef(0);
  const sessionRef = useRef<StoredSession | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshToast, setRefreshToast] = useState<string | null>(null);
  const [workspaceSignedIn, setWorkspaceSignedIn] = useState(false);
  const [isLinkedToWorkspace, setIsLinkedToWorkspace] = useState(false);
  const [isLinkingWorkspace, setIsLinkingWorkspace] = useState(false);
  const leftStackRef = useRef<HTMLDivElement>(null);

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
          hasUnsavedEditsRef.current = false;
          setHasUnsavedEdits(false);
        }
        const coRes = await fetch(`/api/sessions/${editId}/change-orders`, {
          cache: 'no-store',
        });
        if (coRes.ok && !cancelled) {
          const coBody = (await coRes.json()) as { changeOrders?: unknown[] };
          const parsedOrders = (coBody.changeOrders ?? [])
            .map((item) => ChangeOrderSchema.safeParse(item))
            .filter((r) => r.success)
            .map((r) => r.data);
          setChangeOrders(parsedOrders);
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

  const handleWorkspaceStatus = useCallback(
    (signedIn: boolean, linkedEditIds: string[]) => {
      setWorkspaceSignedIn(signedIn);
      setIsLinkedToWorkspace(linkedEditIds.includes(editId));
    },
    [editId]
  );

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const refreshStatus = useCallback(
    async (manual = false) => {
      if (hasUnsavedEditsRef.current) return;
      const startRev = editRevisionRef.current;
      if (manual) {
        setIsRefreshing(true);
        setError(null);
      }
      try {
        const response = await fetch(`/api/sessions/${editId}`, {
          cache: 'no-store',
        });
        if (!response.ok) {
          throw new Error(
            response.status === 404
              ? 'Saved brief not found or may have been deleted.'
              : 'Unable to refresh saved brief status.'
          );
        }
        const latest = StoredSessionSchema.parse(await response.json());
        if (hasUnsavedEditsRef.current || editRevisionRef.current !== startRev) return;
        const prev = sessionRef.current;
        const sessionChanged =
          !prev ||
          latest.updatedAt !== prev.updatedAt ||
          latest.clientConfirmedAt !== prev.clientConfirmedAt;
        if (sessionChanged) {
          const readiness = computeReadiness(latest.brief);
          saveRecentBrief({
            editId: latest.editId,
            clientId: latest.clientId,
            title:
              latest.brief.originalRequest.trim().split(/\r?\n/, 1)[0]?.slice(0, 100) ||
              'Untitled brief',
            workType: latest.brief.workType,
            readinessScore: readiness.score,
            readinessStatus: readiness.status,
            confirmedCount: readiness.confirmedCount,
            unclearCount: readiness.unclearCount,
            missingCount: readiness.missingCount,
            clientConfirmedAt: latest.clientConfirmedAt,
            updatedAt: latest.updatedAt,
          });
        }
        if (
          prev &&
          (latest.updatedAt !== prev.updatedAt ||
            latest.clientConfirmedAt !== prev.clientConfirmedAt)
        ) {
          const clientConfirmed =
            latest.clientConfirmedAt !== null &&
            latest.clientConfirmedAt !== prev.clientConfirmedAt;
          setRefreshToast(
            clientConfirmed
              ? 'Client confirmed project details!'
              : 'Client submitted answers — brief updated!'
          );
          window.setTimeout(() => setRefreshToast(null), 4500);
        }
        sessionRef.current = latest;
        setSession(latest);
        const coRes = await fetch(`/api/sessions/${editId}/change-orders`, {
          cache: 'no-store',
        });
        if (coRes.ok && editRevisionRef.current === startRev) {
          const coBody = (await coRes.json()) as { changeOrders?: unknown[] };
          const parsedOrders = (coBody.changeOrders ?? [])
            .map((item) => ChangeOrderSchema.safeParse(item))
            .filter((r) => r.success)
            .map((r) => r.data);
          setChangeOrders(parsedOrders);
        }
      } catch (reason) {
        setError(
          reason instanceof Error
            ? reason.message
            : 'Unable to refresh saved brief status.'
        );
      } finally {
        if (manual) setIsRefreshing(false);
      }
    },
    [editId]
  );

  const hasSession = session !== null;
  const isClientConfirmed = Boolean(session?.clientConfirmedAt);

  useEffect(() => {
    if (!hasSession || hasUnsavedEdits) return;
    const poll = () => {
      void refreshStatus();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void refreshStatus();
      }
    };
    const interval = window.setInterval(
      poll,
      isClientConfirmed ? 15_000 : 8_000
    );
    window.addEventListener('focus', poll);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', poll);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [hasSession, hasUnsavedEdits, isClientConfirmed, refreshStatus]);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const clientPath = session ? `/c/${session.clientId}` : '';
  const editPath = session ? `/b/${session.editId}` : '';

  const copyLink = async (kind: string, path: string) => {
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
      editRevisionRef.current += 1;
      hasUnsavedEditsRef.current = true;
      setHasUnsavedEdits(true);
      setSession((prev) =>
        prev ? { ...prev, brief: updater(prev.brief) } : prev
      );
      setSaveMessage(null);
    },
    []
  );

  const updateQuestion = (
    id: string,
    patch: Partial<Pick<ClientQuestion, 'question' | 'priority'>>
  ) =>
    updateBrief((prev) => ({
      ...prev,
      questions: prev.questions.map((question) =>
        question.id === id ? { ...question, ...patch } : question
      ),
    }));

  const addQuestion = (priority: 1 | 2 | 3, question: string) => {
    const trimmed = question.trim();
    if (!trimmed) return;
    updateBrief((prev) => ({
      ...prev,
      questions: [
        ...prev.questions,
        { id: makeId('q'), priority, question: trimmed },
      ],
    }));
  };

  const deleteQuestion = (id: string) =>
    updateBrief((prev) => ({
      ...prev,
      questions: prev.questions.filter((question) => question.id !== id),
    }));

  const saveToMyBriefs = async () => {
    setIsLinkingWorkspace(true);
    setError(null);
    try {
      const response = await fetch('/api/workspace/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ editId }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(body.error || 'Unable to save this brief to My Briefs.');
        return;
      }
      setIsLinkedToWorkspace(true);
      setSaveMessage('Saved to My Briefs');
    } catch {
      setError('Network error while linking this brief to My Briefs.');
    } finally {
      setIsLinkingWorkspace(false);
    }
  };

  const handleSave = async () => {
    if (!session) return;
    const startRev = editRevisionRef.current;
    const briefToSave = session.brief;
    setIsSaving(true);
    setError(null);
    setSaveMessage(null);
    try {
      const res = await fetch(`/api/sessions/${editId}/update`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brief: briefToSave }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(body.error || 'Could not save changes.');
        return;
      }
      const raw: unknown = await res.json();
      const savedSession = StoredSessionSchema.parse(raw);
      if (editRevisionRef.current === startRev) {
        setSession(savedSession);
        hasUnsavedEditsRef.current = false;
        setHasUnsavedEdits(false);
        setSaveMessage('Changes saved!');
      } else {
        setSession((current) =>
          current
            ? {
                ...current,
                updatedAt: savedSession.updatedAt,
                clientConfirmedAt: savedSession.clientConfirmedAt,
                clientAnswers: savedSession.clientAnswers,
                expiresAt: savedSession.expiresAt,
              }
            : savedSession
        );
        hasUnsavedEditsRef.current = true;
        setHasUnsavedEdits(true);
        setSaveMessage(
          'Saved earlier edits — you have newer unsaved changes.'
        );
      }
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
      removeRecentBrief(editId);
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
    <div className="agreed-brief-page paper-canvas flex min-h-screen flex-col text-[#1e1914]">
      <header className="sticky top-0 z-20 mx-auto w-full max-w-7xl px-4 py-3.5 sm:px-6 print:hidden">
        <div className="paper-sheet-shadow-sm">
        <div className="paper-sheet flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#ff6b1a] text-white transition hover:bg-[#f05e0e]"
              aria-label="Back to BriefReady"
            >
              <ShieldCheck className="h-4 w-4" />
            </Link>
            <div>
              <Link
                href="/"
                className="text-xs font-medium text-[#574e42] hover:text-[#1e1914]"
              >
                ← BriefReady
              </Link>
              <h1 className="font-[family-name:var(--font-display)] text-2xl text-[#1e1914]">
                Agreed Brief
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <MyBriefsDrawer
              onWorkspaceStatus={handleWorkspaceStatus}
            />
            <Link
              href="/guide"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[#d6cbb8] bg-white px-3 py-2 text-xs font-medium text-[#1e1914] transition hover:bg-[#f3ece0] sm:min-h-10"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#ff6b1a]" />
              Guide
            </Link>
            {session && (
              <div className="flex flex-wrap items-center gap-2">
              {session.clientConfirmedAt ? (
                <span className="paper-strip inline-flex items-center gap-1.5 bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Confirmed by client •{' '}
                  {new Date(session.clientConfirmedAt).toLocaleDateString()}
                </span>
              ) : (
                <span className="paper-strip inline-flex items-center gap-1.5 bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-950">
                  <Clock className="h-3.5 w-3.5" />
                  Waiting for client
                </span>
              )}
                <button
                  type="button"
                  disabled={isRefreshing || hasUnsavedEdits}
                  onClick={() => void refreshStatus(true)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[#d6cbb8] bg-white px-3 py-2 text-xs font-medium text-[#1e1914] transition hover:bg-[#f3ece0] disabled:opacity-50"
                  title={
                    hasUnsavedEdits
                      ? 'Save local edits before refreshing from the server.'
                      : 'Check for client answers'
                  }
                >
                  {isRefreshing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  Refresh Status
                </button>
                {workspaceSignedIn && !isLinkedToWorkspace && (
                  <button
                    type="button"
                    disabled={isLinkingWorkspace}
                    onClick={() => void saveToMyBriefs()}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100 disabled:opacity-50"
                  >
                    {isLinkingWorkspace ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Link2 className="h-3.5 w-3.5" />
                    )}
                    Save to My Briefs
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        </div>
      </header>

      <main className="agreed-brief-main mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 print:hidden">
        {isLoading && (
          <div className="paper-sheet flex items-center gap-2 p-6 text-sm text-[#574e42]">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
            Loading saved brief...
          </div>
        )}

        {!isLoading && error && !session && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-md bg-rose-100 p-4 text-sm text-rose-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {session && (
          <div className="agreed-brief-layout grid items-start gap-6 lg:grid-cols-12">
            <div
              ref={leftStackRef}
              className="paper-sticky-stack space-y-5 lg:sticky lg:top-6 lg:col-span-5 lg:self-start print:static"
            >
              <SourceRequestPanel
                brief={session.brief}
                activeQuote={activeQuote}
                onClearActiveQuote={() => setActiveQuote(null)}
                sticky={false}
              />
              <DeliverablesAndExclusions
                brief={session.brief}
                showDeliverables
                showExclusions={false}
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
                      { id: makeId('del'), text: trimmed, checked: false, source: 'freelancer_edit' },
                    ],
                  }));
                }}
                onDeleteDeliverable={(id) =>
                  updateBrief((prev) => ({
                    ...prev,
                    deliverables: prev.deliverables.filter((d) => d.id !== id),
                  }))
                }
                onUpdateExclusion={() => undefined}
                onAddExclusion={() => undefined}
                onDeleteExclusion={() => undefined}
              />
              <QuestionsAndExportBar
                brief={session.brief}
                onUpdateQuestion={updateQuestion}
                onAddQuestion={addQuestion}
                onDeleteQuestion={deleteQuestion}
                onDownloadMarkdown={handleDownloadMarkdown}
                onExportJson={handleExportJson}
                onNewRequest={() => router.push('/')}
                showQuestions={false}
                compactActions
              />
            </div>

            <div className="agreed-brief-content min-w-0 space-y-5 lg:col-span-7">
              {refreshToast && (
                <div
                  role="status"
                  className="paper-strip flex items-center gap-2 bg-emerald-100 px-4 py-2.5 text-sm font-semibold text-emerald-900"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {refreshToast}
                </div>
              )}

            <ReadinessBar brief={session.brief} />
            <WorkspaceTabs value={activeTab} onChange={setActiveTab} showSavedTab />

            {/* Full editable brief workspace */}
            {activeTab === 'review' && (
              <div
                role="tabpanel"
                id="workspace-panel-review"
                aria-labelledby="workspace-tab-review"
                className="space-y-5 pt-3"
              >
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
                  showDeliverables={false}
                  showExclusions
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

              </div>
            )}
            {activeTab === 'questions' && (
              <div
                role="tabpanel"
                id="workspace-panel-questions"
                aria-labelledby="workspace-tab-questions"
                className="pt-3"
              >
                <QuestionsAndExportBar
                  brief={session.brief}
                  onUpdateQuestion={updateQuestion}
                  onAddQuestion={addQuestion}
                  onDeleteQuestion={deleteQuestion}
                  onDownloadMarkdown={handleDownloadMarkdown}
                  onExportJson={handleExportJson}
                  onNewRequest={() => router.push('/')}
                  showExport={false}
                />
              </div>
            )}
            {activeTab === 'reply' && (
              <div
                role="tabpanel"
                id="workspace-panel-reply"
                aria-labelledby="workspace-tab-reply"
                className="pt-3"
              >
                <MergeReplyPanel
                  brief={session.brief}
                  onBriefChange={(brief) => updateBrief(() => brief)}
                  onJumpToReview={() => setActiveTab('review')}
                  savedBrief
                />
              </div>
            )}
            {activeTab === 'scope' && (
              <div
                role="tabpanel"
                id="workspace-panel-scope"
                aria-labelledby="workspace-tab-scope"
                className="space-y-5 pt-3"
              >
                <ScopeGuardPanel
                  brief={session.brief}
                  editId={session.editId}
                  onChangeOrderCreated={(order) =>
                    setChangeOrders((prev) => [
                      order,
                      ...prev.filter((item) => item.id !== order.id),
                    ])
                  }
                />
              </div>
            )}
            {activeTab === 'saved' && (() => {
              const approvedOrders = changeOrders.filter((o) => o.status === 'approved');
              const pendingOrders = changeOrders.filter((o) => o.status === 'pending');
              const approvedTotalsByCurrency = new Map<'INR' | 'USD', number>();
              for (const o of approvedOrders) {
                approvedTotalsByCurrency.set(
                  o.currency,
                  (approvedTotalsByCurrency.get(o.currency) ?? 0) + o.total
                );
              }
              const approvedTotalText =
                approvedTotalsByCurrency.size === 0
                  ? '—'
                  : Array.from(approvedTotalsByCurrency.entries())
                      .map(([curr, amt]) => formatCurrency(amt, curr))
                      .join(' + ');
              const approvedShiftDays = approvedOrders.reduce(
                (sum, o) => sum + o.deliveryShiftDays,
                0
              );

              return (
                <div
                  role="tabpanel"
                  id="workspace-panel-saved"
                  aria-labelledby="workspace-tab-saved"
                  className="space-y-5 pt-3"
                >
                  {/* Save & PDF Actions */}
                  <section
                    aria-label="Saved brief actions"
                    className="paper-sheet paper-sheet-shadow-sm space-y-3 p-5"
                  >
                    <h2 className="font-[family-name:var(--font-display)] text-2xl text-[#1e1914]">
                      Saved Brief Controls
                    </h2>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={handleSave}
                        className="paper-btn-orange paper-strip inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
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
                        onClick={() => window.print()}
                        className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-md border border-[#8c7f6a] bg-white px-3.5 py-2 text-sm font-semibold text-[#1e1914] transition hover:bg-[#f3ece0]"
                      >
                        <Download className="h-4 w-4" />
                        Save as PDF
                      </button>
                    </div>
                    {saveMessage && (
                      <span
                        role="status"
                        className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700"
                      >
                        <Check className="h-3.5 w-3.5" />
                        {saveMessage}
                      </span>
                    )}
                    {error && session && (
                      <p role="alert" className="text-xs font-medium text-rose-700">
                        {error}
                      </p>
                    )}
                  </section>

                  {/* Shareable Client Link & Private Edit Link */}
                  <section
                    aria-label="Share and edit links"
                    className="relative paper-sheet-shadow-sm"
                  >
                    <span aria-hidden="true" className="paper-tape absolute -top-2 left-8 z-10 h-4 w-20 -rotate-2" />
                    <div className="paper-sheet space-y-3 bg-[#f3ece0] p-5">
                      <h2 className="font-[family-name:var(--font-display)] text-2xl text-[#1e1914]">
                        Share &amp; Edit Links
                      </h2>
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-slate-800">
                            Shareable Client Link{' '}
                            <span className="font-normal text-slate-600">
                              (Safe to send — no login, contact details hidden)
                            </span>
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              readOnly
                              value={`${origin}${clientPath}`}
                              className="min-w-0 flex-1 rounded-lg border border-blue-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-800"
                            />
                            <button
                              type="button"
                              onClick={() => copyLink('client', clientPath)}
                              className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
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
                              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-white p-2 text-blue-700 transition hover:bg-blue-100"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Link>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-slate-800">
                            Private Edit Link{' '}
                            <span className="font-normal text-slate-600">
                              (Keep this private — full editing &amp; Delete Data)
                            </span>
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              readOnly
                              value={`${origin}${editPath}`}
                              className="min-w-0 flex-1 rounded-lg border border-blue-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-800"
                            />
                            <button
                              type="button"
                              onClick={() => copyLink('edit', editPath)}
                              className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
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
                      <p className="font-mono text-xs text-[#574e42]">
                        Last updated: {new Date(session.updatedAt).toLocaleString()} ·
                        Expires: {new Date(session.expiresAt).toLocaleDateString()}
                      </p>
                    </div>
                  </section>

                  {/* Change-Order Approval Requests + Impact Strip */}
                  <section
                    aria-label="Change Orders"
                    className="paper-sheet paper-sheet-shadow-sm space-y-3 p-5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-[family-name:var(--font-display)] text-2xl text-[#1e1914]">
                        Change-Order Approval Requests
                      </h2>
                      <span className="rounded-full bg-[#f3ece0] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#574e42]">
                        {changeOrders.length}
                      </span>
                    </div>
                    <dl className="grid grid-cols-2 gap-2 rounded-md border border-[#d6cbb8] bg-[#fbf8f1] p-3 text-xs sm:grid-cols-4">
                      <div>
                        <dt className="text-[#574e42]">Approved</dt>
                        <dd className="mt-0.5 font-mono font-bold text-emerald-800">
                          {approvedOrders.length}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#574e42]">Pending</dt>
                        <dd className="mt-0.5 font-mono font-bold text-amber-900">
                          {pendingOrders.length}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#574e42]">Approved Total</dt>
                        <dd className="mt-0.5 font-mono font-bold text-[#1e1914]">
                          {approvedTotalText}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#574e42]">Approved Shift</dt>
                        <dd className="mt-0.5 font-mono font-bold text-[#1e1914]">
                          {approvedShiftDays > 0 ? `+${approvedShiftDays} days` : '0 days'}
                        </dd>
                      </div>
                    </dl>
                    {changeOrders.length === 0 ? (
                      <p className="rounded-md border border-dashed border-[#d6cbb8] bg-[#fbf8f1] p-3.5 text-xs text-[#574e42]">
                        No change orders yet. Check a client follow-up in the{' '}
                        <button
                          type="button"
                          onClick={() => setActiveTab('scope')}
                          className="font-semibold text-[#ff6b1a] underline-offset-2 hover:underline"
                        >
                          Scope Guard
                        </button>{' '}
                        tab to create one.
                      </p>
                    ) : (
                      <ul className="space-y-2.5">
                        {changeOrders.map((order) => (
                          <li
                            key={order.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-[#f3ece0] p-3.5 text-xs"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-[#1e1914]">
                                  {order.title}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 font-semibold ${
                                    order.status === 'approved'
                                      ? 'bg-emerald-100 text-emerald-900'
                                      : order.status === 'declined'
                                        ? 'bg-rose-100 text-rose-900'
                                        : 'bg-amber-100 text-amber-950'
                                  }`}
                                >
                                  {order.status === 'approved'
                                    ? 'Approved Change Order'
                                    : order.status === 'declined'
                                      ? 'Declined'
                                      : 'Pending Client Approval'}
                                </span>
                              </div>
                              <p className="font-mono text-[#574e42]">
                                {formatCurrency(order.total, order.currency)}
                                {order.deliveryShiftDays > 0
                                  ? ` · +${order.deliveryShiftDays}d shift`
                                  : ' · No shift'}
                              </p>
                              {order.clientNote && (
                                <p className="text-[#1e1914]">
                                  Client note: “{order.clientNote}”
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  void copyLink(`co-${order.id}`, `/co/${order.approvalToken}`)
                                }
                                className="inline-flex min-h-11 items-center gap-1 rounded-md border border-[#d6cbb8] bg-white px-2.5 py-1.5 font-semibold text-[#1e1914] hover:bg-[#fbf8f1]"
                              >
                                {copiedLink === `co-${order.id}` ? (
                                  <>
                                    <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" /> Copy link
                                  </>
                                )}
                              </button>
                              <Link
                                href={`/co/${order.approvalToken}`}
                                aria-label="Open change order approval link"
                                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-[#d6cbb8] bg-white p-2 text-[#1e1914] hover:bg-[#fbf8f1]"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </Link>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  {/* Delete Saved Data */}
                  <section
                    aria-label="Delete saved data"
                    className="paper-sheet paper-sheet-shadow-sm space-y-3 border border-rose-200 p-5"
                  >
                    <h2 className="text-sm font-semibold text-rose-900">
                      Danger Zone
                    </h2>
                    <p className="text-xs text-[#574e42]">
                      Deleting removes this saved brief, its client reply link, and all linked change orders right away.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      {confirmDelete && (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="min-h-11 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={handleDelete}
                        className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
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
                </div>
              );
            })()}
            </div>
          </div>
        )}
      </main>

      {session && (
        <article className="print-document mx-auto hidden w-full max-w-4xl bg-white p-10 text-black print:block">
          <header className="border-b border-gray-300 pb-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-3xl font-bold">Agreed Brief</h1>
                <p className="mt-2 text-sm">Work type: {session.brief.workType.replace('_', ' / ')}</p>
              </div>
              <span className="text-sm font-semibold">
                {session.clientConfirmedAt
                  ? `Confirmed by client • ${new Date(session.clientConfirmedAt).toLocaleDateString()}`
                  : 'Waiting for client'}
              </span>
            </div>
            <p className="mt-2 text-sm">
              {computeReadiness(session.brief).score}% ready · {computeReadiness(session.brief).summary}
            </p>
          </header>
          <section className="mt-6">
            <h2 className="text-xl font-semibold">Confirmed requirements</h2>
            <ul className="mt-2 space-y-3">
              {session.brief.confirmed.map((item) => (
                <li key={item.id} className="border-b border-gray-200 pb-2 text-sm">
                  <p>{item.label}</p>
                  {item.quote && (
                    <p className="mt-1 text-xs italic">
                      {item.quote.verified ? 'Verified quote: ' : 'Unverified quote: '}
                      “{item.quote.text}”
                    </p>
                  )}
                  {item.clientAnswer && (
                    <p className="mt-1 text-xs">Client answer: {item.clientAnswer}</p>
                  )}
                </li>
              ))}
              {session.brief.confirmed.length === 0 && <li className="text-sm">None confirmed.</li>}
            </ul>
          </section>
          <section className="mt-6">
            <h2 className="text-xl font-semibold">Unclear</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {session.brief.unclear.map((item) => <li key={item.id}>{item.label} — {item.note}</li>)}
              {session.brief.unclear.length === 0 && <li>None</li>}
            </ul>
          </section>
          <section className="mt-6">
            <h2 className="text-xl font-semibold">Missing / To be confirmed</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {session.brief.missing.map((item) => <li key={item.id}>{item.label} — {item.note}</li>)}
              {session.brief.missing.length === 0 && <li>None</li>}
            </ul>
          </section>
          <div className="mt-6 grid grid-cols-2 gap-6">
            <section>
              <h2 className="text-xl font-semibold">Deliverables</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {session.brief.deliverables.map((item) => <li key={item.id}>{item.text}</li>)}
                {session.brief.deliverables.length === 0 && <li>None listed</li>}
              </ul>
            </section>
            <section>
              <h2 className="text-xl font-semibold">Not included</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {session.brief.notIncluded.map((item) => <li key={item.id}>{item.text}</li>)}
                {session.brief.notIncluded.length === 0 && <li>None listed</li>}
              </ul>
            </section>
          </div>
          <section className="mt-6">
            <h2 className="text-xl font-semibold">Client questions</h2>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
              {[...session.brief.questions]
                .sort((a, b) => a.priority - b.priority)
                .map((q) => (
                  <li key={q.id}>
                    [P{q.priority}] {q.question}
                  </li>
                ))}
              {session.brief.questions.length === 0 && <li>No open questions</li>}
            </ol>
          </section>
          {changeOrders.length > 0 && (
            <section className="mt-6">
              <h2 className="text-xl font-semibold">Change-Order Approval Requests</h2>
              <ul className="mt-2 space-y-2 text-sm">
                {changeOrders.map((order) => (
                  <li key={order.id} className="border-b border-gray-200 pb-2">
                    <p className="font-semibold">
                      {order.title} —{' '}
                      {order.status === 'approved'
                        ? 'Approved Change Order'
                        : order.status === 'declined'
                          ? 'Declined'
                          : 'Pending Client Approval'}
                    </p>
                    <p className="text-xs">
                      {formatCurrency(order.total, order.currency)}
                      {order.deliveryShiftDays > 0
                        ? ` · +${order.deliveryShiftDays} day${order.deliveryShiftDays === 1 ? '' : 's'} shift`
                        : ' · No delivery shift'}
                    </p>
                    {order.clientNote && (
                      <p className="text-xs italic">Client note: “{order.clientNote}”</p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <footer className="mt-8 border-t border-gray-300 pt-3 text-xs">
            BriefReady creates a working project record, not a legal contract. Every unknown is marked “To be confirmed”.
          </footer>
        </article>
      )}

      <footer className="py-4 text-center text-xs text-[#574e42] print:hidden">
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
