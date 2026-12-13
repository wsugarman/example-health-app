import type { ReactNode } from "react";

interface CardProps {
  title: string;
  /** Optional count or short text shown next to the title. */
  badge?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** The shared container for every section of the patient chart. */
export function Card({ title, badge, className, children }: CardProps) {
  return (
    <section className={className ? `card ${className}` : "card"} aria-label={title}>
      <header className="card-header">
        <h3>{title}</h3>
        {badge !== undefined && <span className="card-badge">{badge}</span>}
      </header>
      <div className="card-body">{children}</div>
    </section>
  );
}
