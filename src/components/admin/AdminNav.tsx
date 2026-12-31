"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Enlace = readonly [href: string, label: string];

const GRUPOS: { titulo: string; plegado?: boolean; enlaces: Enlace[] }[] = [
  {
    titulo: "Ventas",
    enlaces: [["/admin", "Inicio"], ["/admin/bandeja", "Bandeja"], ["/admin/clientes", "Clientes"], ["/admin/pedidos", "Pedidos y pagos"], ["/admin/cotizaciones", "Cotizaciones"]],
  },
  {
    titulo: "Catálogo",
    enlaces: [["/admin/productos", "Productos"], ["/admin/categorias", "Categorías"], ["/admin/promociones", "Promociones"], ["/admin/archivos", "Archivos y entregas"], ["/admin/inventario", "Patrimonio digital"]],
  },
  { titulo: "Gestión", enlaces: [["/admin/informes", "Informes"], ["/admin/integraciones", "Integraciones"]] },
  {
    titulo: "Costos y producción",
    plegado: true,
    enlaces: [
      ["/admin/costos", "Resumen de costos"], ["/admin/proveedores", "Proveedores"], ["/admin/materiales", "Materiales"], ["/admin/maquinas", "Máquinas"],
      ["/admin/mano-de-obra", "Mano de obra"], ["/admin/perfiles-rentabilidad", "Perfiles de rentabilidad"], ["/admin/configuracion/costos", "Configuración"], ["/admin/costos/auditoria", "Auditoría"],
    ],
  },
];

const activo = (ruta: string, href: string) => (href === "/admin" ? ruta === href : ruta === href || ruta.startsWith(`${href}/`));

/** `oficina` solo para quien opera Control; el acceso lo vuelve a decidir el servidor. */
export function AdminNav({ oficina }: { oficina: boolean }) {
  const ruta = usePathname();
  // La ruta más específica gana: /admin/costos/auditoria no marca también "Resumen de costos".
  const actual = GRUPOS.flatMap((g) => g.enlaces.map(([href]) => href)).filter((href) => activo(ruta, href)).sort((a, b) => b.length - a.length)[0];
  const clase = (sel: boolean) =>
    `flex min-h-11 items-center rounded-[var(--radius-md)] px-3 text-sm font-medium transition ${sel ? "bg-brand-soft text-brand" : "text-text-secondary hover:bg-brand-soft hover:text-brand"}`;
  const titulo = "px-3 pb-1 pt-4 text-xs font-bold uppercase tracking-wider text-muted";

  return (
    <nav aria-label="Administración">
      {oficina && <Link href="/control/mm/oficina" className={clase(false)}>Oficina Digital · FARO</Link>}
      {GRUPOS.map((g) => {
        const lista = g.enlaces.map(([href, label]) => (
          <Link key={href} href={href} aria-current={href === actual ? "page" : undefined} className={clase(href === actual)}>{label}</Link>
        ));
        return g.plegado ? (
          <details key={g.titulo} open={g.enlaces.some(([href]) => href === actual)}>
            <summary className={`${titulo} min-h-11 cursor-pointer`}>{g.titulo}</summary>
            {lista}
          </details>
        ) : (
          <div key={g.titulo}>
            <p className={titulo}>{g.titulo}</p>
            {lista}
          </div>
        );
      })}
    </nav>
  );
}
