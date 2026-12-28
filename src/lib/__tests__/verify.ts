import assert from 'node:assert/strict';
import { maskPII, unmaskPII } from '../maskPII';
import { verifyBriefItems, verifyQuote } from '../verifyQuotes';
import { detectVagueTerms } from '../detectVagueTerms';
import { applyWorkTypeChecklist, WORK_TYPE_CHECKLISTS } from '../checklists';
import { buildMarkdownBrief, buildWhatsAppQuestions } from '../formatter';
import { SAMPLE_REQUESTS } from '../samples';
import { BriefResultSchema, type BriefItem, type BriefResult } from '../schema';

let passed = 0;

function check(name: string, fn: () => void): void {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

// ---------------------------------------------------------------------------
// 1. maskPII & unmaskPII
// ---------------------------------------------------------------------------
check('maskPII masks emails, UPI IDs (including phone@handle), and EN/IN/US phones without collision', () => {
  const input =
    'Contact me at dev@example.com or dev@example.com. Pay via name@okaxis, user@upi, or 9876543210@ybl. ' +
    'Phones: +91 98765 43210, 9876543210, and +1-555-234-5678. Launch date: 2026-12-20.';

  const { maskedText, tokenMap } = maskPII(input);

  // Emails masked & deduplicated
  assert.equal(tokenMap['[EMAIL_1]'], 'dev@example.com');
  assert.equal(tokenMap['[EMAIL_2]'], undefined);
  assert.ok(!maskedText.includes('dev@example.com'));

  // UPI IDs masked cleanly before phone numbers
  assert.equal(tokenMap['[UPI_1]'], 'name@okaxis');
  assert.equal(tokenMap['[UPI_2]'], 'user@upi');
  assert.equal(tokenMap['[UPI_3]'], '9876543210@ybl');
  assert.ok(!maskedText.includes('9876543210@ybl'));
  assert.ok(!maskedText.includes('name@okaxis'));
  assert.ok(!maskedText.includes('user@upi'));

  // Phones masked
  assert.equal(tokenMap['[PHONE_1]'], '+91 98765 43210');
  assert.equal(tokenMap['[PHONE_2]'], '9876543210');
  assert.equal(tokenMap['[PHONE_3]'], '+1-555-234-5678');
  assert.ok(!maskedText.includes('+91 98765 43210'));
  assert.ok(!maskedText.includes('+1-555-234-5678'));

  // ISO date preserved
  assert.ok(maskedText.includes('2026-12-20'), 'ISO date should not be masked as phone');

  // Round-trip unmask restores exact original text
  assert.equal(unmaskPII(maskedText, tokenMap), input);
});

check('maskPII masks sample 2 Hinglish phone and email and round-trips cleanly', () => {
  const sample2 = SAMPLE_REQUESTS[1];
  const { maskedText, tokenMap } = maskPII(sample2.text);

  assert.ok(!maskedText.includes('+91 98765 43210'));
  assert.ok(!maskedText.includes('ramesh.sharma@jaipurbakes.in'));
  assert.ok(maskedText.includes('[PHONE_1]'));
  assert.ok(maskedText.includes('[EMAIL_1]'));
  assert.equal(unmaskPII(maskedText, tokenMap), sample2.text);
});

// ---------------------------------------------------------------------------
// 2. verifyQuote
// ---------------------------------------------------------------------------
check('verifyQuote performs exact case-insensitive match with accurate offsets', () => {
  const original = 'Build a Modern Website quickly';
  const span = verifyQuote('modern website', original);

  assert.equal(span.verified, true);
  assert.equal(span.text, 'Modern Website');
  assert.equal(span.startIndex, 8);
  assert.equal(span.endIndex, 22);
  assert.equal(original.slice(span.startIndex, span.endIndex), span.text);
});

check('verifyQuote normalizes whitespace, newlines, curly quotes, and dashes back to original offsets', () => {
  const original = 'We need a “fast”\n  landing   page — before   Friday’s launch.';
  const normalizedQuote = 'a "fast" landing page - before Friday\'s launch.';
  const span = verifyQuote(normalizedQuote, original);

  assert.equal(span.verified, true);
  assert.equal(span.text, 'a “fast”\n  landing   page — before   Friday’s launch.');
  assert.equal(original.slice(span.startIndex, span.endIndex), span.text);
});

check('verifyQuote rejects hallucinated quotes with -1 indices', () => {
  const original = 'Build a modern website quickly';
  const span = verifyQuote('Include full payment gateway integration', original);

  assert.equal(span.verified, false);
  assert.equal(span.startIndex, -1);
  assert.equal(span.endIndex, -1);
  assert.equal(span.text, 'Include full payment gateway integration');
});

// ---------------------------------------------------------------------------
// 3. verifyBriefItems (downgrading hallucinated confirmed item)
// ---------------------------------------------------------------------------
check('verifyBriefItems downgrades hallucinated confirmed quote to unclear and counts correctly', () => {
  const original = SAMPLE_REQUESTS[1].text;
  const now = new Date().toISOString();

  const items: BriefItem[] = [
    {
      id: 'item-valid',
      category: 'features',
      label: 'WhatsApp order button & menu display',
      status: 'confirmed',
      note: 'Explicitly requested',
      quote: {
        text: 'Menu dikhana hai aur WhatsApp order button lagana hai',
        startIndex: -1,
        endIndex: -1,
        verified: false,
      },
      source: 'original_request',
      updatedAt: now,
    },
    {
      id: 'item-hallucinated',
      category: 'deadline',
      label: 'Launch in 48 hours',
      status: 'confirmed',
      note: 'Strict timeline',
      quote: {
        text: 'Need it completed in 48 hours guaranteed',
        startIndex: -1,
        endIndex: -1,
        verified: false,
      },
      source: 'original_request',
      updatedAt: now,
    },
    {
      id: 'item-no-quote',
      category: 'content_owner',
      label: 'Who provides bakery photos',
      status: 'missing',
      note: 'To be confirmed',
      quote: null,
      source: 'checklist_rule',
      updatedAt: now,
    },
  ];

  const { verifiedItems, verifiedCount, droppedCount } = verifyBriefItems(
    items,
    original
  );

  assert.equal(verifiedCount, 1);
  assert.equal(droppedCount, 1);

  const valid = verifiedItems[0];
  assert.equal(valid.status, 'confirmed');
  assert.equal(valid.quote?.verified, true);
  assert.equal(
    original.slice(valid.quote!.startIndex, valid.quote!.endIndex),
    valid.quote!.text
  );

  const hallucinated = verifiedItems[1];
  assert.equal(hallucinated.status, 'unclear');
  assert.equal(hallucinated.quote?.verified, false);
  assert.ok(
    hallucinated.note.includes(
      '(Quote could not be verified in original text — please confirm)'
    )
  );

  const noQuote = verifiedItems[2];
  assert.equal(noQuote.status, 'missing');
  assert.equal(noQuote.quote, null);
});

// ---------------------------------------------------------------------------
// 4. detectVagueTerms (word boundaries, EN + Hinglish, non-overlapping)
// ---------------------------------------------------------------------------
check('detectVagueTerms respects word boundaries and prefers multi-word phrases', () => {
  const tricky =
    'A breakfast site should load fast, stay simple sa, avoid being budget-friendly etc.';
  const flags = detectVagueTerms(tricky);
  const terms = flags.map((f) => f.term.toLowerCase());

  assert.ok(!terms.includes('fast') || flags.filter((f) => f.term.toLowerCase() === 'fast').length === 1);
  // Ensure none of the matches overlap `breakfast`
  for (const f of flags) {
    assert.equal(tricky.slice(f.startIndex, f.endIndex), f.term);
    assert.ok(!f.term.toLowerCase().includes('break'));
  }
  assert.ok(terms.includes('fast'));
  assert.ok(terms.includes('simple sa'));
  assert.ok(!terms.includes('simple'), 'simple should not overlap simple sa');
  assert.ok(terms.includes('budget-friendly'));
  assert.ok(terms.includes('etc'));
});

check('detectVagueTerms flags conditional EN and Hinglish asks as unclear', () => {
  const conditional =
    'Add online payment gateway if possible. Agar ho sake to dark mode bhi, ya ho sake to blog maybe, possibly newsletter.';
  const flags = detectVagueTerms(conditional);
  const terms = flags.map((f) => f.term.toLowerCase());

  for (const expected of [
    'if possible',
    'agar ho sake',
    'ho sake to',
    'maybe',
    'possibly',
  ]) {
    assert.ok(terms.includes(expected), `Expected conditional term "${expected}" to be flagged`);
  }

  for (const f of flags) {
    assert.equal(conditional.slice(f.startIndex, f.endIndex), f.term);
  }
});

// ---------------------------------------------------------------------------
// 5. End-to-end deterministic pipeline on all 3 samples
// ---------------------------------------------------------------------------
for (const sample of SAMPLE_REQUESTS) {
  check(`End-to-end pipeline + Zod validation + formatters for ${sample.id}`, () => {
    const now = new Date().toISOString();

    // Step A: Mask & unmask PII
    const { maskedText, tokenMap } = maskPII(sample.text);
    assert.equal(unmaskPII(maskedText, tokenMap), sample.text);

    // Step B: Detect vague terms
    const vagueTerms = detectVagueTerms(sample.text);
    assert.ok(vagueTerms.length >= 2, `Expected vague terms in ${sample.id}`);
    for (let i = 0; i < vagueTerms.length; i += 1) {
      const f = vagueTerms[i];
      assert.equal(sample.text.slice(f.startIndex, f.endIndex), f.term);
      if (i > 0) {
        assert.ok(
          f.startIndex >= vagueTerms[i - 1].endIndex,
          'Vague term matches must be non-overlapping and sorted'
        );
      }
    }

    // Step C: Mock proposed items (including 1 valid quote + 1 hallucinated quote)
    const validQuoteText =
      sample.id === 'sample-modern-website'
        ? 'modern website'
        : sample.id === 'sample-hinglish-bakery'
          ? 'WhatsApp order button lagana hai'
          : 'Instagram post templates';

    const proposedItems: BriefItem[] = [
      {
        id: `${sample.id}-c1`,
        category: 'deliverable',
        label: `Primary deliverable for ${sample.title}`,
        status: 'confirmed',
        note: 'From client message',
        quote: {
          text: validQuoteText,
          startIndex: -1,
          endIndex: -1,
          verified: false,
        },
        source: 'original_request',
        updatedAt: now,
      },
      {
        id: `${sample.id}-c2`,
        category: 'revisions',
        label: 'Unlimited revisions included',
        status: 'confirmed',
        note: 'Claimed by model',
        quote: {
          text: 'unlimited free revisions forever',
          startIndex: -1,
          endIndex: -1,
          verified: false,
        },
        source: 'original_request',
        updatedAt: now,
      },
    ];

    const { verifiedItems, verifiedCount, droppedCount } = verifyBriefItems(
      proposedItems,
      sample.text
    );

    assert.equal(verifiedCount, 1);
    assert.equal(droppedCount, 1);

    const confirmed = verifiedItems.filter((i) => i.status === 'confirmed');
    const unclear = verifiedItems.filter((i) => i.status === 'unclear');
    const missing = verifiedItems.filter((i) => i.status === 'missing');

    const draftBrief: BriefResult = {
      workType: sample.workType,
      originalRequest: sample.text,
      confirmed,
      unclear,
      missing,
      vagueTerms,
      deliverables: [
        {
          id: `${sample.id}-d1`,
          text: validQuoteText,
          checked: true,
          source: 'original_request',
        },
        {
          id: `${sample.id}-d2`,
          text: 'Final handover package',
          checked: false,
          source: 'checklist_rule',
        },
      ],
      notIncluded: [
        {
          id: `${sample.id}-custom-excl`,
          text: 'GST / applicable taxes', // intentional duplicate to test dedup
          includedInDefault: true,
        },
      ],
      questions: [],
      meta: {
        createdAt: now,
        verifiedQuoteCount: verifiedCount,
        droppedQuoteCount: droppedCount,
        modelUsed: 'mock-proposal',
      },
    };

    // Step D: Apply checklist rules twice to confirm idempotency & deduplication
    const finalBrief = applyWorkTypeChecklist(draftBrief);
    const twiceApplied = applyWorkTypeChecklist(finalBrief);

    assert.equal(
      twiceApplied.missing.length,
      finalBrief.missing.length,
      'applyWorkTypeChecklist should be idempotent for missing items'
    );
    assert.equal(
      twiceApplied.notIncluded.length,
      finalBrief.notIncluded.length,
      'applyWorkTypeChecklist should deduplicate exclusions'
    );
    assert.equal(
      twiceApplied.questions.length,
      finalBrief.questions.length,
      'applyWorkTypeChecklist should not duplicate questions'
    );

    // Every default exclusion exists once
    const expectedExclusions = WORK_TYPE_CHECKLISTS[sample.workType].defaultExclusions;
    for (const ex of expectedExclusions) {
      const matches = finalBrief.notIncluded.filter(
        (item) => item.text.toLowerCase() === ex.toLowerCase()
      );
      assert.equal(matches.length, 1, `Expected single exclusion "${ex}"`);
    }

    // Every newly added missing item has a checklist_rule source & linked question
    const addedMissing = finalBrief.missing.filter(
      (m) => m.source === 'checklist_rule'
    );
    assert.ok(addedMissing.length > 0);
    for (const m of addedMissing) {
      assert.equal(m.quote, null);
      assert.equal(m.note, 'To be confirmed');
      const linkedQ = finalBrief.questions.find((q) => q.relatedItemId === m.id);
      assert.ok(linkedQ, `Missing linked question for ${m.id}`);
      assert.ok(
        linkedQ.options && linkedQ.options.length > 0,
        `Missing tap-to-answer options for ${m.id}`
      );
    }

    // Zod strict validation
    const parsed = BriefResultSchema.parse(finalBrief);
    assert.equal(parsed.workType, sample.workType);

    // Formatters
    const whatsapp = buildWhatsAppQuestions(parsed);
    const markdown = buildMarkdownBrief(parsed);

    assert.ok(whatsapp.includes('1. '));
    assert.ok(whatsapp.includes('(Key)'));
    assert.ok(markdown.includes('## Confirmed'));
    assert.ok(markdown.includes('## Unclear (Needs Confirmation)'));
    assert.ok(markdown.includes('## Missing (To Be Confirmed)'));
    assert.ok(markdown.includes('- [x] '));
    assert.ok(markdown.includes('- [ ] '));
    assert.ok(markdown.includes('## Not Included'));
    assert.ok(markdown.includes('## Open Questions'));

    // Ensure P1 questions appear before P3 in WhatsApp output
    const sortedQs = [...parsed.questions].sort((a, b) => a.priority - b.priority);
    const firstQIdx = whatsapp.indexOf(sortedQs[0].question);
    const lastQIdx = whatsapp.indexOf(sortedQs[sortedQs.length - 1].question);
    assert.ok(firstQIdx < lastQIdx, 'Questions must be sorted by priority 1 -> 2 -> 3');

    console.log(`\n--- [${sample.id}] Summary ---`);
    console.log(`Vague terms (${vagueTerms.length}): ${vagueTerms.map((v) => v.term).join(', ')}`);
    console.log(`Quotes: ${verifiedCount} verified, ${droppedCount} dropped/downgraded`);
    console.log(`Missing checklist items added: ${addedMissing.length}`);
    console.log(`WhatsApp message preview:\n${whatsapp.split('\n').slice(0, 6).join('\n')}\n...`);
  });
}

// ---------------------------------------------------------------------------
// 6. Verify timeline alias satisfies deadline rule
// ---------------------------------------------------------------------------
check('applyWorkTypeChecklist treats timeline category as covering deadline', () => {
  const now = new Date().toISOString();
  const brief: BriefResult = {
    workType: 'website_app',
    originalRequest: 'Launch by 30 Jan',
    confirmed: [
      {
        id: 't1',
        category: 'timeline',
        label: 'Target date 30 Jan',
        status: 'confirmed',
        note: 'Explicit date',
        quote: { text: '30 Jan', startIndex: 10, endIndex: 16, verified: true },
        source: 'original_request',
        updatedAt: now,
      },
    ],
    unclear: [],
    missing: [],
    vagueTerms: [],
    deliverables: [],
    notIncluded: [],
    questions: [],
    meta: { createdAt: now, verifiedQuoteCount: 1, droppedQuoteCount: 0 },
  };

  const result = applyWorkTypeChecklist(brief);
  const hasDuplicateDeadline = result.missing.some(
    (m) => m.category === 'deadline'
  );
  assert.equal(hasDuplicateDeadline, false);
});

console.log(`\nALL ${passed} VERIFICATION CHECKS PASSED!`);
