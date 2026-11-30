/**
 * The ONLY way Plot Yangu screens change a landlord's data. DESK no longer writes users/{asset}/... itself (the rules remove operator
 * writes): the change goes to the PMS delegate (apiVersion 2) which checks the landlord authorised this desk, scopes it to the office /
 * property, stamps the desk as actor, allocates ids from the shared counters and runs money and invoices through the fingerprint gate.
 * Reads of users/{asset}/... stay direct.
 */
import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebaseService';
import { deskApi } from '../desk/api/client';
import type { AssetWriteAction } from '../desk/api/contract';

const codes = new Map<string, string>();
/** PYL-NNNN of an asset (users/{assetId}.landlordCode): the delegate's entity code. */
export async function landlordCodeOf(assetId: string): Promise<string> {
  const known = codes.get(assetId);
  if (known) return known;
  const code = (await getDoc(doc(db, 'users', assetId))).data()?.landlordCode;
  if (typeof code !== 'string' || !/^PYL-/.test(code)) throw new Error('This account has no landlord code yet, so it cannot be changed from here.');
  codes.set(assetId, code);
  return code;
}

const newRequestId = (): string => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, '');

export interface AssetScope { officeId?: string; propertyId?: string | number }

/** Friendly message from a callable failure: the delegate's own sentence when it sent one. */
export function assetWriteMessage(error: unknown, fallback: string): string {
  const m = (error as { message?: string } | undefined)?.message;
  return typeof m === 'string' && m && !/^(internal|INTERNAL)/.test(m) ? m.replace(/^functions\//, '') : fallback;
}

export async function assetWrite<T>(assetId: string, action: AssetWriteAction, payload: Record<string, unknown>, scope: AssetScope = {}, requestId: string = newRequestId()): Promise<T> {
  const entityCode = await landlordCodeOf(assetId);
  const out = await deskApi.assetWrite({
    entityCode, action, payload, requestId,
    ...(scope.officeId ? { officeId: scope.officeId } : {}), ...(scope.propertyId !== undefined ? { propertyId: String(scope.propertyId) } : {}),
  });
  return out.result as T;
}
