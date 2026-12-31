import Link from "next/link";
import { requireAdmin } from "@/lib/auth/session";
import { BrandLogo } from "@/components/BrandLogo";
import { Badge } from "@/components/ui/Badge";
import { AdminNav } from "@/components/admin/AdminNav";
import { createClient } from "@/lib/supabase/server";
import { canAccessControlPanel } from "@/lib/platform/panel-access";
import { loadSessionPlatformContext } from "@/lib/platform/session-platform";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await requireAdmin();
  // Solo decide si se muestra el acceso; /control vuelve a comprobarlo.
  const oficina = await createClient()
    .then((db) => loadSessionPlatformContext(db, user.id))
    .then(canAccessControlPanel)
    .catch(() => false);

  return (
    <div className="min-h-screen bg-background">
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 border-r border-border bg-surface p-6 shadow-[var(--shadow-sm)] lg:block">
          <BrandLogo variant="light" href="/admin" />
          <div className="mt-3">
            <Badge tone="beta">Admin</Badge>
          </div>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-muted">
            Panel administrador
          </p>
          <div className="mt-4">
            <AdminNav oficina={oficina} />
          </div>
          <div className="mt-8 border-t border-border pt-4 text-xs text-muted">
            {profile.first_name} {profile.last_name}
          </div>
          <Link href="/" className="mt-3 inline-block text-xs font-medium text-brand hover:underline">
            Ver tienda
          </Link>
        </aside>
        <div className="min-w-0 flex-1">
          <header className="border-b border-border bg-surface px-4 py-4 shadow-[var(--shadow-sm)] sm:px-6 lg:hidden">
            <div className="mb-3 flex items-center justify-between">
              <BrandLogo variant="light" href="/admin" />
              <Link href="/" className="text-xs font-medium text-brand">
                Ver tienda
              </Link>
            </div>
            <details>
              <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-semibold text-brand">Menú</summary>
              <AdminNav oficina={oficina} />
            </details>
          </header>
          <main className="p-4 sm:p-6 lg:p-8">{children}</main>
        </div>
      </div>
    </div>
  );
}
