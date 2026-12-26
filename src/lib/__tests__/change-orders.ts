import assert from 'node:assert/strict';
import {
  buildChangeOrderShareMessage,
  computeChangeOrderTotals,
  formatCurrency,
  PublicChangeOrderSchema,
} from '../changeOrder';
import { BriefResultSchema } from '../schema';
import {
  createChangeOrder,
  createSession,
  createWorkspaceAccount,
  deleteSessionByEditId,
  getPublicChangeOrderByToken,
  listChangeOrdersByEditId,
} from '../sessionStore';
import { POST as createChangeOrderPost } from '../../app/api/change-orders/route';
import { GET as getChangeOrderGet } from '../../app/api/change-orders/[token]/route';
import { POST as respondChangeOrderPost } from '../../app/api/change-orders/[token]/respond/route';
import { GET as listSessionChangeOrdersGet } from '../../app/api/sessions/[editId]/change-orders/route';

let passed = 0;

async function check(name: string, fn: () => void | Promise<void>): Promise<void> {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

function makeBrief() {
  const now = new Date().toISOString();
  return BriefResultSchema.parse({
    workType: 'website_app',
    originalRequest: 'Bakery website with WhatsApp orders.',
    confirmed: [],
    unclear: [],
    missing: [],
    vagueTerms: [],
    deliverables: [],
    notIncluded: [],
    questions: [],
    meta: {
      createdAt: now,
      verifiedQuoteCount: 0,
      droppedQuoteCount: 0,
    },
  });
}

async function main(): Promise<void> {
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;

  await check('computeChangeOrderTotals and formatCurrency compute INR/USD and GST deterministically', () => {
    const inr = computeChangeOrderTotals(
      [
        { label: 'Rider tracking UI', hours: 8, hourlyRate: 1500 },
        { label: 'Webhook integration', hours: 4.5, hourlyRate: 2000 },
      ],
      18
    );
    assert.equal(inr.subtotal, 21000);
    assert.equal(inr.taxAmount, 3780);
    assert.equal(inr.total, 24780);
    assert.ok(formatCurrency(inr.total, 'INR').includes('₹'));

    const usd = computeChangeOrderTotals(
      [{ label: 'Checkout flow', hours: 3.5, hourlyRate: 80 }],
      10
    );
    assert.equal(usd.subtotal, 280);
    assert.equal(usd.taxAmount, 28);
    assert.equal(usd.total, 308);
    assert.ok(formatCurrency(usd.total, 'USD').includes('$'));
  });

  await check('change order uses a separate 128-bit approvalToken and omits private fields + raw PII publicly', async () => {
    const ws = await createWorkspaceAccount(`CO-Owner-${Date.now()}`, '1234');
    assert.ok(ws);
    const session = await createSession(makeBrief(), ws.handleHash);
    const rawPhone = '+91 98765 43210';
    const rawEmail = 'client@bakerydemo.in';

    const order = await createChangeOrder({
      editId: session.editId,
      title: 'Live rider tracking add-on',
      sourceVerdictText: `Client asked via ${rawEmail}`,
      sourceQuote: `Call ${rawPhone} for live tracking`,
      scopeStatus: 'out_of_scope',
      currency: 'INR',
      lineItems: [{ label: 'Tracking UI', hours: 5, hourlyRate: 2000 }],
      taxPercent: 18,
      deliveryShiftDays: 3,
    });
    assert.ok(order);
    assert.match(order.id, /^[a-f0-9]{32}$/);
    assert.match(order.approvalToken, /^[a-f0-9]{32}$/);
    assert.notEqual(order.approvalToken, order.editId);
    assert.notEqual(order.approvalToken, order.id);
    assert.equal(order.total, 11800);

    const shareMsg = buildChangeOrderShareMessage(order, `https://example.com/co/${order.approvalToken}`);
    assert.ok(shareMsg.includes('₹11,800'));
    assert.ok(shareMsg.includes('+3 days'));

    const pub = await getPublicChangeOrderByToken(order.approvalToken);
    assert.ok(pub);
    PublicChangeOrderSchema.parse(pub);
    assert.equal('editId' in pub, false);
    assert.equal('ownerHandleHash' in pub, false);
    assert.ok(!(pub.sourceQuote ?? '').includes(rawPhone));
    assert.ok(!pub.sourceVerdictText.includes(rawEmail));

    const getRes = await getChangeOrderGet(
      new Request(`http://localhost/api/change-orders/${order.approvalToken}`),
      { params: Promise.resolve({ token: order.approvalToken }) }
    );
    assert.equal(getRes.status, 200);
    const getJson = (await getRes.json()) as Record<string, unknown>;
    assert.equal('editId' in getJson, false);
    assert.equal('ownerHandleHash' in getJson, false);
    assert.ok(!String(getJson.sourceQuote ?? '').includes(rawPhone));

    await deleteSessionByEditId(session.editId);
  });

  await check('API create, list, approve/decline flow, and cascade delete work end to end', async () => {
    const session = await createSession(makeBrief());

    const createReq = new Request('http://localhost/api/change-orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': `co-create-${Date.now()}`,
      },
      body: JSON.stringify({
        editId: session.editId,
        title: 'Online payment gateway',
        sourceVerdictText: 'Not in original brief.',
        sourceQuote: 'Also add Razorpay checkout',
        scopeStatus: 'out_of_scope',
        currency: 'USD',
        lineItems: [{ label: 'Razorpay integration', hours: 5, hourlyRate: 60 }],
        taxPercent: 0,
        deliveryShiftDays: 2,
      }),
    });
    const createRes = await createChangeOrderPost(createReq);
    assert.equal(createRes.status, 201);
    const createdBody = (await createRes.json()) as {
      changeOrder: { id: string; approvalToken: string; total: number; status: string };
      approvalPath: string;
    };
    assert.equal(createdBody.changeOrder.total, 300);
    assert.equal(createdBody.changeOrder.status, 'pending');
    assert.equal(createdBody.approvalPath, `/co/${createdBody.changeOrder.approvalToken}`);

    // Client approves
    const approveReq = new Request(
      `http://localhost/api/change-orders/${createdBody.changeOrder.approvalToken}/respond`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': `co-approve-${Date.now()}`,
        },
        body: JSON.stringify({ decision: 'approved', clientNote: 'Looks good, proceed!' }),
      }
    );
    const approveRes = await respondChangeOrderPost(approveReq, {
      params: Promise.resolve({ token: createdBody.changeOrder.approvalToken }),
    });
    assert.equal(approveRes.status, 200);
    const approvedJson = (await approveRes.json()) as Record<string, unknown>;
    assert.equal(approvedJson.status, 'approved');
    assert.equal(approvedJson.clientNote, 'Looks good, proceed!');
    assert.ok(approvedJson.respondedAt);
    assert.equal('editId' in approvedJson, false);
    assert.equal('ownerHandleHash' in approvedJson, false);

    // Owner list reflects approved status immediately
    const listRes = await listSessionChangeOrdersGet(
      new Request(`http://localhost/api/sessions/${session.editId}/change-orders`),
      { params: Promise.resolve({ editId: session.editId }) }
    );
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      changeOrders: Array<{ id: string; status: string; clientNote: string | null }>;
    };
    assert.equal(listBody.changeOrders.length, 1);
    assert.equal(listBody.changeOrders[0]?.status, 'approved');
    assert.equal(listBody.changeOrders[0]?.clientNote, 'Looks good, proceed!');

    // Cascade delete with parent brief
    assert.equal(await deleteSessionByEditId(session.editId), true);
    assert.equal(await getPublicChangeOrderByToken(createdBody.changeOrder.approvalToken), null);
    assert.deepEqual(await listChangeOrdersByEditId(session.editId), []);
  });

  await check('change-order API routes return 400 on malformed or empty input', async () => {
    const emptyCreate = await createChangeOrderPost(
      new Request('http://localhost/api/change-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `co-bad1-${Date.now()}` },
        body: '',
      })
    );
    assert.equal(emptyCreate.status, 400);

    const badCreate = await createChangeOrderPost(
      new Request('http://localhost/api/change-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `co-bad2-${Date.now()}` },
        body: '{invalid json',
      })
    );
    assert.equal(badCreate.status, 400);

    const badRespond = await respondChangeOrderPost(
      new Request(`http://localhost/api/change-orders/${'a'.repeat(32)}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `co-bad3-${Date.now()}` },
        body: JSON.stringify({ decision: 'maybe' }),
      }),
      { params: Promise.resolve({ token: 'a'.repeat(32) }) }
    );
    assert.equal(badRespond.status, 400);
  });

  console.log(`\nALL ${passed} CHANGE ORDER CHECKS PASSED!`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
