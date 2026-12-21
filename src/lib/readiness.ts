import type { BriefResult } from './schema';

export type ReadinessStatus = 'ready' | 'needs_answers' | 'blocked';

export interface ReadinessResult {
  score: number;
  status: ReadinessStatus;
  confirmedCount: number;
  unclearCount: number;
  missingCount: number;
  p1OpenCount: number;
  summary: string;
}

const P1_BLOCKER_CATEGORIES = new Set([
  'deadline',
  'timeline',
  'content_owner',
  'pages_screens',
  'features',
  'definition_of_done',
]);

/**
 * Pure deterministic Scope Readiness Score (0–100).
 * - Rewards confirmed items (1.0 credit) over unclear (0.25 credit) and missing (0 credit).
 * - Penalizes unresolved P1 blocker categories/questions.
 * - Flags `blocked` whenever any P1 blocker remains unconfirmed.
 */
export function computeReadiness(brief: BriefResult): ReadinessResult {
  const confirmedCount = brief.confirmed.length;
  const unclearCount = brief.unclear.length;
  const missingCount = brief.missing.length;
  const totalItems = confirmedCount + unclearCount + missingCount;

  const confirmedIds = new Set(brief.confirmed.map((item) => item.id));
  const openItems = [...brief.unclear, ...brief.missing];

  // Count distinct open P1 blocker items
  const openBlockerIds = new Set<string>();
  for (const item of openItems) {
    if (P1_BLOCKER_CATEGORIES.has(item.category.trim().toLowerCase())) {
      openBlockerIds.add(item.id);
    }
  }

  // Also count priority-1 questions not already represented by a confirmed item or counted blocker item
  let unlinkedP1Questions = 0;
  for (const q of brief.questions) {
    if (q.priority !== 1) continue;
    if (q.relatedItemId) {
      if (confirmedIds.has(q.relatedItemId)) continue;
      if (openBlockerIds.has(q.relatedItemId)) continue;
      openBlockerIds.add(q.relatedItemId);
    } else {
      unlinkedP1Questions += 1;
    }
  }

  const p1OpenCount = openBlockerIds.size + unlinkedP1Questions;

  if (totalItems === 0) {
    return {
      score: 0,
      status: 'blocked',
      confirmedCount: 0,
      unclearCount: 0,
      missingCount: 0,
      p1OpenCount,
      summary: 'No scope items recorded yet — add or analyze a request first.',
    };
  }

  const weightedCredit = confirmedCount * 1.0 + unclearCount * 0.25;
  const baseScore = (weightedCredit / totalItems) * 100;
  const blockerPenalty = Math.min(20, p1OpenCount * 4);
  const score = Math.max(0, Math.min(100, Math.round(baseScore - blockerPenalty)));

  let status: ReadinessStatus;
  let summary: string;

  if (p1OpenCount > 0) {
    status = 'blocked';
    summary = `${p1OpenCount} key blocker${p1OpenCount === 1 ? '' : 's'} still unconfirmed (${confirmedCount}/${totalItems} items confirmed).`;
  } else if (unclearCount === 0 && missingCount === 0) {
    status = 'ready';
    summary = `All ${confirmedCount} scope items are confirmed — ready to quote and start.`;
  } else {
    status = 'needs_answers';
    summary = `No key blockers open, but ${unclearCount + missingCount} item${unclearCount + missingCount === 1 ? '' : 's'} still need confirmation.`;
  }

  return {
    score,
    status,
    confirmedCount,
    unclearCount,
    missingCount,
    p1OpenCount,
    summary,
  };
}
