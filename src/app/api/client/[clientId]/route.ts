import { isValidSessionId } from '@/lib/sessionSchema';
import { getPublicClientSession } from '@/lib/sessionStore';

export async function GET(
  _req: Request,
  context: { params: Promise<{ clientId: string }> }
): Promise<Response> {
  const { clientId } = await context.params;
  if (!isValidSessionId(clientId)) {
    return Response.json({ error: 'Brief link not found.' }, { status: 404 });
  }

  try {
    const publicSession = await getPublicClientSession(clientId);
    if (!publicSession) {
      return Response.json({ error: 'Brief link not found.' }, { status: 404 });
    }
    return Response.json(publicSession, { status: 200 });
  } catch {
    return Response.json(
      { error: 'Unable to load this brief right now.' },
      { status: 500 }
    );
  }
}
