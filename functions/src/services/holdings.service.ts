/**
 * Tenant holdings: every roster row (and its unpaid invoices) that belongs to one tenant ID, across ALL landlords
 * (organisations), offices and units. Replaces "first landlord wins" so a tenant with several units, offices or
 * organisations sees and can pay each of them.
 *
 * A roster row matches when its `localId` (the national ID, the tenant's own row in that landlord's roster) OR its
 * `holderId` (the national ID of the person, set on the extra-unit rows PMS creates for a tenant who already
 * has a row) equals the typed ID. Invoices are matched on the matching row's own `localId`.
 */
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { db } from '../config/firebase.config';
import { logger } from '../utils/logger';

export interface Holding {
  assetId: string; // the landlord/organisation root (users/{assetId})
  tenant: Record<string, any> & { id: string };
  invoice: Record<string, any> & { id: string };
}
export interface Holdings { found: boolean; options: Holding[] }

const idVariants = (tenantId: string): Array<string | number> => {
  const n = parseInt(tenantId);
  return isNaN(n) ? [tenantId] : [tenantId, n];
};
const alive = (d: QueryDocumentSnapshot) => d.data().deleted !== true;
const rootOf = (d: QueryDocumentSnapshot) => d.ref.parent.parent!.id;

/** Roster rows for the ID, grouped by landlord. Collection-group first; falls back to scanning landlords if its index is missing. */
async function rosterRows(ids: Array<string | number>): Promise<Map<string, QueryDocumentSnapshot[]>> {
  const byRoot = new Map<string, QueryDocumentSnapshot[]>();
  const add = (d: QueryDocumentSnapshot, root?: string) => {
    if (!alive(d)) return;
    const k = root ?? rootOf(d), list = byRoot.get(k) ?? [];
    if (!list.some((x) => x.id === d.id)) list.push(d);
    byRoot.set(k, list);
  };
  try {
    const [a, b] = await Promise.all([
      db.collectionGroup('tenants').where('localId', 'in', ids).get(),
      db.collectionGroup('tenants').where('holderId', 'in', ids).get(),
    ]);
    [...a.docs, ...b.docs].forEach((d) => add(d));
    return byRoot;
  } catch (err) {
    logger.warn('holdings: collection-group lookup failed, scanning landlords', { err: String((err as Error)?.message ?? err) });
  }
  const users = await db.collection('users').get();
  for (const u of users.docs) {
    try {
      const col = u.ref.collection('tenants');
      const [a, b] = await Promise.all([col.where('localId', 'in', ids).get(), col.where('holderId', 'in', ids).get()]);
      [...a.docs, ...b.docs].forEach((d) => add(d, u.id));
    } catch { /* keep searching */ }
  }
  return byRoot;
}

export async function findTenantHoldings(tenantId: string): Promise<Holdings> {
  const ids = idVariants(tenantId);
  const roots = await rosterRows(ids);
  const options: Holding[] = [];
  for (const [assetId, rows] of roots) {
    // invoices are stored against the row's own localId; also try the typed ID (legacy rows)
    const invIds = [...new Set<string | number>([...ids, ...rows.map((r) => r.data().localId).filter((x) => x != null)])].slice(0, 30);
    const snap = await db.collection('users').doc(assetId).collection('invoices').where('tenantId', 'in', invIds).where('isPaid', '==', false).get();
    for (const inv of snap.docs.filter(alive)) {
      const d = inv.data();
      const row = rows.find((r) => String(r.data().localId) === String(d.tenantId)) ?? rows[0];
      options.push({ assetId, tenant: { id: row.id, ...(row.data() as any) }, invoice: { id: inv.id, ...(d as any) } });
    }
  }
  options.sort((x, y) => String(x.invoice.dueDate || x.invoice.billingMonth || '').localeCompare(String(y.invoice.dueDate || y.invoice.billingMonth || '')) || x.assetId.localeCompare(y.assetId) || x.invoice.id.localeCompare(y.invoice.id));
  return { found: roots.size > 0, options };
}

/** "Riverside Flats · A4" - what tells one holding from another on a chat screen. */
export function holdingLabel(h: Holding): string {
  const p = String(h.invoice.propertyName || h.tenant.propertyName || (h.invoice.propertyId != null ? `Property ${h.invoice.propertyId}` : 'Rent'));
  const u = String(h.tenant.unitNumber || h.tenant.unit_number || h.tenant.unit || '').trim();
  return u ? `${p} · ${u}` : p;
}
