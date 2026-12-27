"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { nextStatuses, parseWorkOrder } from "@/lib/work-orders/rules";

const PATH = "/admin/ordenes-trabajo";
const fail = (message: string): never => redirect(`${PATH}?error=${encodeURIComponent(message)}`);

export async function createWorkOrder(form: FormData) {
  const { user } = await requireAdmin();
  const parsed = parseWorkOrder(form);
  if ("error" in parsed) fail(parsed.error!);
  const supabase = await createClient();
  const { error } = await supabase.from("work_orders").insert({ ...parsed.value, created_by: user.id });
  if (error) fail("No se pudo crear la orden.");
  revalidatePath(PATH);
}

export async function moveWorkOrder(form: FormData) {
  const { user } = await requireAdmin();
  const id = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "");
  const supabase = await createClient();
  const { data: current } = await supabase.from("work_orders").select("status").eq("id", id).maybeSingle();
  if (!current || !nextStatuses(current.status).includes(status as never)) fail("Ese cambio de estado no está permitido.");
  const { error } = await supabase
    .from("work_orders")
    .update({ status, ...(status === "aprobada" && { approved_by: user.id }) })
    .eq("id", id)
    .eq("status", current!.status);
  if (error) fail("No se pudo actualizar la orden.");
  revalidatePath(PATH);
}
