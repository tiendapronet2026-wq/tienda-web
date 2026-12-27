import Image from "next/image";
import Link from "next/link";

/** Portada mientras la tienda no abre. Sin productos, precios ni promesas de fecha. */
export function Proximamente() {
  return (
    <div className="relative isolate flex min-h-svh flex-col overflow-hidden bg-background-dark text-white">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(70% 60% at 100% 20%, rgba(8,96,232,.30), transparent 65%), radial-gradient(60% 55% at 75% 100%, rgba(10,143,92,.28), transparent 65%)",
        }}
      />
      <section className="mx-auto grid w-full max-w-6xl flex-1 content-center items-center gap-10 px-6 py-16 sm:px-10 lg:grid-cols-[1.25fr_1fr] lg:gap-6">
        {/* La T del logo es transparente: el fondo blanco la muestra como en la marca. */}
        <div className="tp-fade-up relative h-32 w-32 sm:h-44 sm:w-44 lg:order-2 lg:aspect-square lg:h-auto lg:w-full lg:max-w-[27rem] lg:justify-self-end">
          <div aria-hidden className="absolute bottom-[22.5%] left-[23%] right-[25%] top-[26%] bg-white" />
          <Image
            src="/brand/icons/logo-tiendapro-icon.png"
            alt=""
            width={440}
            height={440}
            priority
            className="relative h-full w-full"
          />
        </div>
        <h1 className="tp-fade-up lg:order-1">
          <span className="block text-[clamp(2.75rem,13vw,6.75rem)] font-extrabold leading-[0.92] tracking-[-0.045em]">
            TIENDA <span className="text-[#2ee58f]">PRO</span>
          </span>
          <span className="sr-only"> — </span>
          <span className="mt-6 block text-[clamp(1.05rem,4.9vw,2.1rem)] font-medium tracking-[0.2em] text-white/80 sm:mt-8">
            PRÓXIMAMENTE
          </span>
        </h1>
      </section>
      <footer className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 pb-6 text-sm text-white/60 sm:px-10">
        <span>© {new Date().getFullYear()} Tienda Pro</span>
        <nav aria-label="Enlaces del sitio" className="-mr-3 flex">
          <Link href="/privacidad" className="rounded-lg px-3 py-3 transition-colors hover:text-white">
            Privacidad
          </Link>
          <Link href="/login" className="rounded-lg px-3 py-3 transition-colors hover:text-white">
            Ingresar
          </Link>
        </nav>
      </footer>
    </div>
  );
}
