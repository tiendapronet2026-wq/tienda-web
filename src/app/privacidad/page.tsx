import type { Metadata } from "next";
import { CONTACTO_PRIVACIDAD } from "@/lib/site/contacto";

export const metadata: Metadata = {
  title: { absolute: "Política de privacidad | Tienda Pro" },
  description: "Qué datos usa Tienda Pro, para qué, con quién los comparte y cómo pedir que se eliminen.",
};

const h2 = "mt-10 text-xl font-bold text-foreground";
const p = "mt-3 leading-relaxed text-text-secondary";
const ul = "mt-3 list-disc space-y-2 pl-5 leading-relaxed text-text-secondary";

function Correo({ asunto }: { asunto: string }) {
  return (
    <a
      href={`mailto:${CONTACTO_PRIVACIDAD}?subject=${encodeURIComponent(asunto)}`}
      className="break-words font-medium text-brand underline"
    >
      {CONTACTO_PRIVACIDAD}
    </a>
  );
}

export default function PrivacidadPage() {
  return (
    <article className="mx-auto max-w-2xl px-6 py-12 sm:py-16">
      <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">Política de privacidad</h1>
      <p className="mt-3 text-sm text-text-secondary">Última actualización: 27 de diciembre de 2026</p>
      <p className={p}>
        Tienda Pro es una tienda online de productos digitales de Argentina, en www.tiendapro.net. Esta política
        explica qué datos usamos cuando visitás el sitio, comprás o nos escribís por WhatsApp o Messenger.
      </p>

      <h2 className={h2}>Qué datos usamos</h2>
      <ul className={ul}>
        <li>Tu cuenta: correo electrónico y los datos que cargues al registrarte.</li>
        <li>Tus compras: productos, importes, estado del pago y accesos entregados.</li>
        <li>
          Tus mensajes: lo que nos escribís por WhatsApp o Messenger, junto con tu número o el identificador y nombre
          de perfil que nos envía Meta.
        </li>
        <li>Datos técnicos necesarios para que el sitio funcione, como las cookies de sesión y del carrito.</li>
      </ul>
      <p className={p}>No recibimos ni guardamos los datos completos de tu tarjeta: los procesa Mercado Pago.</p>

      <h2 className={h2}>Para qué los usamos</h2>
      <ul className={ul}>
        <li>Responder tus consultas, también con respuestas automáticas.</li>
        <li>Procesar tus compras y entregarte los productos.</li>
        <li>Darte soporte y cuidar la seguridad del sitio.</li>
        <li>Cumplir obligaciones legales.</li>
      </ul>
      <p className={p}>No vendemos tus datos.</p>

      <h2 className={h2}>Con quién los compartimos</h2>
      <p className={p}>
        Solo con los servicios que necesitamos para funcionar: Meta (WhatsApp y Messenger), Mercado Pago (pagos),
        Supabase (base de datos) y Vercel (alojamiento del sitio). Pueden procesar datos fuera de la Argentina, según
        sus propias políticas. También los compartimos si lo exige una autoridad competente.
      </p>

      <h2 className={h2}>Cuánto tiempo los guardamos</h2>
      <p className={p}>
        Mientras hagan falta para los fines de esta política o para cumplir una obligación legal. Podés pedir antes su
        eliminación.
      </p>

      <h2 id="eliminar-datos" className={`${h2} scroll-mt-24`}>
        Cómo pedir que eliminemos tus datos
      </h2>
      <ol className="mt-3 list-decimal space-y-2 pl-5 leading-relaxed text-text-secondary">
        <li>
          Escribinos a <Correo asunto="Eliminar mis datos" /> con el asunto “Eliminar mis datos”.
        </li>
        <li>Indicanos el correo de tu cuenta, o el número o perfil desde el que nos escribiste.</li>
        <li>Vamos a comprobar que seas vos, eliminar los datos y confirmártelo por correo.</li>
      </ol>
      <p className={p}>
        Podemos conservar los registros de compra que la ley nos obligue a guardar. Si ocurre, te lo vamos a informar.
      </p>

      <h2 className={h2}>Tus derechos</h2>
      <p className={p}>
        Podés pedir acceso, corrección, actualización o eliminación de tus datos personales, según la Ley 25.326. Si no
        quedás conforme, podés reclamar ante la Agencia de Acceso a la Información Pública, que controla su
        cumplimiento.
      </p>

      <h2 className={h2}>Contacto</h2>
      <p className={p}>
        Por cualquier consulta sobre tus datos, escribinos a <Correo asunto="Consulta de privacidad" />.
      </p>
    </article>
  );
}
