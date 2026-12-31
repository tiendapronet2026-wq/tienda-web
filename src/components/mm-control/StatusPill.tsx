export function StatusPill({
  label,
  tone,
  title,
}: {
  label: string;
  tone: "ok" | "warn" | "muted" | "read" | "err";
  title?: string;
}) {
  const cls =
    tone === "ok"
      ? "border-success/30 bg-success-soft text-success"
      : tone === "warn"
        ? "border-warning/30 bg-warning-soft text-warning"
        : tone === "read"
          ? "border-brand-secondary/30 bg-brand-secondary-soft text-brand-secondary"
          : tone === "err"
            ? "border-error/30 bg-error-soft text-error"
            : "border-border bg-surface-muted text-text-secondary";
  return (
    <span
      title={title}
      className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide ${cls}`}
    >
      {label}
    </span>
  );
}
