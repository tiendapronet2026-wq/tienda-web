export default function MmMemoryPage() {
  return (
    <div className="space-y-3 text-sm text-text-secondary">
      <h2 className="text-xl font-semibold text-foreground">Memoria</h2>
      <p>
        Vista V1: los datos canónicos viven en M&M. Esta pantalla mostrará entradas cuando el puente exponga lectura
        segura (sin embeddings ni edición destructiva).
      </p>
      <p className="rounded border border-border p-3">Sin datos expuestos todavía · sin auto-write desde Geli.</p>
    </div>
  );
}
