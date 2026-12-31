"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function adjustStock(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();

  const productId = String(formData.get("product_id"));
  const movementType = String(formData.get("movement_type"));
  const quantity = Number(formData.get("quantity"));
  const reason = String(formData.get("reason") ?? "").trim() || null;

  const { error } = await supabase.rpc("adjust_product_stock", {
    p_product_id: productId,
    p_movement_type: movementType,
    p_quantity: quantity,
    p_reason: reason,
  });

  if (error) return { error: error.message };

  revalidatePath(`/admin/productos/${productId}`);
  revalidatePath("/admin/productos");
  return { success: "Stock actualizado." };
}
