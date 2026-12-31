"use client";

import { useCallback, useState } from "react";
import { StatusPill } from "./StatusPill";
import {
  DIAGNOSTIC_SECTION_HEADINGS,
  SECTION_ORDER,
  diagnosticSectionForCheck,
  type DiagnosticSectionId,
} from "./casa-leon-diagnostic-sections";

type CheckScope = "activation" | "platform" | "policy" | "meta";

type Check = { id: string; pass: boolean; label: string; last_at?: string | null; scope?: CheckScope };

type Operational = {
  mm_environment?: { slug: string; name: string } | null;
  mm_environment_note?: string | null;
};

type Diagnostics = {
  ok: boolean;
  project_status: string;
  connection_status: string;
  checklist: Check[];
  progress: { passed: number; total: number };
  diagnostic_progress?: { passed: number; total: number };
  activation_progress?: { met: boolean; passed: number; total: number };
  operational?: Operational;
};

export function CasaLeonDiagnosticsPanel({ initial }: { initial: Diagnostics | null }) {
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [detail, setDetail] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/control/mm/diagnostics?project=casa_leon", { cache: "no-store" });
    if (res.ok) setData(await res.json());
  }, []);

  async function runTool(action: string) {
    setBusy(action);
    setError(null);
    setDetail(null);
    try {
      const res = await fetch("/api/control/mm/run-tool", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      setDetail(json);
      if (!res.ok) setError(json.error ?? "run_failed");
      await refresh();
    } finally {
      setBusy(null);
    }
  }

  async function runGeli() {
    setBusy("geli");
    setError(null);
    setDetail(null);
    try {
      const res = await fetch("/api/control/mm/geli-probe", { method: "POST", body: "{}" });
      const json = await res.json();
      setDetail(json);
      if (!res.ok) setError(json.error ?? "geli_failed");
      await refresh();
    } finally {
      setBusy(null);
    }
  }

  async function promote() {
    setBusy("promote");
    setError(null);
    try {
      const res = await fetch("/api/control/mm/promote", { method: "POST" });
      const json = await res.json();
      setDetail(json);
      if (!res.ok) setError(json.error ?? "promote_failed");
      await refresh();
    } finally {
      setBusy(null);
    }
  }

  if (!data) {
    return (
      <p className="text-sm text-text-secondary">
        Puente M&M no configurado o sin respuesta. Configurá{" "}
        <code className="text-xs">MM_TIENDAPRO_CONTROL_BRIDGE_SECRET</code> en servidor.
      </p>
    );
  }

  const ready = data.checklist.find((c) => c.id === "promotion_ready")?.pass;
  const isActive = data.project_status === "ACTIVE";
  const diagnostic = data.diagnostic_progress ?? {
    passed: data.checklist.filter((c) => c.id !== "promotion_ready" && c.pass).length,
    total: data.checklist.filter((c) => c.id !== "promotion_ready").length,
  };

  const checksBySection = SECTION_ORDER.map((section) => ({
    section,
    rows: data.checklist.filter((c) => diagnosticSectionForCheck(c.id, c.scope) === section),
  })).filter((g) => g.rows.length > 0);

  const envSlug = data.operational?.mm_environment?.slug;
  const envNote = data.operational?.mm_environment_note;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <StatusPill label={data.project_status} tone={isActive ? "ok" : "warn"} />
        <StatusPill label="Solo lectura" tone="read" />
        <span className="text-sm text-text-secondary">
          Diagnóstico técnico: {diagnostic.passed}/{diagnostic.total} checks
        </span>
        {isActive ? (
          <span className="text-sm text-success">Proyecto activo en producción</span>
        ) : (
          <span className="text-sm text-warning">
            Activación pendiente
            {data.activation_progress
              ? ` (${data.activation_progress.passed}/${data.activation_progress.total} requisitos)`
              : ""}
          </span>
        )}
      </div>

      {envSlug ? (
        <p className="rounded-md border border-border bg-surface-muted px-3 py-2 text-xs text-text-secondary">
          <span className="text-foreground">Registro M&M: {envSlug}</span>
          {envNote ? <> — {envNote}</> : null}
        </p>
      ) : null}

      <div className="space-y-4">
        {checksBySection.map(({ section, rows }) => (
          <section key={section}>
            <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">
              {DIAGNOSTIC_SECTION_HEADINGS[section as DiagnosticSectionId]}
            </h3>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {rows.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                  <span className="text-foreground">{c.label}</span>
                  <StatusPill label={c.pass ? "OK" : "PENDIENTE"} tone={c.pass ? "ok" : "warn"} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!!busy}
          onClick={() => runTool("system_health")}
          className="rounded-md bg-warning-soft px-3 py-2 text-sm text-foreground hover:bg-surface-muted disabled:opacity-50"
        >
          Ejecutar system.health
        </button>
        <button
          type="button"
          disabled={!!busy}
          onClick={() => runTool("operations_summary")}
          className="rounded-md bg-warning-soft px-3 py-2 text-sm text-foreground hover:bg-surface-muted disabled:opacity-50"
        >
          Ejecutar operations.summary
        </button>
        <button
          type="button"
          disabled={!!busy}
          onClick={() => runTool("tables_status")}
          className="rounded-md bg-warning-soft px-3 py-2 text-sm text-foreground hover:bg-surface-muted disabled:opacity-50"
        >
          Ejecutar tables.status
        </button>
        <button
          type="button"
          disabled={!!busy}
          onClick={runGeli}
          className="rounded-md border border-border px-3 py-2 text-sm hover:bg-surface-muted disabled:opacity-50"
        >
          Probar Geli → M&M
        </button>
        {!isActive ? (
          <button
            type="button"
            disabled={!!busy || !ready}
            onClick={promote}
            className="rounded-md border border-success/30 px-3 py-2 text-sm text-success hover:bg-surface-muted disabled:opacity-40"
          >
            Promover a ACTIVE
          </button>
        ) : null}
      </div>

      {error ? <p className="text-sm text-error">Error: {error}</p> : null}
      {detail ? (
        <details className="rounded border border-border bg-surface-muted p-3 text-xs text-text-secondary">
          <summary className="cursor-pointer text-foreground">Ver detalle técnico</summary>
          <pre className="mt-2 overflow-x-auto whitespace-pre-wrap">{JSON.stringify(detail, null, 2)}</pre>
        </details>
      ) : null}
    </div>
  );
}
