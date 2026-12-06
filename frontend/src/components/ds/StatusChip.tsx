import { Chip, type ChipProps, type ChipTone } from "./Chip";

/** Maps the CRM's many status / stage enums onto the six chip tones. Unknown values fall back to neutral. */
const STATUS_TONES: Record<string, ChipTone> = {
  // money
  paid: "success", partially_paid: "info", partial: "info", sent: "info", viewed: "info", draft: "neutral",
  overdue: "danger", void: "neutral", cancelled: "neutral", canceled: "neutral", refunded: "neutral", failed: "danger",
  pending: "warning", unpaid: "warning", approved: "success", accepted: "success", declined: "danger", rejected: "danger", expired: "neutral",
  // work
  completed: "success", done: "success", in_progress: "primary", active: "primary", on_track: "success", "on-track": "success",
  at_risk: "warning", "at-risk": "warning", delayed: "danger", on_hold: "warning", blocked: "danger", scheduled: "info", todo: "neutral", open: "info",
  // leads
  new: "info", contacted: "primary", qualified: "teal", proposal: "pink", negotiation: "warning", won: "success", lost: "danger", converted: "success",
  // people
  present: "success", absent: "danger", late: "warning", leave: "info", inactive: "neutral", suspended: "danger", invited: "info",
  // priority
  low: "neutral", medium: "info", high: "warning", urgent: "danger", emergency: "danger",
};

export function statusTone(status: string | null | undefined): ChipTone {
  if (!status) return "neutral";
  return STATUS_TONES[status.trim().toLowerCase().replace(/\s+/g, "_")] ?? "neutral";
}

function humanize(status: string) {
  return status.replace(/[_-]+/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}

export interface StatusChipProps extends Omit<ChipProps, "tone" | "children"> {
  status: string | null | undefined;
  label?: string;
  tone?: ChipTone;
}

/** Chip for a status value: picks the tone from the status and humanizes the label unless one is given. */
export function StatusChip({ status, label, tone, dot = true, ...props }: StatusChipProps) {
  return (
    <Chip tone={tone ?? statusTone(status)} dot={dot} {...props}>
      {label ?? (status ? humanize(status) : "—")}
    </Chip>
  );
}
