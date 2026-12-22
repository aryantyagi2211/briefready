import { z } from 'zod';
import { BriefResultSchema } from './schema';

export const SESSION_ID_REGEX = /^[a-f0-9]{32}$/;

export const ClientAnswerEntrySchema = z.object({
  itemId: z.string().optional(),
  questionId: z.string().min(1),
  value: z.string(),
  isNotSure: z.boolean(),
  answeredAt: z.iso.datetime(),
});
export type ClientAnswerEntry = z.infer<typeof ClientAnswerEntrySchema>;

export const StoredSessionSchema = z.object({
  editId: z.string().regex(SESSION_ID_REGEX),
  clientId: z.string().regex(SESSION_ID_REGEX),
  brief: BriefResultSchema,
  clientAnswers: z.record(z.string(), ClientAnswerEntrySchema),
  clientConfirmedAt: z.iso.datetime().nullable(),
  ownerHandleHash: z.string().regex(/^[a-f0-9]{64}$/).nullable().optional(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
});
export type StoredSession = z.infer<typeof StoredSessionSchema>;

// Public client sessions must not expose freelancer edit or workspace ownership data.
export const PublicClientSessionSchema = StoredSessionSchema.omit({
  editId: true,
  ownerHandleHash: true,
});
export type PublicClientSession = z.infer<typeof PublicClientSessionSchema>;

export const ClientAnswerInputSchema = z.object({
  questionId: z.string().min(1),
  itemId: z.string().min(1).optional(),
  value: z.string().max(2000),
  isNotSure: z.boolean(),
});
export type ClientAnswerInput = z.infer<typeof ClientAnswerInputSchema>;

export function isValidSessionId(id: string): boolean {
  return SESSION_ID_REGEX.test(id);
}
