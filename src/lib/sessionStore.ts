import crypto from 'node:crypto';
import { z } from 'zod';
import { BriefResultSchema, type BriefItem, type BriefResult, type ItemStatus } from './schema';
import {
  ChangeOrderSchema,
  computeChangeOrderTotals,
  toPublicChangeOrder,
  type ChangeOrder,
  type CreateChangeOrderInput,
  type PublicChangeOrder,
} from './changeOrder';
import { computeReadiness, type ReadinessStatus } from './readiness';
import { detectVagueTerms } from './detectVagueTerms';
import { maskPII } from './maskPII';
import { findQuestionItemMatch } from './questionItemMatcher';
import {
  isValidSessionId,
  PublicClientSessionSchema,
  StoredSessionSchema,
  type ClientAnswerEntry,
  type ClientAnswerInput,
  type PublicClientSession,
  type StoredSession,
} from './sessionSchema';
import {
  generateWorkspaceToken,
  hashWorkspaceHandle,
  hashWorkspacePin,
  normalizeWorkspaceHandle,
  verifyWorkspacePin,
  WORKSPACE_TTL_SECONDS,
} from './workspaceAuth';

export const SESSION_TTL_SECONDS = 15_552_000; // 180 days
const EDIT_KEY_PREFIX = 'briefready:edit:';
const CLIENT_KEY_PREFIX = 'briefready:client:';
const WORKSPACE_KEY_PREFIX = 'briefready:ws:';
const WORKSPACE_EDITS_KEY_PREFIX = 'briefready:ws:edits:';
const WORKSPACE_TOKEN_KEY_PREFIX = 'briefready:wstoken:';
const CHANGE_ORDER_KEY_PREFIX = 'briefready:co:';
const CHANGE_ORDER_TOKEN_KEY_PREFIX = 'briefready:cotoken:';
const BRIEF_CHANGE_ORDERS_KEY_PREFIX = 'briefready:edit:cos:';

interface MemoryEntry {
  value: string;
  expiresAtMs: number;
}

interface GlobalSessionState {
  __briefreadyMemoryStore?: Map<string, MemoryEntry>;
  __briefreadyMemorySets?: Map<string, Set<string>>;
  __briefreadyMemoryWarned?: boolean;
}

export interface WorkspaceAccount {
  handle: string;
  handleHash: string;
  saltHash: string;
  editIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface BriefSummary {
  editId: string;
  clientId: string;
  title: string;
  workType: BriefResult['workType'];
  readinessScore: number;
  readinessStatus: ReadinessStatus;
  confirmedCount: number;
  unclearCount: number;
  missingCount: number;
  clientConfirmedAt: string | null;
  updatedAt: string;
}

const WorkspaceAccountSchema = z.object({
  handle: z.string().min(3).max(100),
  handleHash: z.string().regex(/^[a-f0-9]{64}$/),
  saltHash: z.string().regex(/^[a-f0-9]{32}:[a-f0-9]{128}$/),
  editIds: z.array(z.string().regex(/^[a-f0-9]{32}$/)),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

const globalState = globalThis as typeof globalThis & GlobalSessionState;

function getMemoryStore(): Map<string, MemoryEntry> {
  if (!globalState.__briefreadyMemoryStore) {
    globalState.__briefreadyMemoryStore = new Map<string, MemoryEntry>();
  }
  if (!globalState.__briefreadyMemoryWarned) {
    globalState.__briefreadyMemoryWarned = true;
    console.warn(
      '[BriefReady] UPSTASH_REDIS_REST_URL/TOKEN not set — using in-memory session store (dev only).'
    );
  }
  return globalState.__briefreadyMemoryStore;
}

function getUpstashConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) {
    return null;
  }
  return { url: url.replace(/\/+$/, ''), token };
}

async function upstashCommand<T>(
  config: { url: string; token: string },
  command: string[]
): Promise<T> {
  const res = await fetch(config.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
  });

  if (!res.ok) {
    throw new Error(`Upstash Redis request failed with status ${res.status}`);
  }

  const data = (await res.json()) as { result: T; error?: string };
  if (data.error) {
    throw new Error(`Upstash Redis error: ${data.error}`);
  }
  return data.result;
}

async function kvSet(key: string, value: string, ttlSec: number): Promise<void> {
  const upstash = getUpstashConfig();
  if (upstash) {
    await upstashCommand(upstash, ['SET', key, value, 'EX', String(ttlSec)]);
    return;
  }

  const store = getMemoryStore();
  store.set(key, {
    value,
    expiresAtMs: Date.now() + ttlSec * 1000,
  });
}

async function kvSetIfAbsent(
  key: string,
  value: string,
  ttlSec: number
): Promise<boolean> {
  const upstash = getUpstashConfig();
  if (upstash) {
    const result = await upstashCommand<string | null>(upstash, [
      'SET',
      key,
      value,
      'EX',
      String(ttlSec),
      'NX',
    ]);
    return result === 'OK';
  }

  const store = getMemoryStore();
  const existing = store.get(key);
  if (existing && Date.now() <= existing.expiresAtMs) {
    return false;
  }
  store.set(key, {
    value,
    expiresAtMs: Date.now() + ttlSec * 1000,
  });
  return true;
}

async function kvGet(key: string): Promise<string | null> {
  const upstash = getUpstashConfig();
  if (upstash) {
    const result = await upstashCommand<string | null>(upstash, ['GET', key]);
    return result ?? null;
  }

  const store = getMemoryStore();
  const entry = store.get(key);
  if (!entry) {
    return null;
  }
  if (Date.now() > entry.expiresAtMs) {
    store.delete(key);
    return null;
  }
  return entry.value;
}

async function kvDel(...keys: string[]): Promise<number> {
  if (keys.length === 0) return 0;

  const upstash = getUpstashConfig();
  if (upstash) {
    const result = await upstashCommand<number>(upstash, ['DEL', ...keys]);
    return result ?? 0;
  }

  const store = getMemoryStore();
  let deleted = 0;
  for (const key of keys) {
    if (store.delete(key)) {
      deleted += 1;
    }
  }
  return deleted;
}

function getMemorySets(): Map<string, Set<string>> {
  if (!globalState.__briefreadyMemorySets) {
    globalState.__briefreadyMemorySets = new Map<string, Set<string>>();
  }
  return globalState.__briefreadyMemorySets;
}

async function kvSAdd(
  key: string,
  member: string,
  ttlSec?: number
): Promise<number> {
  const upstash = getUpstashConfig();
  if (upstash) {
    const added = await upstashCommand<number>(upstash, ['SADD', key, member]);
    if (ttlSec) {
      await upstashCommand<number>(upstash, ['EXPIRE', key, String(ttlSec)]);
    }
    return added ?? 0;
  }

  const sets = getMemorySets();
  let set = sets.get(key);
  if (!set) {
    set = new Set<string>();
    sets.set(key, set);
  }
  const existed = set.has(member);
  set.add(member);
  return existed ? 0 : 1;
}

async function kvSRem(key: string, member: string): Promise<number> {
  const upstash = getUpstashConfig();
  if (upstash) {
    const removed = await upstashCommand<number>(upstash, ['SREM', key, member]);
    return removed ?? 0;
  }

  const sets = getMemorySets();
  const set = sets.get(key);
  if (!set) return 0;
  const removed = set.delete(member);
  if (set.size === 0) {
    sets.delete(key);
  }
  return removed ? 1 : 0;
}

async function kvSMembers(key: string): Promise<string[]> {
  const upstash = getUpstashConfig();
  if (upstash) {
    const members = await upstashCommand<string[]>(upstash, ['SMEMBERS', key]);
    return Array.isArray(members) ? members : [];
  }

  const set = getMemorySets().get(key);
  return set ? Array.from(set) : [];
}

function generateId(): string {
  return crypto.randomBytes(16).toString('hex');
}

function maskText(text: string): string {
  return maskPII(text).maskedText;
}

function maskBriefItemForPublic(item: BriefItem): BriefItem {
  return {
    ...item,
    label: maskText(item.label),
    note: maskText(item.note),
    ...(item.clientAnswer !== undefined
      ? { clientAnswer: maskText(item.clientAnswer) }
      : {}),
    quote: item.quote
      ? {
          ...item.quote,
          text: maskText(item.quote.text),
        }
      : null,
  };
}

function toPublicSession(session: StoredSession): PublicClientSession {
  const {
    editId: omittedEditId,
    ownerHandleHash: omittedOwnerHandleHash,
    ...publicData
  } = session;
  void omittedEditId;
  void omittedOwnerHandleHash;

  const maskedClientAnswers: Record<string, ClientAnswerEntry> = {};
  for (const [key, entry] of Object.entries(session.clientAnswers)) {
    maskedClientAnswers[key] = {
      ...entry,
      value: maskText(entry.value),
    };
  }

  return PublicClientSessionSchema.parse({
    ...publicData,
    clientAnswers: maskedClientAnswers,
    brief: {
      ...session.brief,
      originalRequest: maskText(session.brief.originalRequest),
      confirmed: session.brief.confirmed.map(maskBriefItemForPublic),
      unclear: session.brief.unclear.map(maskBriefItemForPublic),
      missing: session.brief.missing.map(maskBriefItemForPublic),
      vagueTerms: session.brief.vagueTerms.map((flag) => ({
        ...flag,
        term: maskText(flag.term),
        prompt: maskText(flag.prompt),
      })),
      deliverables: session.brief.deliverables.map((d) => ({
        ...d,
        text: maskText(d.text),
      })),
      notIncluded: session.brief.notIncluded.map((ex) => ({
        ...ex,
        text: maskText(ex.text),
      })),
      questions: session.brief.questions.map((q) => ({
        ...q,
        question: maskText(q.question),
        ...(q.options ? { options: q.options.map(maskText) } : {}),
      })),
      meta: {
        ...session.brief.meta,
        ...(session.brief.meta.maskedPreview !== undefined
          ? { maskedPreview: maskText(session.brief.meta.maskedPreview) }
          : {}),
      },
    },
  });
}

function parseStoredSession(raw: string | null): StoredSession | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return StoredSessionSchema.parse(parsed);
  } catch {
    return null;
  }
}

function workspaceKey(handleHash: string): string {
  return `${WORKSPACE_KEY_PREFIX}${handleHash}`;
}

function workspaceEditsKey(handleHash: string): string {
  return `${WORKSPACE_EDITS_KEY_PREFIX}${handleHash}`;
}

function briefChangeOrdersKey(editId: string): string {
  return `${BRIEF_CHANGE_ORDERS_KEY_PREFIX}${editId}`;
}

function parseChangeOrder(raw: string | null): ChangeOrder | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    const result = ChangeOrderSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

function parseWorkspaceAccount(raw: string | null): WorkspaceAccount | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    const result = WorkspaceAccountSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

async function getWorkspaceByHandleHash(
  handleHash: string
): Promise<WorkspaceAccount | null> {
  const [raw, setMembers] = await Promise.all([
    kvGet(workspaceKey(handleHash)),
    kvSMembers(workspaceEditsKey(handleHash)),
  ]);
  const account = parseWorkspaceAccount(raw);
  if (!account) return null;

  // One-time migration for legacy workspaces that still hold editIds inline
  if (account.editIds.length > 0) {
    const merged = new Set<string>(setMembers);
    for (const legacyId of account.editIds) {
      if (!merged.has(legacyId)) {
        await kvSAdd(workspaceEditsKey(handleHash), legacyId, WORKSPACE_TTL_SECONDS);
        merged.add(legacyId);
      }
    }
    account.editIds = [];
    account.updatedAt = new Date().toISOString();
    await saveWorkspace(account);
    account.editIds = Array.from(merged);
    return account;
  }

  account.editIds = Array.from(new Set(setMembers));
  return account;
}

async function saveWorkspace(account: WorkspaceAccount): Promise<void> {
  await kvSet(workspaceKey(account.handleHash), JSON.stringify(account), WORKSPACE_TTL_SECONDS);
}

export async function getWorkspaceByHandle(
  handle: string
): Promise<WorkspaceAccount | null> {
  const normalized = normalizeWorkspaceHandle(handle);
  if (!normalized) return null;
  const account = await getWorkspaceByHandleHash(hashWorkspaceHandle(normalized));
  return account?.handle === normalized ? account : null;
}

export async function createWorkspaceAccount(
  handle: string,
  pin: string
): Promise<WorkspaceAccount | null> {
  const normalized = normalizeWorkspaceHandle(handle);
  if (!normalized || pin.length < 4 || pin.length > 24) return null;
  const handleHash = hashWorkspaceHandle(normalized);
  const now = new Date().toISOString();
  const account: WorkspaceAccount = {
    handle: normalized,
    handleHash,
    saltHash: hashWorkspacePin(pin),
    editIds: [],
    createdAt: now,
    updatedAt: now,
  };
  const created = await kvSetIfAbsent(
    workspaceKey(handleHash),
    JSON.stringify(account),
    WORKSPACE_TTL_SECONDS
  );
  return created ? account : null;
}

export async function verifyWorkspaceCredentials(
  handle: string,
  pin: string
): Promise<WorkspaceAccount | null> {
  const account = await getWorkspaceByHandle(handle);
  if (!account || !verifyWorkspacePin(pin, account.saltHash)) return null;
  return account;
}

export async function issueWorkspaceToken(handleHash: string): Promise<string> {
  const token = generateWorkspaceToken();
  await kvSet(
    `${WORKSPACE_TOKEN_KEY_PREFIX}${token}`,
    handleHash,
    WORKSPACE_TTL_SECONDS
  );
  return token;
}

export async function getWorkspaceByToken(
  token: string | null
): Promise<WorkspaceAccount | null> {
  if (!token || !/^[a-f0-9]{32}$/.test(token)) return null;
  const handleHash = await kvGet(`${WORKSPACE_TOKEN_KEY_PREFIX}${token}`);
  if (!handleHash || !/^[a-f0-9]{64}$/.test(handleHash)) return null;
  const account = await getWorkspaceByHandleHash(handleHash);
  return account?.handleHash === handleHash ? account : null;
}

export async function revokeWorkspaceToken(token: string | null): Promise<void> {
  if (token && /^[a-f0-9]{32}$/.test(token)) {
    await kvDel(`${WORKSPACE_TOKEN_KEY_PREFIX}${token}`);
  }
}

async function addEditIdToWorkspace(
  handleHash: string,
  editId: string
): Promise<void> {
  await kvSAdd(workspaceEditsKey(handleHash), editId, WORKSPACE_TTL_SECONDS);
}

async function removeEditIdFromWorkspace(
  handleHash: string,
  editId: string
): Promise<void> {
  await kvSRem(workspaceEditsKey(handleHash), editId);
}

export async function createSession(
  brief: BriefResult,
  ownerHandleHash?: string | null
): Promise<StoredSession> {
  const validatedBrief = BriefResultSchema.parse(brief);
  const editId = generateId();
  let clientId = generateId();
  while (clientId === editId) {
    clientId = generateId();
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresIso = new Date(nowMs + SESSION_TTL_SECONDS * 1000).toISOString();

  const session: StoredSession = StoredSessionSchema.parse({
    editId,
    clientId,
    brief: validatedBrief,
    clientAnswers: {},
    clientConfirmedAt: null,
    ownerHandleHash: ownerHandleHash ?? null,
    createdAt: nowIso,
    updatedAt: nowIso,
    expiresAt: expiresIso,
  });

  await Promise.all([
    kvSet(
      `${EDIT_KEY_PREFIX}${editId}`,
      JSON.stringify(session),
      SESSION_TTL_SECONDS
    ),
    kvSet(`${CLIENT_KEY_PREFIX}${clientId}`, editId, SESSION_TTL_SECONDS),
  ]);

  if (ownerHandleHash) {
    await addEditIdToWorkspace(ownerHandleHash, editId);
  }
  return session;
}

export async function getSessionByEditId(
  editId: string
): Promise<StoredSession | null> {
  if (!isValidSessionId(editId)) {
    return null;
  }
  const raw = await kvGet(`${EDIT_KEY_PREFIX}${editId}`);
  const session = parseStoredSession(raw);
  if (!session) return null;

  if (Date.now() > Date.parse(session.expiresAt)) {
    await deleteSessionByEditId(editId);
    return null;
  }
  return session;
}

export async function getPublicClientSession(
  clientId: string
): Promise<PublicClientSession | null> {
  if (!isValidSessionId(clientId)) {
    return null;
  }
  const editId = await kvGet(`${CLIENT_KEY_PREFIX}${clientId}`);
  if (!editId || !isValidSessionId(editId)) {
    return null;
  }
  const session = await getSessionByEditId(editId);
  if (!session || session.clientId !== clientId) {
    return null;
  }
  return toPublicSession(session);
}

export async function updateSessionBrief(
  editId: string,
  brief: BriefResult
): Promise<StoredSession | null> {
  const existing = await getSessionByEditId(editId);
  if (!existing) {
    return null;
  }

  const validatedBrief = BriefResultSchema.parse(brief);
  const nowMs = Date.now();
  const updated: StoredSession = StoredSessionSchema.parse({
    ...existing,
    brief: validatedBrief,
    updatedAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + SESSION_TTL_SECONDS * 1000).toISOString(),
  });

  await Promise.all([
    kvSet(
      `${EDIT_KEY_PREFIX}${existing.editId}`,
      JSON.stringify(updated),
      SESSION_TTL_SECONDS
    ),
    kvSet(
      `${CLIENT_KEY_PREFIX}${existing.clientId}`,
      existing.editId,
      SESSION_TTL_SECONDS
    ),
  ]);

  return updated;
}

function replaceItemInBuckets(
  brief: BriefResult,
  itemId: string,
  updatedItem: BriefItem
): BriefResult {
  const statuses: ItemStatus[] = ['confirmed', 'unclear', 'missing'];
  const found = statuses.some((status) =>
    brief[status].some((item) => item.id === itemId)
  );
  if (!found) return brief;

  const next = {
    ...brief,
    confirmed: brief.confirmed.filter((item) => item.id !== itemId),
    unclear: brief.unclear.filter((item) => item.id !== itemId),
    missing: brief.missing.filter((item) => item.id !== itemId),
  };
  next[updatedItem.status] = [...next[updatedItem.status], updatedItem];
  return next;
}

export async function submitClientAnswers(
  clientId: string,
  answers: ClientAnswerInput[],
  confirm: boolean
): Promise<PublicClientSession | null> {
  if (!isValidSessionId(clientId)) {
    return null;
  }

  const editId = await kvGet(`${CLIENT_KEY_PREFIX}${clientId}`);
  if (!editId || !isValidSessionId(editId)) {
    return null;
  }

  const existing = await getSessionByEditId(editId);
  if (!existing || existing.clientId !== clientId) {
    return null;
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const nextAnswers: Record<string, ClientAnswerEntry> = {
    ...existing.clientAnswers,
  };
  let nextBrief: BriefResult = existing.brief;

  for (const ans of answers) {
    const question = nextBrief.questions.find((q) => q.id === ans.questionId);
    if (!question) {
      continue;
    }

    const trimmedValue = ans.value.trim();
    const isClearAnswer = !ans.isNotSure && trimmedValue.length > 0;
    const itemBuckets = ['confirmed', 'unclear', 'missing'] as const;
    const findItemById = (id: string | undefined) =>
      id
        ? itemBuckets
            .flatMap((status) => nextBrief[status])
            .find((candidate) => candidate.id === id)
        : undefined;
    const priorAnswer = nextAnswers[ans.questionId];
    let item =
      [question.relatedItemId, ans.itemId, priorAnswer?.itemId]
        .map(findItemById)
        .find((candidate): candidate is BriefItem => candidate !== undefined) ??
      findQuestionItemMatch(question.question, [
        ...nextBrief.unclear,
        ...nextBrief.missing,
      ]);

    if (!item && trimmedValue.length === 0 && !ans.isNotSure) {
      item = findQuestionItemMatch(
        question.question,
        nextBrief.confirmed.filter(
          (candidate) => candidate.source === 'client_answer'
        )
      );
    }

    if (!item && isClearAnswer) {
      const vagueTerms = detectVagueTerms(trimmedValue);
      const isVague = vagueTerms.length > 0;
      const targetStatus: ItemStatus = isVague ? 'unclear' : 'confirmed';
      const vagueNote = isVague
        ? ` Client answered (contains vague term '${vagueTerms[0].term}' — consider confirming specifics).`
        : '';
      item = {
        id: `client_${question.id}`,
        category: 'other',
        label: question.question,
        status: targetStatus,
        clientAnswer: trimmedValue,
        source: 'client_answer',
        quote: null,
        note: `Added from client answer${vagueNote}`,
        updatedAt: nowIso,
      };
      nextBrief = {
        ...nextBrief,
        [targetStatus]: [
          ...nextBrief[targetStatus].filter((candidate) => candidate.id !== item?.id),
          item,
        ],
      };
    }

    const itemId = item?.id;
    nextAnswers[ans.questionId] = {
      ...(itemId ? { itemId } : {}),
      questionId: ans.questionId,
      value: trimmedValue,
      isNotSure: ans.isNotSure,
      answeredAt: nowIso,
    };

    if (item && !question.relatedItemId) {
      const resolvedItemId = item.id;
      nextBrief = {
        ...nextBrief,
        questions: nextBrief.questions.map((candidate) =>
          candidate.id === question.id
            ? { ...candidate, relatedItemId: resolvedItemId }
            : candidate
        ),
      };
    }

    if (!item) continue;

    if (ans.isNotSure) {
      const targetStatus: ItemStatus =
        item.status === 'missing' ? 'missing' : 'unclear';
      nextBrief = replaceItemInBuckets(nextBrief, item.id, {
        ...item,
        status: targetStatus,
        clientAnswer: 'Not sure yet',
        source: 'client_answer',
        note: 'Client marked: Not sure yet — needs follow-up',
        updatedAt: nowIso,
      });
    } else if (isClearAnswer) {
      const vagueTerms = detectVagueTerms(trimmedValue);
      const isVague = vagueTerms.length > 0;
      const targetStatus: ItemStatus = isVague ? 'unclear' : 'confirmed';
      const vagueNote = isVague
        ? `Client answered (contains vague term '${vagueTerms[0].term}' — consider confirming specifics).`
        : null;
      const note =
        vagueNote && !item.note.includes(vagueNote)
          ? [item.note, vagueNote].filter((part) => part.trim()).join(' ')
          : item.note;
      nextBrief = replaceItemInBuckets(nextBrief, item.id, {
        ...item,
        status: targetStatus,
        clientAnswer: trimmedValue,
        source: 'client_answer',
        note,
        updatedAt: nowIso,
      });
    } else if (
      trimmedValue.length === 0 &&
      item.source === 'client_answer'
    ) {
      const updatedItem: BriefItem = {
        ...item,
        status: 'unclear',
        note: 'Client cleared previous answer — needs follow-up',
        updatedAt: nowIso,
      };
      delete updatedItem.clientAnswer;
      nextBrief = replaceItemInBuckets(nextBrief, item.id, updatedItem);
    }
  }

  nextBrief = BriefResultSchema.parse(nextBrief);
  computeReadiness(nextBrief);
  const updated: StoredSession = StoredSessionSchema.parse({
    ...existing,
    brief: nextBrief,
    clientAnswers: nextAnswers,
    clientConfirmedAt: confirm ? nowIso : existing.clientConfirmedAt,
    updatedAt: nowIso,
    expiresAt: new Date(nowMs + SESSION_TTL_SECONDS * 1000).toISOString(),
  });

  await Promise.all([
    kvSet(
      `${EDIT_KEY_PREFIX}${existing.editId}`,
      JSON.stringify(updated),
      SESSION_TTL_SECONDS
    ),
    kvSet(
      `${CLIENT_KEY_PREFIX}${existing.clientId}`,
      existing.editId,
      SESSION_TTL_SECONDS
    ),
  ]);

  return toPublicSession(updated);
}

export async function deleteSessionByEditId(editId: string): Promise<boolean> {
  if (!isValidSessionId(editId)) {
    return false;
  }

  const raw = await kvGet(`${EDIT_KEY_PREFIX}${editId}`);
  const session = parseStoredSession(raw);

  if (!session) {
    await kvDel(`${EDIT_KEY_PREFIX}${editId}`);
    return false;
  }

  await kvDel(
    `${EDIT_KEY_PREFIX}${session.editId}`,
    `${CLIENT_KEY_PREFIX}${session.clientId}`
  );
  if (session.ownerHandleHash) {
    await removeEditIdFromWorkspace(session.ownerHandleHash, editId);
  }

  // Cascade-delete any change orders linked to this brief
  const changeOrderIds = await kvSMembers(briefChangeOrdersKey(session.editId));
  if (changeOrderIds.length > 0) {
    const keysToDelete: string[] = [briefChangeOrdersKey(session.editId)];
    const existingOrders = await Promise.all(
      changeOrderIds.map((coId) => getChangeOrderById(coId))
    );
    for (const coId of changeOrderIds) {
      keysToDelete.push(`${CHANGE_ORDER_KEY_PREFIX}${coId}`);
    }
    for (const order of existingOrders) {
      if (order) {
        keysToDelete.push(`${CHANGE_ORDER_TOKEN_KEY_PREFIX}${order.approvalToken}`);
      }
    }
    await kvDel(...keysToDelete);
  }
  return true;
}

export async function createChangeOrder(
  input: CreateChangeOrderInput
): Promise<ChangeOrder | null> {
  const session = await getSessionByEditId(input.editId);
  if (!session) {
    return null;
  }

  const id = generateId();
  let approvalToken = generateId();
  while (approvalToken === session.editId || approvalToken === id) {
    approvalToken = generateId();
  }

  const taxPercent = input.taxPercent ?? 0;
  const { subtotal, taxAmount, total } = computeChangeOrderTotals(
    input.lineItems,
    taxPercent
  );
  const nowIso = new Date().toISOString();

  const order = ChangeOrderSchema.parse({
    id,
    editId: session.editId,
    approvalToken,
    title: input.title,
    sourceVerdictText: input.sourceVerdictText,
    sourceQuote: input.sourceQuote ?? null,
    scopeStatus: input.scopeStatus,
    currency: input.currency,
    lineItems: input.lineItems,
    subtotal,
    taxPercent,
    taxAmount,
    total,
    deliveryShiftDays: input.deliveryShiftDays ?? 0,
    status: 'pending',
    clientNote: null,
    ownerHandleHash: session.ownerHandleHash ?? null,
    createdAt: nowIso,
    respondedAt: null,
  });

  await Promise.all([
    kvSet(
      `${CHANGE_ORDER_KEY_PREFIX}${order.id}`,
      JSON.stringify(order),
      SESSION_TTL_SECONDS
    ),
    kvSet(
      `${CHANGE_ORDER_TOKEN_KEY_PREFIX}${order.approvalToken}`,
      order.id,
      SESSION_TTL_SECONDS
    ),
    kvSAdd(briefChangeOrdersKey(session.editId), order.id, SESSION_TTL_SECONDS),
  ]);

  return order;
}

export async function getChangeOrderById(id: string): Promise<ChangeOrder | null> {
  if (!isValidSessionId(id)) {
    return null;
  }
  return parseChangeOrder(await kvGet(`${CHANGE_ORDER_KEY_PREFIX}${id}`));
}

export async function getChangeOrderByToken(
  token: string
): Promise<ChangeOrder | null> {
  if (!isValidSessionId(token)) {
    return null;
  }
  const id = await kvGet(`${CHANGE_ORDER_TOKEN_KEY_PREFIX}${token}`);
  if (!id || !isValidSessionId(id)) {
    return null;
  }
  const order = await getChangeOrderById(id);
  if (!order || order.approvalToken !== token) {
    return null;
  }
  return order;
}

export async function getPublicChangeOrderByToken(
  token: string
): Promise<PublicChangeOrder | null> {
  const order = await getChangeOrderByToken(token);
  if (!order) {
    return null;
  }
  return toPublicChangeOrder(order);
}

export async function listChangeOrdersByEditId(
  editId: string
): Promise<ChangeOrder[]> {
  if (!isValidSessionId(editId)) {
    return [];
  }
  const ids = await kvSMembers(briefChangeOrdersKey(editId));
  if (ids.length === 0) {
    return [];
  }
  const loaded = await Promise.all(ids.map((id) => getChangeOrderById(id)));
  return loaded
    .filter((order): order is ChangeOrder => order !== null && order.editId === editId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function respondToChangeOrder(
  token: string,
  decision: 'approved' | 'declined',
  clientNote?: string | null
): Promise<PublicChangeOrder | null> {
  const existing = await getChangeOrderByToken(token);
  if (!existing) {
    return null;
  }

  const trimmedNote = clientNote?.trim() || null;
  const updated = ChangeOrderSchema.parse({
    ...existing,
    status: decision,
    clientNote: trimmedNote,
    respondedAt: new Date().toISOString(),
  });

  await kvSet(
    `${CHANGE_ORDER_KEY_PREFIX}${updated.id}`,
    JSON.stringify(updated),
    SESSION_TTL_SECONDS
  );

  return toPublicChangeOrder(updated);
}

export async function linkWorkspaceEditId(
  handleHash: string,
  editId: string
): Promise<'linked' | 'not_found' | 'owned_elsewhere'> {
  const [account, session] = await Promise.all([
    getWorkspaceByHandleHash(handleHash),
    getSessionByEditId(editId),
  ]);
  if (!account || !session) return 'not_found';
  if (session.ownerHandleHash && session.ownerHandleHash !== handleHash) {
    return 'owned_elsewhere';
  }

  session.ownerHandleHash = handleHash;
  await kvSet(
    `${EDIT_KEY_PREFIX}${session.editId}`,
    JSON.stringify(session),
    SESSION_TTL_SECONDS
  );
  await addEditIdToWorkspace(handleHash, editId);
  return 'linked';
}

export async function getWorkspaceBriefSummaries(
  account: WorkspaceAccount
): Promise<BriefSummary[]> {
  const summaries = await Promise.all(
    account.editIds.map(async (editId): Promise<BriefSummary | null> => {
      const session = await getSessionByEditId(editId);
      if (!session || session.ownerHandleHash !== account.handleHash) return null;
      const readiness = computeReadiness(session.brief);
      const title =
        session.brief.originalRequest.trim().split(/\r?\n/, 1)[0]?.slice(0, 100) ||
        'Untitled brief';
      return {
        editId: session.editId,
        clientId: session.clientId,
        title,
        workType: session.brief.workType,
        readinessScore: readiness.score,
        readinessStatus: readiness.status,
        confirmedCount: readiness.confirmedCount,
        unclearCount: readiness.unclearCount,
        missingCount: readiness.missingCount,
        clientConfirmedAt: session.clientConfirmedAt,
        updatedAt: session.updatedAt,
      };
    })
  );
  return summaries
    .filter((summary): summary is BriefSummary => summary !== null)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
