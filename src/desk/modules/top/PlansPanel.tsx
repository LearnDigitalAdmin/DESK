import { useState } from "react";
import { deskApi, DeskApiError, summaryTopPlan } from "../../api";
import type { TopGetPlanOut } from "../../api";
import { Badge, Card, FormField, buttonClass, inputClass } from "../../ui";
import Notice from "./Notice";
import TopOtpDialog from "./TopOtpDialog";

const TIERS = ["free", "solo", "business", "pro", "enterprise", "custom"] as const;
const int = (s: string): number | undefined => (s.trim() === "" ? undefined : Number(s));

/** Top desk: look up a landlord by PYL- code, then set plan, expiry and (for custom plans) price, fee cut and team limits. */
export default function PlansPanel() {
  const [code, setCode] = useState("");
  const [data, setData] = useState<TopGetPlanOut | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tier, setTier] = useState<string>("custom");
  const [expiry, setExpiry] = useState("");
  const [pct, setPct] = useState("");
  const [monthly, setMonthly] = useState("");
  const [annual, setAnnual] = useState("");
  const [lim, setLim] = useState({ staff: "", offices: "", agents: "", accountants: "" });
  const [confirm, setConfirm] = useState(false);
  const custom = tier === "custom";
  const landlord = code.trim().toUpperCase();

  async function load() {
    setBusy(true); setError(null); setNotice(null);
    try {
      const r = await deskApi.top.getPlan({ landlordCode: landlord });
      setData(r); setTier(r.plan.tier);
      setExpiry(r.plan.expiry ? r.plan.expiry.slice(0, 10) : "");
      setPct(r.plan.customPlatformPct?.toString() ?? ""); setMonthly(r.plan.customPlanPrice?.monthly.toString() ?? ""); setAnnual(r.plan.customPlanPrice?.annual.toString() ?? "");
      const e = r.plan.entitlements ?? {};
      setLim({ staff: e.maxStaff?.toString() ?? "", offices: e.maxOffices?.toString() ?? "", agents: e.maxAgents?.toString() ?? "", accountants: e.maxAccountants?.toString() ?? "" });
    } catch (e) { setData(null); setError(e instanceof DeskApiError ? e.message : "Could not load that landlord."); }
    setBusy(false);
  }

  const pctN = Number(pct), monthlyN = Number(monthly), annualN = Number(annual);
  const customOk = !custom || (pct.trim() !== "" && pctN >= 0 && pctN <= 5 && Math.round(pctN * 100) === pctN * 100 && monthlyN > 0 && annualN > 0);
  const summary = summaryTopPlan(landlord, tier, custom ? pctN : undefined, custom ? monthlyN : undefined);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {notice && <Notice tone="ok">{notice}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      <Card title="Find a landlord">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row">
          <input aria-label="Landlord code" className={inputClass} value={code} placeholder="PYL-0001" onChange={(e) => setCode(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && code.trim() && !busy) void load(); }} />
          <button className={buttonClass.secondary} disabled={busy || !code.trim()} onClick={() => void load()}>{busy ? "Loading…" : "Load"}</button>
        </div>
      </Card>

      {data && (
        <>
          <Card title="Current">
            <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
              <dt className="text-gray-500">Plan</dt><dd className="text-right"><Badge tone="blue">{data.plan.tier}</Badge></dd>
              <dt className="text-gray-500">Expires</dt><dd className="text-right">{data.plan.expiry ? new Date(data.plan.expiry).toLocaleDateString("en-KE") : "None"}</dd>
              <dt className="text-gray-500">Account</dt><dd className="text-right">{data.plan.accountType ?? "landlord"}</dd>
              {data.plan.customPlatformPct !== null && <><dt className="text-gray-500">Fee cut</dt><dd className="text-right">{data.plan.customPlatformPct}%</dd></>}
              <dt className="text-gray-500">Offices</dt>
              <dd className="min-w-0 break-words text-right">{data.offices.length ? data.offices.map((o) => `${o.name} (${o.code}, ${o.status})`).join(", ") : "None"}</dd>
              <dt className="text-gray-500">Team</dt><dd className="text-right">{data.members.filter((m) => m.status === "active").length} active of {data.members.length}</dd>
            </dl>
          </Card>

          <Card title="Change plan">
            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              <FormField label="Plan" htmlFor="pl-tier">
                <select id="pl-tier" className={inputClass} value={tier} onChange={(e) => setTier(e.target.value)}>{TIERS.map((t) => <option key={t} value={t}>{t}</option>)}</select>
              </FormField>
              <FormField label="Expiry (blank keeps current)" htmlFor="pl-exp"><input id="pl-exp" type="date" className={inputClass} value={expiry} onChange={(e) => setExpiry(e.target.value)} /></FormField>
              {custom && (
                <>
                  <FormField label="Platform fee cut on rent (%)" htmlFor="pl-pct" hint="0 to 5, up to 2 decimals. Applies only to this custom plan.">
                    <input id="pl-pct" inputMode="decimal" className={inputClass} value={pct} onChange={(e) => setPct(e.target.value)} />
                  </FormField>
                  <div />
                  <FormField label="Monthly price (KES)" htmlFor="pl-m"><input id="pl-m" inputMode="decimal" className={inputClass} value={monthly} onChange={(e) => setMonthly(e.target.value)} /></FormField>
                  <FormField label="Annual price (KES)" htmlFor="pl-a"><input id="pl-a" inputMode="decimal" className={inputClass} value={annual} onChange={(e) => setAnnual(e.target.value)} /></FormField>
                  {(["staff", "offices", "agents", "accountants"] as const).map((k) => (
                    <FormField key={k} label={`Max ${k}`} htmlFor={`pl-${k}`} hint="Blank = enterprise default">
                      <input id={`pl-${k}`} inputMode="numeric" className={inputClass} value={lim[k]} onChange={(e) => setLim({ ...lim, [k]: e.target.value })} />
                    </FormField>
                  ))}
                </>
              )}
            </div>
            <p className="mt-3 text-xs text-gray-500">The owner renews by themselves in the app (M-Pesa); time left is kept. You only need this to change terms.</p>
            <div className="mt-3"><button className={buttonClass.primary} disabled={!customOk} onClick={() => setConfirm(true)}>Review and confirm</button></div>
          </Card>
        </>
      )}

      {confirm && (
        <TopOtpDialog open title="Change landlord plan" action="set_plan" summary={summary} confirmLabel="Confirm plan change" onClose={() => setConfirm(false)}
          execute={async (actionId, otp) => {
            await deskApi.top.setPlan({
              landlordCode: landlord, tier, ...(expiry ? { expiry } : {}),
              ...(custom ? { customPlatformPct: pctN, customPlanPrice: { monthly: monthlyN, annual: annualN },
                entitlements: { maxStaff: int(lim.staff), maxOffices: int(lim.offices), maxAgents: int(lim.agents), maxAccountants: int(lim.accountants) } } : {}),
              actionId, otp,
            });
            setNotice(`${landlord} is now on ${tier}.`);
            await load();
          }} />
      )}
    </div>
  );
}
