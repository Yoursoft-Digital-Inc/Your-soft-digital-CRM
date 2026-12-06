import { AlertTriangle } from "lucide-react";
import type { BillingSettings } from "@/features/settings/services/settings-service";

export function BillingPlanSelectionNotice({ billing }: { billing: BillingSettings }) {
  const mismatch = billing.hasPlanMismatch && billing.onboardingPlan;
  const staleRenewal = billing.renewalScheduleStatus === "stale";
  if (!mismatch && !staleRenewal) return null;
  return <div role="status" className="flex gap-3 border-y border-warning/40 bg-warning-soft px-4 py-3 text-sm text-warning-ink">
    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
    <div className="min-w-0 space-y-1">
      {mismatch ? <>
        <p className="font-semibold">Onboarding selection differs from your subscription</p>
        <p>Current subscription: {billing.name}. Onboarding selection: {billing.onboardingPlan!.name} (${billing.onboardingPlan!.monthlyRate}/month catalog price).</p>
        <p>The onboarding selection has not changed your subscription or charges. Review the plan before confirming a billing change.</p>
      </> : null}
      {staleRenewal ? <p>The recorded renewal date is in the past. No future renewal is confirmed by this record; billing details need review.</p> : null}
    </div>
  </div>;
}
