import crypto from 'node:crypto';
import { BriefResultSchema, type BriefItem, type BriefResult, type ItemStatus } from './schema';
import {
  isValidSessionId,
  PublicClientSessionSchema,
  StoredSessionSchema,
  type ClientAnswerEntry,
  type ClientAnswerInput,
  type PublicClientSession,
  type StoredSession,
} from './sessionSchema';

export const SESSION_TTL_SECONDS = 15_552_000; // 180 days
const EDIT_KEY_PREFIX = 'briefready:edit:';
const CLIENT_KEY_PREFIX = 'briefready:client:';

interface MemoryEntry {
  value: string;
  expiresAtMs: number;
}

interface GlobalSessionState {
  __briefreadyMemoryStore?: Map<string, MemoryEntry>;
  __briefreadyMemoryWarned?: boolean;
}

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

function generateId(): string {
  return crypto.randomBytes(16).toString('hex');
}

function toPublicSession(session: StoredSession): PublicClientSession {
  const { editId: omittedEditId, ...publicData } = session;
  void omittedEditId;
  return PublicClientSessionSchema.parse(publicData);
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

export async function createSession(brief: BriefResult): Promise<StoredSession> {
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

function applyAnswerToBuckets(
  brief: BriefResult,
  relatedItemId: string,
  answerText: string,
  promoteToConfirmed: boolean,
  nowIso: string
): BriefResult {
  const statuses: ItemStatus[] = ['confirmed', 'unclear', 'missing'];
  let foundStatus: ItemStatus | null = null;
  let foundItem: BriefItem | null = null;

  for (const status of statuses) {
    const match = brief[status].find((item) => item.id === relatedItemId);
    if (match) {
      foundStatus = status;
      foundItem = match;
      break;
    }
  }

  if (!foundStatus || !foundItem) {
    return brief;
  }

  const targetStatus: ItemStatus = promoteToConfirmed ? 'confirmed' : foundStatus;

  const updatedItem: BriefItem = {
    ...foundItem,
    status: targetStatus,
    clientAnswer: answerText,
    source: 'client_answer',
    updatedAt: nowIso,
  };

  if (targetStatus === foundStatus) {
    return {
      ...brief,
      [foundStatus]: brief[foundStatus].map((item) =>
        item.id === relatedItemId ? updatedItem : item
      ),
    };
  }

  return {
    ...brief,
    [foundStatus]: brief[foundStatus].filter((item) => item.id !== relatedItemId),
    [targetStatus]: [...brief[targetStatus], updatedItem],
  };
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

    nextAnswers[ans.questionId] = {
      itemId: question.relatedItemId,
      questionId: ans.questionId,
      value: trimmedValue,
      isNotSure: ans.isNotSure,
      answeredAt: nowIso,
    };

    if (question.relatedItemId) {
      const displayAnswer = ans.isNotSure
        ? trimmedValue
          ? `Not sure — ${trimmedValue}`
          : 'Not sure'
        : trimmedValue;

      if (displayAnswer) {
        nextBrief = applyAnswerToBuckets(
          nextBrief,
          question.relatedItemId,
          displayAnswer,
          isClearAnswer,
          nowIso
        );
      }
    }
  }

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
  return true;
}
