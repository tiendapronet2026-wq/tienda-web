export default function MmAssistantsPage() {
  return (
    <div className="space-y-6 text-sm">
      <h2 className="text-xl font-semibold">Asistentes</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-lg border border-border bg-surface p-4">
          <h3 className="font-semibold text-foreground">Geli</h3>
          <p className="mt-1 text-text-secondary">Proyecto: Casa León · Canales: Web, Voz</p>
          <p className="mt-2">Pilot M&M: OFF (UX legacy preservada)</p>
          <p className="text-warning">Live reasoning: bloqueado por costo</p>
        </article>
        <article className="rounded-lg border border-border bg-surface p-4">
          <h3 className="font-semibold text-foreground">M&M Console</h3>
          <p className="mt-1 text-text-secondary">Proyecto: Tienda Pro · Canal: consola</p>
        </article>
      </div>
    </div>
  );
}
