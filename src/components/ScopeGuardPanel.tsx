'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Check,
  Clipboard,
  ExternalLink,
  FilePlus2,
  Loader2,
  MessageSquareText,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  buildChangeOrderShareMessage,
  ChangeOrderSchema,
  computeChangeOrderTotals,
  formatCurrency,
  type ChangeOrder,
  type ChangeOrderCurrency,
  type ChangeOrderLineItem,
} from '@/lib/changeOrder';
import { ScopeGuardResultSchema, type ScopeAskResult, type ScopeGuardResult } from '@/lib/scopeGuard';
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

interface EstimatorState {
  title: string;
  currency: ChangeOrderCurrency;
  lineItems: ChangeOrderLineItem[];
  taxPercent: number;
  deliveryShiftDays: number;
}

function copyTextWithFallback(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => execCommandCopy(text));
  }
  return Promise.resolve(execCommandCopy(text));
}

function execCommandCopy(text: string): boolean {
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

interface ScopeGuardPanelProps {
  brief: BriefResult;
  editId?: string;
  onChangeOrderCreated?: (order: ChangeOrder) => void;
}

export function ScopeGuardPanel({
  brief,
  editId,
  onChangeOrderCreated,
}: ScopeGuardPanelProps) {
  const [message, setMessage] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScopeGuardResult | null>(null);
  const [copiedReply, setCopiedReply] = useState<'warm' | 'swap' | 'firm' | null>(null);

  const [openAskId, setOpenAskId] = useState<string | null>(null);
  const [estimator, setEstimator] = useState<EstimatorState | null>(null);
  const [isCreatingOrder, setIsCreatingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [createdOrders, setCreatedOrders] = useState<
    Record<string, { order: ChangeOrder; approvalPath: string }>
  >({});
  const [copiedOrderKey, setCopiedOrderKey] = useState<string | null>(null);

  const handleCheck = async () => {
    setIsChecking(true);
    setError(null);
    setResult(null);
    setOpenAskId(null);
    setEstimator(null);
    setOrderError(null);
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
    const ok = await copyTextWithFallback(text);
    if (ok) {
      setCopiedReply(kind);
      window.setTimeout(
        () => setCopiedReply((current) => (current === kind ? null : current)),
        2000
      );
    } else {
      setError('Could not access the clipboard. Please copy the reply manually.');
    }
  };

  const openEstimator = (ask: ScopeAskResult) => {
    if (openAskId === ask.id) {
      setOpenAskId(null);
      setEstimator(null);
      setOrderError(null);
      return;
    }
    setOpenAskId(ask.id);
    setOrderError(null);
    setEstimator({
      title: ask.ask.slice(0, 140),
      currency: 'INR',
      lineItems: [{ label: ask.ask.slice(0, 120), hours: 4, hourlyRate: 1500 }],
      taxPercent: 0,
      deliveryShiftDays: 2,
    });
  };

  const updateLineItem = (
    idx: number,
    patch: Partial<ChangeOrderLineItem>
  ) => {
    setEstimator((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        lineItems: prev.lineItems.map((item, i) =>
          i === idx ? { ...item, ...patch } : item
        ),
      };
    });
  };

  const addLineItem = () => {
    setEstimator((prev) => {
      if (!prev || prev.lineItems.length >= 20) return prev;
      return {
        ...prev,
        lineItems: [...prev.lineItems, { label: '', hours: 1, hourlyRate: 0 }],
      };
    });
  };

  const removeLineItem = (idx: number) => {
    setEstimator((prev) => {
      if (!prev || prev.lineItems.length <= 1) return prev;
      return {
        ...prev,
        lineItems: prev.lineItems.filter((_, i) => i !== idx),
      };
    });
  };

  const handleGenerateOrder = async (ask: ScopeAskResult) => {
    if (!editId || !estimator) return;
    const validItems = estimator.lineItems.filter(
      (item) => item.label.trim().length > 0 && item.hours > 0 && item.hourlyRate >= 0
    );
    if (!estimator.title.trim()) {
      setOrderError('Enter a short change-order title.');
      return;
    }
    if (validItems.length === 0) {
      setOrderError('Add at least one line item with a label and hours > 0.');
      return;
    }

    setIsCreatingOrder(true);
    setOrderError(null);
    try {
      const response = await fetch('/api/change-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          editId,
          title: estimator.title.trim(),
          sourceVerdictText: ask.reason,
          sourceQuote: ask.askQuote?.text ?? null,
          scopeStatus: ask.verdict === 'unclear' ? 'unclear' : 'out_of_scope',
          currency: estimator.currency,
          lineItems: validItems.map((item) => ({
            label: item.label.trim(),
            hours: Number(item.hours),
            hourlyRate: Number(item.hourlyRate),
          })),
          taxPercent: Number(estimator.taxPercent) || 0,
          deliveryShiftDays: Math.max(0, Math.round(Number(estimator.deliveryShiftDays) || 0)),
        }),
      });

      const body = (await response.json().catch(() => null)) as {
        error?: string;
        changeOrder?: unknown;
        approvalPath?: string;
      } | null;

      if (!response.ok || !body?.changeOrder || !body?.approvalPath) {
        setOrderError(body?.error || 'Could not generate change order link.');
        return;
      }

      const parsedOrder = ChangeOrderSchema.parse(body.changeOrder);
      setCreatedOrders((prev) => ({
        ...prev,
        [ask.id]: { order: parsedOrder, approvalPath: body.approvalPath! },
      }));
      setOpenAskId(null);
      setEstimator(null);
      onChangeOrderCreated?.(parsedOrder);
    } catch {
      setOrderError('Network error while generating change order link.');
    } finally {
      setIsCreatingOrder(false);
    }
  };

  const copyOrderText = async (key: string, text: string) => {
    const ok = await copyTextWithFallback(text);
    if (ok) {
      setCopiedOrderKey(key);
      window.setTimeout(
        () => setCopiedOrderKey((curr) => (curr === key ? null : curr)),
        2000
      );
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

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
            className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[#d6cbb8] bg-white px-3 py-2 text-xs font-medium text-[#1e1914] transition hover:bg-[#f3ece0]"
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
          {isChecking
            ? 'Masking PII → Comparing against brief → Verifying citations…'
            : 'Check Against Scope →'}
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
                  const canCreateOrder =
                    ask.verdict === 'out_of_scope' || ask.verdict === 'unclear';
                  const created = createdOrders[ask.id];
                  const isEstimatorOpen = openAskId === ask.id && estimator !== null;
                  const totals =
                    isEstimatorOpen && estimator
                      ? computeChangeOrderTotals(estimator.lineItems, estimator.taxPercent)
                      : null;

                  return (
                    <article key={ask.id} className="space-y-3 rounded-md bg-[#f3ece0] p-4">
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

                      {canCreateOrder && (
                        <div className="border-t border-[#d6cbb8] pt-3">
                          {editId ? (
                            <button
                              type="button"
                              onClick={() => openEstimator(ask)}
                              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[#8c7f6a] bg-white px-3.5 py-2 text-xs font-semibold text-[#1e1914] transition hover:bg-[#fbf8f1]"
                            >
                              <FilePlus2 className="h-4 w-4 text-[#ff6b1a]" />
                              {isEstimatorOpen
                                ? 'Close Estimator'
                                : ask.verdict === 'unclear'
                                  ? 'Confirm & Create Change Order'
                                  : 'Create Change Order'}
                            </button>
                          ) : (
                            <p className="text-xs text-[#574e42]">
                              Save this brief to create a shareable Change Order approval link.
                            </p>
                          )}

                          {isEstimatorOpen && estimator && totals && (
                            <div className="mt-3 space-y-3 rounded-md border border-[#d6cbb8] bg-[#fbf8f1] p-4">
                              <div className="space-y-1">
                                <label className="text-xs font-semibold text-[#1e1914]">
                                  Change-order title
                                </label>
                                <input
                                  type="text"
                                  maxLength={200}
                                  value={estimator.title}
                                  onChange={(e) =>
                                    setEstimator((prev) =>
                                      prev ? { ...prev, title: e.target.value } : prev
                                    )
                                  }
                                  className="min-h-11 w-full rounded-md border border-[#d6cbb8] bg-white px-3 py-2 text-sm text-[#1e1914] focus:border-[#8c7f6a] focus:outline-none"
                                />
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-semibold text-[#1e1914]">Currency</span>
                                {(['INR', 'USD'] as const).map((curr) => (
                                  <button
                                    key={curr}
                                    type="button"
                                    onClick={() =>
                                      setEstimator((prev) =>
                                        prev ? { ...prev, currency: curr } : prev
                                      )
                                    }
                                    className={`min-h-11 rounded-md border px-3.5 py-2 text-xs font-semibold transition ${
                                      estimator.currency === curr
                                        ? 'border-[#ff6b1a] bg-[#ff6b1a] text-[#1a120b]'
                                        : 'border-[#d6cbb8] bg-white text-[#1e1914] hover:bg-[#f3ece0]'
                                    }`}
                                  >
                                    {curr === 'INR' ? 'INR ₹' : 'USD $'}
                                  </button>
                                ))}
                              </div>

                              <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-semibold text-[#1e1914]">
                                    Line items (hours × rate)
                                  </span>
                                  <button
                                    type="button"
                                    onClick={addLineItem}
                                    className="inline-flex min-h-11 items-center gap-1 rounded-md border border-[#d6cbb8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1e1914] hover:bg-[#f3ece0]"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    Add row
                                  </button>
                                </div>
                                {estimator.lineItems.map((item, idx) => (
                                  <div
                                    key={idx}
                                    className="grid grid-cols-1 gap-2 rounded-md border border-[#e5dccd] bg-white p-2.5 sm:grid-cols-12"
                                  >
                                    <input
                                      type="text"
                                      placeholder="Task label"
                                      value={item.label}
                                      onChange={(e) =>
                                        updateLineItem(idx, { label: e.target.value })
                                      }
                                      className="min-h-11 rounded border border-[#d6cbb8] px-2.5 py-1.5 text-xs text-[#1e1914] sm:col-span-6"
                                    />
                                    <input
                                      type="number"
                                      min={0.5}
                                      max={1000}
                                      step="0.5"
                                      aria-label="Hours"
                                      placeholder="Hrs"
                                      value={item.hours}
                                      onChange={(e) =>
                                        updateLineItem(idx, {
                                          hours: Math.max(0, Number(e.target.value) || 0),
                                        })
                                      }
                                      className="min-h-11 rounded border border-[#d6cbb8] px-2.5 py-1.5 font-mono text-xs text-[#1e1914] sm:col-span-2"
                                    />
                                    <input
                                      type="number"
                                      min={0}
                                      max={1000000}
                                      aria-label="Hourly rate"
                                      placeholder="Rate"
                                      value={item.hourlyRate}
                                      onChange={(e) =>
                                        updateLineItem(idx, {
                                          hourlyRate: Math.max(0, Number(e.target.value) || 0),
                                        })
                                      }
                                      className="min-h-11 rounded border border-[#d6cbb8] px-2.5 py-1.5 font-mono text-xs text-[#1e1914] sm:col-span-3"
                                    />
                                    <button
                                      type="button"
                                      disabled={estimator.lineItems.length <= 1}
                                      onClick={() => removeLineItem(idx)}
                                      aria-label="Remove line item"
                                      className="inline-flex min-h-11 items-center justify-center rounded border border-[#e5dccd] text-[#756b5e] hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40 sm:col-span-1"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </div>
                                ))}
                              </div>

                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <label className="space-y-1 text-xs font-semibold text-[#1e1914]">
                                  <span>Tax / GST (%)</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    step="0.5"
                                    value={estimator.taxPercent}
                                    onChange={(e) =>
                                      setEstimator((prev) =>
                                        prev
                                          ? {
                                              ...prev,
                                              taxPercent: Math.min(
                                                100,
                                                Math.max(0, Number(e.target.value) || 0)
                                              ),
                                            }
                                          : prev
                                      )
                                    }
                                    className="min-h-11 w-full rounded-md border border-[#d6cbb8] bg-white px-3 py-2 font-mono text-sm text-[#1e1914]"
                                  />
                                </label>
                                <label className="space-y-1 text-xs font-semibold text-[#1e1914]">
                                  <span>Delivery shift (+days)</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={365}
                                    step="1"
                                    value={estimator.deliveryShiftDays}
                                    onChange={(e) =>
                                      setEstimator((prev) =>
                                        prev
                                          ? {
                                              ...prev,
                                              deliveryShiftDays: Math.max(
                                                0,
                                                Math.round(Number(e.target.value) || 0)
                                              ),
                                            }
                                          : prev
                                      )
                                    }
                                    className="min-h-11 w-full rounded-md border border-[#d6cbb8] bg-white px-3 py-2 font-mono text-sm text-[#1e1914]"
                                  />
                                </label>
                              </div>

                              <div className="rounded-md bg-[#f3ece0] p-3 font-mono text-xs text-[#1e1914]">
                                <div className="flex justify-between">
                                  <span>Subtotal</span>
                                  <span>{formatCurrency(totals.subtotal, estimator.currency)}</span>
                                </div>
                                {estimator.taxPercent > 0 && (
                                  <div className="mt-1 flex justify-between text-[#574e42]">
                                    <span>Tax ({estimator.taxPercent}%)</span>
                                    <span>{formatCurrency(totals.taxAmount, estimator.currency)}</span>
                                  </div>
                                )}
                                <div className="mt-1.5 flex justify-between border-t border-[#d6cbb8] pt-1.5 text-sm font-bold">
                                  <span>Total</span>
                                  <span>{formatCurrency(totals.total, estimator.currency)}</span>
                                </div>
                              </div>

                              {orderError && (
                                <p role="alert" className="rounded-md bg-rose-100 p-2.5 text-xs text-rose-900">
                                  {orderError}
                                </p>
                              )}

                              <button
                                type="button"
                                disabled={isCreatingOrder}
                                onClick={() => void handleGenerateOrder(ask)}
                                className="paper-btn-orange paper-strip inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold disabled:opacity-50"
                              >
                                {isCreatingOrder ? (
                                  <>
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Calculating totals → Generating approval link…
                                  </>
                                ) : (
                                  <>
                                    <FilePlus2 className="h-4 w-4" />
                                    Create Change-Order Approval Request
                                  </>
                                )}
                              </button>
                            </div>
                          )}

                          {created && (
                            <div className="mt-3 space-y-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold">
                                  Change-Order Approval Request ready ·{' '}
                                  {formatCurrency(created.order.total, created.order.currency)}
                                </span>
                                <Link
                                  href={created.approvalPath}
                                  className="inline-flex items-center gap-1 font-semibold underline"
                                >
                                  Open <ExternalLink className="h-3 w-3" />
                                </Link>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="text"
                                  readOnly
                                  value={`${origin}${created.approvalPath}`}
                                  className="min-h-11 min-w-0 flex-1 rounded border border-emerald-200 bg-white px-2.5 py-1.5 font-mono text-xs text-[#1e1914]"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    void copyOrderText(
                                      `link-${ask.id}`,
                                      `${origin}${created.approvalPath}`
                                    )
                                  }
                                  className="inline-flex min-h-11 items-center gap-1 rounded border border-emerald-300 bg-white px-3 py-1.5 font-semibold text-emerald-900"
                                >
                                  {copiedOrderKey === `link-${ask.id}` ? (
                                    <>
                                      <Check className="h-3.5 w-3.5" /> Copied!
                                    </>
                                  ) : (
                                    <>
                                      <Clipboard className="h-3.5 w-3.5" /> Copy link
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void copyOrderText(
                                      `wa-${ask.id}`,
                                      buildChangeOrderShareMessage(
                                        created.order,
                                        `${origin}${created.approvalPath}`
                                      )
                                    )
                                  }
                                  className="inline-flex min-h-11 items-center gap-1 rounded border border-emerald-300 bg-white px-3 py-1.5 font-semibold text-emerald-900"
                                >
                                  {copiedOrderKey === `wa-${ask.id}` ? (
                                    <>
                                      <Check className="h-3.5 w-3.5" /> Copied!
                                    </>
                                  ) : (
                                    <>
                                      <MessageSquareText className="h-3.5 w-3.5" /> Copy WhatsApp text
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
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
                    className="mt-4 inline-flex min-h-11 items-center gap-2 self-start text-xs font-semibold underline underline-offset-2"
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
