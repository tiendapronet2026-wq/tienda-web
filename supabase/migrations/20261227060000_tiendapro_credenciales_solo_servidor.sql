-- La credencial de una conexión solo la escribe el servidor. Ya aplicada en la base publicada.
revoke all on function public.store_integration_connection_credential(uuid, text, smallint) from public, anon, authenticated;
grant execute on function public.store_integration_connection_credential(uuid, text, smallint) to service_role;
