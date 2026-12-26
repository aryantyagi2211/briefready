import { z } from 'zod';
import { checkRateLimitAsync, getClientIp } from '@/lib/rateLimit';
import {
  createWorkspaceAccount,
  getWorkspaceBriefSummaries,
  getWorkspaceByHandle,
  issueWorkspaceToken,
  verifyWorkspaceCredentials,
} from '@/lib/sessionStore';
import { normalizeWorkspaceHandle } from '@/lib/workspaceAuth';

const SyncRequestSchema = z.object({
  handle: z.string().min(1).max(200),
  pin: z.string().min(4).max(24),
  mode: z.enum(['auto', 'create', 'signin']),
});

export async function POST(req: Request): Promise<Response> {
  const rateLimit = await checkRateLimitAsync(getClientIp(req));
  if (!rateLimit.allowed) {
    return Response.json(
      { error: 'Rate limit exceeded. Please wait before trying again.' },
      {
        status: 429,
        headers: { 'Retry-After': String(rateLimit.retryAfterSec) },
      }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }
  const parsed = SyncRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json(
      { error: 'Enter a handle and a PIN between 4 and 24 characters.' },
      { status: 400 }
    );
  }

  const normalizedHandle = normalizeWorkspaceHandle(parsed.data.handle);
  if (!normalizedHandle) {
    return Response.json(
      { error: 'Handle must be between 3 and 100 characters.' },
      { status: 400 }
    );
  }

  try {
    let account = await getWorkspaceByHandle(normalizedHandle);
    if (!account) {
      if (parsed.data.mode === 'signin') {
        return Response.json(
          { error: 'No sync workspace found for those details.' },
          { status: 401 }
        );
      }
      account = await createWorkspaceAccount(normalizedHandle, parsed.data.pin);
      if (!account) {
        account = await getWorkspaceByHandle(normalizedHandle);
        if (!account) {
          return Response.json(
            { error: 'Unable to create a sync workspace right now.' },
            { status: 503 }
          );
        }
        if (!(await verifyWorkspaceCredentials(normalizedHandle, parsed.data.pin))) {
          return Response.json(
            { error: 'That handle already has a workspace. Check the PIN.' },
            { status: 401 }
          );
        }
      }
    } else if (!(await verifyWorkspaceCredentials(normalizedHandle, parsed.data.pin))) {
      return Response.json({ error: 'Incorrect handle or PIN.' }, { status: 401 });
    }

    const token = await issueWorkspaceToken(account.handleHash);
    const briefs = await getWorkspaceBriefSummaries(account);
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    return Response.json(
      { handle: account.handle, briefs },
      {
        status: 200,
        headers: {
          'Set-Cookie': `br_ws_token=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=15552000${secure}`,
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch {
    return Response.json(
      { error: 'Unable to connect this sync workspace right now.' },
      { status: 500 }
    );
  }
}
