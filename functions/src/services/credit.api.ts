/**
 * Rent credit report: client for the PAY public line (creditPublic).
 *   POST {CREDIT_API_URL}  headers: x-lw-key (shared bot key: lets PAY rate-limit per end-user phone instead of per IP)
 *   body: { action: start|resend|verify|pay|status, channelPhone, ...params }  ->  { ok: true, data } | { ok: false, error: { code, message } }
 * No sign-in and no Desk plan is needed: the tenant proves who they are with a one-time code sent to the phone their landlord holds for
 * their ID. Bodies are never logged (they carry signed URLs); there are no automatic retries (an OTP must never be re-sent behind the user's back).
 */
import axios from 'axios';
import { getLwApiKey } from '../config/watch.config';

export const CREDIT_DEFAULT_API_URL = 'https://africa-south1-plot-9fd6e.cloudfunctions.net/creditPublic';
export const getCreditApiUrl = (): string => (process.env.CREDIT_API_URL || '').trim() || CREDIT_DEFAULT_API_URL;

export class CreditApiError extends Error {
  constructor(readonly code: string, message: string) { super(message); this.name = 'CreditApiError'; }
}
export interface CreditOrder {
  orderId: string; state: 'otp_sent' | 'payment_required' | 'payment_pending' | 'paid' | 'generating' | 'ready' | 'failed'; priceKes: number; phoneMasked: string | null;
  error: { code: string; message: string } | null; message: string | null; code?: string; url?: string;
  summary?: { score: number; grade: string; risk: string; validUntil: string };
}
export interface CreditApi { call(action: 'start' | 'resend' | 'verify' | 'pay' | 'status', params: Record<string, unknown>): Promise<CreditOrder> }

export function createCreditApi(channelPhone: string): CreditApi {
  return {
    async call(action, params) {
      let body: { ok?: boolean; data?: CreditOrder; error?: { code?: string; message?: string } } | undefined;
      try {
        const res = await axios.post(getCreditApiUrl(), { action, channelPhone, ...params }, { headers: { 'x-lw-key': getLwApiKey() }, timeout: 40_000, validateStatus: () => true });
        body = res.data;
      } catch { throw new CreditApiError('unavailable', 'We could not reach the service. Please try again in a moment.'); }
      if (body?.ok && body.data) return body.data;
      throw new CreditApiError(String(body?.error?.code ?? 'unavailable'), String(body?.error?.message ?? 'Something went wrong. Please try again.'));
    },
  };
}
