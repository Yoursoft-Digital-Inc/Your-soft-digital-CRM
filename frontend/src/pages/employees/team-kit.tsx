/* eslint-disable react-refresh/only-export-components */
// Page heading for the Team module (employees, departments, attendance,
// leave, users, roles). Same markup and classes as the template PageHead
// (`.page-head` › eyebrow / word-by-word title / sub / actions), rendered as
// a <div> so the shell command bar stays the only <header> landmark on these
// pages. Everything else comes from the shared workspace kit.
import type { CSSProperties, ReactNode } from "react";
import { resolveCrmPage } from "@/config/crm-pages";

export function TeamHead({
  title,
  sub,
  eyebrow,
  page,
  children,
}: {
  title: string;
  sub?: ReactNode;
  eyebrow?: string;
  page?: string;
  children?: ReactNode;
}) {
  const meta = page ? resolveCrmPage(page) : undefined;
  const words = title.split(" ");
  return (
    <div className="page-head team-head">
      <div>
        <span className="page-eyebrow rv" style={{ "--i": 0 } as CSSProperties}>
          {eyebrow ?? meta?.section ?? "Team"}
        </span>
        <h1 aria-label={title}>
          {words.map((word, i) => (
            <span key={`${word}-${i}`} className="word" style={{ "--i": i } as CSSProperties} aria-hidden="true">
              {word}
              {i < words.length - 1 ? " " : ""}
            </span>
          ))}
        </h1>
        {sub ?? meta?.description ? (
          <p className="rv" style={{ "--i": words.length } as CSSProperties}>
            {sub ?? meta?.description}
          </p>
        ) : null}
      </div>
      {children ? (
        <div className="page-actions rv" style={{ "--i": words.length + 1 } as CSSProperties}>
          {children}
        </div>
      ) : null}
    </div>
  );
}

/** Template card header (`.card-head`) without a <header> landmark. */
export function TeamCardHead({ title, sub, children, i = 0 }: { title: ReactNode; sub?: ReactNode; children?: ReactNode; i?: number }) {
  return (
    <div className="card-head rv" style={{ "--i": i } as CSSProperties}>
      <div>
        <h3>{title}</h3>
        {sub ? <p>{sub}</p> : null}
      </div>
      {children ? <div className="card-actions">{children}</div> : null}
    </div>
  );
}
