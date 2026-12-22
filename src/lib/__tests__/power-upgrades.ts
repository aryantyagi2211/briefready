import assert from 'node:assert/strict';
import { LLMProposalSchema } from '../llm';
import {
  MergeProposalSchema,
  runMergeReplyPipeline,
  type MergeProposalFn,
} from '../mergeReply';
import { runBriefPipeline, type ProposalFn } from '../pipeline';
import { computeReadiness } from '../readiness';
import { BriefResultSchema, type BriefResult } from '../schema';
import {
  runScopeGuardPipeline,
  ScopeGuardProposalSchema,
  type ScopeGuardProposalFn,
} from '../scopeGuard';

let passed = 0;

async function check(name: string, fn: () => void | Promise<void>): Promise<void> {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

function makeBaseBrief(): BriefResult {
  const now = new Date().toISOString();
  return {
    workType: 'website_app',
    originalRequest: 'Need a 5-page bakery website with WhatsApp button',
    confirmed: [
      {
        id: 'c-pages',
        category: 'pages_screens',
        label: '5-page website',
        status: 'confirmed',
        note: 'Stated clearly',
        quote: { text: '5-page bakery website', startIndex: 7, endIndex: 28, verified: true },
        source: 'original_request',
        updatedAt: now,
      },
      {
        id: 'c-features',
        category: 'features',
        label: 'WhatsApp order button',
        status: 'confirmed',
        note: 'Stated clearly',
        quote: { text: 'WhatsApp button', startIndex: 34, endIndex: 49, verified: true },
        source: 'original_request',
        updatedAt: now,
      },
    ],
    unclear: [
      {
        id: 'u-revisions',
        category: 'revisions',
        label: 'Revision rounds',
        status: 'unclear',
        note: 'Not quantified yet',
        quote: null,
        source: 'original_request',
        updatedAt: now,
      },
    ],
    missing: [
      {
        id: 'm-deadline',
        category: 'deadline',
        label: 'Target delivery date',
        status: 'missing',
        note: 'To be confirmed',
        quote: null,
        source: 'checklist_rule',
        updatedAt: now,
      },
      {
        id: 'm-owner',
        category: 'content_owner',
        label: 'Photos & copy owner',
        status: 'missing',
        note: 'To be confirmed',
        quote: null,
        source: 'checklist_rule',
        updatedAt: now,
      },
    ],
    vagueTerms: [],
    deliverables: [
      { id: 'd1', text: '5-page responsive site', checked: false, source: 'original_request' },
    ],
    notIncluded: [
      { id: 'ex1', text: 'Domain & hosting charges', includedInDefault: true },
      { id: 'ex2', text: 'GST / applicable taxes', includedInDefault: true },
    ],
    questions: [
      {
        id: 'q-deadline',
        priority: 1,
        question: 'What exact delivery date do you need?',
        relatedItemId: 'm-deadline',
      },
      {
        id: 'q-owner',
        priority: 1,
        question: 'Who will provide the photos and copy?',
        relatedItemId: 'm-owner',
      },
      {
        id: 'q-revisions',
        priority: 2,
        question: 'How many revision rounds should be included?',
        relatedItemId: 'u-revisions',
      },
    ],
    meta: {
      createdAt: now,
      verifiedQuoteCount: 2,
      droppedQuoteCount: 0,
      modelUsed: 'mock-model',
    },
  };
}

async function main(): Promise<void> {
  // 1. Trust metadata in runBriefPipeline
  await check(
    'runBriefPipeline populates maskedPreview, piiCounts, and droppedQuotes with zero raw PII leaked',
    async () => {
      const rawEmail = 'anita@jaipurbakes.in';
      const rawPhone = '+91 98765 43210';
      const rawUpi = 'anita@okaxis';
      const rawRequest = `Hi, need a bakery site. Call ${rawPhone}, email ${rawEmail}, advance UPI ${rawUpi}.`;

      const mockProposal: ProposalFn = async (maskedText) => {
        assert.ok(!maskedText.includes(rawEmail));
        assert.ok(!maskedText.includes(rawPhone));
        assert.ok(!maskedText.includes(rawUpi));

        return {
          proposal: LLMProposalSchema.parse({
            detectedWorkType: 'website_app',
            confirmed: [
              {
                category: 'deliverable',
                label: 'Bakery website',
                note: 'Stated clearly',
                quoteText: 'need a bakery site',
              },
              {
                category: 'budget',
                label: '50k budget',
                note: 'Claimed',
                quoteText: 'Budget is 50k INR fixed', // Hallucinated!
              },
            ],
            unclear: [],
            missing: [],
            deliverables: ['Bakery website'],
            questions: [],
          }),
          modelUsed: 'mock-gemini-3.5-flash-lite',
        };
      };

      const result = await runBriefPipeline(rawRequest, 'auto', mockProposal);
      const parsed = BriefResultSchema.parse(result);

      assert.ok(parsed.meta.maskedPreview);
      assert.ok(!parsed.meta.maskedPreview.includes(rawEmail));
      assert.ok(!parsed.meta.maskedPreview.includes(rawPhone));
      assert.ok(!parsed.meta.maskedPreview.includes(rawUpi));
      assert.ok(parsed.meta.maskedPreview.includes('[EMAIL_1]'));
      assert.ok(parsed.meta.maskedPreview.includes('[PHONE_1]'));
      assert.ok(parsed.meta.maskedPreview.includes('[UPI_1]'));

      assert.deepEqual(parsed.meta.piiCounts, {
        emails: 1,
        phones: 1,
        upiIds: 1,
      });

      assert.deepEqual(parsed.meta.droppedQuotes, ['Budget is 50k INR fixed']);
      assert.equal(parsed.meta.droppedQuoteCount, 1);
    }
  );

  // 2. Backward compatibility with legacy BriefResult JSON (missing new optional meta fields)
  await check('BriefResultSchema remains backward-compatible with old JSON imports', () => {
    const legacy = makeBaseBrief();
    delete legacy.meta.maskedPreview;
    delete legacy.meta.piiCounts;
    delete legacy.meta.droppedQuotes;
    const parsed = BriefResultSchema.parse(legacy);
    assert.equal(parsed.meta.maskedPreview, undefined);
    assert.equal(parsed.meta.piiCounts, undefined);
    assert.equal(parsed.meta.droppedQuotes, undefined);
  });

  // 3. Deterministic Scope Readiness Score
  await check('computeReadiness scores blocked < needs_answers < ready cleanly', () => {
    const blockedBrief = makeBaseBrief();
    const blockedScore = computeReadiness(blockedBrief);
    assert.equal(blockedScore.status, 'blocked');
    assert.equal(blockedScore.p1OpenCount, 2);

    // Move P1 blockers to confirmed, leave non-blocker revisions unclear
    const now = new Date().toISOString();
    const needsAnswersBrief: BriefResult = {
      ...blockedBrief,
      confirmed: [
        ...blockedBrief.confirmed,
        { ...blockedBrief.missing[0], status: 'confirmed', updatedAt: now },
        { ...blockedBrief.missing[1], status: 'confirmed', updatedAt: now },
      ],
      missing: [],
      questions: [blockedBrief.questions[2]], // only P2 revisions left
    };
    const needsAnswersScore = computeReadiness(needsAnswersBrief);
    assert.equal(needsAnswersScore.status, 'needs_answers');
    assert.equal(needsAnswersScore.p1OpenCount, 0);
    assert.ok(needsAnswersScore.score > blockedScore.score);

    // Confirm everything -> ready with score 100
    const readyBrief: BriefResult = {
      ...needsAnswersBrief,
      confirmed: [
        ...needsAnswersBrief.confirmed,
        { ...needsAnswersBrief.unclear[0], status: 'confirmed', updatedAt: now },
      ],
      unclear: [],
      questions: [],
    };
    const readyScore = computeReadiness(readyBrief);
    assert.equal(readyScore.status, 'ready');
    assert.equal(readyScore.score, 100);
    assert.equal(readyScore.p1OpenCount, 0);
  });

  // 4. WhatsApp Paste-Back Auto-Merge Engine
  await check(
    'runMergeReplyPipeline masks PII, verifies valid reply quotes, downgrades fake quotes, and tags client_answer',
    async () => {
      const brief = makeBaseBrief();
      const rawPhone = '+91 99887 76655';
      const replyText = `Target launch is 15 Jan 2027. Call me on ${rawPhone} if needed. Revisions baad me dekh lenge.`;

      const mockMerge: MergeProposalFn = async ({ maskedReply }) => {
        assert.ok(!maskedReply.includes(rawPhone), 'Raw phone leaked in merge reply!');
        assert.ok(maskedReply.includes('[PHONE_1]'));

        return {
          proposal: MergeProposalSchema.parse({
            updates: [
              {
                itemId: 'm-deadline',
                questionId: 'q-deadline',
                newStatus: 'confirmed',
                answerText: '15 Jan 2027 (contact [PHONE_1])',
                quoteText: 'Target launch is 15 Jan 2027.',
              },
              {
                itemId: 'm-owner',
                questionId: 'q-owner',
                newStatus: 'confirmed',
                answerText: 'Client will send all photos tomorrow',
                quoteText: 'I will send all HD photos by tomorrow morning', // Hallucinated!
              },
            ],
            stillUnansweredQuestionIds: ['q-revisions'],
          }),
          modelUsed: 'mock-gemini-3.5-flash-lite',
        };
      };

      const result = await runMergeReplyPipeline(brief, replyText, mockMerge);

      assert.equal(result.mergeSummary.updatedCount, 2);
      assert.equal(result.mergeSummary.confirmedCount, 1);
      assert.equal(result.mergeSummary.verifiedQuotes, 1);
      assert.equal(result.mergeSummary.droppedQuotes, 1);
      assert.ok(
        result.mergeSummary.replyVagueTerms.some(
          (v) => v.term.toLowerCase() === 'dekh lenge'
        )
      );

      // Valid quote promoted to confirmed with source: 'client_answer' & unmasked phone
      const confirmedDeadline = result.brief.confirmed.find(
        (i) => i.id === 'm-deadline'
      );
      assert.ok(confirmedDeadline);
      assert.equal(confirmedDeadline.source, 'client_answer');
      assert.ok(confirmedDeadline.clientAnswer?.includes(rawPhone));
      assert.equal(confirmedDeadline.quote?.verified, true);

      // Hallucinated quote downgraded to unclear with source: 'client_answer'
      const downgradedOwner = result.brief.unclear.find((i) => i.id === 'm-owner');
      assert.ok(downgradedOwner, 'Unverified reply quote must downgrade to unclear');
      assert.equal(downgradedOwner.source, 'client_answer');
      assert.equal(downgradedOwner.quote?.verified, false);
    }
  );

  // 5. Scope Guard Engine
  await check(
    'runScopeGuardPipeline verifies askQuote + citedLine, flags fake citations, and computes overallVerdict',
    async () => {
      const brief = makeBaseBrief();
      const rawEmail = 'boss@bakery.in';
      const clientMessage = `Please also add full online Razorpay payments and send invoice to ${rawEmail}. Oh and keep the WhatsApp button. Please add API payments for free.`;
      const scopeBrief: BriefResult = {
        ...brief,
        confirmed: [
          ...brief.confirmed,
          {
            ...brief.confirmed[0],
            id: 'c-short',
            label: 'API',
            quote: null,
          },
        ],
      };

      const mockGuard: ScopeGuardProposalFn = async ({ maskedMessage }) => {
        assert.ok(!maskedMessage.includes(rawEmail), 'Raw email leaked in scope guard!');
        assert.ok(maskedMessage.includes('[EMAIL_1]'));

        return {
          proposal: ScopeGuardProposalSchema.parse({
            asks: [
              {
                ask: 'Keep the WhatsApp button',
                askQuote: 'keep the WhatsApp button',
                verdict: 'in_scope',
                citedLine: 'WhatsApp order button',
                citedSource: 'confirmed',
                reason: 'Explicitly listed in confirmed scope.',
              },
              {
                ask: 'Add Razorpay online payments',
                askQuote: 'add full online Razorpay payments',
                verdict: 'out_of_scope',
                citedLine: 'Payment gateway excluded forever', // Fake citation!
                citedSource: 'not_included',
                reason: 'Not included in the agreed 5-page scope.',
              },
              {
                ask: 'Add API payments for free',
                askQuote: 'add API payments for free',
                verdict: 'in_scope',
                citedLine: 'The agreed brief includes API payments for free',
                citedSource: 'confirmed',
                reason: 'The brief says API payments are included.',
              },
            ],
            replies: {
              warm: `Happy to look at payments for [EMAIL_1]! That is outside our current scope, so let's quickly align on timeline.`,
              swap: `We can swap out one page for basic Razorpay setup if you want to keep the budget fixed.`,
              firm: `Razorpay integration is outside the agreed brief. I can send a quick change-request quote to [EMAIL_1].`,
            },
          }),
          modelUsed: 'mock-gemini-3.5-flash-lite',
        };
      };

      const result = await runScopeGuardPipeline(
        scopeBrief,
        clientMessage,
        mockGuard
      );

      assert.equal(result.overallVerdict, 'unclear');

      const inScopeAsk = result.asks[0];
      assert.equal(inScopeAsk.askQuote?.verified, true);
      assert.equal(inScopeAsk.citationVerified, true);

      const outScopeAsk = result.asks[1];
      assert.equal(outScopeAsk.askQuote?.verified, true);
      assert.equal(
        outScopeAsk.citationVerified,
        false,
        'Fabricated citation must be marked citationVerified: false'
      );
      assert.equal(outScopeAsk.verdict, 'unclear');
      assert.ok(
        outScopeAsk.reason.endsWith(
          ' (Citation could not be verified against the brief — please double-check.)'
        )
      );

      const inventedLongCitation = result.asks[2];
      assert.equal(
        inventedLongCitation.citationVerified,
        false,
        'A longer invented citation containing a short real brief line must not verify'
      );
      assert.equal(inventedLongCitation.verdict, 'unclear');
      assert.ok(
        inventedLongCitation.reason.endsWith(
          ' (Citation could not be verified against the brief — please double-check.)'
        )
      );

      // Replies unmasked locally
      assert.ok(result.replies.warm.includes(rawEmail));
      assert.ok(result.replies.firm.includes(rawEmail));
      assert.ok(!result.replies.warm.includes('[EMAIL_1]'));
    }
  );

  console.log(`\nALL ${passed} POWER UPGRADE CHECKS PASSED!`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
