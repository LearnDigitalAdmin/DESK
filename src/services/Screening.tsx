// services/Screening.tsx
// RETIRED client-side screening. This service used to mine every agent's tenants in the browser and write names, phones, e-mails and
// payment history to a shared Firestore `screening` collection that any signed-in user could read. It was also unreliable as a credit
// measure (no due-date timing, no partial or late-payment logic).
//
// The credit ledger is now built on the SERVER from the invoices and payments that are already synced (PAY functions: creditOnInvoiceWrite /
// creditOnPaymentWrite), so every transaction updates the score by itself, with nothing sensitive leaving the browser. The two public methods
// are kept as harmless no-ops so existing call sites (after a payment, on dashboard refresh) keep working unchanged.
export class FirebaseTenantScreeningService {
  private static instance: FirebaseTenantScreeningService;
  static getInstance(): FirebaseTenantScreeningService {
    if (!FirebaseTenantScreeningService.instance) FirebaseTenantScreeningService.instance = new FirebaseTenantScreeningService();
    return FirebaseTenantScreeningService.instance;
  }
  async updateScreeningAfterPayment(_agentId: string, _tenantId?: string): Promise<void> { /* server-side now */ }
  async performFullScreeningMining(_agentId: string): Promise<void> { /* server-side now */ }
}
export const Screening = FirebaseTenantScreeningService.getInstance();
