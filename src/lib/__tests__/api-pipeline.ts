import assert from 'node:assert/strict';
import { z } from 'zod';
import { runBriefPipeline, type ProposalFn } from '../pipeline';
import {
  callStructuredGemini,
  LLMProposalSchema,
  UpstreamLLMError,
} from '../llm';
import { checkRateLimit } from '../rateLimit';
import { BriefResultSchema } from '../schema';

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

  console.log(`\nALL ${passed} API PIPELINE CHECKS PASSED!`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
