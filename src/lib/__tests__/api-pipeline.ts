import assert from 'node:assert/strict';
import { z } from 'zod';
import { runBriefPipeline, type ProposalFn } from '../pipeline';
import {
  callStructuredGemini,
  LLMProposalSchema,
  REQUEST_TIMEOUT_MS,
  UpstreamLLMError,
} from '../llm';
import { runMergeReplyPipeline, type MergeProposalFn } from '../mergeReply';
import { checkRateLimit, checkRateLimitAsync } from '../rateLimit';
import { BriefResultSchema } from '../schema';
import { runAssistantPipeline, type AssistantProposalFn } from '../assistant';
import { POST as analyzePost } from '../../app/api/analyze/route';
import { POST as assistantPost } from '../../app/api/assistant/route';
import { POST as mergeReplyPost } from '../../app/api/merge-reply/route';
import { POST as scopeGuardPost } from '../../app/api/scope-guard/route';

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

const structuredGeminiTestOptions = {
  systemInstruction: 'Return the requested JSON.',
  userPrompt: 'Return { "ok": true }.',
  responseJsonSchema: {
    type: 'OBJECT',
    properties: { ok: { type: 'BOOLEAN' } },
    required: ['ok'],
  },
  schema: z.object({ ok: z.boolean() }),
  openAISchemaSummary: '',
};

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function withGeminiTestFetch(
  fetcher: typeof fetch,
  run: () => Promise<void>
): Promise<void> {
  const originalFetch = globalThis.fetch;
  const originalGeminiKey = process.env.GEMINI_API_KEY;
  const originalOpenAIKey = process.env.OPENAI_API_KEY;

  process.env.GEMINI_API_KEY = 'test-gemini-key';
  delete process.env.OPENAI_API_KEY;
  globalThis.fetch = fetcher;

  try {
    await run();
  } finally {
    globalThis.fetch = originalFetch;
    if (originalGeminiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalGeminiKey;
    }
    if (originalOpenAIKey === undefined) {
      delete process.env.OPENAI_API_KEY;
    } else {
      process.env.OPENAI_API_KEY = originalOpenAIKey;
    }
  }
}

async function main(): Promise<void> {
  // 1. Full pipeline with PII masking/unmasking, hallucinated quote downgrade,
  //    vague terms detection, checklist enforcement, and strict Zod validation.
  await check(
    'runBriefPipeline masks PII before LLM, unmasks locally, downgrades hallucinated quotes, applies vague terms + checklist',
    async () => {
      const rawEmail = 'owner.ramesh@jaipurbakes.in';
      const rawPhone = '+91 98765 43210';
      const rawUpi = 'ramesh@okaxis';

      const rawRequest = [
        'Bhai ek simple sa modern website chahiye hamari bakery ke liye.',
        `WhatsApp order button lagana hai. Call karo ${rawPhone} ya email ${rawEmail}.`,
        `Advance payment UPI: ${rawUpi}. Jaldi bana dena!`,
      ].join('\n');

      let capturedMaskedText = '';

      const mockProposalFn: ProposalFn = async (maskedText, requestedWorkType) => {
        capturedMaskedText = maskedText;
        assert.equal(requestedWorkType, 'auto');

        // Confirm NO raw PII ever reached the LLM proposal function
        assert.ok(!maskedText.includes(rawEmail), 'Raw email leaked to LLM!');
        assert.ok(!maskedText.includes(rawPhone), 'Raw phone leaked to LLM!');
        assert.ok(!maskedText.includes(rawUpi), 'Raw UPI ID leaked to LLM!');

        // Confirm masked placeholders are present
        assert.ok(maskedText.includes('[EMAIL_1]'));
        assert.ok(maskedText.includes('[PHONE_1]'));
        assert.ok(maskedText.includes('[UPI_1]'));

        const proposal = LLMProposalSchema.parse({
          detectedWorkType: 'website_app',
          confirmed: [
            {
              category: 'features',
              label: 'WhatsApp order button and contact info [PHONE_1]',
              note: 'Client asked for call on [PHONE_1] and email [EMAIL_1]',
              quoteText: `WhatsApp order button lagana hai. Call karo [PHONE_1] ya email [EMAIL_1].`,
            },
            {
              category: 'deadline',
              label: 'Launch in 3 days',
              note: 'Confirmed urgent launch',
              quoteText: 'Deliver the entire site in 3 days flat', // Hallucinated!
            },
          ],
          unclear: [
            {
              category: 'budget',
              label: 'Advance payment via [UPI_1]',
              note: 'Total budget amount not mentioned',
              quoteText: 'Advance payment UPI: [UPI_1].',
            },
          ],
          missing: [],
          deliverables: ['Bakery website with contact [EMAIL_1]'],
          questions: [
            {
              priority: 2,
              question: 'Should we display [PHONE_1] in the website header?',
              options: ['Yes', 'No'],
            },
          ],
        });

        return {
          proposal,
          modelUsed: 'mock-gemini-2.5-flash',
        };
      };

      const result = await runBriefPipeline(rawRequest, 'auto', mockProposalFn);

      // Final output must pass strict BriefResultSchema
      const parsed = BriefResultSchema.parse(result);

      // Sanity check mock ran
      assert.ok(capturedMaskedText.length > 0);

      // Work type resolved from detectedWorkType
      assert.equal(parsed.workType, 'website_app');
      assert.equal(parsed.meta.modelUsed, 'mock-gemini-2.5-flash');

      // Quote verification counts: 2 valid (1 confirmed + 1 unclear), 1 hallucinated dropped
      assert.equal(parsed.meta.verifiedQuoteCount, 2);
      assert.equal(parsed.meta.droppedQuoteCount, 1);

      // Valid confirmed item restored PII and verified quote offsets accurately
      assert.equal(parsed.confirmed.length, 1);
      const confirmedItem = parsed.confirmed[0];
      assert.ok(confirmedItem.label.includes(rawPhone));
      assert.ok(!confirmedItem.label.includes('[PHONE_1]'));
      assert.ok(confirmedItem.note.includes(rawPhone));
      assert.ok(confirmedItem.note.includes(rawEmail));
      assert.equal(confirmedItem.quote?.verified, true);
      assert.equal(
        rawRequest.slice(confirmedItem.quote!.startIndex, confirmedItem.quote!.endIndex),
        confirmedItem.quote!.text
      );

      // Hallucinated confirmed item was downgraded to unclear
      const downgraded = parsed.unclear.find((i) => i.category === 'deadline');
      assert.ok(downgraded, 'Hallucinated confirmed item must move to unclear');
      assert.equal(downgraded.quote?.verified, false);
      assert.ok(
        downgraded.note.includes(
          '(Quote could not be verified in original text — please confirm)'
        )
      );

      // Unclear item, deliverable, and question all unmasked PII locally
      const budgetItem = parsed.unclear.find((i) => i.category === 'budget');
      assert.ok(budgetItem?.label.includes(rawUpi));
      assert.ok(budgetItem?.quote?.verified);
      assert.ok(parsed.deliverables[0].text.includes(rawEmail));
      assert.ok(parsed.questions[0].question.includes(rawPhone));

      // No masked tokens left anywhere in brief content (outside meta.maskedPreview)
      const withoutPreview = {
        ...parsed,
        meta: { ...parsed.meta, maskedPreview: undefined },
      };
      const serialized = JSON.stringify(withoutPreview);
      assert.ok(!serialized.includes('[EMAIL_1]'));
      assert.ok(!serialized.includes('[PHONE_1]'));
      assert.ok(!serialized.includes('[UPI_1]'));

      // meta.maskedPreview intentionally stores ONLY masked text (zero raw PII)
      assert.ok(parsed.meta.maskedPreview?.includes('[EMAIL_1]'));
      assert.ok(parsed.meta.maskedPreview?.includes('[PHONE_1]'));
      assert.ok(parsed.meta.maskedPreview?.includes('[UPI_1]'));
      assert.ok(!parsed.meta.maskedPreview?.includes(rawEmail));
      assert.ok(!parsed.meta.maskedPreview?.includes(rawPhone));
      assert.ok(!parsed.meta.maskedPreview?.includes(rawUpi));

      // Vague terms detected deterministically
      const vagueTerms = parsed.vagueTerms.map((v) => v.term.toLowerCase());
      assert.ok(vagueTerms.includes('simple sa'));
      assert.ok(vagueTerms.includes('modern'));
      assert.ok(vagueTerms.includes('jaldi'));

      // Checklist enforced missing required categories & default exclusions
      assert.ok(
        parsed.missing.some(
          (m) => m.category === 'pages_screens' && m.source === 'checklist_rule'
        )
      );
      assert.ok(
        parsed.missing.some(
          (m) => m.category === 'content_owner' && m.source === 'checklist_rule'
        )
      );
      assert.ok(parsed.notIncluded.length >= 5);
    }
  );

  // 2. Explicit workType overrides detectedWorkType
  await check(
    'runBriefPipeline links LLM questions without relatedItemId to matching open items',
    async () => {
      const mockProposalFn: ProposalFn = async () => ({
        proposal: LLMProposalSchema.parse({
          detectedWorkType: 'general',
          confirmed: [],
          unclear: [
            {
              category: 'deadline',
              label: 'Target launch date',
              note: 'To be confirmed',
              quoteText: null,
            },
          ],
          missing: [],
          deliverables: [],
          questions: [
            {
              priority: 1,
              question: 'When should the launch happen?',
            },
          ],
        }),
        modelUsed: 'mock-model',
      });

      const result = await runBriefPipeline(
        'We need a small project with a launch date.',
        'general',
        mockProposalFn
      );

      assert.equal(result.questions[0]?.relatedItemId, 'item-unclear-1');
      assert.equal(result.unclear[0]?.id, 'item-unclear-1');
    }
  );

  // 3. Explicit workType overrides detectedWorkType
  await check('runBriefPipeline respects explicit requestedWorkType over auto-detection', async () => {
    const mockProposalFn: ProposalFn = async () => ({
      proposal: LLMProposalSchema.parse({
        detectedWorkType: 'general',
        confirmed: [],
        unclear: [],
        missing: [],
        deliverables: ['Logo files'],
        questions: [],
      }),
      modelUsed: 'mock-model',
    });

    const result = await runBriefPipeline(
      'Need a clean logo design ASAP',
      'design',
      mockProposalFn
    );

    assert.equal(result.workType, 'design');
    assert.ok(
      result.missing.some((m) => m.category === 'brand_direction'),
      'Expected design checklist category'
    );
  });

  // 4. Rate limiter blocks request #13 within 60 seconds
  await check('checkRateLimit allows 12 requests and blocks request #13 per IP', () => {
    const testIp = `test-ip-${Date.now()}`;
    const otherIp = `other-ip-${Date.now()}`;

    for (let i = 1; i <= 12; i += 1) {
      const res = checkRateLimit(testIp);
      assert.equal(res.allowed, true, `Request #${i} should be allowed`);
      assert.equal(res.retryAfterSec, 0);
    }

    const blocked = checkRateLimit(testIp);
    assert.equal(blocked.allowed, false, 'Request #13 must be blocked');
    assert.ok(blocked.retryAfterSec >= 1 && blocked.retryAfterSec <= 60);

    // Different IP should still be allowed
    const otherRes = checkRateLimit(otherIp);
    assert.equal(otherRes.allowed, true);
  });

  // 5. Gemini retries transient failures
  await check('Gemini retries temporary 503s and succeeds on the third attempt', async () => {
    let requestCount = 0;
    await withGeminiTestFetch(
      async () => {
        requestCount += 1;
        if (requestCount < 3) {
          return jsonResponse(
            {
              error: {
                code: 503,
                message: 'Temporary high demand',
                status: 'UNAVAILABLE',
              },
            },
            503
          );
        }

        return jsonResponse(
          {
            candidates: [
              {
                content: {
                  parts: [{ text: '{"ok":true}' }],
                  role: 'model',
                },
                finishReason: 'STOP',
                index: 0,
              },
            ],
          },
          200
        );
      },
      async () => {
        const result = await callStructuredGemini(structuredGeminiTestOptions);

        assert.deepEqual(result.data, { ok: true });
        assert.equal(requestCount, 3);
      }
    );
  });

  // 6. Gemini does not retry non-transient failures
  await check('Gemini does not retry non-transient 400 responses', async () => {
    let requestCount = 0;
    await withGeminiTestFetch(
      async () => {
        requestCount += 1;
        return jsonResponse(
          {
            error: {
              code: 400,
              message: 'Invalid request',
              status: 'INVALID_ARGUMENT',
            },
          },
          400
        );
      },
      async () => {
        await assert.rejects(
          callStructuredGemini(structuredGeminiTestOptions),
          UpstreamLLMError
        );

        assert.equal(requestCount, 1);
      }
    );
  });

  // 7. REQUEST_TIMEOUT_MS is raised to 25s
  await check('REQUEST_TIMEOUT_MS is 25000ms for Gemini cold-start resilience', () => {
    assert.equal(REQUEST_TIMEOUT_MS, 25_000);
  });

  // 8. Distributed atomic rate limiter uses Redis INCR + EXPIRE and falls back on outage
  await check('checkRateLimitAsync uses Redis INCR/EXPIRE, blocks #13, and falls back when Redis errors', async () => {
    const originalFetch = globalThis.fetch;
    const originalUrl = process.env.UPSTASH_REDIS_REST_URL;
    const originalToken = process.env.UPSTASH_REDIS_REST_TOKEN;
    const counts = new Map<string, number>();
    const commands: string[][] = [];

    process.env.UPSTASH_REDIS_REST_URL = 'https://mock-upstash.local';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'mock-token';
    globalThis.fetch = async (_url, init) => {
      const cmd = JSON.parse(String(init?.body ?? '[]')) as string[];
      commands.push(cmd);
      if (cmd[0] === 'INCR') {
        const next = (counts.get(cmd[1]) ?? 0) + 1;
        counts.set(cmd[1], next);
        return jsonResponse({ result: next }, 200);
      }
      if (cmd[0] === 'EXPIRE') {
        return jsonResponse({ result: 1 }, 200);
      }
      return jsonResponse({ result: null }, 200);
    };

    try {
      const ip = `redis-ip-${Date.now()}`;
      for (let i = 1; i <= 12; i += 1) {
        const res = await checkRateLimitAsync(ip);
        assert.equal(res.allowed, true);
      }
      const blocked = await checkRateLimitAsync(ip);
      assert.equal(blocked.allowed, false);
      assert.ok(blocked.retryAfterSec >= 1 && blocked.retryAfterSec <= 60);
      assert.equal(commands.filter((c) => c[0] === 'EXPIRE').length, 1);

      // Simulate Redis outage -> falls back gracefully to in-memory limiter
      globalThis.fetch = async () => {
        throw new Error('ECONNREFUSED');
      };
      const fallbackRes = await checkRateLimitAsync(`fallback-ip-${Date.now()}`);
      assert.equal(fallbackRes.allowed, true);
    } finally {
      globalThis.fetch = originalFetch;
      if (originalUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
      else process.env.UPSTASH_REDIS_REST_URL = originalUrl;
      if (originalToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
      else process.env.UPSTASH_REDIS_REST_TOKEN = originalToken;
    }
  });

  // 9. API routes return clean 400 JSON errors on empty, malformed, and oversized bodies
  await check('analyze, merge-reply, and scope-guard return 400 JSON on empty, malformed, and oversized bodies', async () => {
    const routes = [
      { name: 'analyze', handler: analyzePost, maxBytes: 128_000 },
      { name: 'merge-reply', handler: mergeReplyPost, maxBytes: 256_000 },
      { name: 'scope-guard', handler: scopeGuardPost, maxBytes: 256_000 },
    ];

    for (const route of routes) {
      const cases = [
        { label: 'empty', body: '' },
        { label: 'malformed', body: '{bad json' },
        { label: 'oversized', body: JSON.stringify({ data: 'x'.repeat(route.maxBytes + 100) }) },
      ];

      for (let i = 0; i < cases.length; i += 1) {
        const testCase = cases[i];
        const req = new Request(`http://localhost/api/${route.name}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-forwarded-for': `bad-input-${route.name}-${i}-${Date.now()}`,
          },
          body: testCase.body,
        });
        const res = await route.handler(req);
        assert.equal(res.status, 400, `${route.name} (${testCase.label}) should return 400`);
        const json = (await res.json()) as { error?: unknown };
        assert.equal(typeof json.error, 'string');
      }
    }
  });

  // 10. Merge reply matches messy replies via questionItemMatcher ONLY when quote is verified
  await check('runMergeReplyPipeline matches mismatched IDs via questionItemMatcher only for verified quotes', async () => {
    const baseBrief = BriefResultSchema.parse({
      workType: 'website_app',
      originalRequest: 'Need a bakery website.',
      confirmed: [],
      unclear: [
        {
          id: 'item-deadline-1',
          category: 'deadline',
          label: 'Target launch deadline',
          status: 'unclear',
          note: 'To be confirmed',
          quote: null,
          source: 'original_request',
          updatedAt: new Date().toISOString(),
        },
      ],
      missing: [],
      vagueTerms: [],
      deliverables: [],
      notIncluded: [],
      questions: [
        {
          id: 'q-deadline',
          priority: 1,
          question: 'When should the launch happen?',
        },
      ],
      meta: {
        createdAt: new Date().toISOString(),
        verifiedQuoteCount: 0,
        droppedQuoteCount: 0,
      },
    });

    const verifiedMergeFn: MergeProposalFn = async () => ({
      proposal: {
        updates: [
          {
            itemId: 'wrong-id-999',
            questionId: 'q-deadline',
            newStatus: 'confirmed',
            answerText: 'Launch on 15 January',
            quoteText: 'launch on 15 January',
          },
        ],
        stillUnansweredQuestionIds: [],
      },
      modelUsed: 'mock-merge',
    });

    const verifiedResult = await runMergeReplyPipeline(
      baseBrief,
      'Okay we can launch on 15 January confirmed.',
      verifiedMergeFn
    );
    assert.equal(verifiedResult.mergeSummary.updatedCount, 1);
    assert.equal(verifiedResult.mergeSummary.confirmedCount, 1);
    assert.equal(verifiedResult.brief.confirmed[0]?.id, 'item-deadline-1');

    const unverifiedMergeFn: MergeProposalFn = async () => ({
      proposal: {
        updates: [
          {
            itemId: 'wrong-id-999',
            questionId: 'q-deadline',
            newStatus: 'confirmed',
            answerText: 'Launch tomorrow',
            quoteText: 'completely invented quote not in reply',
          },
        ],
        stillUnansweredQuestionIds: [],
      },
      modelUsed: 'mock-merge',
    });

    const unverifiedResult = await runMergeReplyPipeline(
      baseBrief,
      'Thanks, I will check and reply later.',
      unverifiedMergeFn
    );
    assert.equal(unverifiedResult.mergeSummary.confirmedCount, 0);
    assert.equal(unverifiedResult.mergeSummary.droppedQuotes, 1);
    assert.equal(unverifiedResult.brief.confirmed.length, 0);
    // Original open item must NOT be overwritten by an unverified quote fallback
    const originalItem = unverifiedResult.brief.unclear.find((i) => i.id === 'item-deadline-1');
    assert.ok(originalItem);
    assert.equal(originalItem.clientAnswer, undefined);
  });

  // 11. Assistant Co-Pilot masks PII before LLM and rejects empty questions with 400
  await check('runAssistantPipeline masks PII before LLM and /api/assistant rejects empty questions with 400', async () => {
    const rawPhone = '+91 98765 44556';
    const rawEmail = 'client@copilotdemo.in';
    const rawUpi = 'demo@okicici';
    let seenChat = '';
    let seenQuestion = '';

    const mockAssistantFn: AssistantProposalFn = async ({
      maskedChat,
      maskedQuestion,
    }) => {
      seenChat = maskedChat;
      seenQuestion = maskedQuestion;
      assert.ok(!maskedChat.includes(rawPhone));
      assert.ok(!maskedChat.includes(rawEmail));
      assert.ok(!maskedQuestion.includes(rawUpi));
      assert.ok(maskedChat.includes('[PHONE_1]'));
      assert.ok(maskedChat.includes('[EMAIL_1]'));
      assert.ok(maskedQuestion.includes('[UPI_1]'));
      return {
        proposal: {
          answer: 'Budget is Not mentioned in chat. Contact shared at [PHONE_1].',
          suggestedReply: 'Thanks! Before we start, could you share your target budget and email [EMAIL_1]?',
          tone: 'warm',
        },
        modelUsed: 'mock-assistant',
      };
    };

    const res = await runAssistantPipeline(
      {
        chatText: `Need website soon. Call ${rawPhone} or mail ${rawEmail}.`,
        question: `Should I share advance UPI ${rawUpi}?`,
        workType: 'website_app',
      },
      mockAssistantFn
    );
    assert.ok(seenChat.length > 0 && seenQuestion.length > 0);
    assert.ok(res.answer.includes(rawPhone));
    assert.ok(res.suggestedReply.includes(rawEmail));
    assert.equal(res.tone, 'warm');

    const emptyQuestionRes = await assistantPost(
      new Request('http://localhost/api/assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': `assistant-empty-${Date.now()}`,
        },
        body: JSON.stringify({ chatText: 'Need a logo.', question: '   ' }),
      })
    );
    assert.equal(emptyQuestionRes.status, 400);
    const errJson = (await emptyQuestionRes.json()) as { error?: unknown };
    assert.equal(typeof errJson.error, 'string');

    const malformedRes = await assistantPost(
      new Request('http://localhost/api/assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': `assistant-bad-${Date.now()}`,
        },
        body: '{invalid json',
      })
    );
    assert.equal(malformedRes.status, 400);
  });

  console.log(`\nALL ${passed} API PIPELINE CHECKS PASSED!`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
