import { useState } from "react";
import { deskApi, DeskApiError } from "../../api";
import { Badge, Card, FormField, Page, buttonClass, inputClass } from "../../ui";
import { ROLES, friendly, needsOffice, officeCodeOk, payProblem, personProblem, type Account, type PayForm, type PersonForm } from "./teamLogic";

interface Office { id: string; name: string; code: string; status: string; adminUid: string }
interface Member { uid: string; role: string; officeId: string; status: string; name: string; phone: string }
interface Plan { tier: string; accountType: string | null; entitlements: { maxStaff?: number; maxOffices?: number } | null }
const blankPerson: PersonForm = { name: "", phone: "", email: "", nationalId: "" };
const today = () => new Date().toISOString().slice(0, 10);
const blankPay = (): PayForm => ({ amount: "", payDay: "28", startDate: today() });

function PersonFields({ v, set, id }: { v: PersonForm; set: (p: PersonForm) => void; id: string }) {
  const f = (k: keyof PersonForm, label: string, mode?: "tel" | "email") => (
    <FormField label={label} htmlFor={`${id}-${k}`}>
      <input id={`${id}-${k}`} className={inputClass} type={mode} inputMode={mode === "tel" ? "tel" : undefined} value={v[k]} onChange={(e) => set({ ...v, [k]: e.target.value })} />
    </FormField>
  );
  return <>{f("name", "Full name")}{f("phone", "Phone (M-Pesa number)", "tel")}{f("email", "Email", "email")}{f("nationalId", "National ID")}</>;
}
function PayFields({ v, set, id }: { v: PayForm; set: (p: PayForm) => void; id: string }) {
  return (
    <>
      <FormField label="Monthly pay (KES)" htmlFor={`${id}-a`}><input id={`${id}-a`} inputMode="decimal" className={inputClass} value={v.amount} onChange={(e) => set({ ...v, amount: e.target.value })} /></FormField>
      <FormField label="Pay day (1-28)" htmlFor={`${id}-d`}><input id={`${id}-d`} inputMode="numeric" className={inputClass} value={v.payDay} onChange={(e) => set({ ...v, payDay: e.target.value })} /></FormField>
      <FormField label="Start date" htmlFor={`${id}-s`}><input id={`${id}-s`} type="date" className={inputClass} value={v.startDate} onChange={(e) => set({ ...v, startDate: e.target.value })} /></FormField>
    </>
  );
}

export default function TeamScreen() {
  const [code, setCode] = useState("");
  const [entity, setEntity] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [offices, setOffices] = useState<Office[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [oName, setOName] = useState(""), [oCode, setOCode] = useState("");
  const [oAdmin, setOAdmin] = useState<PersonForm>(blankPerson), [oPay, setOPay] = useState<PayForm>(blankPay());
  const [role, setRole] = useState(""), [officeId, setOfficeId] = useState("");
  const [person, setPerson] = useState<PersonForm>(blankPerson), [pay, setPay] = useState<PayForm>(blankPay());

  const account: Account = plan?.accountType === "agency" ? "agency" : "landlord";
  const activeOffices = offices.filter((o) => o.status === "active");
  const run = async (action: "get_plan" | "list_offices" | "list_members" | "create_office" | "create_member", payload: Record<string, unknown> = {}, ent = entity) =>
    (await deskApi.assetWrite({ action, entityCode: ent, requestId: crypto.randomUUID(), payload })).result as never;
  const fail = (e: unknown) => setError(friendly(e instanceof DeskApiError ? e.message : "Something went wrong. Try again."));

  async function load(ent = code.trim().toUpperCase()) {
    setBusy(true); setError(null);
    try {
      const [p, o, m] = await Promise.all([run("get_plan", {}, ent), run("list_offices", {}, ent), run("list_members", {}, ent)]) as [Plan, { items: Office[] }, { items: Member[] }];
      setEntity(ent); setPlan(p); setOffices(o.items); setMembers(m.items);
      setRole((r) => r || ROLES[p.accountType === "agency" ? "agency" : "landlord"][0].id);
    } catch (e) { setPlan(null); fail(e); }
    setBusy(false);
  }
  async function submit(kind: "office" | "member") {
    const problem = kind === "office"
      ? (oName.trim().length < 2 ? "Enter the office name." : !officeCodeOk(oCode) ? "Office code must be 2 to 4 letters." : personProblem(oAdmin) ?? payProblem(oPay))
      : (needsOffice(role) && !officeId ? "Pick an office." : personProblem(person) ?? payProblem(pay));
    if (problem) { setError(problem); return; }
    setBusy(true); setError(null); setOk(null);
    try {
      if (kind === "office") {
        await run("create_office", { name: oName.trim(), code: oCode.trim().toUpperCase(), admin: { person: oAdmin, pay: { ...oPay, costCentre: "office" } } });
        setOk(`Office ${oName.trim()} created. The admin has been sent an SMS invite.`); setOName(""); setOCode(""); setOAdmin(blankPerson); setOPay(blankPay());
      } else {
        await run("create_member", { role, ...(needsOffice(role) ? { officeId } : {}), person, pay: { ...pay, costCentre: needsOffice(role) ? "office" : "ho" }, invite: "sms" });
        setOk(`${person.name.trim()} added. They have been sent an SMS invite.`); setPerson(blankPerson); setPay(blankPay());
      }
      await load(entity);
    } catch (e) { fail(e); setBusy(false); }
  }

  return (
    <Page title="Offices & staff" subtitle="Set up offices and team for a Plot Yangu account you onboard. The account must have authorised your desk. Plan limits apply.">
      {ok && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{ok}</div>}
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
      <Card title="Account">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row">
          <input aria-label="Landlord code" className={inputClass} placeholder="PYL-0001" value={code} onChange={(e) => setCode(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && code.trim() && !busy) void load(); }} />
          <button className={buttonClass.secondary} disabled={busy || !code.trim()} onClick={() => void load()}>{busy ? "Loading…" : "Load"}</button>
        </div>
      </Card>

      {plan && (
        <>
          <Card title="Current setup">
            <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
              <dt className="text-gray-500">Plan</dt><dd className="text-right"><Badge tone="blue">{plan.tier}</Badge> <Badge>{account}</Badge></dd>
              {plan.entitlements?.maxOffices !== undefined && <><dt className="text-gray-500">Office limit</dt><dd className="text-right">{plan.entitlements.maxOffices}</dd></>}
              <dt className="text-gray-500">Offices</dt>
              <dd className="min-w-0 break-words text-right">{offices.length ? offices.map((o) => `${o.name} (${o.code}, ${o.status})`).join(", ") : "None"}</dd>
              <dt className="text-gray-500">Team</dt>
              <dd className="min-w-0 break-words text-right">{members.length ? members.map((m) => `${m.name} (${m.role.replace("_", " ")}, ${m.status})`).join(", ") : "None"}</dd>
            </dl>
          </Card>

          {account === "agency" && (
            <Card title="Add an office">
              <p className="mb-3 text-sm text-gray-600">An office is created together with its admin, who is invited by SMS.</p>
              <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                <FormField label="Office name" htmlFor="of-name"><input id="of-name" className={inputClass} value={oName} onChange={(e) => setOName(e.target.value)} /></FormField>
                <FormField label="Office code (2-4 letters)" htmlFor="of-code"><input id="of-code" className={inputClass} value={oCode} maxLength={4} onChange={(e) => setOCode(e.target.value.toUpperCase())} /></FormField>
                <PersonFields v={oAdmin} set={setOAdmin} id="oa" /><PayFields v={oPay} set={setOPay} id="op" />
              </div>
              <div className="mt-3"><button className={buttonClass.primary} disabled={busy} onClick={() => void submit("office")}>Create office</button></div>
            </Card>
          )}

          <Card title="Add staff">
            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              <FormField label="Role" htmlFor="st-role">
                <select id="st-role" className={inputClass} value={role} onChange={(e) => setRole(e.target.value)}>{ROLES[account].map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select>
              </FormField>
              {needsOffice(role) && (
                <FormField label="Office" htmlFor="st-office">
                  <select id="st-office" className={inputClass} value={officeId} onChange={(e) => setOfficeId(e.target.value)}>
                    <option value="">Select…</option>{activeOffices.map((o) => <option key={o.id} value={o.id}>{o.name} ({o.code})</option>)}
                  </select>
                </FormField>
              )}
              <PersonFields v={person} set={setPerson} id="st" /><PayFields v={pay} set={setPay} id="sp" />
            </div>
            <div className="mt-3"><button className={buttonClass.primary} disabled={busy} onClick={() => void submit("member")}>Add staff member</button></div>
          </Card>
        </>
      )}
    </Page>
  );
}
