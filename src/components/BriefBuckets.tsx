'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CircleHelp,
  MessageSquareCheck,
  Play,
  Plus,
  Quote,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { ActiveQuote } from '@/hooks/useBriefWorkspace';
import type { BriefItem, BriefResult, ItemSource, ItemStatus } from '@/lib/schema';
import {
  formatTimestamp,
  matchQuoteToSegment,
  type VoiceSegment,
} from '@/lib/voiceNote';

interface BriefBucketsProps {
  brief: BriefResult;
  onUpdateItem: (
    status: ItemStatus,
    id: string,
    patch: Partial<Pick<BriefItem, 'label' | 'note'>>
  ) => void;
  onMoveItem: (fromStatus: ItemStatus, toStatus: ItemStatus, id: string) => void;
  onAddItem: (status: ItemStatus, label: string, note?: string) => void;
  onDeleteItem: (status: ItemStatus, id: string) => void;
  onSelectQuote: (quote: ActiveQuote) => void;
  voiceSegments?: readonly VoiceSegment[];
  onSeekAudio?: (sec: number) => void;
}

const BUCKET_META: Array<{
  status: ItemStatus;
  title: string;
  description: string;
  badgeClass: string;
  accentBorder: string;
  Icon: typeof CheckCircle2;
  iconClass: string;
}> = [
  {
    status: 'confirmed',
    title: 'Confirmed',
    description: 'Backed by a verified verbatim quote or client answer.',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    accentBorder: 'border-l-emerald-500',
    Icon: CheckCircle2,
    iconClass: 'text-emerald-600',
  },
  {
    status: 'unclear',
    title: 'Unclear',
    description: 'Ambiguous, vague, or quote could not be verified.',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
    accentBorder: 'border-l-amber-400',
    Icon: AlertTriangle,
    iconClass: 'text-amber-600',
  },
  {
    status: 'missing',
    title: 'Missing',
    description: 'Critical details not yet stated ("To be confirmed").',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-700',
    accentBorder: 'border-l-rose-400',
    Icon: CircleHelp,
    iconClass: 'text-rose-600',
  },
];

const SOURCE_META: Record<ItemSource, { label: string; className: string }> = {
  original_request: {
    label: 'Original request',
    className: 'border-slate-200 bg-slate-100 text-slate-700',
  },
  client_answer: {
    label: 'Client answer',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  freelancer_edit: {
    label: 'Freelancer edit',
    className: 'border-blue-200 bg-blue-50 text-blue-700',
  },
  checklist_rule: {
    label: 'Checklist rule',
    className: 'border-slate-200 bg-white text-slate-600',
  },
};

const ALL_STATUSES: ItemStatus[] = ['confirmed', 'unclear', 'missing'];

function AddBucketItemForm({
  status,
  onAddItem,
}: {
  status: ItemStatus;
  onAddItem: (status: ItemStatus, label: string, note?: string) => void;
}) {
  const [label, setLabel] = useState('');
  const [note, setNote] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    onAddItem(status, label, note || (status === 'missing' ? 'To be confirmed' : ''));
    setLabel('');
    setNote('');
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row"
    >
      <input
        type="text"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        placeholder={`Add ${status} item...`}
        className="flex-1 rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
      />
      <input
        type="text"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Note (optional)"
        className="flex-1 rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 sm:max-w-[200px]"
      />
      <button
        type="submit"
        disabled={!label.trim()}
        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
      >
        <Plus className="h-3.5 w-3.5" />
        Add item
      </button>
    </form>
  );
}

export function BriefBuckets({
  brief,
  onUpdateItem,
  onMoveItem,
  onAddItem,
  onDeleteItem,
  onSelectQuote,
  voiceSegments,
  onSeekAudio,
}: BriefBucketsProps) {
  return (
    <div className="space-y-5">
      {BUCKET_META.map((bucket) => {
        const items = brief[bucket.status];
        const BucketIcon = bucket.Icon;

        const backingClass =
          bucket.status === 'confirmed'
            ? 'bg-[#7be06b]'
            : bucket.status === 'unclear'
              ? 'bg-[#fbbf24]'
              : 'bg-[#fb7185]';
        const tabClass =
          bucket.status === 'confirmed'
            ? 'paper-tab-green'
            : bucket.status === 'unclear'
              ? 'paper-tab-amber'
              : 'paper-tab-rose';

        return (
          <div key={bucket.status} className="relative paper-sheet-shadow">
          <div aria-hidden="true" className={`paper-sheet absolute inset-0 translate-x-2 translate-y-2 ${backingClass}`} />
          <span aria-hidden="true" className="paper-tape absolute -top-2 left-6 z-10 h-3.5 w-12 -rotate-3" />
          <section
            aria-label={bucket.title}
            className="relative paper-sheet p-5"
          >
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className={`${tabClass} flex items-center gap-2`}>
                  <BucketIcon className="h-4 w-4" />
                  {bucket.title}
                  <span
                    className="rounded-full bg-white/70 px-2 py-0.5 font-mono text-xs font-semibold"
                  >
                    {items.length}
                  </span>
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {bucket.description}
                </p>
              </div>
            </div>

            {items.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-500">
                No items in {bucket.title}.
              </p>
            ) : (
              <ul className="space-y-3">
                {items.map((item) => {
                  const sourceMeta = SOURCE_META[item.source];
                  return (
                    <li
                      key={item.id}
                      className="rounded-lg border border-slate-200 bg-slate-50/40 p-3.5 transition hover:border-slate-300"
                    >
                      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-xs text-slate-600">
                            {item.category}
                          </span>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-xs font-medium ${sourceMeta.className}`}
                          >
                            {sourceMeta.label}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <label htmlFor={`move-${item.id}`} className="sr-only">
                            Move item status
                          </label>
                          <select
                            id={`move-${item.id}`}
                            value={item.status}
                            onChange={(e) =>
                              onMoveItem(
                                bucket.status,
                                e.target.value as ItemStatus,
                                item.id
                              )
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                          >
                            {ALL_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                Move: {s.charAt(0).toUpperCase() + s.slice(1)}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => onDeleteItem(bucket.status, item.id)}
                            aria-label={`Delete ${item.label}`}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <input
                          type="text"
                          value={item.label}
                          onChange={(e) =>
                            onUpdateItem(bucket.status, item.id, {
                              label: e.target.value,
                            })
                          }
                          aria-label="Item label"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                        />
                        <input
                          type="text"
                          value={item.note}
                          onChange={(e) =>
                            onUpdateItem(bucket.status, item.id, {
                              note: e.target.value,
                            })
                          }
                          aria-label="Item note"
                          placeholder="Note or confirmation detail..."
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                        />
                      </div>

                      {item.clientAnswer && (
                        <p className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-800">
                          <MessageSquareCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>
                            <strong className="font-semibold">Client answer:</strong>{' '}
                            {item.clientAnswer}
                          </span>
                        </p>
                      )}

                      {item.quote && (() => {
                        const segmentMatch =
                          voiceSegments &&
                          voiceSegments.length > 0 &&
                          (bucket.status === 'confirmed' || bucket.status === 'unclear')
                            ? matchQuoteToSegment(item.quote.text, voiceSegments)
                            : null;
                        return (
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          {item.quote.verified &&
                          item.source !== 'client_answer' &&
                          item.quote.startIndex >= 0 &&
                          item.quote.endIndex > item.quote.startIndex ? (
                            <button
                              type="button"
                              onClick={() =>
                                onSelectQuote({
                                  startIndex: item.quote!.startIndex,
                                  endIndex: item.quote!.endIndex,
                                  label: item.label,
                                })
                              }
                              className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-left font-mono text-xs text-emerald-800 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-900"
                            >
                              <Quote className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">&ldquo;{item.quote.text}&rdquo;</span>
                              <span className="inline-flex shrink-0 items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.5 font-sans text-xs font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3 w-3" />
                                Verified
                              </span>
                            </button>
                          ) : (
                            <div
                              className={`inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-xs ${
                                item.quote.verified
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : 'border-rose-200 bg-rose-50 text-rose-800'
                              }`}
                            >
                              <Quote className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">&ldquo;{item.quote.text}&rdquo;</span>
                              <span
                                className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-sans text-xs font-semibold ${
                                  item.quote.verified
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-rose-100 text-rose-700'
                                }`}
                              >
                                {item.quote.verified ? (
                                  <CheckCircle2 className="h-3 w-3" />
                                ) : (
                                  <XCircle className="h-3 w-3" />
                                )}
                                {item.quote.verified ? 'Verified reply quote' : 'Unverified'}
                              </span>
                            </div>
                          )}
                          {segmentMatch && onSeekAudio && (
                            <button
                              type="button"
                              onClick={() => onSeekAudio(segmentMatch.startSec)}
                              className="inline-flex min-h-11 items-center gap-1 rounded-full border border-[#d6cbb8] bg-[#fbf8f1] px-3 py-1 font-mono text-xs font-semibold text-[#1e1914] transition hover:border-[#ff6b1a] hover:bg-white sm:min-h-8 sm:px-2.5"
                              title="Play audio from this quote"
                            >
                              <Play className="h-3 w-3 fill-current text-[#ff6b1a]" />
                              {formatTimestamp(segmentMatch.startSec)}
                            </button>
                          )}
                        </div>
                        );
                      })()}
                    </li>
                  );
                })}
              </ul>
            )}

            <AddBucketItemForm status={bucket.status} onAddItem={onAddItem} />
          </section>
          </div>
        );
      })}
    </div>
  );
}
