import { isValidSessionId } from '@/lib/sessionSchema';
import { getSessionByEditId } from '@/lib/sessionStore';

export async function GET(
  _req: Request,
  context: { params: Promise<{ editId: string }> }
): Promise<Response> {
  const { editId } = await context.params;
  if (!isValidSessionId(editId)) {
    return Response.json({ error: 'Session not found.' }, { status: 404 });
  }

  try {
    const session = await getSessionByEditId(editId);
    if (!session) {
      return Response.json({ error: 'Session not found.' }, { status: 404 });
    }
    return Response.json(session, { status: 200 });
  } catch {
    return Response.json(
      { error: 'Unable to load session right now.' },
      { status: 500 }
    );
  }
}
