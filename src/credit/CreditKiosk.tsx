import { useState } from 'react';
import { BadgeCheck, Download, Loader2, Smartphone } from 'lucide-react';
import { useCreditFlow } from './useCreditFlow';

const input = 'w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-gray-900 outline-none focus:border-blue-500';
const primary = 'inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50';
const secondary = 'inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50';

/** Helping a tenant get their own rent credit report (KES 200). The tenant is present: they read out the SMS code and pay from their own M-Pesa. */
export default function CreditKiosk() {
  const f = useCreditFlow();
  const [id, setId] = useState('');
  const [code, setCode] = useState('');
  const [phone, setPhone] = useState('');
  const o = f.order;
  const next = () => { f.reset(); setId(''); setCode(''); setPhone(''); };

  return (
    <div className="space-y-4 rounded-2xl bg-white p-5 text-gray-900 shadow">
      <div>
        <h2 className="text-lg font-bold">Rent credit report for a tenant</h2>
        <p className="text-sm text-gray-600">A signed record of how the tenant pays rent, KES 200. It is checked with a code sent to the phone their landlord has for them, so the tenant must be present with their ID number.</p>
      </div>
      {f.error && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{f.error}</div>}

      {!o && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <input aria-label="Tenant ID number" value={id} onChange={(e) => setId(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && id.trim().length >= 5 && !f.busy) void f.start(id); }} placeholder="Tenant ID number" autoComplete="off" className={input} />
          <button className={primary} disabled={f.busy || id.trim().length < 5} onClick={() => void f.start(id)}>{f.busy && <Loader2 className="h-4 w-4 animate-spin" />} Send code</button>
        </div>)}

      {o?.state === 'otp_sent' && (
        <div className="space-y-2">
          <p className="text-sm">A 6-digit code was sent by SMS to <b>{o.phoneMasked}</b>. Ask the tenant to read it out.</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input aria-label="Verification code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" placeholder="6-digit code" className={input} />
            <button className={primary} disabled={f.busy || code.length !== 6} onClick={() => void f.verify(code)}>Verify</button>
            <button className={secondary} disabled={f.busy} onClick={() => void f.resend()}>Resend</button>
          </div>
        </div>)}

      {o?.state === 'payment_required' && (
        <div className="space-y-2">
          {o.message && <p className="text-sm text-green-700">{o.message}</p>}{o.error && <p className="text-sm text-amber-700">{o.error.message}</p>}
          <div className="flex flex-col gap-2 sm:flex-row">
            <input aria-label="Tenant M-Pesa number" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="Tenant's M-Pesa number, e.g. 0712345678" className={input} />
            <button className={primary} disabled={f.busy || phone.replace(/\D/g, '').length < 9} onClick={() => void f.pay(phone)}>{f.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Smartphone className="h-4 w-4" />} Request KES {o.priceKes}</button>
          </div>
          <p className="text-xs text-gray-500">The tenant enters their M-Pesa PIN on their own phone.</p>
        </div>)}

      {o && ['payment_pending', 'paid', 'generating'].includes(o.state) && (
        <div role="status" className="flex items-center gap-2 rounded-xl bg-blue-50 p-3 text-sm text-blue-800"><Loader2 className="h-4 w-4 animate-spin" />{o.state === 'payment_pending' ? (o.message || 'Waiting for the tenant to confirm on their phone.') : 'Payment received. Preparing the signed report…'}</div>)}
      {o?.state === 'failed' && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{o.error?.message}</div>}

      {o?.state === 'ready' && o.url && (
        <div className="space-y-2 rounded-xl bg-green-50 p-4">
          <p className="flex items-center gap-2 font-semibold text-green-800"><BadgeCheck className="h-5 w-5" /> The report is ready</p>
          <a href={o.url} target="_blank" rel="noopener noreferrer" className={primary}><Download className="h-4 w-4" /> Open to print or save (PDF)</a>
          {o.code && <p className="text-xs text-gray-600">Verify at plot-check.samuhia.co.ke with <b className="font-mono">{o.code}</b>. Valid for 30 days.</p>}
        </div>)}

      {o && <button className={secondary} onClick={next}>{o.state === 'ready' ? 'Next customer' : 'Cancel'}</button>}
    </div>
  );
}
