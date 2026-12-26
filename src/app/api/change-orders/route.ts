import { CreateChangeOrderInputSchema } from '@/lib/changeOrder';
import { readBoundedJson } from '@/lib/http';
import { checkRateLimitAsync, getClientIp } from '@/lib/rateLimit';
import { createChangeOrder } from '@/lib/sessionStore';

export async function POST(req: Request): Promise<Response> {
  const rateLimit = await checkRateLimitAsync(getClientIp(req));
  if (!rateLimit.allowed) {
    return Response.json(
      {
        error: 'Rate limit exceeded. Please wait before creating another change order.',
        retryAfterSec: rateLimit.retryAfterSec,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rateLimit.retryAfterSec) },
      }
    );
  }

  const body = await readBoundedJson(req, 128_000);
  if (!body.ok) {
    return Response.json({ error: body.error }, { status: 400 });
  }

  const parsed = CreateChangeOrderInputSchema.safeParse(body.data);
  if (!parsed.success) {
    return Response.json(
      {
        error:
          'Invalid change order payload. Provide a valid editId, title, currency (INR or USD), and at least one line item.',
      },
      { status: 400 }
    );
  }

  try {
    const order = await createChangeOrder(parsed.data);
    if (!order) {
      return Response.json({ error: 'Saved brief not found.' }, { status: 404 });
    }

    const { ownerHandleHash: omittedOwnerHandleHash, ...ownerSummary } = order;
    void omittedOwnerHandleHash;

    return Response.json(
      {
        changeOrder: ownerSummary,
        approvalPath: `/co/${order.approvalToken}`,
      },
      { status: 201 }
    );
  } catch {
    return Response.json(
      { error: 'Unable to create change order right now.' },
      { status: 500 }
    );
  }
}
