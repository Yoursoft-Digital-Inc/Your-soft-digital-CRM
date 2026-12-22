/**
 * Human labels for client lifecycle stages, for text users read
 * (notifications, activity). Never show the raw enum value.
 */
const LIFECYCLE_STAGE_LABELS: Record<string, string> = {
  NEW_CUSTOMER: 'New customer',
  ONBOARDING: 'Onboarding',
  ACTIVE: 'Active',
  AT_RISK: 'At risk',
  CHURNED: 'Churned',
  RE_ENGAGED: 'Re-engaged',
  VIP: 'VIP',
};

export function clientLifecycleStageLabel(stage?: string | null): string {
  if (!stage) return 'Unknown';
  const known = LIFECYCLE_STAGE_LABELS[stage];
  if (known) return known;
  const words = stage.toLowerCase().replace(/_/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Unknown';
}

/** Notification title and message for a significant lifecycle change. */
export function clientLifecycleNotificationText(event: {
  clientName?: string | null;
  previousStage?: string | null;
  newStage: string;
}): { title: string; message: string } {
  const titles: Record<string, string> = {
    VIP: 'Client promoted to VIP',
    AT_RISK: 'Client moved to At risk',
    CHURNED: 'Client churned',
    ONBOARDING: 'Client onboarding started',
  };
  return {
    title: titles[event.newStage] || `Client lifecycle: ${clientLifecycleStageLabel(event.newStage)}`,
    message: `"${event.clientName || 'Unknown'}" moved from ${clientLifecycleStageLabel(event.previousStage)} to ${clientLifecycleStageLabel(event.newStage)}.`,
  };
}
