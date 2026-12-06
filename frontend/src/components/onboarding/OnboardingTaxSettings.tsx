import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { COUNTRIES } from "@/hooks/useSignupWizard";
import { CANADIAN_TAX_SOURCE, canadianProvinces, type InvoiceTaxSettings } from "@/lib/invoice-tax";
import { OnboardingNumberInput } from "./OnboardingNumberInput";

export function OnboardingTaxSettings({ value, onChange }: {
  value: InvoiceTaxSettings;
  onChange: (patch: InvoiceTaxSettings) => void;
}) {
  const isCanada = value.taxCountry === "CA";
  const isLegacy = !value.taxCountry;
  const province = isCanada ? canadianProvinces.find(({ code }) => code === value.taxRegion) : undefined;
  const provincialLabel = isCanada && value.taxRegion === "QC" ? "QST"
    : isCanada && value.taxRegion === "MB" ? "RST"
    : isCanada || isLegacy ? "PST" : "Regional tax";
  const selectClass = "flex h-10 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm";
  const fields = [
    { key: "gstRate" as const, label: isCanada || isLegacy ? "GST %" : "Primary tax %" },
    { key: "pstRate" as const, label: `${provincialLabel} %` },
    ...(isCanada || isLegacy || Number(value.hstRate) > 0 ? [{ key: "hstRate" as const, label: "HST %" }] : []),
  ];

  return <>
    <div className="space-y-2">
      <Label htmlFor="tax-country">Tax Country</Label>
      <select id="tax-country" className={selectClass} value={value.taxCountry || ""}
        onChange={(event) => onChange({ taxCountry: event.target.value, taxRegion: "" })}>
        <option value="">Not selected</option>
        {COUNTRIES.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}
      </select>
    </div>
    <div className="space-y-2">
      <Label htmlFor="tax-region">{isCanada ? "Province / Territory" : "State / Region"}</Label>
      {isCanada ? <select id="tax-region" className={selectClass} value={value.taxRegion || ""}
        onChange={(event) => onChange({ taxRegion: event.target.value })}>
        <option value="">Select province or territory</option>
        {canadianProvinces.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
      </select> : <Input id="tax-region" value={value.taxRegion || ""} maxLength={100}
        onChange={(event) => onChange({ taxRegion: event.target.value })} />}
    </div>
    <div className="flex items-end pb-2 text-sm text-slate-600">
      {province ? <span>Tax components: {province.taxType.replace("PST", provincialLabel).replace(/\+/g, " + ")}</span> : null}
    </div>
    {fields.map(({ key, label }) => <div key={key} className="space-y-2">
      <Label htmlFor={`tax-${key}`}>{label}</Label>
      <OnboardingNumberInput id={`tax-${key}`} value={value[key] ?? 0} min={0} max={100} step="any"
        onValueChange={(rate) => onChange(key === "hstRate" && rate > 0
          ? { hstRate: rate, gstRate: 0, pstRate: 0, enablePst: false }
          : { [key]: rate, ...(rate > 0 ? { hstRate: 0 } : {}) })} />
    </div>)}
    <label className="flex items-center justify-between gap-4 border-y border-slate-200 py-3 md:col-span-3">
      <span className="text-sm font-medium text-slate-700">Enable {provincialLabel} on new invoices by default</span>
      <Switch checked={value.enablePst !== false} disabled={Number(value.hstRate) > 0}
        onCheckedChange={(checked) => onChange({ enablePst: checked })} />
    </label>
    <p className="text-sm text-slate-600 md:col-span-3">
      {isCanada ? <>Rates are entered manually. Tax depends on registration, supply type, and place of supply. <a className="underline" href={CANADIAN_TAX_SOURCE} target="_blank" rel="noreferrer">CRA reference</a>.</>
        : "Rates are entered manually. Confirm applicable taxes for your state or region."}
    </p>
  </>;
}
