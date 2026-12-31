export default function MmConfigPage() {
  return (
    <div className="space-y-4 text-sm text-text-secondary">
      <h2 className="text-xl font-semibold text-foreground">Configuración</h2>
      <p>Secrets (solo estado, nunca valores):</p>
      <ul className="divide-y divide-border rounded-lg border border-border">
        {["MM_GELI_CHANNEL_SECRET", "MM_CASA_LEON_GATEWAY_SECRET", "CASA_LEON_GATEWAY_URL", "MM control bridge"].map(
          (s) => (
            <li key={s} className="flex justify-between px-4 py-2">
              <span>{s}</span>
              <span className="text-text-secondary">Estado en runtime M&M (sin valor)</span>
            </li>
          )
        )}
      </ul>
      <p className="text-xs">Tienda Pro usa únicamente el puente server-side hacia M&M.</p>
    </div>
  );
}
