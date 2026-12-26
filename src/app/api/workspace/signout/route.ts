import { checkRateLimitAsync, getClientIp } from '@/lib/rateLimit';
import { revokeWorkspaceToken } from '@/lib/sessionStore';
import { getWorkspaceTokenFromCookie } from '@/lib/workspaceAuth';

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

  try {
    const token = getWorkspaceTokenFromCookie(req.headers.get('cookie'));
    await revokeWorkspaceToken(token);
    return Response.json(
      { signedOut: true },
      {
        headers: {
          'Set-Cookie': 'br_ws_token=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0',
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch {
    return Response.json(
      { error: 'Unable to sign out right now.' },
      { status: 500 }
    );
  }
}
