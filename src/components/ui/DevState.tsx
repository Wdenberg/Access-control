"use client";

import { ReactNode } from "react";

export function devNotice({ children }: { children: ReactNode }) {
  return (
    <div className="dev-notice" role="alert">
      {children}
    </div>
  );
}

export function devPlaceholder({ children }: { children: ReactNode }) {
  return (
    <div className="dev-placeholder" role="status" aria-live="polite">
      {children}
    </div>
  );
}

export function DevBadge({ children = "DEV" }: { children?: string }) {
  return (
    <span className="dev-badge" aria-label="Ambiente de desenvolvimento">
      {children}
    </span>
  );
}

export function DevSection({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="card" aria-labelledby={title.toLowerCase().replace(/\s+/g, '-')}>
      <div className="card-header">
        <h2 id={title.toLowerCase().replace(/\s+/g, '-')} className="text-lg font-semibold flex items-center gap-2">
          {title}
        </h2>
        {description && <p className="text-text-muted text-sm mt-1">{description}</p>}
      </div>
      <div className="card-body">{children}</div>
    </section>
  );
}