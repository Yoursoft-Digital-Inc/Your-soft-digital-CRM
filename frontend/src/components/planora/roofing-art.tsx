/* Roofing illustrations in the Planora template's hand-drawn style: same
   stroke, the same --il-* colour tokens (so they follow the accent preset and
   dark mode) and the template's motion classes (il-bob, il-swing, il-dash,
   il-twinkle, il-cursor). Registered next to the template art in
   tpl/Illustrations.tsx, so <Illustration name="house" /> works everywhere. */

const S = { stroke: "var(--il-ink)", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const paper = "var(--il-paper)";
const accent = "var(--il-accent)";
const ink = "var(--il-ink)";

/** Pitched-roof house with chimney smoke: job and client cards, empty states. */
function House() {
  return (
    <>
      <ellipse cx="80" cy="118" rx="50" ry="5" fill="#000" opacity=".1" />
      <rect x="100" y="30" width="12" height="24" rx="2" fill={paper} {...S} />
      <g className="il-bob">
        <circle cx="108" cy="20" r="4" fill={paper} {...S} />
        <circle cx="116" cy="12" r="3" fill={paper} {...S} />
      </g>
      <rect x="42" y="62" width="76" height="52" rx="3" fill={paper} {...S} />
      <path d="M30 66 80 26l50 40" fill="none" {...S} strokeWidth={3} />
      <path d="M36 62 80 27l44 35Z" fill={accent} {...S} />
      <path d="M50 54h60M58 46h44M68 38h24" fill="none" {...S} stroke={paper} strokeWidth={1.8} opacity=".7" />
      <rect x="71" y="84" width="18" height="30" rx="2" fill={accent} {...S} />
      <circle cx="84" cy="100" r="1.6" fill={ink} />
      <rect x="50" y="74" width="14" height="13" rx="2" fill={paper} {...S} />
      <path d="M57 74v13M50 80.5h14" {...S} fill="none" strokeWidth={1.6} />
      <rect x="96" y="74" width="14" height="13" rx="2" fill={paper} {...S} />
      <path d="M103 74v13M96 80.5h14" {...S} fill="none" strokeWidth={1.6} />
      <path className="il-twinkle" d="M24 34v8m-4-4h8M138 88v6m-3-3h6" fill="none" {...S} />
    </>
  );
}

/** Roof with a dashed measurement outline and crosshair: AI Roof Estimator. */
function RoofMeasure() {
  return (
    <>
      <ellipse cx="78" cy="118" rx="48" ry="5" fill="#000" opacity=".1" />
      <rect x="40" y="70" width="76" height="44" rx="3" fill={paper} {...S} />
      <path d="M30 74 78 34l48 40Z" fill={accent} {...S} />
      <path className="il-dash" d="M38 70 78 37l40 33Z" fill="none" {...S} stroke={paper} strokeDasharray="5 5" />
      <path d="M30 86h-8m4-4v8M126 86h8m-4-4v8" fill="none" {...S} strokeWidth={1.8} />
      <path d="M26 98h104" fill="none" {...S} strokeDasharray="4 5" strokeWidth={1.8} />
      <rect x="62" y="90" width="32" height="16" rx="5" fill={paper} {...S} />
      <path d="M68 98h20" fill="none" {...S} strokeWidth={1.8} />
      <g className="il-cursor">
        <circle cx="122" cy="40" r="11" fill={paper} {...S} />
        <path d="M122 25v8m0 14v8m-15-15h8m14 0h8" fill="none" {...S} />
        <circle cx="122" cy="40" r="2.5" fill={accent} {...S} strokeWidth={1.6} />
      </g>
      <path className="il-twinkle" d="M20 30v8m-4-4h8" fill="none" {...S} />
    </>
  );
}

/** Clipboard with a roof sketch and checklist, magnifier: Inspections. */
function Inspection() {
  return (
    <>
      <ellipse cx="80" cy="120" rx="40" ry="5" fill="#000" opacity=".1" />
      <rect x="44" y="18" width="66" height="98" rx="8" fill={paper} {...S} transform="rotate(-4 77 67)" />
      <rect x="64" y="12" width="26" height="12" rx="4" fill={accent} {...S} transform="rotate(-4 77 18)" />
      <path d="M56 54 74 39l18 15Z" fill={accent} {...S} />
      <rect x="60" y="54" width="28" height="16" rx="2" fill={paper} {...S} />
      <rect x="56" y="80" width="10" height="10" rx="2.5" fill={accent} {...S} />
      <path d="m58.5 85 2 2 3.5-4" fill="none" {...S} stroke={paper} strokeWidth={1.8} />
      <path d="M72 85h24" fill="none" {...S} />
      <rect x="57" y="96" width="10" height="10" rx="2.5" fill={paper} {...S} />
      <path d="M73 101h18" fill="none" {...S} />
      <g className="il-bob">
        <circle cx="118" cy="70" r="13" fill={paper} {...S} strokeWidth={3} />
        <path d="M112 66a8 8 0 0 1 8-4" fill="none" {...S} strokeWidth={1.8} />
        <path d="m127 80 12 12" fill="none" {...S} strokeWidth={5} />
      </g>
      <path className="il-twinkle" d="M30 40v8m-4-4h8" fill="none" {...S} />
    </>
  );
}

/** Storm cloud, rain and lightning over a protective shield: Insurance Claims. */
function StormShield() {
  return (
    <>
      <ellipse cx="96" cy="120" rx="36" ry="5" fill="#000" opacity=".1" />
      <path d="M28 52a14 14 0 0 1 6-27 18 18 0 0 1 34-4 13 13 0 0 1 14 18 10 10 0 0 1-4 13Z" fill={paper} {...S} />
      <path className="il-dash" d="M38 62l-5 12M52 62l-5 12M66 62l-5 12" fill="none" {...S} strokeDasharray="4 5" />
      <path className="il-twinkle" d="m58 52-8 14h9l-6 13 16-18h-9l6-9Z" fill="var(--amber, #f5b740)" {...S} />
      <g className="il-bob">
        <path d="M100 44 128 54v22c0 18-12 30-28 38-16-8-28-20-28-38V54Z" fill={paper} {...S} />
        <path d="M100 54 119 61v15c0 12-8 20-19 26Z" fill={accent} {...S} strokeWidth={1.8} />
        <path d="m88 80 8 8 14-16" fill="none" {...S} strokeWidth={3} />
      </g>
    </>
  );
}

/** Ladder against the roof edge with a hard hat: production / crew. */
function CrewLadder() {
  return (
    <>
      <ellipse cx="78" cy="120" rx="54" ry="5" fill="#000" opacity=".1" />
      <rect x="70" y="56" width="66" height="60" rx="3" fill={paper} {...S} />
      <path d="M62 60 116 24l30 36Z" fill={accent} {...S} />
      <rect x="96" y="80" width="16" height="16" rx="2" fill={paper} {...S} />
      <g className="il-swing" style={{ transformOrigin: "46px 118px", "--sw": "1" } as React.CSSProperties}>
        <path d="M30 118 64 40M48 118 82 40" fill="none" {...S} strokeWidth={3} />
        <path d="M36 104h17M42 90h17M48 76h17M54 62h17M60 48h17" fill="none" {...S} />
      </g>
      <g className="il-bob">
        <path d="M18 54a16 16 0 0 1 32 0Z" fill="var(--amber, #f5b740)" {...S} />
        <path d="M14 54h40" fill="none" {...S} strokeWidth={3.2} />
        <path d="M34 38v-4" fill="none" {...S} />
      </g>
      <path className="il-twinkle" d="M140 18v8m-4-4h8" fill="none" {...S} />
    </>
  );
}

/** Estimate sheet with a house stamp, price lines and a pencil: Estimates / Invoices. */
function EstimateSheet() {
  return (
    <>
      <ellipse cx="80" cy="121" rx="42" ry="5" fill="#000" opacity=".1" />
      <rect x="54" y="20" width="62" height="88" rx="8" fill={paper} {...S} transform="rotate(6 85 64)" />
      <path d="M44 16h46l16 16v82a6 6 0 0 1-6 6H44a6 6 0 0 1-6-6V22a6 6 0 0 1 6-6Z" fill={paper} {...S} />
      <path d="M90 16v12a4 4 0 0 0 4 4h12" fill="none" {...S} />
      <circle cx="58" cy="44" r="12" fill={accent} {...S} />
      <path d="m50 46 8-7 8 7M53 44v6h10v-6" fill="none" {...S} stroke={paper} strokeWidth={1.8} />
      <path d="M76 40h20M76 48h14M48 68h48M48 78h40M48 88h44" fill="none" {...S} />
      <rect x="66" y="96" width="32" height="14" rx="4" fill={accent} {...S} />
      <path d="M72 103h20" fill="none" {...S} stroke={paper} strokeWidth={1.8} />
      <g className="il-swing" style={{ transformOrigin: "128px 100px", "--sw": "-1" } as React.CSSProperties}>
        <path d="m112 48 22-6 4 14-22 6Z" fill="var(--amber, #f5b740)" {...S} transform="rotate(58 125 52)" />
        <path d="m122 74 6 10" fill="none" {...S} strokeWidth={2} />
      </g>
      <path className="il-twinkle" d="M26 60v8m-4-4h8" fill="none" {...S} />
    </>
  );
}

export const ROOFING_ART = {
  house: House,
  roofMeasure: RoofMeasure,
  inspection: Inspection,
  stormShield: StormShield,
  crewLadder: CrewLadder,
  estimateSheet: EstimateSheet,
};

export type RoofingArtName = keyof typeof ROOFING_ART;
