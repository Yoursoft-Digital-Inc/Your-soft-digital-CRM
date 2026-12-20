-- Client group colours were saved as CSS-variable strings (e.g.
-- 'hsl(var(--info-ink))'), which nothing outside the app's stylesheet can
-- resolve. Data-only: convert them to the palette hex the UI now stores.
UPDATE "ClientGroup" SET "color" = CASE "color"
  WHEN 'hsl(var(--info-ink))' THEN '#3B82F6'
  WHEN 'hsl(var(--primary))' THEN '#8B5CF6'
  WHEN 'hsl(var(--success-ink))' THEN '#22C55E'
  WHEN 'hsl(var(--warning-ink))' THEN '#EAB308'
  WHEN 'hsl(var(--destructive-ink))' THEN '#EF4444'
  WHEN 'hsl(var(--pink))' THEN '#EC4899'
  WHEN 'hsl(var(--muted-foreground))' THEN '#6B7280'
  ELSE '#3B82F6'
END
WHERE "color" IS NOT NULL AND "color" !~ '^#[0-9A-Fa-f]{6}$';
