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

async function main(): Promise<void> {
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;

  const handle = `Sync-${Date.now()}@Example.com`;
  const normalizedHandle = handle.trim().toLowerCase();
  const pin = '1234-safe-pin';
  const account = await createWorkspaceAccount(handle, pin);

  await check('workspace stores a salted PIN hash and normalizes its handle', () => {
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

  await deleteSessionByEditId(ownedSession.editId);
  await deleteSessionByEditId(answerSession.editId);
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
