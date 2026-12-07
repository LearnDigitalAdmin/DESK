import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CreditFlow, isCreditKeyword, isCreditState, type CreditDeps } from '../../handlers/credit.handler';
import { CreditApiError, type CreditOrder } from '../../services/credit.api';
import { STATE } from '../../constants/states';

const order = (o: Partial<CreditOrder>): CreditOrder => ({ orderId: 'a'.repeat(16), state: 'otp_sent', priceKes: 200, phoneMasked: '+254***678', error: null, message: null, ...o });
function harness(script: Record<string, Array<CreditOrder | CreditApiError>>) {
  const sent: any[] = [], writes: Array<[string, any]> = [], calls: Array<[string, any]> = [];
  const d: CreditDeps = {
    api: { call: async (a, p) => { calls.push([a, p]); const r = script[a]?.shift(); if (!r) throw new Error(`unscripted ${a}`); if (r instanceof Error) throw r; return r; } },
    send: async (o) => { sent.push(o); }, write: async (s, c) => { writes.push([s, c]); }, sleep: async () => {}, mainMenu: () => ({ kind: 'text', text: 'MENU' }), actorPhone: '+254700000001',
  };
  return { d, sent, writes, calls };
}

test('keyword and states', () => {
  assert.ok(isCreditKeyword(' credit ')); assert.ok(isCreditKeyword('Alama')); assert.ok(!isCreditKeyword('1'));
  assert.ok(isCreditState(STATE.CREDIT_OTP)); assert.ok(!isCreditState(STATE.MAIN_MENU));
});

test('happy path: id, code, pay, report delivered as a document, back to the menu', async () => {
  const h = harness({
    start: [order({ state: 'otp_sent' })], verify: [order({ state: 'payment_required' })], pay: [order({ state: 'payment_pending' })],
    status: [order({ state: 'generating' }), order({ state: 'ready', code: 'PYC-AAAA-BBBB-CCCC', url: 'https://x/y.pdf', summary: { score: 712, grade: 'B', risk: 'low', validUntil: '2027-01-05T00:00:00Z' } })],
  });
  let ctx = {}; let state: string = STATE.CREDIT_ID;
  const run = async (t: string) => { await new CreditFlow(h.d, { lang: 'en', state, ctx }).handle(t); const w = h.writes[h.writes.length - 1]; if (w) { state = w[0]; ctx = w[1]; } };
  await run('12345678'); assert.equal(state, STATE.CREDIT_OTP);
  await run('123'); assert.match(h.sent[h.sent.length - 1].text, /6-digit/);
  await run('654321'); assert.equal(state, STATE.CREDIT_PHONE);
  await run('same'); assert.equal(h.calls.find((c) => c[0] === 'pay')![1].phone, '+254700000001');
  const doc = h.sent.find((o) => o.kind === 'document');
  assert.equal(doc.filename, 'CreditReport_PYC-AAAA-BBBB-CCCC.pdf'); assert.match(doc.caption, /712\/850/);
  assert.equal(state, STATE.MAIN_MENU);
});

test('a server refusal keeps the user on the step with the server message', async () => {
  const h = harness({ start: [new CreditApiError('not-found', 'We do not have rent payment history for this ID yet.')] });
  await new CreditFlow(h.d, { lang: 'en', state: STATE.CREDIT_ID, ctx: {} }).handle('999999');
  assert.equal(h.writes.length, 0); assert.match(h.sent[0].text, /do not have rent payment history/);
});

test('0 leaves to the main menu from any step; a failed payment returns to the phone step', async () => {
  const h = harness({ status: [order({ state: 'payment_required' })] });
  await new CreditFlow(h.d, { lang: 'sw', state: STATE.CREDIT_PAYING, ctx: { orderId: 'x' } }).handle('hi');
  assert.equal(h.writes[0][0], STATE.CREDIT_PHONE);
  await new CreditFlow(h.d, { lang: 'sw', state: STATE.CREDIT_PHONE, ctx: { orderId: 'x' } }).handle('0');
  assert.equal(h.writes[1][0], STATE.MAIN_MENU);
});
