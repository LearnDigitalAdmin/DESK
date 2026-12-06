import { test } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../../config/firebase.config';
import { findTenantHoldings, holdingLabel } from '../../services/holdings.service';

// Two landlords. Landlord A: the tenant's own row (localId 123) + an extra-unit row (localId 11112, holderId "123") with an invoice each.
// Landlord B: another organisation, own row 123, one paid and one unpaid invoice.
const rows: Record<string, any[]> = {
  A: [{ id: '123', localId: 123, name: 'Jane', unitNumber: 'A1', propertyId: 1 }, { id: '11112', localId: 11112, holderId: '123', name: 'Jane', unitNumber: 'B2', propertyId: 2 }],
  B: [{ id: '123', localId: 123, name: 'Jane', unitNumber: 'C3', propertyId: 9 }],
};
const invoices: Record<string, any[]> = {
  A: [{ id: 'i1', tenantId: 123, isPaid: false, billingMonth: '2026-11', dueDate: '2026-11-05', propertyName: 'Riverside' }, { id: 'i2', tenantId: 11112, isPaid: false, billingMonth: '2026-11', dueDate: '2026-11-05', propertyName: 'Riverside' }],
  B: [{ id: 'i3', tenantId: 123, isPaid: false, billingMonth: '2026-10', dueDate: '2026-10-05' }, { id: 'i4', tenantId: 123, isPaid: true }, { id: 'i5', tenantId: 123, isPaid: false, deleted: true }],
};
const q = (list: any[], f: (r: any) => boolean) => ({ where: () => q(list, f), get: async () => ({ docs: list.filter(f).map((r) => ({ id: r.id, data: () => r })) }) });

test('a tenant with extra units and several organisations gets every unpaid invoice, oldest first', async () => {
  const d = db as any;
  d.collectionGroup = () => { throw new Error('no index'); };   // forces the landlord scan
  d.collection = () => ({
    get: async () => ({ docs: ['A', 'B'].map((id) => ({ id, ref: { collection: () => ({ where: (f: string, _o: string, ids: unknown[]) => q(rows[id], (r) => ids.map(String).includes(String(f === 'holderId' ? r.holderId : r.localId))) }) } })) }),
    doc: (id: string) => ({ collection: () => ({ where: (_f: string, _o: string, ids: unknown[]) => q(invoices[id], (r) => ids.map(String).includes(String(r.tenantId)) && r.isPaid !== true) }) }),
  });
  const h = await findTenantHoldings('123');
  assert.equal(h.found, true);
  assert.deepEqual(h.options.map((o) => o.invoice.id), ['i3', 'i1', 'i2']);   // paid and deleted excluded; Oct before Nov
  assert.equal(h.options.find((o) => o.invoice.id === 'i2')!.tenant.unitNumber, 'B2');
  assert.equal(holdingLabel(h.options.find((o) => o.invoice.id === 'i1')!), 'Riverside · A1');
  assert.equal((await findTenantHoldings('999')).found, false);
});
