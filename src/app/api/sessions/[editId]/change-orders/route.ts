import { isValidSessionId } from '@/lib/sessionSchema';
import { getSessionByEditId, listChangeOrdersByEditId } from '@/lib/sessionStore';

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

    const orders = await listChangeOrdersByEditId(editId);
    const sanitized = orders.map((order) => {
      const { ownerHandleHash: omittedOwnerHandleHash, ...rest } = order;
      void omittedOwnerHandleHash;
      return rest;
    });

    return Response.json(
      { changeOrders: sanitized },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return Response.json(
      { error: 'Unable to load change orders right now.' },
      { status: 500 }
    );
  }
}
