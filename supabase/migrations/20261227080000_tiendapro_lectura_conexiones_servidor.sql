-- El servidor no podía leer la credencial de Mercado Pago y ningún pago se iniciaba.
-- Solo lectura y solo para el rol del servidor; el público sigue sin acceso.
grant select on public.integration_connections, public.integration_connection_credentials to service_role;
