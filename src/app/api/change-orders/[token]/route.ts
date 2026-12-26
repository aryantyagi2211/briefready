import { isValidSessionId } from '@/lib/sessionSchema';
import { getPublicChangeOrderByToken } from '@/lib/sessionStore';

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> }
): Promise<Response> {
  const { token } = await context.params;
  if (!isValidSessionId(token)) {
    return Response.json({ error: 'Change order not found.' }, { status: 404 });
  }

  try {
    const order = await getPublicChangeOrderByToken(token);
    if (!order) {
      return Response.json({ error: 'Change order not found.' }, { status: 404 });
    }
    return Response.json(order, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return Response.json(
      { error: 'Unable to load this change order right now.' },
      { status: 500 }
    );
  }
}
