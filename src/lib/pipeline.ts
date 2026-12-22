import { applyWorkTypeChecklist } from './checklists';
import { detectVagueTerms } from './detectVagueTerms';
import { proposeBrief, type ProposeBriefResult } from './llm';
import { maskPII, unmaskPII } from './maskPII';
import { findQuestionItemMatch } from './questionItemMatcher';
import {
  BriefResultSchema,
  type BriefItem,
  type BriefResult,
  type ClientQuestion,
  type DeliverableItem,
  type PiiCounts,
  type WorkType,
} from './schema';
import { verifyBriefItems } from './verifyQuotes';

function countPiiTokens(tokenMap: Record<string, string>): PiiCounts {
  let emails = 0;
  let phones = 0;
  let upiIds = 0;

  for (const token of Object.keys(tokenMap)) {
    if (token.startsWith('[EMAIL_')) {
      emails += 1;
    } else if (token.startsWith('[PHONE_')) {
      phones += 1;
    } else if (token.startsWith('[UPI_')) {
      upiIds += 1;
    }
  }

  return { emails, phones, upiIds };
}

export type ProposalFn = (
  maskedText: string,
  requestedWorkType: WorkType | 'auto'
) => Promise<ProposeBriefResult>;

/**
 * End-to-end deterministic BriefReady pipeline ("LLM proposes -> code decides"):
 * 1. Mask PII before leaving trust boundary
 * 2. Obtain structured proposal from LLM (injectable for testing)
 * 3. Restore PII tokens locally across proposed text & quotes
 * 4. Verify every quote against the original un-normalized request
 * 5. Detect EN + Hinglish vague terms deterministically
 * 6. Resolve work type
 * 7. Apply work-type checklist rules (missing items, exclusions, questions)
 * 8. Populate metadata
 * 9. Validate final output against strict BriefResultSchema
 */
export async function runBriefPipeline(
  rawRequest: string,
  requestedWorkType: WorkType | 'auto',
  proposalFn: ProposalFn = proposeBrief
): Promise<BriefResult> {
  const now = new Date().toISOString();

  // 1. Mask PII so raw emails, phones, and UPI IDs never go to the LLM
  const { maskedText, tokenMap } = maskPII(rawRequest);

  // 2. Get LLM proposal using masked text only
  const { proposal, modelUsed } = await proposalFn(maskedText, requestedWorkType);

  // 3. Map proposal into typed domain models & unmask PII tokens locally
  const proposedConfirmed: BriefItem[] = proposal.confirmed.map((item, idx) => ({
    id: `item-confirmed-${idx + 1}`,
    category: item.category.trim() || 'other',
    label: unmaskPII(item.label.trim(), tokenMap),
    status: 'confirmed',
    note: unmaskPII(item.note.trim(), tokenMap) || 'Stated in original request',
    quote: {
      text: unmaskPII(item.quoteText, tokenMap),
      startIndex: -1,
      endIndex: -1,
      verified: false,
    },
    source: 'original_request',
    updatedAt: now,
  }));

  const proposedUnclear: BriefItem[] = proposal.unclear.map((item, idx) => ({
    id: `item-unclear-${idx + 1}`,
    category: item.category.trim() || 'other',
    label: unmaskPII(item.label.trim(), tokenMap),
    status: 'unclear',
    note: unmaskPII(item.note.trim(), tokenMap) || 'To be confirmed',
    quote:
      item.quoteText && item.quoteText.trim().length > 0
        ? {
            text: unmaskPII(item.quoteText, tokenMap),
            startIndex: -1,
            endIndex: -1,
            verified: false,
          }
        : null,
    source: 'original_request',
    updatedAt: now,
  }));

  const proposedMissing: BriefItem[] = proposal.missing.map((item, idx) => ({
    id: `item-missing-${idx + 1}`,
    category: item.category.trim() || 'other',
    label: unmaskPII(item.label.trim(), tokenMap),
    status: 'missing',
    note: unmaskPII(item.note.trim(), tokenMap) || 'To be confirmed',
    quote: null,
    source: 'original_request',
    updatedAt: now,
  }));

  const deliverables: DeliverableItem[] = proposal.deliverables.map(
    (text, idx) => ({
      id: `del-${idx + 1}`,
      text: unmaskPII(text.trim(), tokenMap),
      checked: false,
      source: 'original_request',
    })
  );

  const openItems = [...proposedUnclear, ...proposedMissing];
  const questions: ClientQuestion[] = proposal.questions.map((q, idx) => {
    const question = unmaskPII(q.question.trim(), tokenMap);
    const relatedItem = findQuestionItemMatch(question, openItems);
    return {
      id: `q-llm-${idx + 1}`,
      priority: q.priority,
      question,
      ...(relatedItem ? { relatedItemId: relatedItem.id } : {}),
      options: q.options?.map((opt) => unmaskPII(opt.trim(), tokenMap)),
    };
  });

  // 4. Verify quotes against the ORIGINAL raw request (hallucinated confirmed quotes downgrade to unclear)
  const { verifiedItems, verifiedCount, droppedCount } = verifyBriefItems(
    [...proposedConfirmed, ...proposedUnclear, ...proposedMissing],
    rawRequest
  );

  const confirmed = verifiedItems.filter((item) => item.status === 'confirmed');
  const unclear = verifiedItems.filter((item) => item.status === 'unclear');
  const missing = verifiedItems.filter((item) => item.status === 'missing');

  const droppedQuotes = verifiedItems
    .filter((item) => item.quote && !item.quote.verified)
    .map((item) => item.quote!.text);
  const piiCounts = countPiiTokens(tokenMap);

  // 5. Detect EN + Hinglish vague terms deterministically
  const vagueTerms = detectVagueTerms(rawRequest);

  // 6. Resolve work type
  const workType: WorkType =
    requestedWorkType === 'auto'
      ? proposal.detectedWorkType
      : requestedWorkType;

  // 7 & 8. Apply work-type checklist rules & populate metadata
  const draftBrief: BriefResult = {
    workType,
    originalRequest: rawRequest,
    confirmed,
    unclear,
    missing,
    vagueTerms,
    deliverables,
    notIncluded: [],
    questions,
    meta: {
      createdAt: now,
      verifiedQuoteCount: verifiedCount,
      droppedQuoteCount: droppedCount,
      modelUsed,
      maskedPreview: maskedText,
      piiCounts,
      droppedQuotes,
    },
  };

  const withChecklist = applyWorkTypeChecklist(draftBrief);
  const finalOpenItems = [...withChecklist.unclear, ...withChecklist.missing];
  const linkedQuestions = withChecklist.questions.map((question) => {
    if (question.relatedItemId) return question;
    const relatedItem = findQuestionItemMatch(question.question, finalOpenItems);
    return relatedItem
      ? { ...question, relatedItemId: relatedItem.id }
      : question;
  });

  // 9. Strict final schema validation before returning
  return BriefResultSchema.parse({
    ...withChecklist,
    questions: linkedQuestions,
  });
}
