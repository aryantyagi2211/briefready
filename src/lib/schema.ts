import { z } from 'zod';

export const WorkTypeSchema = z.enum([
  'website_app',
  'design',
  'content',
  'general',
]);
export type WorkType = z.infer<typeof WorkTypeSchema>;

export const ItemStatusSchema = z.enum(['confirmed', 'unclear', 'missing']);
export type ItemStatus = z.infer<typeof ItemStatusSchema>;

export const ItemSourceSchema = z.enum([
  'original_request',
  'client_answer',
  'freelancer_edit',
  'checklist_rule',
]);
export type ItemSource = z.infer<typeof ItemSourceSchema>;

export const QuoteSpanSchema = z.object({
  text: z.string(),
  startIndex: z.number().int().min(-1),
  endIndex: z.number().int().min(-1),
  verified: z.boolean(),
});
export type QuoteSpan = z.infer<typeof QuoteSpanSchema>;

export const BriefItemSchema = z.object({
  id: z.string().min(1),
  category: z.string().min(1),
  label: z.string().min(1),
  status: ItemStatusSchema,
  note: z.string().default('To be confirmed'),
  quote: QuoteSpanSchema.nullable(),
  source: ItemSourceSchema,
  updatedAt: z.iso.datetime(),
  clientAnswer: z.string().optional(),
});
export type BriefItem = z.infer<typeof BriefItemSchema>;

export const VagueTermFlagSchema = z.object({
  id: z.string().min(1),
  term: z.string().min(1),
  startIndex: z.number().int().min(0),
  endIndex: z.number().int().min(0),
  prompt: z.string().min(1),
});
export type VagueTermFlag = z.infer<typeof VagueTermFlagSchema>;

export const DeliverableItemSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  checked: z.boolean(),
  source: ItemSourceSchema,
});
export type DeliverableItem = z.infer<typeof DeliverableItemSchema>;

export const ExclusionItemSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  includedInDefault: z.boolean(),
});
export type ExclusionItem = z.infer<typeof ExclusionItemSchema>;

export const ClientQuestionSchema = z.object({
  id: z.string().min(1),
  priority: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  question: z.string().min(1),
  relatedItemId: z.string().optional(),
  options: z.array(z.string().min(1)).optional(),
});
export type ClientQuestion = z.infer<typeof ClientQuestionSchema>;

export const PiiCountsSchema = z.object({
  emails: z.number().int().min(0),
  phones: z.number().int().min(0),
  upiIds: z.number().int().min(0),
});
export type PiiCounts = z.infer<typeof PiiCountsSchema>;

export const BriefMetaSchema = z.object({
  createdAt: z.iso.datetime(),
  verifiedQuoteCount: z.number().int().min(0),
  droppedQuoteCount: z.number().int().min(0),
  modelUsed: z.string().optional(),
  maskedPreview: z.string().optional(),
  piiCounts: PiiCountsSchema.optional(),
  droppedQuotes: z.array(z.string()).optional(),
});
export type BriefMeta = z.infer<typeof BriefMetaSchema>;

export const BriefResultSchema = z.object({
  workType: WorkTypeSchema,
  originalRequest: z.string(),
  confirmed: z.array(BriefItemSchema),
  unclear: z.array(BriefItemSchema),
  missing: z.array(BriefItemSchema),
  vagueTerms: z.array(VagueTermFlagSchema),
  deliverables: z.array(DeliverableItemSchema),
  notIncluded: z.array(ExclusionItemSchema),
  questions: z.array(ClientQuestionSchema),
  meta: BriefMetaSchema,
});
export type BriefResult = z.infer<typeof BriefResultSchema>;
