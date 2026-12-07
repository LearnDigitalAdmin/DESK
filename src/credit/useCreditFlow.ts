// The cafe / desk operator-assisted credit report flow. Works for ANY signed-in operator: the legacy "Desk Services" dashboard and the
// full Desk both use it, so a cafe without a Desk plan gets the same service. The tenant proves who they are with a one-time code sent to the
// phone their landlord holds; the operator never sees the score on screen, only a ready PDF to hand over or print.
// Nothing is stored in the browser, and a finished session clears itself after 10 minutes on a shared screen.
import { useCallback, useEffect, useRef, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { functionsAfrica } from '../services/firebaseService';

export type OrderState = 'otp_sent' | 'payment_required' | 'payment_pending' | 'paid' | 'generating' | 'ready' | 'failed';
export interface KioskOrder { orderId: string; state: OrderState; priceKes: number; phoneMasked: string | null; error: { message: string } | null; message: string | null; code?: string; url?: string; summary?: { validUntil: string } }

const POLL_MS = 3000, POLL_MAX_MS = 150_000, CLEAR_AFTER_MS = 10 * 60_000;
async function call(name: string, data: object): Promise<KioskOrder> {
  try { return (await httpsCallable<object, KioskOrder>(functionsAfrica, name)(data)).data; }
  catch (e) { const m = (e as { message?: string }).message; throw new Error(m && !/^internal$/i.test(m) ? m : 'Something went wrong. Check the connection and try again.'); }
}

export function useCreditFlow() {
  const [order, setOrder] = useState<KioskOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(0);

  const reset = useCallback(() => { setOrder(null); setError(null); setBusy(false); }, []);
  const run = useCallback(async (f: () => Promise<KioskOrder | void>) => {
    setBusy(true); setError(null);
    try { const r = await f(); if (r) setOrder(r); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }, []);

  const start = (idNumber: string) => run(() => call('creditTenantStart', { idNumber: idNumber.trim() }));
  const verify = (code: string) => run(() => call('creditTenantVerify', { orderId: order!.orderId, code }));
  const resend = () => run(async () => { await call('creditTenantResendOtp', { orderId: order!.orderId }); });
  const pay = (phone: string) => run(() => { started.current = Date.now(); return call('creditTenantPay', { orderId: order!.orderId, phone }); });

  useEffect(() => {   // follow the payment and the report; stops by itself
    if (!order || !['payment_pending', 'paid', 'generating'].includes(order.state)) return;
    const t = setInterval(async () => {
      if (Date.now() - started.current > POLL_MAX_MS) { clearInterval(t); setError('Still waiting. If the customer paid, check again in a minute.'); return; }
      try { setOrder(await call('creditTenantStatus', { orderId: order.orderId })); } catch { /* keep polling */ }
    }, POLL_MS);
    return () => clearInterval(t);
  }, [order]);

  useEffect(() => {   // shared screen: do not leave a customer's report link open
    if (order?.state !== 'ready') return;
    const t = setTimeout(reset, CLEAR_AFTER_MS);
    return () => clearTimeout(t);
  }, [order?.state, reset]);

  return { order, busy, error, start, verify, resend, pay, reset, recheck: () => run(() => call('creditTenantStatus', { orderId: order!.orderId })) };
}
