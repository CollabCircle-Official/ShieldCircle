import type { ReactNode } from "react";

export function StatusBadge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "good" | "warn" | "bad" }) {
  return <span className={`sc-status sc-status-${tone}`}>{children}</span>;
}

export function ScoreBadge({ score, grade }: { score: number; grade: string }) {
  return <div className="sc-score" aria-label={`Security score ${score} out of 100, grade ${grade}`}><strong>{grade}</strong><span>{score}/100</span></div>;
}
