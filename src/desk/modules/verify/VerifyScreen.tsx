import { useState } from "react";
import { Badge, Card, Page, buttonClass, inputClass } from "../../ui";
import { verifyReceiptCode, type VerifyResult } from "./verifyReceipt";

const Row = ({ k, v }: { k: string; v: string }) => (
  <><dt className="text-gray-500">{k}</dt><dd className="min-w-0 break-words text-right font-medium text-gray-900">{v}</dd></>
);

export default function VerifyScreen() {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<VerifyResult | null>(null);
  async function run() { setBusy(true); setRes(null); setRes(await verifyReceiptCode(input)); setBusy(false); }
  return (
    <Page title="Verify receipt or credit report" subtitle="Enter the code printed on a rent receipt (PYR-) or a credit report (PYC- or PYS-), or paste its verify link. Compare every line with the paper.">
      <Card title="Document code">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row">
          <input aria-label="Document code" className={inputClass} value={input} placeholder="PYR- / PYC- / PYS-XXXX-XXXX-XXXX" autoComplete="off" autoCapitalize="characters"
            onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && input.trim() && !busy) void run(); }} />
          <button className={buttonClass.primary} disabled={busy || !input.trim()} onClick={() => void run()}>{busy ? "Checking…" : "Verify"}</button>
        </div>
      </Card>
      {res && !res.ok && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{res.message}</div>}
      {res?.ok && res.kind === "credit" && (
        <Card title={res.status === "expired" ? "Genuine, but expired" : res.type === "tenant" ? "Genuine credit report" : "Genuine screening summary"}>
          <div className="mb-3"><Badge tone={res.status === "expired" ? "amber" : "green"}>{res.status === "expired" ? "Expired" : "Verified"}</Badge></div>
          <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
            <Row k="Type" v={res.typeLabel} /><Row k="Code" v={res.code} />{res.score !== null && <Row k="Credit score" v={`${res.score} / 850 (${res.grade})`} />}{res.risk && <Row k="Risk" v={res.risk} />}
            <Row k="Data health" v={`${res.health} / 100`} /><Row k="Months of history" v={String(res.months)} /><Row k="Tenant" v={`${res.subject}, ID ending ${res.idLast}`} />
            <Row k="Data as at" v={new Date(res.asOf).toLocaleDateString("en-KE")} /><Row k="Valid until" v={new Date(res.validUntil).toLocaleDateString("en-KE")} /><Row k="Model" v={res.model} />
            {res.basis !== "platform" && <Row k="Basis" v="Includes unverified, manually entered history" />}
          </dl>
          {res.status === "expired" && <p className="mt-2 text-xs text-amber-800">Authentic, but past its validity. Ask for a current report.</p>}
          {res.downloadUrl && <a className="mt-3 inline-block text-sm font-semibold text-blue-700 underline" href={res.downloadUrl} target="_blank" rel="noreferrer">Download PDF</a>}
        </Card>
      )}
      {res?.ok && res.kind !== "credit" && (
        <Card title="Genuine receipt">
          <div className="mb-3"><Badge tone="green">Verified</Badge></div>
          <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
            <Row k="Code" v={res.code} />
            <Row k="Amount" v={`${res.currency} ${res.amount.toLocaleString("en-KE", { minimumFractionDigits: 2 })}`} />
            <Row k="Paid on" v={new Date(res.paidAt).toLocaleDateString("en-KE")} />
            <Row k="Received from" v={res.payer} /><Row k="Property" v={res.property} /><Row k="Invoice" v={res.invoice} />
            <Row k="Method" v={res.method || "-"} /><Row k="Issued by" v={res.issuedBy} />
          </dl>
          {res.downloadUrl && <a className="mt-3 inline-block text-sm font-semibold text-blue-700 underline" href={res.downloadUrl} target="_blank" rel="noreferrer">Download PDF</a>}
        </Card>
      )}
    </Page>
  );
}
