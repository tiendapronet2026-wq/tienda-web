"use client";

import { useState, useTransition } from "react";
import { adjustStock } from "@/app/admin/actions/products";

export function StockAdjustForm({ productId }: { productId: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="mt-6 rounded-2xl border border-border bg-surface p-6"
      action={(formData) => {
        startTransition(async () => {
          const result = await adjustStock(formData);
          setMessage(result.error ?? result.success ?? null);
        });
      }}
    >
      <h3 className="font-semibold">Ajuste manual de stock</h3>
      <input type="hidden" name="product_id" value={productId} />
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <select name="movement_type" className="rounded-xl border border-border px-4 py-3 text-sm">
          <option value="manual_in">Entrada</option>
          <option value="manual_out">Salida</option>
          <option value="adjustment">Ajuste</option>
        </select>
        <input
          name="quantity"
          type="number"
          min={1}
          required
          placeholder="Cantidad"
          className="rounded-xl border border-border px-4 py-3 text-sm"
        />
        <input
          name="reason"
          placeholder="Motivo"
          className="rounded-xl border border-border px-4 py-3 text-sm"
        />
      </div>
      {message && <p className="mt-3 text-sm text-text-secondary">{message}</p>}
      <button
        type="submit"
        disabled={pending}
        className="mt-4 rounded-xl bg-hero px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
      >
        {pending ? "Aplicando..." : "Aplicar ajuste"}
      </button>
    </form>
  );
}

