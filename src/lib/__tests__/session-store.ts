import assert from 'node:assert/strict';
import { GET as getClientSessionRoute } from '../../app/api/client/[clientId]/route';
import { POST as postClientAnswersRoute } from '../../app/api/client/[clientId]/answer/route';
import { applyWorkTypeChecklist } from '../checklists';
import type { BriefResult } from '../schema';
import { SESSION_ID_REGEX } from '../sessionSchema';
import {
  createSession,
  deleteSessionByEditId,
  getPublicClientSession,
  getSessionByEditId,
  submitClientAnswers,
  updateSessionBrief,
} from '../sessionStore';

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

function makeSampleBrief(): BriefResult {
  const now = new Date().toISOString();
  const base: BriefResult = {
    workType: 'website_app',
    originalRequest: 'Need a modern website quickly',
    confirmed: [
      {
        id: 'c1',
        category: 'deliverable',
        label: 'Website',
        status: 'confirmed',
        note: 'Requested directly',
        quote: {
          text: 'website',
          startIndex: 14,
          endIndex: 21,
          verified: true,
        },
        source: 'original_request',
        updatedAt: now,
      },
    ],
    unclear: [
      {
        id: 'u1',
        category: 'deadline',
        label: 'Timeline',
        status: 'unclear',
        note: 'Client said quickly',
        quote: {
          text: 'quickly',
          startIndex: 22,
          endIndex: 29,
          verified: true,
        },
        source: 'original_request',
        updatedAt: now,
      },
    ],
    missing: [],
    vagueTerms: [],
    deliverables: [
      {
        id: 'd1',
        text: 'Responsive landing page',
        checked: false,
        source: 'original_request',
      },
    ],
    notIncluded: [],
    questions: [
      {
        id: 'q-unclear-deadline',
        priority: 1,
        question: 'What exact delivery date do you need?',
        relatedItemId: 'u1',
        options: ['1 week', '2 weeks'],
      },
    ],
    meta: {
      createdAt: now,
      verifiedQuoteCount: 2,
      droppedQuoteCount: 0,
      modelUsed: 'mock-model',
    },
  };

  return applyWorkTypeChecklist(base);
}

async function main(): Promise<void> {
  // Ensure tests always use in-memory fallback cleanly
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;

  const brief = makeSampleBrief();
  const pagesQuestion = brief.questions.find(
    (q) => q.relatedItemId && q.relatedItemId.includes('pages_screens')
  );
  const contentQuestion = brief.questions.find(
    (q) => q.relatedItemId && q.relatedItemId.includes('content_owner')
  );
  assert.ok(pagesQuestion && pagesQuestion.relatedItemId);
  assert.ok(contentQuestion && contentQuestion.relatedItemId);

  const created = await createSession(brief);

  await check('createSession generates distinct 32-char hex editId and clientId', () => {
    assert.match(created.editId, SESSION_ID_REGEX);
    assert.match(created.clientId, SESSION_ID_REGEX);
    assert.notEqual(created.editId, created.clientId);
    assert.equal(created.clientConfirmedAt, null);
  });

  await check('getPublicClientSession strictly omits editId', async () => {
    const pub = await getPublicClientSession(created.clientId);
    assert.ok(pub);
    assert.equal('editId' in pub, false);
    assert.equal('ownerHandleHash' in pub, false);
    assert.ok(!JSON.stringify(pub).includes(created.editId));
    assert.equal(pub.clientId, created.clientId);
  });

  await check('client GET and answer POST omit edit and workspace ownership fields', async () => {
    const params = Promise.resolve({ clientId: created.clientId });
    const getResponse = await getClientSessionRoute(
      new Request(`http://localhost/api/client/${created.clientId}`),
      { params }
    );
    assert.equal(getResponse.status, 200);
    const getBody: unknown = await getResponse.json();
    assert.ok(getBody !== null && typeof getBody === 'object');
    assert.equal('editId' in getBody, false);
    assert.equal('ownerHandleHash' in getBody, false);

    const postResponse = await postClientAnswersRoute(
      new Request(`http://localhost/api/client/${created.clientId}/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: [], confirm: false }),
      }),
      { params }
    );
    assert.equal(postResponse.status, 200);
    const postBody: unknown = await postResponse.json();
    assert.ok(postBody !== null && typeof postBody === 'object');
    assert.equal('editId' in postBody, false);
    assert.equal('ownerHandleHash' in postBody, false);
  });

  await check('client GET and answer POST mask raw PII across entire public payload (including quotes)', async () => {
    const rawEmail = 'judge@example.com';
    const rawPhone = '9876543210';
    const rawUpi = 'judge@okaxis';
    const piiSession = await createSession({
      ...brief,
      originalRequest: `Contact ${rawEmail} or ${rawPhone}; pay via ${rawUpi}.`,
      confirmed: [
        {
          ...brief.confirmed[0],
          label: `Contact info ${rawEmail}`,
          note: `Call ${rawPhone}`,
          quote: {
            text: `Contact ${rawEmail} or ${rawPhone}; pay via ${rawUpi}.`,
            startIndex: 0,
            endIndex: 52,
            verified: true,
          },
        },
      ],
      unclear: [
        {
          ...brief.unclear[0],
          label: `UPI advance to ${rawUpi}`,
          note: `Confirm with ${rawEmail}`,
          quote: {
            text: `pay via ${rawUpi}`,
            startIndex: 35,
            endIndex: 52,
            verified: true,
          },
        },
      ],
      deliverables: [
        {
          id: 'd-pii',
          text: `Show ${rawPhone} and ${rawEmail} in footer`,
          checked: false,
          source: 'original_request',
        },
      ],
      notIncluded: [
        {
          id: 'ex-pii',
          text: `No direct transfer to ${rawUpi}`,
          includedInDefault: false,
        },
      ],
      questions: [
        {
          id: 'q-pii',
          priority: 1,
          question: `Should we display ${rawPhone} or ${rawEmail}?`,
          relatedItemId: 'u1',
          options: [`Use ${rawPhone}`, `Use ${rawUpi}`],
        },
      ],
    });

    const params = Promise.resolve({ clientId: piiSession.clientId });
    const getResponse = await getClientSessionRoute(
      new Request(`http://localhost/api/client/${piiSession.clientId}`),
      { params }
    );
    assert.equal(getResponse.status, 200);
    const getPayload = JSON.stringify(await getResponse.json());
    for (const rawValue of [rawEmail, rawPhone, rawUpi]) {
      assert.equal(getPayload.includes(rawValue), false, `GET leaked raw PII: ${rawValue}`);
    }

    const postResponse = await postClientAnswersRoute(
      new Request(`http://localhost/api/client/${piiSession.clientId}/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          answers: [{ questionId: 'q-pii', value: `Call ${rawPhone}`, isNotSure: false }],
          confirm: false,
        }),
      }),
      { params }
    );
    assert.equal(postResponse.status, 200);
    const postPayload = JSON.stringify(await postResponse.json());
    for (const rawValue of [rawEmail, rawPhone, rawUpi]) {
      assert.equal(postPayload.includes(rawValue), false, `POST leaked raw PII: ${rawValue}`);
    }

    // Stored owner session remains unmasked
    const ownerSession = await getSessionByEditId(piiSession.editId);
    assert.ok(ownerSession?.brief.confirmed[0].quote?.text.includes(rawPhone));

    await deleteSessionByEditId(piiSession.editId);
  });

  await check('vague client answers like "soon" and "jaldi" stay in unclear, never confirmed', async () => {
    const vagueSession = await createSession(brief);
    const saved = await submitClientAnswers(
      vagueSession.clientId,
      [
        {
          questionId: 'q-unclear-deadline',
          value: 'soon',
          isNotSure: false,
        },
      ],
      false
    );
    assert.ok(saved);
    assert.equal(saved.brief.confirmed.some((i) => i.id === 'u1'), false);
    const unclearItem = saved.brief.unclear.find((i) => i.id === 'u1');
    assert.ok(unclearItem, 'Vague answer "soon" must remain in unclear');
    assert.equal(unclearItem.status, 'unclear');
    assert.match(unclearItem.note, /vague term 'soon'/);

    await deleteSessionByEditId(vagueSession.editId);
  });

  await check('updateSessionBrief persists freelancer edits', async () => {
    const updatedBrief: BriefResult = {
      ...created.brief,
      deliverables: [
        ...created.brief.deliverables,
        {
          id: 'd2',
          text: 'Contact form',
          checked: false,
          source: 'freelancer_edit',
        },
      ],
    };

    const updated = await updateSessionBrief(created.editId, updatedBrief);
    assert.ok(updated);
    assert.equal(updated.brief.deliverables.length, 2);

    const fetched = await getSessionByEditId(created.editId);
    assert.equal(fetched?.brief.deliverables.length, 2);
  });

  await check('submitClientAnswers handles clear answers, isNotSure, and confirmation flag', async () => {
    // Step 1: Save draft answers without confirming
    const draftSaved = await submitClientAnswers(
      created.clientId,
      [
        {
          questionId: pagesQuestion.id,
          value: '3–5 pages',
          isNotSure: false,
        },
        {
          questionId: contentQuestion.id,
          value: '',
          isNotSure: true,
        },
        {
          questionId: 'q-unclear-deadline',
          value: 'Need to ask co-founder',
          isNotSure: true,
        },
      ],
      false
    );

    assert.ok(draftSaved);
    assert.equal('editId' in draftSaved, false);
    assert.equal(draftSaved.clientConfirmedAt, null);

    // Clear answer promotes missing item -> confirmed with source: 'client_answer'
    const promotedPages = draftSaved.brief.confirmed.find(
      (i) => i.id === pagesQuestion.relatedItemId
    );
    assert.ok(promotedPages, 'Clear answer should promote item to confirmed');
    assert.equal(promotedPages.source, 'client_answer');
    assert.equal(promotedPages.clientAnswer, '3–5 pages');

    // isNotSure keeps missing item in missing with source: 'client_answer'
    const unsureContent = draftSaved.brief.missing.find(
      (i) => i.id === contentQuestion.relatedItemId
    );
    assert.ok(unsureContent, 'isNotSure should keep missing item in missing');
    assert.equal(unsureContent.source, 'client_answer');
    assert.equal(unsureContent.clientAnswer, 'Not sure yet');

    // isNotSure keeps unclear item in unclear with source: 'client_answer'
    const unsureDeadline = draftSaved.brief.unclear.find((i) => i.id === 'u1');
    assert.ok(unsureDeadline, 'isNotSure should keep unclear item in unclear');
    assert.equal(unsureDeadline.source, 'client_answer');
    assert.ok(unsureDeadline.clientAnswer?.includes('Not sure'));

    // Step 2: Confirm project details
    const confirmed = await submitClientAnswers(created.clientId, [], true);
    assert.ok(confirmed);
    assert.ok(confirmed.clientConfirmedAt, 'clientConfirmedAt must be set');
  });

  await check('blank resubmission clears a prior client answer and reopens the item', async () => {
    const blankSession = await createSession(brief);
    const deadlineQuestion = blankSession.brief.questions.find(
      (question) => question.relatedItemId === 'u1'
    );
    assert.ok(deadlineQuestion);

    const answered = await submitClientAnswers(
      blankSession.clientId,
      [
        {
          questionId: deadlineQuestion.id,
          value: 'Next Friday',
          isNotSure: false,
        },
      ],
      false
    );
    assert.ok(answered);
    assert.ok(
      answered.brief.confirmed.some((item) => item.id === 'u1'),
      'The first answer should confirm the item'
    );

    const cleared = await submitClientAnswers(
      blankSession.clientId,
      [
        {
          questionId: deadlineQuestion.id,
          value: '   ',
          isNotSure: false,
        },
      ],
      false
    );
    assert.ok(cleared);
    const reopened = cleared.brief.unclear.find((item) => item.id === 'u1');
    assert.ok(reopened, 'Clearing a prior answer should reopen the item');
    assert.equal(reopened.clientAnswer, undefined);
    assert.equal(
      reopened.note,
      'Client cleared previous answer — needs follow-up'
    );
    assert.equal(
      cleared.brief.confirmed.some((item) => item.id === 'u1'),
      false
    );
    assert.equal(
      cleared.brief.missing.some((item) => item.id === 'u1'),
      false
    );

    await deleteSessionByEditId(blankSession.editId);
  });

  await check('deleteSessionByEditId removes both edit and client keys immediately', async () => {
    const deleted = await deleteSessionByEditId(created.editId);
    assert.equal(deleted, true);

    assert.equal(await getSessionByEditId(created.editId), null);
    assert.equal(await getPublicClientSession(created.clientId), null);
  });

  await check('Invalid IDs safely return null / false', async () => {
    assert.equal(await getSessionByEditId('not-a-valid-id'), null);
    assert.equal(await getPublicClientSession('12345'), null);
    assert.equal(await deleteSessionByEditId('bad'), false);
  });

  console.log(`\nALL ${passed} SESSION STORE CHECKS PASSED!`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
