import { z } from 'zod';
import { maskPII } from './maskPII';

export const ChangeOrderCurrencySchema = z.enum(['INR', 'USD']);
export type ChangeOrderCurrency = z.infer<typeof ChangeOrderCurrencySchema>;

export const ChangeOrderStatusSchema = z.enum(['pending', 'approved', 'declined']);
export type ChangeOrderStatus = z.infer<typeof ChangeOrderStatusSchema>;

export const ChangeOrderScopeStatusSchema = z.enum(['out_of_scope', 'unclear']);
export type ChangeOrderScopeStatus = z.infer<typeof ChangeOrderScopeStatusSchema>;

export const ChangeOrderLineItemSchema = z.object({
  label: z.string().trim().min(1).max(200),
  hours: z.number().finite().positive().max(1000),
  hourlyRate: z.number().finite().min(0).max(1_000_000),
});
export type ChangeOrderLineItem = z.infer<typeof ChangeOrderLineItemSchema>;

export const ChangeOrderSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{32}$/),
  editId: z.string().regex(/^[a-f0-9]{32}$/),
  approvalToken: z.string().regex(/^[a-f0-9]{32}$/),
  title: z.string().trim().min(1).max(200),
  sourceVerdictText: z.string().max(1000),
  sourceQuote: z.string().max(2000).nullable(),
  scopeStatus: ChangeOrderScopeStatusSchema,
  currency: ChangeOrderCurrencySchema,
  lineItems: z.array(ChangeOrderLineItemSchema).min(1).max(20),
  subtotal: z.number().finite().min(0),
  taxPercent: z.number().finite().min(0).max(100),
  taxAmount: z.number().finite().min(0),
  total: z.number().finite().min(0),
  deliveryShiftDays: z.number().int().min(0).max(365),
  status: ChangeOrderStatusSchema,
  clientNote: z.string().max(1000).nullable(),
  ownerHandleHash: z.string().nullable().optional(),
  createdAt: z.iso.datetime(),
  respondedAt: z.iso.datetime().nullable(),
});
export type ChangeOrder = z.infer<typeof ChangeOrderSchema>;

export const PublicChangeOrderSchema = ChangeOrderSchema.omit({
  editId: true,
  ownerHandleHash: true,
}).strict();
export type PublicChangeOrder = z.infer<typeof PublicChangeOrderSchema>;

export const CreateChangeOrderInputSchema = z.object({
  editId: z.string().regex(/^[a-f0-9]{32}$/),
  title: z.string().trim().min(1).max(200),
  sourceVerdictText: z.string().max(1000).default(''),
  sourceQuote: z.string().max(2000).nullable().optional().default(null),
  scopeStatus: ChangeOrderScopeStatusSchema.default('out_of_scope'),
  currency: ChangeOrderCurrencySchema.default('INR'),
  lineItems: z.array(ChangeOrderLineItemSchema).min(1).max(20),
  taxPercent: z.number().finite().min(0).max(100).optional().default(0),
  deliveryShiftDays: z.number().int().min(0).max(365).optional().default(0),
});
export type CreateChangeOrderInput = z.infer<typeof CreateChangeOrderInputSchema>;

export const RespondChangeOrderInputSchema = z.object({
  decision: z.enum(['approved', 'declined']),
  clientNote: z.string().trim().max(1000).optional(),
});
export type RespondChangeOrderInput = z.infer<typeof RespondChangeOrderInputSchema>;

export interface ChangeOrderTotals {
  subtotal: number;
  taxAmount: number;
  total: number;
}

function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

/**
 * Deterministic subtotal, tax, and total computation for change orders.
 * Never delegates arithmetic to an LLM.
 */
export function computeChangeOrderTotals(
  lineItems: readonly ChangeOrderLineItem[],
  taxPercent = 0
): ChangeOrderTotals {
  const safeTaxPercent = Number.isFinite(taxPercent)
    ? Math.min(100, Math.max(0, taxPercent))
    : 0;
  const rawSubtotal = lineItems.reduce(
    (sum, item) => sum + item.hours * item.hourlyRate,
    0
  );
  const subtotal = roundMoney(rawSubtotal);
  const taxAmount = roundMoney(subtotal * (safeTaxPercent / 100));
  const total = roundMoney(subtotal + taxAmount);

  return { subtotal, taxAmount, total };
}

/**
 * Formats an amount in INR (₹) or USD ($) cleanly.
 */
export function formatCurrency(
  amount: number,
  currency: ChangeOrderCurrency
): string {
  const hasDecimals = Math.abs(amount - Math.round(amount)) > 0.001;
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(amount);
}

/**
 * Strips private owner fields and masks PII inside client-facing quote text.
 */
export function toPublicChangeOrder(order: ChangeOrder): PublicChangeOrder {
  const {
    editId: omittedEditId,
    ownerHandleHash: omittedOwnerHandleHash,
    ...publicFields
  } = order;
  void omittedEditId;
  void omittedOwnerHandleHash;

  return PublicChangeOrderSchema.parse({
    ...publicFields,
    sourceVerdictText: maskPII(publicFields.sourceVerdictText).maskedText,
    sourceQuote:
      publicFields.sourceQuote !== null
        ? maskPII(publicFields.sourceQuote).maskedText
        : null,
  });
}

/**
 * Builds a concise WhatsApp-ready share message for a change order approval link.
 */
export function buildChangeOrderShareMessage(
  order: Pick<ChangeOrder, 'title' | 'total' | 'currency' | 'deliveryShiftDays'>,
  approvalUrl: string
): string {
  const totalText = formatCurrency(order.total, order.currency);
  const shiftText =
    order.deliveryShiftDays > 0
      ? `Delivery shift: +${order.deliveryShiftDays} day${order.deliveryShiftDays === 1 ? '' : 's'}.`
      : 'No delivery date shift.';

  return [
    `Hi! Here is a quick change-order estimate for "${order.title}".`,
    `Total: ${totalText} · ${shiftText}`,
    `Please review and approve or decline here (no login needed): ${approvalUrl}`,
  ].join('\n');
}
