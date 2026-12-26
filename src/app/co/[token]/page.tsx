'use client';

import { Suspense, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  Lock,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  formatCurrency,
  PublicChangeOrderSchema,
  type PublicChangeOrder,
} from '@/lib/changeOrder';

function ChangeOrderApprovalInner() {
  const params = useParams<{ token: string }>();
  const token = params?.token ?? '';

  const [order, setOrder] = useState<PublicChangeOrder | null>(null);
  const [note, setNote] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    async function load() {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/change-orders/${token}`, { cache: 'no-store' });
        if (!res.ok) {
          if (!cancelled) {
            setError(
              res.status === 404
                ? 'This change-order link was not found or may have been deleted.'
                : 'Unable to load this change order right now.'
            );
          }
          return;
        }
        const parsed = PublicChangeOrderSchema.parse(await res.json());
        if (!cancelled) {
          setOrder(parsed);
          setNote(parsed.clientNote ?? '');
        }
      } catch {
        if (!cancelled) {
          setError('Could not load this change order. Please check your connection.');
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
  }, [token]);

  const handleRespond = async (decision: 'approved' | 'declined') => {
    if (!order) return;
    setIsSubmitting(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/change-orders/${token}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, clientNote: note.trim() }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(body.error || 'Could not save your response. Please try again.');
        return;
      }
      const updated = PublicChangeOrderSchema.parse(await res.json());
      setOrder(updated);
      setStatusMessage(
        decision === 'approved'
          ? 'Change order approved. Thank you!'
          : 'Change order declined. Your freelancer has been updated.'
      );
    } catch {
      setError('Network error while saving your response. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="change-order-page paper-canvas flex min-h-screen flex-col text-[#1e1914] print:bg-white">
      <header className="mx-auto w-full max-w-5xl px-4 pt-5 sm:px-6 print:max-w-none print:pt-2">
        <div className="paper-sheet-shadow-sm print:shadow-none">
          <div className="paper-sheet flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#ff6b1a] text-white">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <span className="font-[family-name:var(--font-display)] text-2xl text-[#1e1914]">
                  BriefReady
                </span>
              </div>
              <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl leading-tight text-[#1e1914] sm:text-4xl">
                Change-Order Approval Request
              </h1>
              <p className="mt-1 text-xs text-[#574e42]">
                No login required. Review this Change-Order Approval Request and approve or decline below.
              </p>
            </div>
            {order && (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-md border border-[#8c7f6a] bg-white px-4 py-2 text-xs font-semibold text-[#1e1914] transition hover:bg-[#f3ece0] lg:hidden print:hidden"
              >
                <Download className="h-3.5 w-3.5" />
                Save as PDF
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-4 px-4 py-5 pb-12 sm:px-6 print:max-w-none print:py-4">
        {isLoading && (
          <div className="paper-sheet flex items-center gap-2 p-6 text-sm text-[#574e42]">
            <Loader2 className="h-4 w-4 animate-spin text-[#ff6b1a]" />
            Loading change order...
          </div>
        )}

        {!isLoading && error && !order && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-md bg-rose-100 p-4 text-sm text-rose-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {order && (
          <div className="change-order-layout grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px] lg:items-start">
            {/* Left main pane: Change details & breakdown */}
            <article className="relative min-w-0 paper-sheet-shadow print:shadow-none">
              <span
                aria-hidden="true"
                className="paper-tape absolute -top-2 left-8 z-10 h-4 w-20 -rotate-2 print:hidden"
              />
              <div className="paper-sheet space-y-5 p-5 sm:p-7">
                <div className="space-y-2">
                  <h2 className="text-xl font-bold text-[#1e1914] sm:text-2xl">
                    {order.title}
                  </h2>
                  {order.sourceVerdictText && (
                    <p className="text-sm leading-relaxed text-[#574e42]">
                      {order.sourceVerdictText}
                    </p>
                  )}
                </div>

                {order.sourceQuote && (
                  <blockquote className="rounded-md border border-[#e5dccd] bg-[#f3ece0] p-4 font-mono text-xs leading-relaxed text-[#1e1914]">
                    <span className="mb-1.5 block font-sans text-[11px] font-semibold uppercase tracking-wide text-[#574e42]">
                      Requested change quote (contact details hidden)
                    </span>
                    “{order.sourceQuote}”
                  </blockquote>
                )}

                <section aria-label="Estimate breakdown" className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[#574e42]">
                    Line-item breakdown
                  </h3>
                  <div className="overflow-x-auto rounded-md border border-[#d6cbb8] bg-white">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="border-b border-[#e5dccd] bg-[#f3ece0] text-[#574e42]">
                        <tr>
                          <th className="px-4 py-2.5 font-semibold">Item</th>
                          <th className="px-3 py-2.5 text-right font-semibold">Hrs</th>
                          <th className="px-3 py-2.5 text-right font-semibold">Rate</th>
                          <th className="px-4 py-2.5 text-right font-semibold">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#efe7d9]">
                        {order.lineItems.map((item, idx) => (
                          <tr key={idx}>
                            <td className="px-4 py-3 text-[#1e1914]">{item.label}</td>
                            <td className="px-3 py-3 text-right font-mono text-[#574e42]">
                              {item.hours}
                            </td>
                            <td className="px-3 py-3 text-right font-mono text-[#574e42]">
                              {formatCurrency(item.hourlyRate, order.currency)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold text-[#1e1914]">
                              {formatCurrency(item.hours * item.hourlyRate, order.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="rounded-md bg-[#f3ece0] p-4 font-mono text-xs text-[#1e1914] sm:text-sm">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span>{formatCurrency(order.subtotal, order.currency)}</span>
                    </div>
                    {order.taxPercent > 0 && (
                      <div className="mt-1.5 flex justify-between text-[#574e42]">
                        <span>Tax / GST ({order.taxPercent}%)</span>
                        <span>{formatCurrency(order.taxAmount, order.currency)}</span>
                      </div>
                    )}
                    <div className="mt-2.5 flex justify-between border-t border-[#d6cbb8] pt-2.5 text-base font-bold sm:text-lg">
                      <span>Total ({order.currency})</span>
                      <span>{formatCurrency(order.total, order.currency)}</span>
                    </div>
                    <p className="mt-2 font-sans text-xs text-[#574e42]">
                      {order.deliveryShiftDays > 0
                        ? `Estimated delivery shift: +${order.deliveryShiftDays} day${order.deliveryShiftDays === 1 ? '' : 's'}.`
                        : 'No delivery date shift.'}
                    </p>
                  </div>
                </section>
              </div>
            </article>

            {/* Right sticky approval rail */}
            <aside className="paper-sheet-shadow lg:sticky lg:top-6 print:static print:shadow-none">
              <div className="paper-sheet space-y-4 p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[#574e42]">
                    Decision
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
                      order.status === 'approved'
                        ? 'bg-emerald-100 text-emerald-900'
                        : order.status === 'declined'
                          ? 'bg-rose-100 text-rose-900'
                          : 'bg-amber-100 text-amber-950'
                    }`}
                  >
                    {order.status === 'approved' && <CheckCircle2 className="h-3.5 w-3.5" />}
                    {order.status === 'declined' && <XCircle className="h-3.5 w-3.5" />}
                    {order.status === 'pending' && <Clock className="h-3.5 w-3.5" />}
                    {order.status === 'approved'
                      ? 'Approved Change Order'
                      : order.status === 'declined'
                        ? 'Declined'
                        : 'Pending Client Approval'}
                  </span>
                </div>

                <div className="rounded-md border border-[#d6cbb8] bg-[#fbf8f1] p-4">
                  <p className="text-xs font-medium text-[#574e42]">Total amount</p>
                  <p className="mt-0.5 font-mono text-2xl font-bold text-[#1e1914]">
                    {formatCurrency(order.total, order.currency)}
                  </p>
                  <p className="mt-1 text-xs font-medium text-[#574e42]">
                    {order.deliveryShiftDays > 0
                      ? `Delivery shift: +${order.deliveryShiftDays} day${order.deliveryShiftDays === 1 ? '' : 's'}`
                      : 'No delivery date shift'}
                  </p>
                </div>

                {statusMessage && (
                  <div
                    role="status"
                    className="paper-strip bg-emerald-100 px-3.5 py-2.5 text-sm font-medium text-emerald-900"
                  >
                    {statusMessage}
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

                {order.respondedAt && (
                  <p className="font-mono text-xs text-[#574e42]">
                    Responded on {new Date(order.respondedAt).toLocaleString()}
                  </p>
                )}

                <div className="space-y-3 border-t border-[#e5dccd] pt-4 print:hidden">
                  <label className="block space-y-1 text-xs font-semibold text-[#1e1914]">
                    <span>Optional note</span>
                    <textarea
                      rows={3}
                      maxLength={1000}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Add a short note or condition..."
                      className="w-full resize-y rounded-md border border-[#d6cbb8] bg-white p-3 text-sm text-[#1e1914] placeholder:text-[#756b5e] focus:border-[#8c7f6a] focus:outline-none"
                    />
                  </label>

                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => void handleRespond('approved')}
                      className="paper-btn-orange paper-strip inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold disabled:opacity-50"
                    >
                      {isSubmitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      Approve Change Order
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => void handleRespond('declined')}
                      className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-rose-300 bg-white px-4 py-2.5 text-sm font-semibold text-rose-800 transition hover:bg-rose-50 disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" />
                      Decline
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="hidden min-h-11 w-full items-center justify-center gap-1.5 rounded-md border border-[#8c7f6a] bg-white px-3.5 py-2 text-xs font-semibold text-[#1e1914] transition hover:bg-[#f3ece0] lg:inline-flex"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Save as PDF
                    </button>
                  </div>
                </div>

                <p className="flex items-center gap-1.5 border-t border-[#e5dccd] pt-3 text-xs text-[#574e42] print:hidden">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                  <span>No login needed • Contact details hidden</span>
                </p>
              </div>
            </aside>
          </div>
        )}
      </main>

      <footer className="py-4 text-center text-xs text-[#574e42] print:hidden">
        BriefReady creates a working project record, not a legal contract.
      </footer>
    </div>
  );
}

export default function ChangeOrderApprovalPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#fbf8f1] text-sm text-[#574e42]">
          Loading change order...
        </div>
      }
    >
      <ChangeOrderApprovalInner />
    </Suspense>
  );
}
