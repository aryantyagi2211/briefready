import { getWorkspaceBriefSummaries, getWorkspaceByToken } from '@/lib/sessionStore';
import { getWorkspaceTokenFromCookie } from '@/lib/workspaceAuth';

export async function GET(req: Request): Promise<Response> {
  try {
    const token = getWorkspaceTokenFromCookie(req.headers.get('cookie'));
    const account = await getWorkspaceByToken(token);
    if (!account) {
      return Response.json(
        { signedIn: false, briefs: [] },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }
    const briefs = await getWorkspaceBriefSummaries(account);
    return Response.json(
      { signedIn: true, handle: account.handle, briefs },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return Response.json(
      { error: 'Unable to load synced briefs right now.' },
      { status: 500 }
    );
  }
}
