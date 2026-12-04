import test from "node:test";
import assert from "node:assert/strict";
import type { Deps } from "./deps.js";
import { assetWrite } from "./assets.js";
import { ASSET_WRITE_ACTIONS } from "../contract.js";

// Everything checked here is refused BEFORE any agent lookup or delegate call, so no database or delegate is needed.
const deps = { getConfig: async () => { throw new Error("must not be reached"); }, delegate: async () => { throw new Error("must not be reached"); } } as unknown as Deps;
const ok = { entityCode: "PYL-0007", action: "create_invoice", requestId: "req-00000001", payload: { x: 1 } };
const bad = (over: Record<string, unknown>, code = "invalid_argument") => assert.rejects(assetWrite(deps, "agent1", { ...ok, ...over }), (e: { code?: string }) => e.code === code);

test("only the listed V2 asset, office and staff actions can be relayed (nothing else is reachable through this callable)", async () => {
  assert.deepEqual([...ASSET_WRITE_ACTIONS].sort(), ["attach_invoice_pdf", "create_invoice", "create_member", "create_office", "create_tenant", "delete_tenant", "get_plan", "list_members", "list_offices", "update_tenant", "upsert_property"]);
  for (const action of ["set_plan", "commit_records", "send_sms_now", "export_data", "entity_info", "run_report", "", undefined, "__proto__"]) await bad({ action });
});
test("requestId, payload and scope fields are validated up front", async () => {
  await bad({ requestId: undefined }); await bad({ requestId: "short" }); await bad({ requestId: "has spaces here" });
  await bad({ payload: undefined }); await bad({ payload: [] }); await bad({ payload: "x" });
  await bad({ officeId: "bad id!" }); await bad({ propertyId: 12 }); await bad({ officeId: "x".repeat(61) });
});
test("only Plot Yangu (PMS) accounts: a Chama or school code is refused", async () => {
  await bad({ entityCode: "SMC-0042" }); await bad({ entityCode: "" }); await bad({ entityCode: undefined });
});
