import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";

type Props = Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type"> & {
  value: number | undefined;
  onValueChange: (value: number) => void;
};

export function OnboardingNumberInput({ value, onValueChange, ...props }: Props) {
  const [draft, setDraft] = useState(String(value ?? ""));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setDraft(String(value ?? ""));
  }, [value]);

  return <Input {...props} type="number" value={draft}
    onFocus={(event) => { focused.current = true; event.target.select(); }}
    onChange={(event) => {
      const next = event.target.value;
      setDraft(next);
      if (next !== "" && event.target.validity.valid) onValueChange(Number(next));
    }}
    onBlur={() => {
      focused.current = false;
      setDraft(String(value ?? ""));
    }}
  />;
}
