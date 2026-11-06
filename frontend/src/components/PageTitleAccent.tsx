import { cn } from "@/lib/utils";

/**
 * Renders a page title so that its final word carries the brand accent
 * colour (e.g. "File Manager" -> "File <Manager>", "All Leads" ->
 * "All <Leads>"). Single-word titles render unchanged. The text stays a
 * normal React string child, so dynamic labels update correctly.
 */
export function PageTitleAccent({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const raw = (text ?? "").trim();
  const match = raw.match(/^(.*?)(\s+)(\S+)$/);
  if (!match) return <>{raw}</>;
  const [, head, gap, last] = match;
  return (
    <>
      {head}
      {gap}
      <span className={cn("crm-title-accent", className)}>{last}</span>
    </>
  );
}

export default PageTitleAccent;
