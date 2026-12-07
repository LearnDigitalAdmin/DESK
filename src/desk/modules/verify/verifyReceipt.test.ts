/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { extractCode, verifyReceiptCode } from "./verifyReceipt";

test("extractCode normalises case, spacing and links", () => {
  assert.equal(extractCode("pyr 4qzj 8jmy fhnj"), "PYR-4QZJ-8JMY-FHNJ");
  assert.equal(extractCode("https://plot-check.samuhia.co.ke?c=PYR-4QZJ-8JMY-FHNJ"), "PYR-4QZJ-8JMY-FHNJ");
  assert.equal(extractCode("pyc 4qzj 8jmy fhnj"), "PYC-4QZJ-8JMY-FHNJ");
  assert.equal(extractCode("https://plot-check.samuhia.co.ke?c=PYS-4QZJ-8JMY-FHNJ"), "PYS-4QZJ-8JMY-FHNJ");
  assert.equal(extractCode("nonsense"), "");
});
test("a bad code never reaches the network", async () => {
  let called = false;
  const r = await verifyReceiptCode("abc", (async () => { called = true; return new Response("{}"); }) as typeof fetch);
  assert.equal(r.ok, false); assert.equal(called, false);
});
test("the server's refusal message is passed through", async () => {
  const r = await verifyReceiptCode("PYR-4QZJ-8JMY-FHNJ", (async () => new Response(JSON.stringify({ ok: false, message: "No receipt" }), { status: 404 })) as typeof fetch);
  assert.deepEqual(r, { ok: false, message: "No receipt" });
});
