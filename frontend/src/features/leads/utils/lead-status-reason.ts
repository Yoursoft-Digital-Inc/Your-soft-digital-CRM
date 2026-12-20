// Some lead statuses need details before the server accepts them:
// LOST needs a reason, FUTURE_FOLLOW_UP a reactivation date, DUPLICATE the original lead.
import { CalendarClock, XCircle } from "lucide-react";
import { zfPrompt } from "@/components/forms/ZfPrompt";

export type LeadStatusReason = { closureReason?: string; reactivateAt?: string };

export type LeadStatusReasonResult = { ok: boolean; reason?: LeadStatusReason; message?: string };

/** Ask for what a status needs. Returns ok:false when the user cancels or the status can't be set this way. */
export async function askLeadStatusReason(status: string): Promise<LeadStatusReasonResult> {
  const normalized = String(status || "").toUpperCase();

  if (normalized === "LOST") {
    const reason = await zfPrompt({
      title: "Why was this lead lost?",
      label: "Reason (required)",
      placeholder: "Went with another contractor, price, timing...",
      confirmText: "Mark as Lost",
      icon: XCircle,
    });
    if (reason === null) return { ok: false };
    if (!reason.trim()) return { ok: false, message: "A reason is required to mark a lead as lost." };
    return { ok: true, reason: { closureReason: reason.trim() } };
  }

  if (normalized === "FUTURE_FOLLOW_UP") {
    const value = await zfPrompt({
      title: "When should we follow up?",
      label: "Follow-up date (YYYY-MM-DD)",
      placeholder: "2027-03-01",
      confirmText: "Schedule",
      icon: CalendarClock,
    });
    if (value === null) return { ok: false };
    const date = new Date(`${value.trim()}T09:00:00`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value.trim()) || Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) {
      return { ok: false, message: "Enter a future date like 2027-03-01." };
    }
    return { ok: true, reason: { reactivateAt: date.toISOString() } };
  }

  if (normalized === "DUPLICATE") {
    return { ok: false, message: "To mark a duplicate, open the lead and merge it into the original lead." };
  }

  return { ok: true };
}
