/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { friendly, needsOffice, officeCodeOk, payProblem, personProblem } from "./teamLogic";

const person = { name: "Jane Doe", phone: "0712345678", email: "jane@x.co", nationalId: "12345678" };
test("person and pay checks", () => {
  assert.equal(personProblem(person), null);
  assert.ok(personProblem({ ...person, phone: "12345" }));
  assert.ok(personProblem({ ...person, email: "nope" }));
  assert.ok(personProblem({ ...person, nationalId: "12" }));
  assert.equal(payProblem({ amount: "30000", payDay: "28", startDate: "2026-12-01" }), null);
  assert.ok(payProblem({ amount: "", payDay: "5", startDate: "2026-12-01" }));
  assert.ok(payProblem({ amount: "1", payDay: "29", startDate: "2026-12-01" }));
});
test("office code, roles needing an office, friendly errors", () => {
  assert.ok(officeCodeOk("NBI")); assert.ok(!officeCodeOk("N")); assert.ok(!officeCodeOk("NAIRO"));
  assert.ok(needsOffice("agent") && needsOffice("office_admin") && !needsOffice("accountant"));
  assert.equal(friendly("office-code-taken"), "That office code is already used.");
  assert.equal(friendly("something else"), "something else");
});
