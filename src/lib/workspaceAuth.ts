import crypto from 'node:crypto';

export const WORKSPACE_TTL_SECONDS = 15_552_000;

export function normalizeWorkspaceHandle(handle: string): string | null {
  const normalized = handle.trim().toLowerCase();
  return normalized.length >= 3 && normalized.length <= 100
    ? normalized
    : null;
}

export function hashWorkspaceHandle(handle: string): string {
  return crypto.createHash('sha256').update(handle).digest('hex');
}

export function hashWorkspacePin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyWorkspacePin(pin: string, saltHash: string): boolean {
  const [salt, storedHash, ...extra] = saltHash.split(':');
  if (
    extra.length > 0 ||
    !/^[a-f0-9]{32}$/.test(salt ?? '') ||
    !/^[a-f0-9]{128}$/.test(storedHash ?? '')
  ) {
    return false;
  }

  const expected = Buffer.from(storedHash, 'hex');
  const actual = crypto.scryptSync(pin, salt, expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

export function generateWorkspaceToken(): string {
  return crypto.randomBytes(16).toString('hex');
}

export function getWorkspaceTokenFromCookie(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const [name, ...valueParts] = part.trim().split('=');
    if (name === 'br_ws_token') {
      const value = valueParts.join('=');
      return /^[a-f0-9]{32}$/.test(value) ? value : null;
    }
  }
  return null;
}
