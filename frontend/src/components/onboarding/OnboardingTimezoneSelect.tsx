import { useMemo } from "react";

export function OnboardingTimezoneSelect({ value, onValueChange }: {
  value: string;
  onValueChange: (value: string) => void;
}) {
  const options = useMemo(() => {
    const supported = (Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] })
      .supportedValuesOf?.("timeZone") || [
        "America/Toronto", "America/Vancouver", "America/Edmonton", "America/Winnipeg",
        "America/Halifax", "America/St_Johns", "America/New_York", "America/Chicago",
        "America/Denver", "America/Los_Angeles", "Europe/London", "Asia/Kolkata", "Australia/Sydney",
      ];
    return Array.from(new Set(["UTC", value, ...supported])).filter(Boolean).sort();
  }, [value]);
  return <select aria-label="Timezone" value={value} onChange={(event) => onValueChange(event.target.value)}
    className="flex h-10 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-sm">
    {options.map((zone) => <option key={zone} value={zone}>{zone.replace(/_/g, " ")}</option>)}
  </select>;
}
