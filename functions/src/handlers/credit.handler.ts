/**
 * Rent credit report on WhatsApp (the public line). Keyword: CREDIT / SCORE / ALAMA. Not tied to a Desk plan: any tenant can use it.
 *   ID -> one-time code (sent by SMS to the phone the landlord holds) -> (free on WhatsApp) -> the signed PDF arrives as a document.
 * The server owns every price, threshold and limit; this module only talks and relays. Logic is dependency-injected so it is unit-tested.
 */
import { Session } from '../types/session.types';
import { Lang, Outbound } from '../types/watch.types';
import { STATE } from '../constants/states';
import { CreditApi, CreditApiError, CreditOrder, createCreditApi } from '../services/credit.api';
import { getSession, updateSessionState } from '../services/session.service';
import { formatPhoneForWhatsApp } from '../services/whatsapp.service';
import { sendOutbound } from '../services/wa.sender';
import { cloudSenderDeps } from '../services/outbound.service';
import { mainMenuReply } from '../utils/ui';
import { insideServiceWindow, toE164 } from '../utils/watch.format';
import { logger } from '../utils/logger';

export interface CreditCtx { orderId?: string }
export interface CreditDeps {
  api: CreditApi; send: (o: Outbound) => Promise<unknown>; write: (state: string, ctx: CreditCtx) => Promise<void>;
  sleep: (ms: number) => Promise<void>; mainMenu: (lang: Lang) => Outbound; actorPhone: string;
}

const CREDIT_STATES: string[] = [STATE.CREDIT_ID, STATE.CREDIT_OTP, STATE.CREDIT_PHONE, STATE.CREDIT_PAYING];
export const isCreditState = (s: string | undefined): boolean => !!s && CREDIT_STATES.includes(s);
export function isCreditKeyword(input: string): boolean {
  const c = (input || '').trim().replace(/\s+/g, ' ').toUpperCase();
  return c === 'CREDIT' || c === 'SCORE' || c === 'CREDIT REPORT' || c === 'CREDIT SCORE' || c === 'ALAMA' || c === 'ALAMA YA MKOPO';
}

const M: Record<string, { en: (a?: any) => string; sw: (a?: any) => string }> = {
  ASK_ID: { en: () => 'Get your rent credit report (free): a signed record of how you pay rent that you can show a lender or landlord.\n\nReply with your *ID number*. Send 0 for the main menu.', sw: () => 'Pata ripoti yako ya mkopo wa kodi (bure): rekodi iliyosainiwa ya jinsi unavyolipa kodi unayoweza kuonyesha benki au mwenye nyumba.\n\nJibu na *nambari yako ya kitambulisho*. Tuma 0 kwa menyu kuu.' },
  ASK_OTP: { en: (a) => `We sent a 6-digit code by SMS to *${a}*, the number your landlord has for you. Reply with the code, or send RESEND. Send 0 to cancel.`, sw: (a) => `Tumetuma msimbo wa tarakimu 6 kwa SMS kwa *${a}*, nambari ambayo mwenye nyumba wako anayo. Jibu na msimbo, au tuma RESEND. Tuma 0 kughairi.` },
  BAD_OTP: { en: () => 'Please reply with the 6-digit code.', sw: () => 'Tafadhali jibu na msimbo wa tarakimu 6.' },
  OTP_RESENT: { en: () => 'A new code has been sent.', sw: () => 'Msimbo mpya umetumwa.' },
  ASK_PHONE: { en: (a) => `Verified. The report costs *KES ${a}*. Reply with the M-Pesa number to pay from, or send SAME to use this WhatsApp number. Send 0 to cancel.`, sw: (a) => `Imethibitishwa. Ripoti inagharimu *KES ${a}*. Jibu na nambari ya M-Pesa ya kulipa, au tuma SAME kutumia nambari hii ya WhatsApp. Tuma 0 kughairi.` },
  PREPARING: { en: () => 'Verified. Your report is being prepared and will arrive here in a moment.', sw: () => 'Imethibitishwa. Ripoti yako inaandaliwa na itafika hapa muda mfupi.' },
  PAYING: { en: () => 'Check your phone and enter your M-Pesa PIN. Your report will arrive here as soon as the payment is confirmed.', sw: () => 'Angalia simu yako na uweke PIN ya M-Pesa. Ripoti yako itafika hapa mara malipo yatakapothibitishwa.' },
  WAITING: { en: () => 'Still waiting for the payment or the report. Reply with any message in a moment, or 0 for the main menu.', sw: () => 'Bado tunasubiri malipo au ripoti. Jibu na ujumbe wowote baada ya muda, au 0 kwa menyu kuu.' },
  RETRY_PAY: { en: () => 'The payment was not completed. Reply with the M-Pesa number to try again, or 0 to cancel.', sw: () => 'Malipo hayakukamilika. Jibu na nambari ya M-Pesa kujaribu tena, au 0 kughairi.' },
  CAPTION: { en: (a) => `Your rent credit report: ${a.score}/850 (grade ${a.grade}). Verify at plot-check.samuhia.co.ke with code ${a.code}. Valid until ${a.until}.`, sw: (a) => `Ripoti yako ya mkopo wa kodi: ${a.score}/850 (daraja ${a.grade}). Thibitisha kwenye plot-check.samuhia.co.ke kwa msimbo ${a.code}. Halali hadi ${a.until}.` },
  FAILED: { en: () => 'Sorry, we could not complete this request. Please try again later.', sw: () => 'Samahani, hatukuweza kukamilisha ombi hili. Tafadhali jaribu tena baadaye.' },
};
const msg = (k: keyof typeof M, lang: Lang, a?: unknown): string => M[k][lang === 'sw' ? 'sw' : 'en'](a);
const text = (t: string): Outbound => ({ kind: 'text', text: t });
const POLL_EVERY_MS = 5000, POLL_FOR_MS = 45_000;

export class CreditFlow {
  constructor(private d: CreditDeps, private s: { lang: Lang; state: string; ctx: CreditCtx }) {}

  async start(): Promise<void> { await this.d.write(STATE.CREDIT_ID, {}); await this.d.send(text(msg('ASK_ID', this.s.lang))); }

  async handle(input: string): Promise<void> {
    const t = (input || '').trim();
    if (t === '0' || t === '#') { await this.leave(); return; }
    try {
      switch (this.s.state) {
        case STATE.CREDIT_ID: return await this.onId(t);
        case STATE.CREDIT_OTP: return await this.onOtp(t);
        case STATE.CREDIT_PHONE: return await this.onPhone(t);
        case STATE.CREDIT_PAYING: return await this.onPaying();
      }
    } catch (e) {
      if (e instanceof CreditApiError) { await this.d.send(text(e.message)); return; }   // the server's message is already user-friendly; the user stays on this step
      logger.error('Credit flow error', e);
      await this.d.send(text(msg('FAILED', this.s.lang)));
    }
  }

  private async leave(): Promise<void> { await this.d.write(STATE.MAIN_MENU, {}); await this.d.send(this.d.mainMenu(this.s.lang)); }

  private async onId(t: string): Promise<void> {
    const o = await this.d.api.call('start', { idNumber: t });
    await this.d.write(STATE.CREDIT_OTP, { orderId: o.orderId });
    this.s.ctx = { orderId: o.orderId };
    await this.d.send(text(msg('ASK_OTP', this.s.lang, o.phoneMasked ?? 'your phone')));
  }
  private async onOtp(t: string): Promise<void> {
    const orderId = this.s.ctx.orderId!;
    if (/^resend$/i.test(t)) { await this.d.api.call('resend', { orderId }); await this.d.send(text(msg('OTP_RESENT', this.s.lang))); return; }
    if (!/^\d{6}$/.test(t)) { await this.d.send(text(msg('BAD_OTP', this.s.lang))); return; }
    const o = await this.d.api.call('verify', { orderId, code: t });
    if (o.state === 'ready') { await this.deliver(o); return; }
    if (!(o.priceKes > 0)) {   // free on WhatsApp: no payment step, just wait for the report
      await this.d.write(STATE.CREDIT_PAYING, { orderId });
      this.s.state = STATE.CREDIT_PAYING;
      await this.d.send(text(msg('PREPARING', this.s.lang)));
      let cur = o;
      for (let waited = 0; waited < POLL_FOR_MS && ['paid', 'generating'].includes(cur.state); waited += POLL_EVERY_MS) { await this.d.sleep(POLL_EVERY_MS); cur = await this.d.api.call('status', { orderId }); }
      await this.after(cur);
      return;
    }
    await this.d.write(STATE.CREDIT_PHONE, { orderId });
    await this.d.send(text(msg('ASK_PHONE', this.s.lang, o.priceKes)));
  }
  private async onPhone(t: string): Promise<void> {
    const orderId = this.s.ctx.orderId!;
    const phone = /^(same|hii)$/i.test(t) ? this.d.actorPhone : t;
    let o = await this.d.api.call('pay', { orderId, phone });
    await this.d.write(STATE.CREDIT_PAYING, { orderId });
    this.s.state = STATE.CREDIT_PAYING;
    await this.d.send(text(msg('PAYING', this.s.lang)));
    for (let waited = 0; waited < POLL_FOR_MS && ['payment_pending', 'paid', 'generating'].includes(o.state); waited += POLL_EVERY_MS) {
      await this.d.sleep(POLL_EVERY_MS);
      o = await this.d.api.call('status', { orderId });
    }
    await this.after(o);
  }
  private async onPaying(): Promise<void> { await this.after(await this.d.api.call('status', { orderId: this.s.ctx.orderId! })); }

  private async after(o: CreditOrder): Promise<void> {
    if (o.state === 'ready') { await this.deliver(o); return; }
    if (o.state === 'payment_required') { await this.d.write(STATE.CREDIT_PHONE, { orderId: o.orderId }); await this.d.send(text(msg('RETRY_PAY', this.s.lang))); return; }
    if (o.state === 'failed') { await this.d.send(text(o.error?.message || msg('FAILED', this.s.lang))); await this.leave(); return; }
    await this.d.send(text(msg('WAITING', this.s.lang)));
  }
  private async deliver(o: CreditOrder): Promise<void> {
    if (!o.url || !o.summary || !o.code) { await this.d.send(text(msg('WAITING', this.s.lang))); return; }
    await this.d.send({ kind: 'document', url: o.url, filename: `CreditReport_${o.code}.pdf`, caption: msg('CAPTION', this.s.lang, { score: o.summary.score, grade: o.summary.grade, code: o.code, until: new Date(o.summary.validUntil).toISOString().slice(0, 10) }) });
    await this.leave();
  }
}

// ── production wiring ───────────────────────────────────────────────
const readCtx = (s: Session): CreditCtx => { const raw = (s.context as Record<string, unknown> | undefined)?.credit; return (raw && typeof raw === 'object' ? raw : {}) as CreditCtx; };
function buildDeps(phone: string): CreditDeps {
  const to = formatPhoneForWhatsApp(phone);
  return {
    api: createCreditApi(toE164(phone)), send: (o) => sendOutbound(to, o, cloudSenderDeps()), write: async (state, ctx) => { await updateSessionState(phone, state, { credit: ctx }); },
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)), mainMenu: mainMenuReply, actorPhone: toE164(phone),
  };
}
/** Keyword entry. Sends its own replies; returns '' so the webhook sends nothing more. */
export async function beginCredit(phone: string, session: Session): Promise<string> { await new CreditFlow(buildDeps(phone), { lang: session.language, state: STATE.CREDIT_ID, ctx: {} }).start(); return ''; }
/** Any message while the session is in a CREDIT_* state. */
export async function handleCreditMessage(phone: string, input: string, session: Session, inboundTimestampSec?: number | string): Promise<void> {
  if (!insideServiceWindow(inboundTimestampSec, Date.now())) { logger.warn('Credit: inbound message outside the 24 h window, not replying'); return; }
  const fresh = (await getSession(phone)) ?? session;
  await new CreditFlow(buildDeps(phone), { lang: fresh.language, state: fresh.currentState, ctx: readCtx(fresh) }).handle(input);
}
