import { z } from 'zod';
import { BriefResultSchema, WorkTypeSchema } from './schema';

const ACTIVE_DRAFT_KEY = 'briefready:active-draft';
const RECENT_BRIEFS_KEY = 'briefready:recent-briefs';
const RECENT_BRIEFS_LIMIT = 12;

const ActiveDraftSchema = z.object({
  requestText: z.string(),
  workType: z.union([WorkTypeSchema, z.literal('auto')]),
  brief: BriefResultSchema.nullable(),
});

export const LocalBriefSummarySchema = z.object({
  editId: z.string().regex(/^[a-f0-9]{32}$/),
  clientId: z.string().regex(/^[a-f0-9]{32}$/),
  title: z.string(),
  workType: WorkTypeSchema,
  readinessScore: z.number().int().min(0).max(100),
  readinessStatus: z.enum(['ready', 'needs_answers', 'blocked']),
  confirmedCount: z.number().int().min(0),
  unclearCount: z.number().int().min(0),
  missingCount: z.number().int().min(0),
  clientConfirmedAt: z.string().nullable(),
  updatedAt: z.string(),
});

export type ActiveDraft = z.infer<typeof ActiveDraftSchema>;
export type LocalBriefSummary = z.infer<typeof LocalBriefSummarySchema>;

export function saveActiveDraft(brief: ActiveDraft): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACTIVE_DRAFT_KEY, JSON.stringify(brief));
  } catch {
    // Storage can be disabled or full; the in-memory workspace remains usable.
  }
}

export function loadActiveDraft(): ActiveDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_DRAFT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    const result = ActiveDraftSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function clearActiveDraft(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ACTIVE_DRAFT_KEY);
  } catch {
    // Storage can be disabled; clearing a local draft is best effort.
  }
}

export function saveRecentBrief(brief: LocalBriefSummary): void {
  if (typeof window === 'undefined') return;
  const parsed = LocalBriefSummarySchema.safeParse(brief);
  if (!parsed.success) return;
  try {
    const existing = getRecentBriefs();
    const next = [
      parsed.data,
      ...existing.filter((item) => item.editId !== parsed.data.editId),
    ].slice(0, RECENT_BRIEFS_LIMIT);
    window.localStorage.setItem(RECENT_BRIEFS_KEY, JSON.stringify(next));
  } catch {
    // Local history is a convenience and must not interrupt session creation.
  }
}

export function getRecentBriefs(): LocalBriefSummary[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_BRIEFS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => LocalBriefSummarySchema.safeParse(item))
      .filter((item) => item.success)
      .map((item) => item.data)
      .slice(0, RECENT_BRIEFS_LIMIT);
  } catch {
    return [];
  }
}

export function removeRecentBrief(editId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const remaining = getRecentBriefs().filter((brief) => brief.editId !== editId);
    window.localStorage.setItem(RECENT_BRIEFS_KEY, JSON.stringify(remaining));
  } catch {
    // Local history is a convenience and must not interrupt navigation.
  }
}
