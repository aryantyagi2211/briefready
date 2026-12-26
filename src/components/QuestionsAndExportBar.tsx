'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  Info,
  Link2,
  Loader2,
  MessageCircle,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { SessionLinks } from '@/hooks/useBriefWorkspace';
import { buildMarkdownBrief, buildWhatsAppQuestions } from '@/lib/formatter';
import type { BriefResult, ClientQuestion } from '@/lib/schema';

interface QuestionsAndExportBarProps {
  brief: BriefResult;
  onUpdateQuestion: (
    id: string,
    patch: Partial<Pick<ClientQuestion, 'question' | 'priority'>>
  ) => void;
  onAddQuestion: (priority: 1 | 2 | 3, question: string) => void;
  onDeleteQuestion: (id: string) => void;
  onDownloadMarkdown: () => void;
  onExportJson: () => void;
  onNewRequest: () => void;
  onCreateClientLink?: () => void;
  isCreatingLink?: boolean;
  sessionLinks?: SessionLinks | null;
  linkError?: string | null;
  showQuestions?: boolean;
  showExport?: boolean;
  showSecondaryActions?: boolean;
  compactActions?: boolean;
}

const PRIORITY_BADGES: Record<
  1 | 2 | 3,
  { label: string; className: string; Icon: typeof AlertCircle }
> = {
  1: {
    label: 'P1 Blocker',
    className: 'border-rose-200 bg-rose-50 text-rose-700',
    Icon: AlertCircle,
  },
  2: {
    label: 'P2 Important',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
    Icon: AlertTriangle,
  },
  3: {
    label: 'P3 Nice to know',
    className: 'border-slate-200 bg-slate-100 text-slate-700',
    Icon: Info,
  },
};

async function copyTextToClipboard(text: string): Promise<void> {
  try {
    if (!navigator.clipboard?.writeText) {
      throw new Error('Clipboard API unavailable');
    }
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    let copied = false;
    try {
      textarea.select();
      copied = document.execCommand('copy');
    } finally {
      textarea.remove();
    }
    if (!copied) throw new Error('Clipboard copy was blocked');
  }
}

export function QuestionsAndExportBar({
  brief,
  onUpdateQuestion,
  onAddQuestion,
  onDeleteQuestion,
  onDownloadMarkdown,
  onExportJson,
  onNewRequest,
  onCreateClientLink,
  isCreatingLink = false,
  sessionLinks = null,
  linkError = null,
  showQuestions = true,
  showExport = true,
  showSecondaryActions = true,
  compactActions = false,
}: QuestionsAndExportBarProps) {
  const [newQuestion, setNewQuestion] = useState('');
  const [newPriority, setNewPriority] = useState<1 | 2 | 3>(2);
  const [copiedTarget, setCopiedTarget] = useState<
    'whatsapp' | 'markdown' | 'clientLink' | 'editLink' | null
  >(null);
  const [downloadedLabel, setDownloadedLabel] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);

  const handleDownloadClick = (kind: 'md' | 'json') => {
    if (kind === 'md') {
      onDownloadMarkdown();
      setDownloadedLabel('Downloaded brief.md');
    } else {
      onExportJson();
      setDownloadedLabel('Downloaded brief.json');
    }
    window.setTimeout(() => setDownloadedLabel(null), 3000);
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const sortedQuestions = useMemo(
    () => [...brief.questions].sort((a, b) => a.priority - b.priority),
    [brief.questions]
  );

  const handleAddQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestion.trim()) return;
    onAddQuestion(newPriority, newQuestion);
    setNewQuestion('');
  };

  const handleCopyText = async (
    target: 'clientLink' | 'editLink',
    text: string
  ) => {
    setCopyError(null);
    try {
      await copyTextToClipboard(text);
      setCopiedTarget(target);
      setTimeout(() => {
        setCopiedTarget((current) => (current === target ? null : current));
      }, 2000);
    } catch {
      setCopiedTarget(null);
      setCopyError('Unable to copy. Please select and copy the text manually.');
    }
  };

  const handleCopy = async (target: 'whatsapp' | 'markdown') => {
    setCopyError(null);
    const text =
      target === 'whatsapp'
        ? buildWhatsAppQuestions(brief)
        : buildMarkdownBrief(brief);

    try {
      await copyTextToClipboard(text);
      setCopiedTarget(target);
      setTimeout(() => {
        setCopiedTarget((current) => (current === target ? null : current));
      }, 2000);
    } catch {
      setCopiedTarget(null);
      setCopyError('Unable to copy. Please select and copy the text manually.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Prioritised Client Questions */}
      {showQuestions && (
        <section
          aria-label="Prioritised Client Questions"
          className="paper-sheet p-5"
        >
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <MessageCircle className="h-4 w-4 text-blue-600" />
            Prioritised Client Questions
          </h2>
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
            {sortedQuestions.length}
          </span>
        </div>

        {sortedQuestions.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-500">
            No open questions.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {sortedQuestions.map((q) => {
              const badge = PRIORITY_BADGES[q.priority];
              const PriorityIcon = badge.Icon;
              return (
                <li
                  key={q.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/40 p-3 transition hover:border-slate-300"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.className}`}
                      >
                        <PriorityIcon className="h-3 w-3 shrink-0" />
                        {badge.label}
                      </span>
                      <label htmlFor={`prio-${q.id}`} className="sr-only">
                        Question priority
                      </label>
                      <select
                        id={`prio-${q.id}`}
                        value={q.priority}
                        onChange={(e) =>
                          onUpdateQuestion(q.id, {
                            priority: Number(e.target.value) as 1 | 2 | 3,
                          })
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                      >
                        <option value={1}>P1 Blocker</option>
                        <option value={2}>P2 Important</option>
                        <option value={3}>P3 Nice to know</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteQuestion(q.id)}
                      aria-label={`Delete question "${q.question}"`}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <input
                    type="text"
                    value={q.question}
                    onChange={(e) =>
                      onUpdateQuestion(q.id, { question: e.target.value })
                    }
                    aria-label="Client question text"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </li>
              );
            })}
          </ul>
        )}

        <form
          onSubmit={handleAddQuestion}
          className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row"
        >
          <select
            value={newPriority}
            onChange={(e) => setNewPriority(Number(e.target.value) as 1 | 2 | 3)}
            aria-label="New question priority"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none sm:w-36"
          >
            <option value={1}>P1 Blocker</option>
            <option value={2}>P2 Important</option>
            <option value={3}>P3 Nice to know</option>
          </select>
          <input
            type="text"
            value={newQuestion}
            onChange={(e) => setNewQuestion(e.target.value)}
            placeholder="Add question for client..."
            className="flex-1 rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
          <button
            type="submit"
            disabled={!newQuestion.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add question
          </button>
        </form>
        </section>
      )}

      {/* Export & Copy Action Bar */}
      {showExport && (
        <section
          aria-label="Export and copy actions"
          className="paper-sheet p-5"
        >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-[family-name:var(--font-display)] text-2xl text-[#1e1914]">
            Share &amp; Export
          </h2>
          {(copiedTarget || downloadedLabel) && (
            <span
              role="status"
              className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700"
            >
              <Check className="h-3.5 w-3.5" />
              {downloadedLabel ?? 'Copied to clipboard!'}
            </span>
          )}
        </div>
        {copyError && (
          <p role="alert" className="mb-3 text-xs text-rose-800">
            {copyError}
          </p>
        )}

        {/* Prominent WhatsApp & Markdown copy buttons */}
        <div
          className={
            compactActions
              ? 'grid grid-cols-1 gap-2.5'
              : 'grid grid-cols-1 gap-2.5 sm:grid-cols-2'
          }
        >
          <button
            type="button"
            onClick={() => handleCopy('whatsapp')}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
          >
            {copiedTarget === 'whatsapp' ? (
              <>
                <Check className="h-4 w-4" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copy Client Questions (WhatsApp)
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleCopy('markdown')}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:border-slate-300 hover:bg-slate-100"
          >
            {copiedTarget === 'markdown' ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copy Full Brief (Markdown)
              </>
            )}
          </button>
        </div>

        {showSecondaryActions && (
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleDownloadClick('md')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Download .md
            </button>

            <button
              type="button"
              onClick={() => handleDownloadClick('json')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <FileJson className="h-3.5 w-3.5" />
              Export .json
            </button>

            <button
              type="button"
              onClick={onNewRequest}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New Request
            </button>

            {onCreateClientLink && (
              <button
                type="button"
                disabled={isCreatingLink}
                onClick={onCreateClientLink}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:opacity-50"
              >
                {isCreatingLink ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                Create Client Link
              </button>
            )}
          </div>
        )}

        {linkError && (
          <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {linkError}
          </p>
        )}

        {sessionLinks && (
          <div className="mt-4 space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-4">
            <p className="text-xs font-semibold text-blue-900">
              Links created · expires{' '}
              {new Date(sessionLinks.expiresAt).toLocaleDateString()}
            </p>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">
                Shareable Client Answer Link
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={`${origin}${sessionLinks.clientPath}`}
                  className="min-w-0 flex-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800"
                />
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(
                      'clientLink',
                      `${origin}${sessionLinks.clientPath}`
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {copiedTarget === 'clientLink' ? (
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
                  href={sessionLinks.clientPath}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                >
                  Open <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">
                Private Saved Edit Link
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={`${origin}${sessionLinks.editPath}`}
                  className="min-w-0 flex-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800"
                />
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText('editLink', `${origin}${sessionLinks.editPath}`)
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {copiedTarget === 'editLink' ? (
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
                  href={sessionLinks.editPath}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                >
                  Open <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        )}
        </section>
      )}
    </div>
  );
}
