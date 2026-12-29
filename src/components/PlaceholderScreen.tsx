import React from "react";

interface PlaceholderScreenProps {
  title: string;
  description: string;
  stageLabel: string;
  icon: React.ReactNode;
}

export function PlaceholderScreen({
  title,
  description,
  stageLabel,
  icon,
}: PlaceholderScreenProps) {
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-8 text-center max-w-lg mx-auto mt-4">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--header)] text-[var(--text)]">
        {icon}
      </div>
      <span className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 py-0.5 text-[11px] text-[var(--text-muted)] mb-3">
        {stageLabel}
      </span>
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <p className="text-sm text-[var(--text-muted)] mt-2">{description}</p>
    </div>
  );
}
