import { AuthField, AuthForm, AuthLink } from "@/components/auth/AuthForm";
import { signIn } from "@/app/actions/auth";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string; mensaje?: string; error?: string }>;
}) {
  const { redirect, mensaje, error } = await searchParams;

  return (
    <AuthForm
      title="Iniciar sesión"
      subtitle="Accedé a tu cuenta de TiendaPro"
      action={signIn}
      submitLabel="Ingresar"
      hiddenFields={redirect ? { redirect } : undefined}
      footer={
        <>
          ¿No tenés cuenta? <AuthLink href={redirect ? `/registro?redirect=${encodeURIComponent(redirect)}` : "/registro"}>Crear cuenta</AuthLink>
          <br />
          <AuthLink href="/recuperar-password">¿Olvidaste tu contraseña?</AuthLink>
        </>
      }
    >
      {mensaje === "registro-exitoso" && (
        <p className="rounded-lg bg-brand-soft px-3 py-2 text-sm text-brand">
          Registro exitoso. Revisá tu email si se requiere confirmación e iniciá sesión.
        </p>
      )}
      {mensaje === "password-actualizado" && (
        <p className="rounded-lg bg-success-soft px-3 py-2 text-sm text-success">
          Contraseña actualizada. Ya podés iniciar sesión.
        </p>
      )}
      {error === "suspendido" && (
        <p className="rounded-lg bg-error-soft px-3 py-2 text-sm text-error">
          Tu cuenta está suspendida. Contactá al soporte.
        </p>
      )}
      <AuthField label="Email" name="email" type="email" required autoComplete="email" />
      <AuthField
        label="Contraseña"
        name="password"
        type="password"
        required
        autoComplete="current-password"
      />
    </AuthForm>
  );
}
