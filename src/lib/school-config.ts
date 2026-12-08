export const STUDENT_STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "graduated", label: "Graduated" },
  { value: "withdrawn", label: "Withdrawn" },
  { value: "suspended", label: "Suspended" },
] as const;

export type StudentStatus = (typeof STUDENT_STATUS_OPTIONS)[number]["value"];

export function isStudentStatus(value: string): value is StudentStatus {
  return STUDENT_STATUS_OPTIONS.some((option) => option.value === value);
}

export const STUDENT_STATUS_TONE: Record<StudentStatus, "green" | "neutral" | "red" | "amber"> = {
  active: "green",
  graduated: "neutral",
  withdrawn: "red",
  suspended: "amber",
};

export const GENDER_OPTIONS = [
  { value: "female", label: "Female" },
  { value: "male", label: "Male" },
  { value: "other", label: "Other" },
] as const;

export const ATTENDANCE_OPTIONS = [
  { value: "present", label: "Present" },
  { value: "absent", label: "Absent" },
  { value: "late", label: "Late" },
  { value: "excused", label: "Excused" },
] as const;

export type AttendanceStatus = (typeof ATTENDANCE_OPTIONS)[number]["value"];

export function isAttendanceStatus(value: string): value is AttendanceStatus {
  return ATTENDANCE_OPTIONS.some((option) => option.value === value);
}

export const FEE_METHOD_OPTIONS = [
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "mobile", label: "Mobile money" },
] as const;

export function isFeeMethod(value: string): boolean {
  return FEE_METHOD_OPTIONS.some((option) => option.value === value);
}

export type InvoiceState = "paid" | "partial" | "overdue" | "unpaid";

export function invoiceState(amountCents: number, paidCents: number, dueDate: string, today: string): InvoiceState {
  if (paidCents >= amountCents) return "paid";
  if (dueDate < today) return "overdue";
  if (paidCents > 0) return "partial";
  return "unpaid";
}

export const INVOICE_STATE_META: Record<InvoiceState, { label: string; tone: "green" | "amber" | "red" | "neutral" }> = {
  paid: { label: "Paid", tone: "green" },
  partial: { label: "Partial", tone: "amber" },
  overdue: { label: "Overdue", tone: "red" },
  unpaid: { label: "Unpaid", tone: "neutral" },
};

export function letterGrade(percent: number): string {
  if (percent >= 90) return "A";
  if (percent >= 80) return "B";
  if (percent >= 70) return "C";
  if (percent >= 60) return "D";
  return "F";
}
