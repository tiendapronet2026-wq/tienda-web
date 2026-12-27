-- Categorías genéricas de productos digitales y procedimientos comerciales. Solo agrega.
insert into public.categories (name, slug, description, image_url, is_active, sort_order) values
  ('Cursos digitales', 'cursos-digitales', 'Formación en formato digital.', '/brand/kit/04_catalogo/cursos.jpg', true, 10),
  ('Mentoría y desarrollo', 'mentoria-y-desarrollo', 'Recursos para el crecimiento personal y profesional.', '/brand/kit/04_catalogo/mentoria.jpg', true, 11),
  ('Ingeniería y tecnología', 'ingenieria-y-tecnologia', 'Recursos de formación técnica.', '/brand/kit/04_catalogo/ingenieria.jpg', true, 12),
  ('Juegos imprimibles', 'juegos-imprimibles', 'Ideas para imprimir, jugar y aprender.', '/brand/kit/04_catalogo/imprimibles.jpg', true, 13),
  ('Packs y recursos digitales', 'packs-y-recursos', 'Colecciones de archivos y recursos temáticos.', '/brand/kit/04_catalogo/packs.jpg', true, 14)
on conflict (slug) do nothing;

update public.categories set image_url = '/brand/kit/04_catalogo/cursos.jpg'
where slug = 'cursos-digitales' and coalesce(image_url, '') = '';

insert into public.office_library (kind, role, title, summary, status) values
  ('procedimiento', 'ventas', 'Atender una consulta por WhatsApp', 'Responder solo a quien escribe primero y dentro de las 24 horas. Ofrecer únicamente productos con derechos acreditados, precio y archivo de entrega. Si pide comprar y no hay enlace, lo sigue una persona. No confirmar pagos por captura.', 'aprobado'),
  ('procedimiento', 'ventas', 'Seguimiento dentro de la ventana de 24 horas', 'Revisar la bandeja, contestar lo pendiente antes de que venza la ventana y dejar anotado el próximo paso en la ficha del cliente. Sin mensajes masivos ni a quien no escribió.', 'aprobado'),
  ('procedimiento', 'redes', 'Publicar en redes', 'Usar el kit gráfico oficial. No inventar precios, cantidades ni disponibilidad. Sin marcas, nombres ni portadas de terceros. Promocionar un producto solo si está autorizado para la venta.', 'aprobado'),
  ('procedimiento', 'publicidad', 'Campañas hacia WhatsApp', 'Preparar en borrador con público, texto y presupuesto propuesto. No activar ni gastar sin autorización expresa del dueño.', 'aprobado'),
  ('procedimiento', 'operaciones', 'Cierre diario', 'Mirar Informes: consultas nuevas, personas esperando, pedidos sin pagar y pagos sin entrega. Resolver primero los pagos sin entrega.', 'aprobado'),
  ('procedimiento', 'estrategia', 'Incorporar una línea de productos', 'Los digitales usan derechos, archivo privado y entrega automática. Impresión 3D, grabado láser y personalizados son productos físicos: calcular costo con materiales y máquinas, cotizar y no anunciarlos hasta poder cumplirlos.', 'aprobado')
on conflict (kind, role, title) do nothing;
