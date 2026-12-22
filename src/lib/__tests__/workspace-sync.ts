import assert from 'node:assert/strict';
import { computeReadiness } from '../readiness';
import { BriefResultSchema, type BriefItem, type BriefResult } from '../schema';
import {
  createSession,
  createWorkspaceAccount,
  deleteSessionByEditId,
  getSessionByEditId,
  getWorkspaceBriefSummaries,
  getWorkspaceByHandle,
  getWorkspaceByToken,
  issueWorkspaceToken,
  linkWorkspaceEditId,
  submitClientAnswers,
  verifyWorkspaceCredentials,
} from '../sessionStore';
import {
  hashWorkspaceHandle,
  verifyWorkspacePin,
} from '../workspaceAuth';

let passed = 0;

async function check(
  name: string,
  fn: () => void | Promise<void>
): Promise<void> {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (error) {
    console.error(`FAIL: ${name}`);
    throw error;
  }
}

function makeItem(
  id: string,
  category: string,
  status: BriefItem['status']
): BriefItem {
  return {
    id,
    category,
    label: `${category} detail`,
    status,
    note: 'Needs confirmation',
    quote: null,
    source: 'original_request',
    updatedAt: new Date().toISOString(),
  };
}

function makeBrief(): BriefResult {
  const now = new Date().toISOString();
  return BriefResultSchema.parse({
    workType: 'general',
    originalRequest: 'Prepare a project brief',
    confirmed: [],
    unclear: [makeItem('timeline', 'deadline', 'unclear')],
    missing: [
      makeItem('features', 'features', 'missing'),
      makeItem('timeline', 'deadline', 'missing'),
    ],
    vagueTerms: [],
    deliverables: [],
    notIncluded: [],
    questions: [
      {
        id: 'q-timeline',
        priority: 1,
        question: 'When is delivery needed?',
        relatedItemId: 'timeline',
      },
      {
        id: 'q-features',
        priority: 2,
        question: 'Which features are required?',
        relatedItemId: 'features',
      },
    ],
    meta: {
      createdAt: now,
      verifiedQuoteCount: 0,
      droppedQuoteCount: 0,
    },
  });
}

function makeUnlinkedBrief(
  questions: BriefResult['questions'],
  unclear: BriefItem[],
  missing: BriefItem[]
): BriefResult {
  return BriefResultSchema.parse({
    ...makeBrief(),
    unclear,
    missing,
    questions,
  });
}

async function main(): Promise<void> {
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;

  const handle = `Sync-${Date.now()}@Example.com`;
  const normalizedHandle = handle.trim();
  const pin = '1234-safe-pin';
  const account = await createWorkspaceAccount(handle, pin);

  await check('workspace stores a salted PIN hash and trims its handle', () => {
    assert.ok(account);
    assert.equal(account.handle, normalizedHandle);
    assert.equal(account.handleHash, hashWorkspaceHandle(normalizedHandle));
    assert.notEqual(account.saltHash, pin);
    assert.equal(verifyWorkspacePin(pin, account.saltHash), true);
    assert.equal(verifyWorkspacePin('wrong-pin', account.saltHash), false);
  });

  await check('workspace credentials accept the correct PIN and reject the wrong PIN', async () => {
    assert.equal(
      (await verifyWorkspaceCredentials(handle, pin))?.handleHash,
      account?.handleHash
    );
    assert.equal(await verifyWorkspaceCredentials(handle, 'wrong-pin'), null);
  });

  await check('workspace handles preserve case and resolve separately', async () => {
    const mixedCase = await createWorkspaceAccount('Aryan', pin);
    assert.ok(mixedCase);
    assert.equal(
      (await verifyWorkspaceCredentials('Aryan', pin))?.handle,
      'Aryan'
    );
    assert.equal(await verifyWorkspaceCredentials('aryan', pin), null);

    const lowercase = await createWorkspaceAccount('aryan', pin);
    assert.ok(lowercase);
    assert.notEqual(lowercase.handleHash, mixedCase.handleHash);
    assert.equal(
      (await verifyWorkspaceCredentials('aryan', pin))?.handle,
      'aryan'
    );
  });

  const token = account ? await issueWorkspaceToken(account.handleHash) : '';
  await check('workspace token resolves to its account', async () => {
    assert.match(token, /^[a-f0-9]{32}$/);
    assert.equal((await getWorkspaceByToken(token))?.handle, normalizedHandle);
    assert.equal(await getWorkspaceByToken('bad-token'), null);
  });

  assert.ok(account);
  const ownedSession = await createSession(makeBrief(), account.handleHash);
  await check('creating a session with a valid workspace links its edit ID', async () => {
    const refreshedAccount = await getWorkspaceByHandle(handle);
    assert.ok(refreshedAccount?.editIds.includes(ownedSession.editId));
    assert.ok(refreshedAccount);
    const summaries = await getWorkspaceBriefSummaries(refreshedAccount);
    assert.equal(summaries.length, 1);
    assert.equal(summaries[0].editId, ownedSession.editId);
  });

  const linkedSession = await createSession(makeBrief());
  await check('linking and deleting a session updates its workspace edit IDs', async () => {
    assert.equal(
      await linkWorkspaceEditId(account.handleHash, linkedSession.editId),
      'linked'
    );
    let refreshedAccount = await getWorkspaceByHandle(handle);
    assert.ok(refreshedAccount?.editIds.includes(linkedSession.editId));
    assert.equal(
      (await getSessionByEditId(linkedSession.editId))?.ownerHandleHash,
      account.handleHash
    );

    assert.equal(await deleteSessionByEditId(linkedSession.editId), true);
    refreshedAccount = await getWorkspaceByHandle(handle);
    assert.ok(!refreshedAccount?.editIds.includes(linkedSession.editId));
  });

  const answerSession = await createSession(makeBrief());
  await check('client answers are reprocessed, deduplicated, and readiness is current', async () => {
    const saved = await submitClientAnswers(
      answerSession.clientId,
      [
        {
          questionId: 'q-timeline',
          value: 'We need this soon',
          isNotSure: false,
        },
        {
          questionId: 'q-features',
          value: '',
          isNotSure: true,
        },
      ],
      false
    );
    assert.ok(saved);
    const parsedBrief = BriefResultSchema.parse(saved.brief);
    const timelineAppearances = [
      ...parsedBrief.confirmed,
      ...parsedBrief.unclear,
      ...parsedBrief.missing,
    ].filter((item) => item.id === 'timeline');
    assert.equal(timelineAppearances.length, 1);
    assert.equal(parsedBrief.confirmed.find((item) => item.id === 'timeline')?.clientAnswer, 'We need this soon');
    assert.match(
      parsedBrief.confirmed.find((item) => item.id === 'timeline')?.note ?? '',
      /vague term 'soon'/
    );
    assert.equal(parsedBrief.missing.find((item) => item.id === 'features')?.clientAnswer, 'Not sure yet');
    assert.equal(
      parsedBrief.missing.find((item) => item.id === 'features')?.note,
      'Client marked: Not sure yet — needs follow-up'
    );
    const readiness = computeReadiness(parsedBrief);
    assert.equal(readiness.confirmedCount, 1);
    assert.equal(readiness.missingCount, 1);
    assert.equal(readiness.status, 'blocked');
  });

  await check('confirmed answer submission updates clientConfirmedAt', async () => {
    const confirmed = await submitClientAnswers(answerSession.clientId, [], true);
    assert.ok(confirmed?.clientConfirmedAt);
    assert.ok(confirmed.updatedAt);
  });

  const unlinkedSession = await createSession(
    makeUnlinkedBrief(
      [
        {
          id: 'q-launch-unlinked',
          priority: 1,
          question: 'When should the launch happen?',
        },
        {
          id: 'q-features-unlinked',
          priority: 2,
          question: 'Which WhatsApp features should be included?',
        },
      ],
      [makeItem('deadline-item', 'deadline', 'unclear')],
      [makeItem('features-item', 'features', 'missing')]
    )
  );
  await check('unlinked questions match open items, confirm answers, flag vague terms, and raise readiness', async () => {
    const beforeScore = computeReadiness(unlinkedSession.brief).score;
    const saved = await submitClientAnswers(
      unlinkedSession.clientId,
      [
        {
          questionId: 'q-launch-unlinked',
          value: 'Launch soon',
          isNotSure: false,
        },
        {
          questionId: 'q-features-unlinked',
          value: '',
          isNotSure: true,
        },
      ],
      false
    );

    assert.ok(saved);
    const parsedBrief = BriefResultSchema.parse(saved.brief);
    const launch = parsedBrief.confirmed.find(
      (item) => item.id === 'deadline-item'
    );
    const features = parsedBrief.missing.find(
      (item) => item.id === 'features-item'
    );
    assert.equal(launch?.clientAnswer, 'Launch soon');
    assert.match(launch?.note ?? '', /vague term 'soon'/);
    assert.equal(features?.clientAnswer, 'Not sure yet');
    assert.equal(
      features?.note,
      'Client marked: Not sure yet — needs follow-up'
    );
    assert.equal(saved.clientAnswers['q-launch-unlinked']?.itemId, 'deadline-item');
    assert.equal(saved.clientAnswers['q-features-unlinked']?.itemId, 'features-item');
    assert.equal(
      parsedBrief.questions.find((question) => question.id === 'q-launch-unlinked')
        ?.relatedItemId,
      'deadline-item'
    );
    assert.ok(computeReadiness(parsedBrief).score > beforeScore);
  });

  const syntheticSession = await createSession(
    makeUnlinkedBrief(
      [
        {
          id: 'q-format-unlinked',
          priority: 2,
          question: 'What exact file format do you need?',
        },
      ],
      [makeItem('other-deadline', 'deadline', 'unclear')],
      []
    )
  );
  await check('unmatched clear answers create confirmed items and blank resubmissions reopen them', async () => {
    const beforeScore = computeReadiness(syntheticSession.brief).score;
    const answered = await submitClientAnswers(
      syntheticSession.clientId,
      [
        {
          questionId: 'q-format-unlinked',
          value: 'PDF and editable source files',
          isNotSure: false,
        },
      ],
      false
    );

    assert.ok(answered);
    const answerItemId = 'client_q-format-unlinked';
    const created = answered.brief.confirmed.find(
      (item) => item.id === answerItemId
    );
    assert.equal(created?.label, 'What exact file format do you need?');
    assert.equal(created?.clientAnswer, 'PDF and editable source files');
    assert.equal(created?.source, 'client_answer');
    assert.equal(created?.quote, null);
    assert.equal(created?.note, 'Added from client answer');
    assert.equal(
      answered.clientAnswers['q-format-unlinked']?.itemId,
      answerItemId
    );
    assert.equal(
      answered.brief.questions[0]?.relatedItemId,
      answerItemId
    );
    assert.ok(computeReadiness(answered.brief).score > beforeScore);

    const reopened = await submitClientAnswers(
      syntheticSession.clientId,
      [
        {
          questionId: 'q-format-unlinked',
          value: '  ',
          isNotSure: false,
        },
      ],
      false
    );
    assert.ok(reopened);
    const reopenedItem = reopened.brief.unclear.find(
      (item) => item.id === answerItemId
    );
    assert.equal(reopenedItem?.clientAnswer, undefined);
    assert.equal(
      reopenedItem?.note,
      'Client cleared previous answer — needs follow-up'
    );
    assert.ok(!reopened.brief.confirmed.some((item) => item.id === answerItemId));
    assert.equal(
      reopened.clientAnswers['q-format-unlinked']?.itemId,
      answerItemId
    );
  });

  await deleteSessionByEditId(ownedSession.editId);
  await deleteSessionByEditId(answerSession.editId);
  await deleteSessionByEditId(unlinkedSession.editId);
  await deleteSessionByEditId(syntheticSession.editId);
  if (account) {
    const remaining = await getWorkspaceByHandle(handle);
    assert.ok(remaining?.editIds.length === 0);
  }
  console.log(`\nALL ${passed} WORKSPACE SYNC CHECKS PASSED!`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
