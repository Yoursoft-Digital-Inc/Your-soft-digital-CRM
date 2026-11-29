import { useId } from "react";

/**
 * ZODO form design system — lightweight inline SVG illustrations.
 * Blue/indigo/violet palette, transparent background, theme-safe.
 * Usage: <FormIllustration variant="task" size={190} />
 */
export type FormIllustrationVariant =
  | "task"
  | "lead"
  | "client"
  | "roof"
  | "invoice"
  | "estimate"
  | "team"
  | "upload"
  | "payment"
  | "calendar"
  | "pipeline"
  | "campaign"
  | "building"
  | "document"
  | "security";

interface Props {
  variant: FormIllustrationVariant;
  size?: number;
  className?: string;
}

export function FormIllustration({ variant, size = 190, className }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const g = (n: string) => `${uid}-${n}`;

  return (
    <svg
      viewBox="0 0 200 160"
      width={size}
      height={(size * 160) / 200}
      fill="none"
      aria-hidden="true"
      className={className}
      style={{ maxWidth: "100%", height: "auto" }}
    >
      <defs>
        <linearGradient id={g("card")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#eaf1ff" />
        </linearGradient>
        <linearGradient id={g("pri")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1264ff" />
          <stop offset="1" stopColor="#7429f5" />
        </linearGradient>
        <linearGradient id={g("soft")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#cfe0ff" />
          <stop offset="1" stopColor="#e9e2ff" />
        </linearGradient>
      </defs>

      {/* ambient glow + sparkles */}
      <circle cx="168" cy="30" r="30" fill={`url(#${g("soft")})`} opacity="0.6" />
      <circle cx="28" cy="132" r="24" fill={`url(#${g("soft")})`} opacity="0.5" />
      <path d="M182 118 l2.4 5.6 5.6 2.4 -5.6 2.4 -2.4 5.6 -2.4 -5.6 -5.6 -2.4 5.6 -2.4 z" fill="#a78bfa" opacity="0.55" />
      <path d="M18 32 l1.8 4.2 4.2 1.8 -4.2 1.8 -1.8 4.2 -1.8 -4.2 -4.2 -1.8 4.2 -1.8 z" fill="#1264ff" opacity="0.45" />
      <circle cx="190" cy="70" r="2.5" fill="#7429f5" opacity="0.5" />
      <circle cx="10" cy="86" r="2.5" fill="#1264ff" opacity="0.4" />

      {variant === "task" && (
        <g>
          <rect x="52" y="26" width="98" height="112" rx="14" fill={`url(#${g("card")})`} stroke="#dfe7ff" />
          <rect x="66" y="46" width="70" height="9" rx="4.5" fill="#cfe0ff" />
          {[0, 1, 2].map((i) => (
            <g key={i}>
              <rect x="66" y={68 + i * 22} width="14" height="14" rx="4.5" fill={i === 0 ? `url(#${g("pri")})` : "#eef2fb"} stroke={i === 0 ? "none" : "#dfe7ff"} />
              {i === 0 && <path d={`M69 ${75 + i * 22} l3 3 l5.5 -6`} stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}
              <rect x="88" y={72 + i * 22} width="48" height="7" rx="3.5" fill={i === 2 ? "#e5ebfb" : "#b9d0ff"} />
            </g>
          ))}
          <circle cx="146" cy="34" r="15" fill={`url(#${g("pri")})`} />
          <path d="M139.5 34 l4.5 4.5 l8 -9" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}

      {variant === "lead" && (
        <g>
          {/* back card */}
          <rect x="34" y="52" width="96" height="72" rx="12" fill="#ffffff" stroke="#dfe7ff" opacity="0.7" transform="rotate(-6 82 88)" />
          {/* main card */}
          <rect x="52" y="42" width="104" height="84" rx="14" fill={`url(#${g("card")})`} stroke="#dfe7ff" />
          <circle cx="80" cy="68" r="14" fill={`url(#${g("pri")})`} />
          <circle cx="80" cy="63.5" r="4.5" fill="#fff" opacity="0.95" />
          <path d="M72 76 a8 6 0 0 1 16 0" fill="#fff" opacity="0.65" />
          <rect x="102" y="58" width="42" height="7" rx="3.5" fill="#b9d0ff" />
          <rect x="102" y="70" width="30" height="7" rx="3.5" fill="#e5ebfb" />
          <rect x="66" y="92" width="76" height="10" rx="5" fill="#eef2fb" stroke="#dfe7ff" />
          <rect x="66" y="108" width="46" height="8" rx="4" fill="#cfe0ff" />
          {/* plus badge */}
          <circle cx="150" cy="44" r="15" fill={`url(#${g("pri")})`} />
          <path d="M144 44 h12 M150 38 v12" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
          {/* rising spark line */}
          <path d="M40 128 q14 -10 26 -4 t22 -10" stroke="#7429f5" strokeWidth="2.5" fill="none" strokeLinecap="round" opacity="0.5" strokeDasharray="4 5" />
          <circle cx="128" cy="118" r="3.5" fill="#1264ff" opacity="0.5" />
        </g>
      )}

      {variant === "client" && (
        <g>
          <circle cx="100" cy="56" r="24" fill={`url(#${g("card")})`} stroke="#dfe7ff" />
          <circle cx="100" cy="50" r="9" fill={`url(#${g("pri")})`} />
          <path d="M85 72 a17 14 0 0 1 30 0" fill="#b9d0ff" />
          <rect x="52" y="92" width="96" height="40" rx="12" fill={`url(#${g("card")})`} stroke="#dfe7ff" />
          <rect x="66" y="104" width="44" height="8" rx="4" fill="#b9d0ff" />
          <rect x="66" y="116" width="64" height="6" rx="3" fill="#e5ebfb" />
          <circle cx="134" cy="112" r="9" fill={`url(#${g("pri")})`} opacity="0.9" />
          <path d="M130.5 112 h7 M134 108.5 v7" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}

      {variant === "roof" && (
        <g>
          <path d="M56 84 L100 44 L144 84" stroke={`url(#${g("pri")})`} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <rect x="68" y="84" width="64" height="50" rx="8" fill={`url(#${g("card")})`} stroke="#dfe7ff" />
          <rect x="90" y="104" width="20" height="30" rx="4" fill="#b9d0ff" />
          <rect x="74" y="94" width="12" height="12" rx="3" fill="#e5ebfb" stroke="#dfe7ff" />
          <rect x="114" y="94" width="12" height="12" rx="3" fill="#e5ebfb" stroke="#dfe7ff" />
          <path d="M126 56 l4 -14 l10 3 l-3 10 z" fill="#a78bfa" opacity="0.75" />
          <circle cx="46" cy="60" r="4" fill="#1264ff" opacity="0.4" />
        </g>
      )}

      {variant === "invoice" && (
        <g>
          <rect x="58" y="28" width="84" height="108" rx="12" fill={`url(#${g("card")})`} stroke="#dfe7ff" />
          <path d="M118 28 h10 a12 12 0 0 1 12 12 v8 h-22 z" fill="#e9e2ff" />
          <rect x="72" y="52" width="40" height="8" rx="4" fill={`url(#${g("pri")})`} />
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x="72" y={72 + i * 14} width={i === 3 ? 32 : 56} height="6" rx="3" fill={i === 3 ? "#b9d0ff" : "#e5ebfb"} />
          ))}
          <circle cx="134" cy="118" r="17" fill={`url(#${g("pri")})`} />
          <path d="M128.5 118 a5.5 5.5 0 1 0 11 0 a5.5 5.5 0 1 0 -11 0 M134 111 v14" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}

      {variant === "estimate" && (
        <g>
          <rect x="58" y="34" width="60" height="96" rx="10" fill={`url(#${g("card")})`} stroke="#dfe7ff" />
          <rect x="68" y="46" width="40" height="16" rx="5" fill="#cfe0ff" />
          {[0, 1, 2].map((r) => (
            <g key={r}>
              {[0, 1, 2].map((c) => (
                <circle key={c} cx={76 + c * 14} cy={76 + r * 18} r="4.5" fill={r === 2 && c === 2 ? `url(#${g("pri")})` : "#e5ebfb"} />
              ))}
            </g>
          ))}
          <rect x="124" y="60" width="30" height="52" rx="8" fill={`url(#${g("pri")})`} opacity="0.9" />
          <rect x="130" y="70" width="18" height="6" rx="3" fill="#fff" opacity="0.85" />
          <rect x="130" y="84" width="18" height="4" rx="2" fill="#fff" opacity="0.5" />
          <rect x="130" y="94" width="12" height="4" rx="2" fill="#fff" opacity="0.5" />
        </g>
      )}

      {variant === "team" && (
        <g>
          {[
            { x: 62, c: `url(#${g("pri")})` },
            { x: 100, c: "#7c6af0" },
            { x: 138, c: "#1264ff" },
          ].map((p, i) => (
            <g key={i}>
              <circle cx={p.x} cy={62 - (i === 1 ? 8 : 0)} r="15" fill={p.c} />
              <circle cx={p.x} cy={57 - (i === 1 ? 8 : 0)} r="5" fill="#fff" opacity="0.9" />
              <path d={`M${p.x - 9} ${71 - (i === 1 ? 8 : 0)} a9 7 0 0 1 18 0`} fill="#fff" opacity="0.6" />
            </g>
          ))}
          <rect x="52" y="94" width="96" height="36" rx="12" fill={`url(#${g("card")})`} stroke="#dfe7ff" />
          <rect x="66" y="106" width="46" height="7" rx="3.5" fill="#b9d0ff" />
          <rect x="66" y="117" width="66" height="5" rx="2.5" fill="#e5ebfb" />
        </g>
      )}

      {variant === "upload" && (
        <g>
          <rect x="52" y="52" width="96" height="76" rx="14" fill={`url(#${g("card")})`} stroke="#dfe7ff" strokeDasharray="7 6" />
          <path d="M100 104 v-26 M90 87 l10 -10 l10 10" stroke={`url(#${g("pri")})`} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M82 112 h36" stroke="#b9d0ff" strokeWidth="5" strokeLinecap="round" />
          <circle cx="150" cy="42" r="9" fill="#a78bfa" opacity="0.65" />
          <circle cx="50" cy="40" r="5" fill="#1264ff" opacity="0.4" />
        </g>
      )}

      {variant === "payment" && (
        <g>
          <rect x="46" y="56" width="108" height="66" rx="12" fill={`url(#${g("pri")})`} />
          <rect x="46" y="72" width="108" height="12" fill="#111b58" opacity="0.35" />
          <rect x="60" y="96" width="34" height="8" rx="4" fill="#fff" opacity="0.75" />
          <rect x="102" y="96" width="20" height="8" rx="4" fill="#fff" opacity="0.4" />
          <circle cx="140" cy="46" r="17" fill={`url(#${g("card")})`} stroke="#dfe7ff" />
          <path d="M140 39 v14 M135 46.5 a3.5 3.5 0 0 0 7 0 a3.5 3.5 0 0 1 -7 0" stroke="#1264ff" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        </g>
      )}

      {variant === "calendar" && (
        <g>
          <rect x="52" y="40" width="96" height="90" rx="12" fill={`url(#${g("card")})`} stroke="#dfe7ff" />
          <path d="M52 52 a12 12 0 0 1 12 -12 h72 a12 12 0 0 1 12 12 v10 h-96 z" fill={`url(#${g("pri")})`} />
          <rect x="66" y="72" width="14" height="12" rx="4" fill="#e5ebfb" />
          <rect x="88" y="72" width="14" height="12" rx="4" fill="#e5ebfb" />
          <rect x="110" y="72" width="14" height="12" rx="4" fill="#cfe0ff" />
          <rect x="132" y="72" width="14" height="12" rx="4" fill="#e5ebfb" />
          <rect x="66" y="94" width="14" height="12" rx="4" fill="#e5ebfb" />
          <rect x="88" y="94" width="14" height="12" rx="4" fill={`url(#${g("pri")})`} />
          <rect x="110" y="94" width="14" height="12" rx="4" fill="#e5ebfb" />
          <circle cx="148" cy="34" r="12" fill="#a78bfa" opacity="0.8" />
          <path d="M148 29 v6 l4 3" stroke="#fff" strokeWidth="2" strokeLinecap="round" fill="none" />
        </g>
      )}

      {variant === "pipeline" && (
        <g>
          {[
            { x: 40, w: 120, h: `url(#${g("pri")})` },
            { x: 58, w: 84, h: "#7c6af0" },
            { x: 76, w: 48, h: "#b9d0ff" },
          ].map((b, i) => (
            <rect key={i} x={b.x} y={44 + i * 28} width={b.w} height="20" rx="10" fill={b.h} opacity={1 - i * 0.12} />
          ))}
          <path d="M150 128 l16 -20" stroke="#a78bfa" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 7" />
          <circle cx="40" cy="128" r="6" fill="#1264ff" opacity="0.4" />
        </g>
      )}

      {variant === "campaign" && (
        <g>
          <path d="M60 76 l52 -28 v80 l-52 -24 z" fill={`url(#${g("pri")})`} />
          <rect x="52" y="76" width="10" height="24" rx="4" fill="#7c6af0" />
          <path d="M124 62 a18 18 0 0 1 0 40" stroke="#b9d0ff" strokeWidth="5" strokeLinecap="round" fill="none" />
          <path d="M134 50 a30 30 0 0 1 0 64" stroke="#dfe7ff" strokeWidth="5" strokeLinecap="round" fill="none" />
          <circle cx="150" cy="40" r="4" fill="#a78bfa" />
        </g>
      )}

      {variant === "building" && (
        <g>
          <rect x="66" y="36" width="52" height="104" rx="8" fill={`url(#${g("card")})`} stroke="#dfe7ff" />
          <rect x="122" y="64" width="34" height="76" rx="7" fill="#e9e2ff" stroke="#dfe7ff" />
          {[0, 1, 2, 3].map((r) => (
            <g key={r}>
              <rect x="75" y={48 + r * 20} width="10" height="10" rx="2.5" fill={`url(#${g("pri")})`} opacity={0.75 - r * 0.15} />
              <rect x="99" y={48 + r * 20} width="10" height="10" rx="2.5" fill="#cfe0ff" />
            </g>
          ))}
          <rect x="130" y="76" width="18" height="6" rx="3" fill="#b9d0ff" />
          <rect x="130" y="92" width="18" height="6" rx="3" fill="#b9d0ff" />
        </g>
      )}

      {variant === "document" && (
        <g>
          <rect x="60" y="30" width="80" height="100" rx="10" fill={`url(#${g("card")})`} stroke="#dfe7ff" />
          <path d="M116 30 l24 24 h-24 z" fill="#cfe0ff" />
          {[0, 1, 2, 3, 4].map((i) => (
            <rect key={i} x="74" y={66 + i * 12} width={i % 2 ? 40 : 52} height="5" rx="2.5" fill="#dfe7ff" />
          ))}
          <circle cx="140" cy="116" r="14" fill={`url(#${g("pri")})`} />
          <path d="M134 116 h12 M140 110 v12" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}

      {variant === "security" && (
        <g>
          <path d="M100 30 l44 14 v34 c0 30 -18 44 -44 54 c-26 -10 -44 -24 -44 -54 v-34 z" fill={`url(#${g("card")})`} stroke="#dfe7ff" />
          <path d="M100 44 l32 10 v26 c0 22 -13 32 -32 40 c-19 -8 -32 -18 -32 -40 v-26 z" fill={`url(#${g("pri")})`} opacity="0.12" />
          <rect x="88" y="82" width="24" height="20" rx="5" fill={`url(#${g("pri")})`} />
          <path d="M93 82 v-6 a7 7 0 0 1 14 0 v6" stroke="#7429f5" strokeWidth="3" fill="none" strokeLinecap="round" />
          <circle cx="100" cy="91" r="2.6" fill="#fff" />
        </g>
      )}
    </svg>
  );
}
