export type Account = "landlord" | "agency";
export const ROLES: Record<Account, { id: string; label: string }[]> = {
  landlord: [{ id: "manager", label: "Manager" }, { id: "caretaker", label: "Caretaker" }],
  agency: [{ id: "office_admin", label: "Office admin" }, { id: "agent", label: "Agent" }, { id: "accountant", label: "Accountant" }],
};
export const needsOffice = (role: string): boolean => role === "office_admin" || role === "agent";
export interface PersonForm { name: string; phone: string; email: string; nationalId: string }
export interface PayForm { amount: string; payDay: string; startDate: string }

/** Cheap client-side checks so obvious mistakes never leave the screen; Plot Yangu re-validates everything (and enforces plan limits). */
export function personProblem(p: PersonForm): string | null {
  if (p.name.trim().length < 2) return "Enter the full name.";
  if (!/^\S+@\S+\.\S+$/.test(p.email.trim())) return "Enter a valid email.";
  if (!/^[A-Za-z0-9]{5,15}$/.test(p.nationalId.trim())) return "National ID must be 5 to 15 letters or numbers.";
  if (!/^(?:\+?254|0)?[71]\d{8}$/.test(p.phone.replace(/[\s-]/g, ""))) return "Enter a Kenyan mobile number.";
  return null;
}
export function payProblem(p: PayForm): string | null {
  const amount = Number(p.amount), day = Number(p.payDay);
  if (p.amount.trim() === "" || !(amount >= 0)) return "Enter the monthly pay in KES (0 if unpaid).";
  if (!Number.isInteger(day) || day < 1 || day > 28) return "Pay day must be 1 to 28.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.startDate)) return "Pick the start date.";
  return null;
}
export const officeCodeOk = (c: string): boolean => /^[A-Za-z]{2,4}$/.test(c.trim());
export const friendly = (msg: string): string => ({
  "office-code-taken": "That office code is already used.", "office-id-taken": "An office with a similar name already exists.", "not-agency": "Offices are only for agency accounts.",
  "office-required": "Pick an active office for this role.", "office-has-admin": "This office already has an admin.", "admin-required": "An office needs an admin.",
}[msg] ?? msg);
