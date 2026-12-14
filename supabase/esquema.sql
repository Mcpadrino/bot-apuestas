-- Esquema de la base de datos de Bitácora de apuestas (Supabase / Postgres)
-- Generado automáticamente. Córrelo completo en el SQL Editor de tu proyecto nuevo de Supabase.

create extension if not exists pgcrypto;
create extension if not exists pg_cron;
create extension if not exists pg_net;

create schema if not exists privado;
revoke all on schema privado from anon, authenticated;

create sequence if not exists public.opiniones_id_seq;
create sequence if not exists public.melate_registro_id_seq;

create table if not exists privado.avisos (
  usuario text not null,
  clave text not null,
  creado timestamp with time zone default now(),
  constraint avisos_pkey PRIMARY KEY (usuario, clave)
);
alter table privado.avisos enable row level security;

create table if not exists privado.enlaces (
  codigo text not null,
  chat_id text not null,
  expira timestamp with time zone not null default (now() + '00:15:00'::interval),
  constraint enlaces_pkey PRIMARY KEY (codigo)
);
alter table privado.enlaces enable row level security;

create table if not exists privado.esperas (
  chat_id text not null,
  senal_id bigint not null,
  expira timestamp with time zone not null,
  constraint esperas_pkey PRIMARY KEY (chat_id)
);
alter table privado.esperas enable row level security;

create table if not exists privado.invitaciones (
  codigo text not null,
  usos_max integer not null default 1,
  usos integer not null default 0,
  expira timestamp with time zone not null,
  nota text,
  creado timestamp with time zone not null default now(),
  constraint invitaciones_pkey PRIMARY KEY (codigo)
);
alter table privado.invitaciones enable row level security;

create table if not exists privado.nexo_beta_auditoria (
  id uuid not null default gen_random_uuid(),
  actor uuid not null,
  accion text not null,
  objetivo uuid not null,
  fecha timestamp with time zone not null default now(),
  constraint nexo_beta_auditoria_accion_check CHECK ((accion = ANY (ARRAY['crear'::text, 'revocar'::text, 'suspender'::text, 'reactivar'::text, 'cerrar_sesiones'::text]))),
  constraint nexo_beta_auditoria_pkey PRIMARY KEY (id)
);
alter table privado.nexo_beta_auditoria enable row level security;

create table if not exists privado.nexo_beta_bitacora_permisos (
  auth_id uuid not null,
  activo boolean not null default false,
  constraint nexo_beta_bitacora_permisos_pkey PRIMARY KEY (auth_id)
);
alter table privado.nexo_beta_bitacora_permisos enable row level security;

create table if not exists privado.nexo_beta_invitaciones (
  id uuid not null default gen_random_uuid(),
  codigo_hash text not null,
  correo_hash text not null,
  autor uuid not null,
  creada timestamp with time zone not null default now(),
  vence timestamp with time zone not null,
  revocada timestamp with time zone,
  utilizada timestamp with time zone,
  intento uuid,
  reservado timestamp with time zone,
  preparada uuid,
  constraint nexo_beta_invitaciones_codigo_hash_key UNIQUE (codigo_hash),
  constraint nexo_beta_invitaciones_pkey PRIMARY KEY (id)
);
alter table privado.nexo_beta_invitaciones enable row level security;

create table if not exists privado.nexo_beta_invitadores (
  auth_id uuid not null,
  activo boolean not null default false,
  constraint nexo_beta_invitadores_pkey PRIMARY KEY (auth_id)
);
alter table privado.nexo_beta_invitadores enable row level security;

create table if not exists privado.nexo_beta_invitados (
  auth_id uuid not null,
  invitacion uuid not null,
  creada timestamp with time zone not null default now(),
  suspendida timestamp with time zone,
  bienvenida boolean not null default false,
  perfil jsonb not null default '{}'::jsonb,
  tema jsonb not null default '{}'::jsonb,
  equipo jsonb,
  experiencia jsonb,
  privado boolean not null default true,
  constraint nexo_beta_invitados_invitacion_key UNIQUE (invitacion),
  constraint nexo_beta_invitados_pkey PRIMARY KEY (auth_id)
);
alter table privado.nexo_beta_invitados enable row level security;

create table if not exists privado.nexo_beta_sesiones (
  hash text not null,
  auth_id uuid not null,
  vence timestamp with time zone not null,
  constraint nexo_beta_sesiones_pkey PRIMARY KEY (hash)
);
alter table privado.nexo_beta_sesiones enable row level security;

create table if not exists privado.nexo_fase5_avisos_leidos (
  auth_id uuid not null,
  aviso_id bigint not null,
  leido timestamp with time zone not null default now(),
  constraint nexo_fase5_avisos_leidos_pkey PRIMARY KEY (auth_id, aviso_id)
);
alter table privado.nexo_fase5_avisos_leidos enable row level security;

create table if not exists privado.nexo_fase5_comentarios (
  id uuid not null,
  publicacion uuid not null,
  padre uuid,
  autor uuid not null,
  texto text not null,
  creada timestamp with time zone not null default now(),
  archivada timestamp with time zone,
  constraint nexo_fase5_comentarios_check CHECK ((id IS DISTINCT FROM padre)),
  constraint nexo_fase5_comentarios_pkey PRIMARY KEY (id),
  constraint nexo_fase5_comentarios_publicacion_id_key UNIQUE (publicacion, id),
  constraint nexo_fase5_comentarios_texto_check CHECK (((char_length(btrim(texto)) >= 1) AND (char_length(btrim(texto)) <= 500)))
);
alter table privado.nexo_fase5_comentarios enable row level security;

create table if not exists privado.nexo_fase5_medios (
  auth_id uuid not null,
  clase text not null,
  jpeg bytea,
  constraint nexo_fase5_medios_check CHECK (((jpeg IS NULL) OR (((octet_length(jpeg) >= 4) AND (octet_length(jpeg) <=
CASE clase
    WHEN 'avatar'::text THEN 65536
    ELSE 190000
END)) AND (SUBSTRING(jpeg FROM 1 FOR 3) = decode('ffd8ff'::text, 'hex'::text)) AND (SUBSTRING(jpeg FROM (octet_length(jpeg) - 1)) = decode('ffd9'::text, 'hex'::text))))),
  constraint nexo_fase5_medios_clase_check CHECK ((clase = ANY (ARRAY['avatar'::text, 'portada'::text]))),
  constraint nexo_fase5_medios_pkey PRIMARY KEY (auth_id, clase)
);
alter table privado.nexo_fase5_medios enable row level security;

create table if not exists privado.nexo_fase5_permisos (
  auth_id uuid not null,
  capacidad text not null,
  activo boolean not null default false,
  constraint nexo_fase5_permisos_capacidad_check CHECK ((capacidad = ANY (ARRAY['perfil_texto'::text, 'tema'::text, 'fav'::text, 'avatar'::text, 'portada'::text, 'bandeja_leer'::text, 'bandeja_leer_todo'::text, 'publicar_permanente'::text, 'editar_publicacion'::text, 'archivar_publicacion'::text, 'comentar'::text, 'archivar_comentario'::text, 'social_perfil'::text, 'social_seguir'::text, 'social_solicitudes'::text, 'social_guardar'::text, 'social_bloquear'::text, 'social_reportar'::text, 'social_moderar'::text]))),
  constraint nexo_fase5_permisos_pkey PRIMARY KEY (auth_id, capacidad)
);
alter table privado.nexo_fase5_permisos enable row level security;

create table if not exists privado.nexo_fase5_personal (
  auth_id uuid not null,
  perfil jsonb not null default '{}'::jsonb,
  tema jsonb not null default '{}'::jsonb,
  equipo jsonb,
  actualizado timestamp with time zone not null default now(),
  constraint nexo_fase5_personal_equipo_check CHECK (((equipo IS NULL) OR ((jsonb_typeof(equipo) = ANY (ARRAY['object'::text, 'null'::text])) AND (octet_length((equipo)::text) <= 4096)))),
  constraint nexo_fase5_personal_perfil_check CHECK (((jsonb_typeof(perfil) = 'object'::text) AND (octet_length((perfil)::text) <= 2048))),
  constraint nexo_fase5_personal_pkey PRIMARY KEY (auth_id),
  constraint nexo_fase5_personal_tema_check CHECK (((jsonb_typeof(tema) = 'object'::text) AND (octet_length((tema)::text) <= 8000)))
);
alter table privado.nexo_fase5_personal enable row level security;

create table if not exists privado.nexo_fase5_publicaciones (
  id uuid not null,
  autor uuid not null,
  texto text not null,
  enlace text,
  visibilidad text not null default 'privada'::text,
  creada timestamp with time zone not null default now(),
  version integer not null default 1,
  archivada timestamp with time zone,
  constraint nexo_fase5_publicaciones_check CHECK (((char_length(btrim(texto)) > 0) OR (enlace IS NOT NULL))),
  constraint nexo_fase5_publicaciones_enlace_check CHECK (((char_length(enlace) <= 500) AND (enlace ~ '^https://[^[:space:]@/]+(/[^[:space:]]*)?$'::text))),
  constraint nexo_fase5_publicaciones_pkey PRIMARY KEY (id),
  constraint nexo_fase5_publicaciones_texto_check CHECK ((char_length(texto) <= 1000)),
  constraint nexo_fase5_publicaciones_version_check CHECK ((version > 0)),
  constraint nexo_fase5_publicaciones_visibilidad_check CHECK ((visibilidad = ANY (ARRAY['privada'::text, 'comunidad'::text])))
);
alter table privado.nexo_fase5_publicaciones enable row level security;

create table if not exists privado.nexo_fase7_experiencia (
  auth_id uuid not null,
  valor jsonb not null,
  actualizado timestamp with time zone not null default now(),
  constraint nexo_fase7_experiencia_pkey PRIMARY KEY (auth_id),
  constraint nexo_fase7_experiencia_valor_check CHECK (((jsonb_typeof(valor) = 'object'::text) AND (octet_length((valor)::text) <= 800)))
);
alter table privado.nexo_fase7_experiencia enable row level security;

create table if not exists privado.nexo_fase8_bitacora (
  titular uuid not null,
  id uuid not null,
  tipo text not null,
  fecha date not null,
  concepto text not null,
  monto numeric(12,2) not null,
  cuota numeric(7,3),
  resultado text,
  archivado boolean not null default false,
  version integer not null default 1,
  creado timestamp with time zone not null default now(),
  constraint nexo_fase8_bitacora_check CHECK ((((tipo = 'apuesta'::text) AND (cuota IS NOT NULL) AND ((cuota >= 1.001) AND (cuota <= (1000)::numeric)) AND (resultado IS NOT NULL) AND (resultado = ANY (ARRAY['pendiente'::text, 'ganada'::text, 'perdida'::text, 'nula'::text]))) OR ((tipo <> 'apuesta'::text) AND (cuota IS NULL) AND (resultado IS NULL)))),
  constraint nexo_fase8_bitacora_concepto_check CHECK (((char_length(btrim(concepto)) >= 1) AND (char_length(btrim(concepto)) <= 160))),
  constraint nexo_fase8_bitacora_monto_check CHECK (((monto >= 0.01) AND (monto <= (99999999)::numeric))),
  constraint nexo_fase8_bitacora_pkey PRIMARY KEY (titular, id),
  constraint nexo_fase8_bitacora_tipo_check CHECK ((tipo = ANY (ARRAY['apuesta'::text, 'deposito'::text, 'retiro'::text])))
);
alter table privado.nexo_fase8_bitacora enable row level security;

create table if not exists privado.nexo_fase8_bitacora_permisos (
  titular uuid not null,
  capacidad text not null,
  activo boolean not null default false,
  constraint nexo_fase8_bitacora_permisos_capacidad_check CHECK ((capacidad = ANY (ARRAY['leer'::text, 'crear'::text, 'editar'::text, 'resultados'::text, 'archivar'::text, 'movimientos'::text]))),
  constraint nexo_fase8_bitacora_permisos_pkey PRIMARY KEY (titular, capacidad)
);
alter table privado.nexo_fase8_bitacora_permisos enable row level security;

create table if not exists privado.nexo_fase8_historias (
  id uuid not null,
  autor uuid not null,
  texto text not null,
  visibilidad text not null,
  creada timestamp with time zone not null default now(),
  archivada boolean not null default false,
  constraint nexo_fase8_historias_pkey PRIMARY KEY (id),
  constraint nexo_fase8_historias_texto_check CHECK (((char_length(btrim(texto)) >= 1) AND (char_length(btrim(texto)) <= 300))),
  constraint nexo_fase8_historias_visibilidad_check CHECK ((visibilidad = ANY (ARRAY['privada'::text, 'seguidores'::text])))
);
alter table privado.nexo_fase8_historias enable row level security;

create table if not exists privado.nexo_fase8_interaccion_permisos (
  titular uuid not null,
  capacidad text not null,
  activo boolean not null default false,
  constraint nexo_fase8_interaccion_permisos_capacidad_check CHECK ((capacidad = ANY (ARRAY['leer'::text, 'publicar'::text, 'archivar'::text, 'reaccionar'::text]))),
  constraint nexo_fase8_interaccion_permisos_pkey PRIMARY KEY (titular, capacidad)
);
alter table privado.nexo_fase8_interaccion_permisos enable row level security;

create table if not exists privado.nexo_fase8_push_cola (
  titular uuid not null,
  dispositivo uuid not null,
  llave text not null,
  tipo text not null,
  aviso uuid,
  creado timestamp with time zone not null default now(),
  siguiente timestamp with time zone not null default now(),
  intentos smallint not null default 0,
  despacho uuid,
  terminado boolean not null default false,
  programado_en timestamp with time zone,
  intento_en timestamp with time zone,
  resultado text,
  proveedor_http smallint,
  evento uuid,
  constraint nexo_fase8_push_cola_origen CHECK ((((tipo = 'prueba'::text) AND (aviso IS NULL) AND (evento IS NULL)) OR ((tipo = ANY (ARRAY['comentario'::text, 'respuesta'::text, 'seguidor'::text, 'solicitud'::text, 'seguimiento_aceptado'::text])) AND (aviso IS NOT NULL) AND (evento IS NULL)) OR ((tipo = ANY (ARRAY['resultado'::text, 'noticia'::text, 'cuenta'::text])) AND (aviso IS NULL) AND (evento IS NOT NULL)))),
  constraint nexo_fase8_push_cola_pkey PRIMARY KEY (titular, dispositivo, llave),
  constraint nexo_fase8_push_cola_proveedor_http_check CHECK (((proveedor_http >= 100) AND (proveedor_http <= 599))),
  constraint nexo_fase8_push_cola_resultado_check CHECK ((resultado = ANY (ARRAY['enviado'::text, 'expirado'::text, 'reintentar'::text, 'descartar'::text])))
);
alter table privado.nexo_fase8_push_cola enable row level security;

create table if not exists privado.nexo_fase8_push_cuentas (
  titular uuid not null,
  activo boolean not null default false,
  tipos text[] not null default '{}'::text[],
  zona text not null default 'America/Mexico_City'::text,
  silencio_desde smallint,
  silencio_hasta smallint,
  prueba_programada timestamp with time zone,
  tipos_eventos text[] not null default '{}'::text[],
  constraint nexo_fase8_push_cuentas_check CHECK ((((silencio_desde IS NULL) AND (silencio_hasta IS NULL)) OR (((silencio_desde >= 0) AND (silencio_desde <= 1439)) AND ((silencio_hasta >= 0) AND (silencio_hasta <= 1439)) AND (silencio_desde IS NOT NULL) AND (silencio_hasta IS NOT NULL) AND (silencio_desde <> silencio_hasta)))),
  constraint nexo_fase8_push_cuentas_pkey PRIMARY KEY (titular),
  constraint nexo_fase8_push_cuentas_tipos_check CHECK ((tipos <@ ARRAY['comentario'::text, 'respuesta'::text, 'seguidor'::text, 'solicitud'::text, 'seguimiento_aceptado'::text])),
  constraint nexo_fase8_push_cuentas_tipos_eventos_check CHECK ((tipos_eventos <@ ARRAY['resultado'::text, 'noticia'::text, 'cuenta'::text]))
);
alter table privado.nexo_fase8_push_cuentas enable row level security;

create table if not exists privado.nexo_fase8_push_dispositivos (
  titular uuid not null,
  id uuid not null,
  nombre text not null,
  endpoint text,
  p256dh text,
  auth text,
  activado timestamp with time zone not null default now(),
  constraint nexo_fase8_push_dispositivos_auth_check CHECK ((auth ~ '^[A-Za-z0-9_-]{22}$'::text)),
  constraint nexo_fase8_push_dispositivos_check CHECK ((((endpoint IS NULL) AND (p256dh IS NULL) AND (auth IS NULL)) OR ((endpoint IS NOT NULL) AND (p256dh IS NOT NULL) AND (auth IS NOT NULL)))),
  constraint nexo_fase8_push_dispositivos_endpoint_check CHECK (((char_length(endpoint) <= 800) AND (endpoint ~~ 'https://%'::text))),
  constraint nexo_fase8_push_dispositivos_endpoint_key UNIQUE (endpoint),
  constraint nexo_fase8_push_dispositivos_nombre_check CHECK (((char_length(btrim(nombre)) >= 1) AND (char_length(btrim(nombre)) <= 40))),
  constraint nexo_fase8_push_dispositivos_p256dh_check CHECK ((p256dh ~ '^[A-Za-z0-9_-]{87}$'::text)),
  constraint nexo_fase8_push_dispositivos_pkey PRIMARY KEY (titular, id)
);
alter table privado.nexo_fase8_push_dispositivos enable row level security;

create table if not exists privado.nexo_fase8_push_eventos (
  id uuid not null default gen_random_uuid(),
  titular uuid not null,
  tipo text not null,
  referencia text not null,
  detalle jsonb not null,
  creado timestamp with time zone not null default now(),
  constraint nexo_fase8_push_eventos_detalle_check CHECK (((jsonb_typeof(detalle) = 'object'::text) AND (octet_length((detalle)::text) < 4096))),
  constraint nexo_fase8_push_eventos_pkey PRIMARY KEY (id),
  constraint nexo_fase8_push_eventos_referencia_check CHECK (((char_length(referencia) >= 1) AND (char_length(referencia) <= 80))),
  constraint nexo_fase8_push_eventos_tipo_check CHECK ((tipo = ANY (ARRAY['resultado'::text, 'noticia'::text, 'cuenta'::text]))),
  constraint nexo_fase8_push_eventos_titular_tipo_referencia_key UNIQUE (titular, tipo, referencia)
);
alter table privado.nexo_fase8_push_eventos enable row level security;

create table if not exists privado.nexo_fase8_push_fuentes (
  tipo text not null,
  ruta text not null,
  equipo text not null,
  siguiente timestamp with time zone not null default now(),
  turno uuid,
  iniciada boolean not null default false,
  constraint nexo_fase8_push_fuentes_equipo_check CHECK ((equipo ~ '^[0-9]{1,16}$'::text)),
  constraint nexo_fase8_push_fuentes_pkey PRIMARY KEY (tipo, ruta, equipo),
  constraint nexo_fase8_push_fuentes_ruta_check CHECK ((ruta ~ '^[a-z0-9.-]{1,20}/[a-z0-9.-]{1,28}$'::text)),
  constraint nexo_fase8_push_fuentes_tipo_check CHECK ((tipo = ANY (ARRAY['resultado'::text, 'noticia'::text])))
);
alter table privado.nexo_fase8_push_fuentes enable row level security;

create table if not exists privado.nexo_fase8_push_vistos (
  tipo text not null,
  ruta text not null,
  equipo text not null,
  referencia text not null,
  visto timestamp with time zone not null default now(),
  constraint nexo_fase8_push_vistos_pkey PRIMARY KEY (tipo, ruta, equipo, referencia),
  constraint nexo_fase8_push_vistos_referencia_check CHECK ((referencia ~ '^[0-9]{1,20}$'::text))
);
alter table privado.nexo_fase8_push_vistos enable row level security;

create table if not exists privado.nexo_fase8_reacciones (
  publicacion uuid not null,
  autor uuid not null,
  activa boolean not null,
  constraint nexo_fase8_reacciones_pkey PRIMARY KEY (publicacion, autor)
);
alter table privado.nexo_fase8_reacciones enable row level security;

create table if not exists privado.nexo_progol_control (
  unico boolean not null default true,
  activo boolean not null default false,
  constraint nexo_progol_control_pkey PRIMARY KEY (unico),
  constraint nexo_progol_control_unico_check CHECK (unico)
);
alter table privado.nexo_progol_control enable row level security;

create table if not exists privado.nexo_v1_control (
  unico boolean not null default true,
  respaldo_sha text not null,
  activo boolean not null default false,
  constraint nexo_v1_control_pkey PRIMARY KEY (unico),
  constraint nexo_v1_control_respaldo_sha_check CHECK ((respaldo_sha ~ '^[a-f0-9]{64}$'::text)),
  constraint nexo_v1_control_unico_check CHECK (unico)
);
alter table privado.nexo_v1_control enable row level security;

create table if not exists privado.nexo_v1_cuentas (
  auth_id uuid not null,
  usuario text not null,
  vinculado timestamp with time zone not null default now(),
  terminos jsonb,
  constraint nexo_v1_cuentas_pkey PRIMARY KEY (auth_id),
  constraint nexo_v1_cuentas_usuario_key UNIQUE (usuario)
);
alter table privado.nexo_v1_cuentas enable row level security;

create table if not exists privado.nexo_v1_sesiones (
  token_hash text not null,
  auth_id uuid not null,
  expira timestamp with time zone not null,
  constraint nexo_v1_sesiones_pkey PRIMARY KEY (token_hash)
);
alter table privado.nexo_v1_sesiones enable row level security;

create table if not exists privado.secretos (
  nombre text not null,
  valor text not null,
  constraint secretos_pkey PRIMARY KEY (nombre)
);
alter table privado.secretos enable row level security;

create table if not exists privado.sesiones (
  token_hash text not null,
  chat_id text not null,
  expira timestamp with time zone not null default (now() + '30 days'::interval),
  constraint sesiones_pkey PRIMARY KEY (token_hash)
);
alter table privado.sesiones enable row level security;

create table if not exists privado.social_avisos (
  id uuid not null default gen_random_uuid(),
  destino uuid not null,
  origen uuid not null,
  tipo text not null,
  evento uuid not null,
  creado timestamp with time zone not null default now(),
  leido timestamp with time zone,
  constraint social_avisos_destino_tipo_evento_key UNIQUE (destino, tipo, evento),
  constraint social_avisos_pkey PRIMARY KEY (id),
  constraint social_avisos_tipo_check CHECK ((tipo = ANY (ARRAY['seguidor'::text, 'solicitud'::text, 'seguimiento_aceptado'::text, 'comentario'::text, 'respuesta'::text])))
);
alter table privado.social_avisos enable row level security;

create table if not exists privado.social_bloqueos (
  autor uuid not null,
  bloqueado uuid not null,
  activo boolean not null,
  constraint social_bloqueos_check CHECK ((autor <> bloqueado)),
  constraint social_bloqueos_pkey PRIMARY KEY (autor, bloqueado)
);
alter table privado.social_bloqueos enable row level security;

create table if not exists privado.social_guardados (
  usuario uuid not null,
  publicacion uuid not null,
  constraint social_guardados_pkey PRIMARY KEY (usuario, publicacion)
);
alter table privado.social_guardados enable row level security;

create table if not exists privado.social_moderacion (
  id uuid not null default gen_random_uuid(),
  reporte uuid not null,
  moderador uuid not null,
  decision text not null,
  creado timestamp with time zone not null default now(),
  constraint social_moderacion_decision_check CHECK ((decision = ANY (ARRAY['descartado'::text, 'ocultado'::text, 'restaurado'::text]))),
  constraint social_moderacion_pkey PRIMARY KEY (id)
);
alter table privado.social_moderacion enable row level security;

create table if not exists privado.social_ocultos (
  tipo text not null,
  objetivo uuid not null,
  constraint social_ocultos_pkey PRIMARY KEY (tipo, objetivo),
  constraint social_ocultos_tipo_check CHECK ((tipo = ANY (ARRAY['perfil'::text, 'publicacion'::text, 'comentario'::text])))
);
alter table privado.social_ocultos enable row level security;

create table if not exists privado.social_perfiles (
  auth_id uuid not null,
  id uuid not null default gen_random_uuid(),
  alias text not null,
  privado boolean not null default true,
  descubrible boolean not null default false,
  constraint social_perfiles_alias_check CHECK ((alias ~ '^[a-z0-9_]{3,24}$'::text)),
  constraint social_perfiles_alias_key UNIQUE (alias),
  constraint social_perfiles_id_key UNIQUE (id),
  constraint social_perfiles_pkey PRIMARY KEY (auth_id)
);
alter table privado.social_perfiles enable row level security;

create table if not exists privado.social_reportes (
  id uuid not null default gen_random_uuid(),
  autor uuid not null,
  tipo text not null,
  objetivo uuid not null,
  motivo text not null,
  detalle text not null default ''::text,
  estado text not null default 'pendiente'::text,
  creado timestamp with time zone not null default now(),
  constraint social_reportes_autor_tipo_objetivo_key UNIQUE (autor, tipo, objetivo),
  constraint social_reportes_detalle_check CHECK ((char_length(detalle) <= 500)),
  constraint social_reportes_estado_check CHECK ((estado = ANY (ARRAY['pendiente'::text, 'descartado'::text, 'ocultado'::text, 'restaurado'::text]))),
  constraint social_reportes_motivo_check CHECK ((motivo = ANY (ARRAY['acoso'::text, 'spam'::text, 'contenido'::text, 'otro'::text]))),
  constraint social_reportes_pkey PRIMARY KEY (id),
  constraint social_reportes_tipo_check CHECK ((tipo = ANY (ARRAY['perfil'::text, 'publicacion'::text, 'comentario'::text])))
);
alter table privado.social_reportes enable row level security;

create table if not exists privado.social_seguimientos (
  seguidor uuid not null,
  seguido uuid not null,
  estado text not null,
  evento uuid not null default gen_random_uuid(),
  actualizado timestamp with time zone not null default now(),
  constraint social_seguimientos_check CHECK ((seguidor <> seguido)),
  constraint social_seguimientos_estado_check CHECK ((estado = ANY (ARRAY['pendiente'::text, 'aceptado'::text, 'retirado'::text]))),
  constraint social_seguimientos_evento_key UNIQUE (evento),
  constraint social_seguimientos_pkey PRIMARY KEY (seguidor, seguido)
);
alter table privado.social_seguimientos enable row level security;

create table if not exists public.apuestas (
  id bigint generated always as identity,
  creada timestamp with time zone not null default now(),
  partido text not null default ''::text,
  seleccion text not null,
  casa text not null default ''::text,
  cuota numeric not null,
  prob numeric,
  monto numeric not null,
  resultado text not null default 'pendiente'::text,
  cerrada timestamp with time zone,
  usuario text not null,
  cartera text not null default 'bot'::text,
  marcador text,
  logo text,
  evento text,
  descartados text[] not null default '{}'::text[],
  liga text,
  liga_logo text,
  prob_cierre numeric,
  clv numeric,
  clv_revisado boolean not null default false,
  anticipado boolean,
  cobro numeric,
  cuota_original numeric,
  monto_original numeric,
  constraint apuestas_cartera_check CHECK ((cartera = ANY (ARRAY['bot'::text, 'libre'::text]))),
  constraint apuestas_cuota_check CHECK ((cuota > (1)::numeric)),
  constraint apuestas_monto_check CHECK ((monto > (0)::numeric)),
  constraint apuestas_pkey PRIMARY KEY (id),
  constraint apuestas_prob_check CHECK (((prob IS NULL) OR ((prob > (0)::numeric) AND (prob < (1)::numeric)))),
  constraint apuestas_resultado_check CHECK ((resultado = ANY (ARRAY['pendiente'::text, 'gana'::text, 'pierde'::text, 'nula'::text])))
);
alter table public.apuestas enable row level security;

create table if not exists public.archivo (
  evento text not null,
  ruta text not null,
  liga text,
  deporte text,
  fecha timestamp with time zone not null,
  local text,
  visita text,
  local_completo text,
  visita_completo text,
  logo_local text,
  logo_visita text,
  goles_local numeric,
  goles_visita numeric,
  res text,
  busca text,
  guardado timestamp with time zone default now(),
  constraint archivo_pkey PRIMARY KEY (evento)
);
alter table public.archivo enable row level security;

create table if not exists public.avisos_bandeja (
  id bigint generated always as identity,
  usuario text not null,
  tipo text not null,
  titulo text not null,
  cuerpo text,
  url text,
  img jsonb,
  creado timestamp with time zone not null default now(),
  leido timestamp with time zone,
  constraint avisos_bandeja_pkey PRIMARY KEY (id)
);
alter table public.avisos_bandeja enable row level security;

create table if not exists public.avisos_marcas (
  clave text not null,
  valor jsonb,
  actualizado timestamp with time zone not null default now(),
  constraint avisos_marcas_pkey PRIMARY KEY (clave)
);
alter table public.avisos_marcas enable row level security;

create table if not exists public.config (
  clave text not null,
  valor text not null,
  constraint config_pkey PRIMARY KEY (clave)
);
alter table public.config enable row level security;

create table if not exists public.cotizaciones (
  id bigint generated always as identity,
  usuario text not null,
  evento text not null,
  mercado text not null,
  seleccion text not null,
  partido text,
  deporte text,
  inicio timestamp with time zone,
  casa text not null,
  cuota numeric not null,
  prob numeric,
  minima numeric,
  creada timestamp with time zone not null default now(),
  constraint cotizaciones_pkey PRIMARY KEY (id),
  constraint cotizaciones_usuario_evento_mercado_seleccion_casa_key UNIQUE (usuario, evento, mercado, seleccion, casa)
);
alter table public.cotizaciones enable row level security;

create table if not exists public.estado_sistema (
  clave text not null,
  valor jsonb,
  actualizado timestamp with time zone not null default now(),
  constraint estado_sistema_pkey PRIMARY KEY (clave)
);
alter table public.estado_sistema enable row level security;

create table if not exists public.logros (
  usuario text not null,
  logro text not null,
  creada timestamp with time zone not null default now(),
  constraint logros_pkey PRIMARY KEY (usuario, logro)
);
alter table public.logros enable row level security;

create table if not exists public.mascota (
  usuario text not null,
  nombre text not null default 'Momio'::text,
  items jsonb not null default '[]'::jsonb,
  puestos jsonb not null default '[]'::jsonb,
  comida timestamp with time zone not null default now(),
  creada timestamp with time zone not null default now(),
  especie text not null default 'perro'::text,
  especie_elegida boolean not null default false,
  constraint mascota_pkey PRIMARY KEY (usuario)
);
alter table public.mascota enable row level security;

create table if not exists public.melate_registro (
  id bigint not null default nextval('public.melate_registro_id_seq'::regclass),
  juego text not null,
  concurso integer not null,
  teoria text not null,
  combo integer[] not null,
  creado timestamp with time zone not null default now(),
  fecha_sorteo date,
  salio integer[],
  adicional integer,
  aciertos integer,
  con_adicional boolean,
  a_tiempo boolean,
  calificado timestamp with time zone,
  constraint melate_registro_juego_concurso_teoria_key UNIQUE (juego, concurso, teoria),
  constraint melate_registro_pkey PRIMARY KEY (id)
);
alter table public.melate_registro enable row level security;

create table if not exists public.monedas (
  id bigint generated always as identity,
  usuario text not null,
  concepto text not null,
  monto numeric not null,
  puntos integer,
  creada timestamp with time zone not null default now(),
  constraint monedas_pkey PRIMARY KEY (id)
);
alter table public.monedas enable row level security;

create table if not exists public.movimientos (
  id bigint generated always as identity,
  usuario text not null,
  tipo text not null,
  monto numeric not null,
  nota text,
  anulado boolean not null default false,
  creada timestamp with time zone not null default now(),
  cartera text not null default 'bot'::text,
  constraint movimientos_cartera_check CHECK ((cartera = ANY (ARRAY['bot'::text, 'libre'::text]))),
  constraint movimientos_monto_check CHECK ((monto > (0)::numeric)),
  constraint movimientos_pkey PRIMARY KEY (id),
  constraint movimientos_tipo_check CHECK ((tipo = ANY (ARRAY['retiro'::text, 'deposito'::text])))
);
alter table public.movimientos enable row level security;

create table if not exists public.opiniones (
  id bigint not null default nextval('public.opiniones_id_seq'::regclass),
  usuario text not null,
  tipo text not null default 'idea'::text,
  estrellas integer,
  texto text not null,
  seccion text,
  estado text not null default 'nueva'::text,
  respuesta text,
  votos text[] not null default '{}'::text[],
  creado timestamp with time zone not null default now(),
  actualizado timestamp with time zone not null default now(),
  constraint opiniones_estado_check CHECK ((estado = ANY (ARRAY['nueva'::text, 'vista'::text, 'en_proceso'::text, 'hecha'::text, 'no'::text]))),
  constraint opiniones_estrellas_check CHECK (((estrellas >= 1) AND (estrellas <= 5))),
  constraint opiniones_pkey PRIMARY KEY (id),
  constraint opiniones_tipo_check CHECK ((tipo = ANY (ARRAY['idea'::text, 'error'::text, 'opinion'::text])))
);
alter table public.opiniones enable row level security;

create table if not exists public.practica (
  id bigint generated always as identity,
  usuario text not null,
  tipo text not null,
  monto numeric not null,
  cuota numeric not null,
  estado text not null default 'pendiente'::text,
  ganancia numeric,
  oculta boolean not null default false,
  creada timestamp with time zone not null default now(),
  cerrada timestamp with time zone,
  torneo date,
  constraint practica_estado_check CHECK ((estado = ANY (ARRAY['pendiente'::text, 'gana'::text, 'pierde'::text, 'nula'::text]))),
  constraint practica_monto_check CHECK ((monto > (0)::numeric)),
  constraint practica_pkey PRIMARY KEY (id),
  constraint practica_tipo_check CHECK ((tipo = ANY (ARRAY['simple'::text, 'parlay'::text])))
);
alter table public.practica enable row level security;

create table if not exists public.practica_piernas (
  id bigint generated always as identity,
  practica_id bigint not null,
  senal_id bigint,
  evento text,
  partido text not null,
  deporte text not null default ''::text,
  inicio timestamp with time zone,
  mercado text not null,
  seleccion text not null,
  cuota numeric not null,
  resultado text not null default 'pendiente'::text,
  marcador text,
  constraint practica_piernas_pkey PRIMARY KEY (id),
  constraint practica_piernas_resultado_check CHECK ((resultado = ANY (ARRAY['pendiente'::text, 'gana'::text, 'pierde'::text, 'nula'::text])))
);
alter table public.practica_piernas enable row level security;

create table if not exists public.progol (
  concurso integer not null,
  datos jsonb not null,
  resultados jsonb,
  creado timestamp with time zone not null default now(),
  actualizado timestamp with time zone not null default now(),
  juego text not null default 'progol'::text,
  constraint progol_pkey PRIMARY KEY (juego, concurso)
);
alter table public.progol enable row level security;

create table if not exists public.pronosticos (
  evento text not null,
  ruta text not null,
  liga text,
  deporte text not null,
  inicio timestamp with time zone not null,
  local text,
  visita text,
  logo_local text,
  logo_visita text,
  modelo text,
  p_local numeric,
  p_empate numeric,
  p_visita numeric,
  datos jsonb not null default '{}'::jsonb,
  mercado jsonb,
  res text,
  marcador text,
  creada timestamp with time zone not null default now(),
  actualizada timestamp with time zone not null default now(),
  constraint pronosticos_pkey PRIMARY KEY (evento)
);
alter table public.pronosticos enable row level security;

create table if not exists public.publicaciones (
  id bigint generated always as identity,
  usuario text not null,
  texto text not null default ''::text,
  link text,
  imagen text,
  creada timestamp with time zone not null default now(),
  expira timestamp with time zone not null default (now() + '48:00:00'::interval),
  activa boolean not null default true,
  apuesta_id bigint,
  mostrar_monto boolean not null default false,
  historia boolean not null default false,
  muro boolean not null default false,
  constraint publicaciones_pkey PRIMARY KEY (id)
);
alter table public.publicaciones enable row level security;

create table if not exists public.push_subs (
  endpoint text not null,
  usuario text not null,
  p256dh text not null,
  auth text not null,
  nombre text,
  activo boolean not null default true,
  fallos integer not null default 0,
  creado timestamp with time zone not null default now(),
  ultimo timestamp with time zone,
  constraint push_subs_pkey PRIMARY KEY (endpoint)
);
alter table public.push_subs enable row level security;

create table if not exists public.quiniela_picks (
  usuario text not null,
  evento text not null,
  liga text not null default 'soccer/mex.1'::text,
  partido text not null default ''::text,
  inicio timestamp with time zone not null,
  pick text not null,
  creada timestamp with time zone not null default now(),
  constraint quiniela_picks_pick_check CHECK ((pick = ANY (ARRAY['L'::text, 'E'::text, 'V'::text]))),
  constraint quiniela_picks_pkey PRIMARY KEY (usuario, evento)
);
alter table public.quiniela_picks enable row level security;

create table if not exists public.quiniela_res (
  evento text not null,
  res text not null,
  marcador text,
  guardado timestamp with time zone default now(),
  constraint quiniela_res_pkey PRIMARY KEY (evento),
  constraint quiniela_res_res_check CHECK ((res = ANY (ARRAY['L'::text, 'E'::text, 'V'::text])))
);
alter table public.quiniela_res enable row level security;

create table if not exists public.reacciones (
  publicacion_id bigint not null,
  usuario text not null,
  emoji text not null,
  activa boolean not null default true,
  constraint reacciones_emoji_check CHECK ((emoji = ANY (ARRAY['🔥'::text, '👍'::text, '😂'::text]))),
  constraint reacciones_pkey PRIMARY KEY (publicacion_id, usuario, emoji)
);
alter table public.reacciones enable row level security;

create table if not exists public.retos (
  id bigint generated always as identity,
  retador text not null,
  rival text not null,
  evento text not null,
  liga text not null,
  partido text not null,
  inicio timestamp with time zone not null,
  local text not null,
  visita text not null,
  logo_local text,
  logo_visita text,
  lado text not null,
  premio text not null default ''::text,
  estado text not null default 'pendiente'::text,
  ganador text,
  marcador text,
  creada timestamp with time zone not null default now(),
  constraint retos_estado_check CHECK ((estado = ANY (ARRAY['pendiente'::text, 'aceptado'::text, 'rechazado'::text, 'terminado'::text, 'cancelado'::text]))),
  constraint retos_lado_check CHECK ((lado = ANY (ARRAY['local'::text, 'visita'::text]))),
  constraint retos_pkey PRIMARY KEY (id)
);
alter table public.retos enable row level security;

create table if not exists public.senales (
  id bigint generated always as identity,
  lote text not null,
  evento text not null,
  partido text not null,
  deporte text not null default ''::text,
  inicio timestamp with time zone,
  mercado text not null,
  seleccion text not null,
  prob numeric,
  minima numeric,
  creada timestamp with time zone not null default now(),
  pin numeric,
  minima_pa numeric,
  poly numeric,
  constraint senales_pkey PRIMARY KEY (id)
);
alter table public.senales enable row level security;

create table if not exists public.uso (
  dia date not null,
  usuario text not null,
  seccion text not null,
  n integer not null default 1,
  constraint uso_pkey PRIMARY KEY (dia, usuario, seccion)
);
alter table public.uso enable row level security;

create table if not exists public.usuarios (
  chat_id text not null,
  nombre text not null default ''::text,
  banca_inicial numeric not null default 200,
  activo boolean not null default true,
  creado timestamp with time zone not null default now(),
  usuario_web text,
  pass_hash text,
  fallos integer not null default 0,
  bloqueo timestamp with time zone,
  limite_semanal numeric,
  equipo_fav jsonb,
  practica_banca numeric not null default 1000,
  tema jsonb,
  terminos jsonb,
  avisos jsonb,
  ultima_vez timestamp with time zone,
  perfil jsonb not null default '{}'::jsonb,
  constraint usuarios_banca_inicial_check CHECK ((banca_inicial > (0)::numeric)),
  constraint usuarios_limite_semanal_check CHECK (((limite_semanal IS NULL) OR (limite_semanal > (0)::numeric))),
  constraint usuarios_pkey PRIMARY KEY (chat_id),
  constraint usuarios_usuario_web_key UNIQUE (usuario_web)
);
alter table public.usuarios enable row level security;

create table if not exists public.votos (
  usuario text not null,
  evento text not null,
  mercado text not null,
  seleccion text not null,
  voto text,
  partido text,
  inicio timestamp with time zone,
  creada timestamp with time zone not null default now(),
  constraint votos_pkey PRIMARY KEY (usuario, evento, mercado, seleccion)
);
alter table public.votos enable row level security;

CREATE INDEX IF NOT EXISTS apuestas_usuario_resultado_idx ON public.apuestas USING btree (usuario, resultado);
CREATE INDEX IF NOT EXISTS archivo_fecha ON public.archivo USING btree (fecha DESC);
CREATE INDEX IF NOT EXISTS archivo_ruta ON public.archivo USING btree (ruta, fecha DESC);
CREATE INDEX IF NOT EXISTS avisos_bandeja_u ON public.avisos_bandeja USING btree (usuario, creado DESC);
CREATE INDEX IF NOT EXISTS nexo_beta_invitaciones_autor_fecha ON privado.nexo_beta_invitaciones USING btree (autor, creada);
CREATE INDEX IF NOT EXISTS nexo_beta_sesiones_titular ON privado.nexo_beta_sesiones USING btree (auth_id);
CREATE INDEX IF NOT EXISTS nexo_fase5_comentarios_autor ON privado.nexo_fase5_comentarios USING btree (autor, creada DESC);
CREATE INDEX IF NOT EXISTS nexo_fase5_comentarios_hilo ON privado.nexo_fase5_comentarios USING btree (publicacion, padre, creada, id) WHERE (archivada IS NULL);
CREATE INDEX IF NOT EXISTS nexo_fase5_publicaciones_autor ON privado.nexo_fase5_publicaciones USING btree (autor, creada DESC);
CREATE INDEX IF NOT EXISTS nexo_fase5_publicaciones_feed ON privado.nexo_fase5_publicaciones USING btree (creada DESC, id DESC) WHERE (archivada IS NULL);
CREATE INDEX IF NOT EXISTS nexo_fase8_bitacora_pagina ON privado.nexo_fase8_bitacora USING btree (titular, archivado, creado DESC, id DESC);
CREATE INDEX IF NOT EXISTS nexo_fase8_eventos_recientes ON privado.nexo_fase8_push_eventos USING btree (creado);
CREATE INDEX IF NOT EXISTS nexo_fase8_historias_autor ON privado.nexo_fase8_historias USING btree (autor, creada DESC);
CREATE INDEX IF NOT EXISTS nexo_fase8_historias_vigentes ON privado.nexo_fase8_historias USING btree (creada DESC, id) WHERE (NOT archivada);
CREATE INDEX IF NOT EXISTS nexo_fase8_push_pendientes ON privado.nexo_fase8_push_cola USING btree (siguiente) WHERE (NOT terminado);
CREATE INDEX IF NOT EXISTS nexo_v1_sesiones_auth ON privado.nexo_v1_sesiones USING btree (auth_id);
CREATE INDEX IF NOT EXISTS practica_torneo ON public.practica USING btree (torneo) WHERE (torneo IS NOT NULL);
CREATE INDEX IF NOT EXISTS publicaciones_activas ON public.publicaciones USING btree (activa, creada);
CREATE INDEX IF NOT EXISTS push_subs_usuario ON public.push_subs USING btree (usuario) WHERE activo;
CREATE INDEX IF NOT EXISTS senales_lote_evento ON public.senales USING btree (lote, evento);
CREATE INDEX IF NOT EXISTS social_avisos_bandeja ON privado.social_avisos USING btree (destino, creado DESC, id DESC);
CREATE INDEX IF NOT EXISTS social_perfiles_busqueda ON privado.social_perfiles USING btree (alias text_pattern_ops) WHERE descubrible;
CREATE INDEX IF NOT EXISTS social_reportes_cola ON privado.social_reportes USING btree (estado, creado, id);
CREATE INDEX IF NOT EXISTS social_reportes_frecuencia ON privado.social_reportes USING btree (autor, creado DESC);
CREATE INDEX IF NOT EXISTS social_seguimientos_frecuencia ON privado.social_seguimientos USING btree (seguidor, actualizado DESC);
CREATE INDEX IF NOT EXISTS social_seguimientos_recibidos ON privado.social_seguimientos USING btree (seguido, estado, seguidor);
CREATE UNIQUE INDEX nexo_beta_invitaciones_preparada ON privado.nexo_beta_invitaciones USING btree (preparada) WHERE ((preparada IS NOT NULL) AND (revocada IS NULL) AND (utilizada IS NULL));

-- ======================= funciones (toda la lógica vive aquí)

CREATE OR REPLACE FUNCTION privado.disparar(p_workflow text, p_inputs jsonb DEFAULT '{}'::jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_token text; v_id bigint;
begin
  select valor into v_token from privado.secretos where nombre = 'github';
  if v_token is null then return null; end if;
  select net.http_post(
    url := 'https://api.github.com/repos/Mcpadrino/bot-apuestas/actions/workflows/' || p_workflow || '/dispatches',
    body := jsonb_build_object('ref', 'main', 'inputs', p_inputs),
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_token, 'Accept', 'application/vnd.github+json',
                                  'User-Agent', 'despertador-bot-apuestas', 'X-GitHub-Api-Version', '2022-11-28', 'Content-Type', 'application/json')
  ) into v_id;
  return v_id;
end $function$
;

CREATE OR REPLACE FUNCTION privado.esquema_sql()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare out text := ''; rec record;
begin
  out := E'-- Esquema de la base de datos de Bitácora de apuestas (Supabase / Postgres)\n-- Generado automáticamente. Córrelo completo en el SQL Editor de tu proyecto nuevo de Supabase.\n\n'
      || E'create extension if not exists pgcrypto;\ncreate extension if not exists pg_cron;\ncreate extension if not exists pg_net;\n\n'
      || E'create schema if not exists privado;\nrevoke all on schema privado from anon, authenticated;\n\n';
  for rec in select sequence_schema s, sequence_name n from information_schema.sequences where sequence_schema in ('public','privado') loop
    out := out || format(E'create sequence if not exists %I.%I;\n', rec.s, rec.n);
  end loop;
  out := out || E'\n';
  -- tablas
  for rec in
    with t as (select c.oid, n.nspname s, c.relname r from pg_class c join pg_namespace n on n.oid=c.relnamespace
                where c.relkind='r' and n.nspname in ('public','privado')),
    cols as (select t.oid, t.s, t.r, string_agg(format('  %I %s%s%s%s', a.attname, pg_catalog.format_type(a.atttypid, a.atttypmod),
               case a.attidentity when 'a' then ' generated always as identity' when 'd' then ' generated by default as identity' else '' end,
               case when a.attnotnull and a.attidentity = '' then ' not null' else '' end,
               coalesce(' default ' || pg_catalog.pg_get_expr(d.adbin, d.adrelid), '')), E',\n' order by a.attnum) cs
             from t join pg_catalog.pg_attribute a on a.attrelid=t.oid and a.attnum>0 and not a.attisdropped
             left join pg_catalog.pg_attrdef d on d.adrelid=t.oid and d.adnum=a.attnum group by t.oid, t.s, t.r),
    cons as (select conrelid, string_agg(format(E',\n  constraint %I %s', conname, pg_catalog.pg_get_constraintdef(oid)), '' order by conname) cc
               from pg_catalog.pg_constraint where contype in ('p','u','c') group by conrelid)
    select format(E'create table if not exists %I.%I (\n%s%s\n);\nalter table %I.%I enable row level security;\n\n', s, r, cs, coalesce(cc, ''), s, r) ddl
      from cols left join cons on cons.conrelid = cols.oid order by s, r
  loop out := out || rec.ddl; end loop;
  -- índices que no son llave
  for rec in select i.indexdef || ';' d from pg_catalog.pg_indexes i
            where i.schemaname in ('public','privado')
              and not exists (select 1 from pg_catalog.pg_constraint c where c.conname = i.indexname)
            order by 1 loop
    out := out || replace(rec.d, 'CREATE INDEX', 'CREATE INDEX IF NOT EXISTS') || E'\n';
  end loop;
  out := out || E'\n-- ======================= funciones (toda la lógica vive aquí)\n\n';
  for rec in select pg_catalog.pg_get_functiondef(p.oid) d from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
            where n.nspname in ('public','privado') and p.prokind = 'f' order by n.nspname, p.proname loop
    out := out || rec.d || E';\n\n';
  end loop;
  out := out || E'-- ======================= permisos: el navegador NO entra directo a las tablas, todo pasa por las funciones\n'
      || E'revoke all on all tables in schema public from anon, authenticated;\n'
      || E'revoke all on all tables in schema privado from anon, authenticated;\n\n'
      || E'-- ======================= secretos (CAMBIA los valores)\n'
      || E'-- "bot": una clave larga inventada por ti; va también en Vercel como BOT_CLAVE.\n'
      || E'-- "github": un token de GitHub (fine-grained, permiso Actions: write en tu repo) para disparar los procesos a su hora.\n'
      || E'insert into privado.secretos (nombre, valor) values (''bot'', ''CAMBIA-ESTO-POR-UNA-CLAVE-LARGA''), (''github'', ''CAMBIA-ESTO-POR-TU-TOKEN-DE-GITHUB'')\n  on conflict (nombre) do nothing;\n\n'
      || E'-- ======================= horarios (UTC). Antes edita privado.disparar con TU usuario/repositorio de GitHub.\n';
  for rec in select jobname, schedule, command from cron.job order by jobname loop
    out := out || format(E'select cron.schedule(%L, %L, %L);\n', rec.jobname, rec.schedule, rec.command);
  end loop;
  return out;
end $function$
;

CREATE OR REPLACE FUNCTION privado.nexo_fase5_avisos(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_auth uuid;
  v_usuario text;
  v_id bigint;
  v_numero bigint;
  v_lista jsonb;
begin
  perform public.nexo_fase5_personal('leer', p_datos, p_respaldo);
  select s.auth_id, c.usuario into strict v_auth, v_usuario
    from privado.nexo_v1_sesiones s join privado.nexo_v1_cuentas c on c.auth_id = s.auth_id
   where s.token_hash = encode(extensions.digest(p_datos->>'token', 'sha256'), 'hex');

  if p_accion in ('bandeja', 'bandeja_n') then
    select (
      select count(*) from public.avisos_bandeja a
       where a.usuario = v_usuario and a.leido is null and a.creado > now() - interval '30 days'
         and not exists (select 1 from privado.nexo_fase5_avisos_leidos l
                         where l.auth_id = v_auth and l.aviso_id = a.id)
    ), case when p_accion = 'bandeja' then (
      select coalesce(jsonb_agg(to_jsonb(b) - 'id_num' order by b.creado desc, b.id_num desc), '[]'::jsonb)
        from (
          select a.id::text as id, a.id as id_num, a.tipo, a.titulo, a.cuerpo, a.url, a.img, a.creado,
                 coalesce(a.leido, l.leido) as leido
            from public.avisos_bandeja a
            left join privado.nexo_fase5_avisos_leidos l on l.auth_id = v_auth and l.aviso_id = a.id
           where a.usuario = v_usuario order by a.creado desc, a.id desc limit 80
        ) b
    ) end into v_numero, v_lista;
    if p_accion = 'bandeja_n' then return jsonb_build_object('n', v_numero); end if;
    return jsonb_build_object('no_leidas', v_numero, 'lista', v_lista, 'permisos',
      coalesce((select jsonb_agg(capacidad order by capacidad) from privado.nexo_fase5_permisos
                where auth_id = v_auth and activo and capacidad in ('bandeja_leer', 'bandeja_leer_todo')), '[]'::jsonb));
  end if;

  if p_accion not in ('bandeja_leer', 'bandeja_leer_todo') then
    raise exception 'Operación de avisos inválida.' using errcode = '22023';
  end if;
  perform 1 from privado.nexo_fase5_permisos
    where auth_id = v_auth and capacidad = p_accion and activo for share;
  if not found then raise exception 'Escritura deshabilitada para esta cuenta.' using errcode = '42501'; end if;

  if p_accion = 'bandeja_leer' then
    if coalesce(p_datos->>'id', '') !~ '^[1-9][0-9]{0,18}$'
       or (length(p_datos->>'id') = 19 and p_datos->>'id' > '9223372036854775807') then
      raise exception 'Aviso inválido.' using errcode = '22023';
    end if;
    v_id := (p_datos->>'id')::bigint;
  end if;
  insert into privado.nexo_fase5_avisos_leidos(auth_id, aviso_id)
    select v_auth, a.id from public.avisos_bandeja a
     where a.usuario = v_usuario and a.leido is null and (v_id is null or a.id = v_id)
       and not exists (select 1 from privado.nexo_fase5_avisos_leidos l
                       where l.auth_id = v_auth and l.aviso_id = a.id)
     order by a.id
  on conflict (auth_id, aviso_id) do nothing;
  return jsonb_build_object('ok', true);
end;
$function$
;

CREATE OR REPLACE FUNCTION privado.nexo_fase5_comentarios(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid;
  v_estado jsonb;
  v_post uuid;
  v_padre uuid;
  v_id uuid;
  v_fecha timestamptz;
  v_texto text := btrim(p_datos->>'texto');
  v_uuid_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  v_estado := public.nexo_fase5_personal('leer',p_datos,p_respaldo);
  select auth_id into strict v_actor from privado.nexo_v1_sesiones
   where token_hash = encode(extensions.digest(p_datos->>'token','sha256'),'hex');
  if coalesce(p_datos->>'publicacion','') !~ v_uuid_pattern
     or (p_datos->>'padre' is not null and p_datos->>'padre' !~ v_uuid_pattern) then
    raise exception 'Hilo inválido.' using errcode = '22023';
  end if;
  v_post := (p_datos->>'publicacion')::uuid;
  v_padre := (p_datos->>'padre')::uuid;

  perform 1 from privado.nexo_fase5_publicaciones p
    join privado.nexo_v1_cuentas c on c.auth_id=p.autor
    join auth.users au on au.id=c.auth_id and au.email_confirmed_at is not null and au.deleted_at is null
    join public.usuarios u on u.chat_id=c.usuario and u.activo
   where p.id=v_post and p.archivada is null and (p.autor=v_actor or p.visibilidad='comunidad')
   for share of p;
  if not found then raise exception 'Hilo no disponible.' using errcode = '42501'; end if;
  if v_padre is not null then
    perform 1 from privado.nexo_fase5_comentarios p
      join privado.nexo_v1_cuentas c on c.auth_id=p.autor
      join auth.users au on au.id=c.auth_id and au.email_confirmed_at is not null and au.deleted_at is null
      join public.usuarios u on u.chat_id=c.usuario and u.activo
     where p.publicacion=v_post and p.id=v_padre and p.padre is null and p.archivada is null for share of p;
    if not found then raise exception 'Hilo no disponible.' using errcode = '42501'; end if;
  end if;

  if p_accion = 'comentarios_nexo' then
    if p_datos ? 'cursor' then
      if coalesce(p_datos#>>'{cursor,id}','') !~ v_uuid_pattern
         or coalesce(p_datos#>>'{cursor,creada}','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?Z$' then
        raise exception 'Cursor inválido.' using errcode = '22023';
      end if;
      v_id := (p_datos#>>'{cursor,id}')::uuid;
      v_fecha := (p_datos#>>'{cursor,creada}')::timestamptz;
    end if;
    return (
      with pagina as (
        select m.id,m.texto,m.creada,m.autor=v_actor as mio,
               coalesce(nullif(s.perfil->>'nombre',''),u.nombre) as autor
          from privado.nexo_fase5_comentarios m
          join privado.nexo_v1_cuentas c on c.auth_id=m.autor
          join auth.users au on au.id=c.auth_id and au.email_confirmed_at is not null and au.deleted_at is null
          join public.usuarios u on u.chat_id=c.usuario and u.activo
          left join privado.nexo_fase5_personal s on s.auth_id=m.autor
         where m.publicacion=v_post and m.padre is not distinct from v_padre and m.archivada is null
           and (v_id is null or (m.creada,m.id) > (v_fecha,v_id))
         order by m.creada,m.id limit 21
      ), visibles as (select * from pagina order by creada,id limit 20)
      select jsonb_build_object(
        'lista',coalesce((select jsonb_agg(to_jsonb(v) order by v.creada,v.id) from visibles v),'[]'::jsonb),
        'siguiente',case when (select count(*) from pagina)>20 then
          (select jsonb_build_object('id',id,'creada',to_char(creada at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'))
            from visibles order by creada desc,id desc limit 1) end,
        'comentar',(v_estado->'capacidades') ? 'comentar',
        'archivar',(v_estado->'capacidades') ? 'archivar_comentario'
      )
    );
  end if;

  if p_accion not in ('comentar','archivar_comentario') or coalesce(p_datos->>'id','') !~ v_uuid_pattern then
    raise exception 'Comentario inválido.' using errcode = '22023';
  end if;
  v_id := (p_datos->>'id')::uuid;
  perform 1 from privado.nexo_fase5_permisos
   where auth_id=v_actor and capacidad=p_accion and activo for no key update;
  if not found then raise exception 'Escritura deshabilitada para esta cuenta.' using errcode = '42501'; end if;

  if p_accion='archivar_comentario' then
    update privado.nexo_fase5_comentarios set archivada=now()
     where id=v_id and publicacion=v_post and autor=v_actor and archivada is null;
    if not found then return '{"conflicto":true}'::jsonb; end if;
  else
    if jsonb_typeof(p_datos->'texto') is distinct from 'string' or char_length(v_texto) not between 1 and 500 then
      raise exception 'Comentario inválido.' using errcode = '22023';
    end if;
    if not exists (select from privado.nexo_fase5_comentarios where id=v_id and autor=v_actor)
       and (select count(*) from (select id from privado.nexo_fase5_comentarios
                       where autor=v_actor and creada > now()-interval '1 minute' limit 8) r)>=8 then
      return '{"limite":true}'::jsonb;
    end if;
    insert into privado.nexo_fase5_comentarios(id,publicacion,padre,autor,texto)
      values (v_id,v_post,v_padre,v_actor,v_texto) on conflict(id) do nothing;
    if not exists (select from privado.nexo_fase5_comentarios where id=v_id and publicacion=v_post and autor=v_actor
                   and padre is not distinct from v_padre and texto=v_texto and archivada is null) then
      return '{"conflicto":true}'::jsonb;
    end if;
  end if;
  return jsonb_build_object('id',v_id);
end;
$function$
;

CREATE OR REPLACE FUNCTION privado.nexo_fase5_publicaciones(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid;
  v_estado jsonb;
  v_id uuid;
  v_version integer;
  v_fecha timestamptz;
  v_texto text := btrim(p_datos->>'texto');
  v_enlace text := p_datos->>'enlace';
  v_visibilidad text := p_datos->>'visibilidad';
  v_uuid_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  v_estado := public.nexo_fase5_personal('leer', p_datos, p_respaldo);
  select auth_id into strict v_actor from privado.nexo_v1_sesiones
   where token_hash = encode(extensions.digest(p_datos->>'token', 'sha256'), 'hex');

  if p_accion = 'publicaciones_nexo' then
    if p_datos ? 'cursor' then
      if coalesce(p_datos#>>'{cursor,id}', '') !~ v_uuid_pattern
         or coalesce(p_datos#>>'{cursor,creada}', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+]00:00)$' then
        raise exception 'Cursor inválido.' using errcode = '22023';
      end if;
      v_id := (p_datos#>>'{cursor,id}')::uuid;
      v_fecha := (p_datos#>>'{cursor,creada}')::timestamptz;
    end if;
    return (
      with pagina as (
        select p.id, p.texto, p.enlace, p.visibilidad, p.creada, p.version, p.autor = v_actor as mio,
               coalesce(nullif(s.perfil->>'nombre',''), u.nombre) as autor
          from privado.nexo_fase5_publicaciones p
          join privado.nexo_v1_cuentas c on c.auth_id = p.autor
          join auth.users au on au.id = c.auth_id and au.email_confirmed_at is not null and au.deleted_at is null
          join public.usuarios u on u.chat_id = c.usuario and u.activo
          left join privado.nexo_fase5_personal s on s.auth_id = p.autor
         where p.archivada is null and (p.autor = v_actor or p.visibilidad = 'comunidad')
           and (v_id is null or (p.creada,p.id) < (v_fecha,v_id))
         order by p.creada desc,p.id desc limit 21
      ), visibles as (
        select * from pagina order by creada desc,id desc limit 20
      )
      select jsonb_build_object(
        'lista', coalesce((select jsonb_agg(to_jsonb(v) order by v.creada desc,v.id desc) from visibles v), '[]'::jsonb),
        'siguiente', case when (select count(*) from pagina) > 20 then
          (select jsonb_build_object('id',v.id,'creada',to_char(v.creada at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'))
             from visibles v order by v.creada,v.id limit 1) end,
        'permisos', (select coalesce(jsonb_agg(capacidad), '[]'::jsonb)
                       from jsonb_array_elements_text(v_estado->'capacidades') a(capacidad)
                      where capacidad in ('publicar_permanente','editar_publicacion','archivar_publicacion'))
      )
    );
  end if;

  if p_accion not in ('publicar_permanente', 'editar_publicacion', 'archivar_publicacion') then
    raise exception 'Operación inválida.' using errcode = '22023';
  end if;
  perform 1 from privado.nexo_fase5_permisos
   where auth_id = v_actor and capacidad = p_accion and activo for no key update;
  if not found then raise exception 'Escritura deshabilitada para esta cuenta.' using errcode = '42501'; end if;
  if coalesce(p_datos->>'id', '') !~ v_uuid_pattern then raise exception 'Publicación inválida.' using errcode = '22023'; end if;
  v_id := (p_datos->>'id')::uuid;

  if p_accion <> 'publicar_permanente' then
    if coalesce(p_datos->>'version', '') !~ '^[1-9][0-9]{0,8}$' then
      raise exception 'Versión inválida.' using errcode = '22023';
    end if;
    v_version := (p_datos->>'version')::integer;
  end if;
  if p_accion <> 'archivar_publicacion' then
    if jsonb_typeof(p_datos->'texto') is distinct from 'string'
       or not coalesce(v_visibilidad in ('privada','comunidad'),false)
       or char_length(v_texto) > 1000
       or (v_texto = '' and v_enlace is null)
       or (v_enlace is not null and (char_length(v_enlace) > 500 or v_enlace !~ '^https://[^[:space:]@/]+(/[^[:space:]]*)?$')) then
      raise exception 'Publicación inválida.' using errcode = '22023';
    end if;
  end if;

  if p_accion = 'publicar_permanente' then
    if not exists (select from privado.nexo_fase5_publicaciones where id = v_id and autor = v_actor)
       and (select count(*) from (select id from privado.nexo_fase5_publicaciones
                         where autor = v_actor and creada > now() - interval '1 minute' limit 5) r) >= 5 then
      return '{"limite":true}'::jsonb;
    end if;
    insert into privado.nexo_fase5_publicaciones (id, autor, texto, enlace, visibilidad)
      values (v_id,v_actor,v_texto,v_enlace,v_visibilidad) on conflict (id) do nothing;
    if exists (select from privado.nexo_fase5_publicaciones where id = v_id and autor = v_actor
                 and archivada is null and texto = v_texto and enlace is not distinct from v_enlace and visibilidad = v_visibilidad) then
      return jsonb_build_object('id',v_id);
    end if;
    return '{"conflicto":true}'::jsonb;
  end if;

  if p_accion = 'archivar_publicacion' then
    update privado.nexo_fase5_publicaciones set archivada = now(), version = version + 1
      where id = v_id and autor = v_actor and version = v_version and archivada is null;
  else
    update privado.nexo_fase5_publicaciones
      set texto = v_texto, enlace = v_enlace, visibilidad = v_visibilidad, version = version + 1
      where id = v_id and autor = v_actor and version = v_version and archivada is null;
  end if;
  if not found then return '{"conflicto":true}'::jsonb; end if;
  return jsonb_build_object('id',v_id);
end;
$function$
;

CREATE OR REPLACE FUNCTION privado.nexo_fase8_bitacora_operar(actor uuid, p_accion text, p_datos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  permiso text := case p_accion
    when 'listar' then 'leer' when 'crear' then 'crear' when 'movimiento' then 'movimientos'
    when 'editar' then 'editar' when 'resultado' then 'resultados' when 'archivar' then 'archivar' end;
  clave uuid := (p_datos->>'id')::uuid;
  fila privado.nexo_fase8_bitacora;
  clase text;
  estado text := p_datos->>'resultado';
  texto text := btrim(p_datos->>'concepto');
  importe numeric;
  precio numeric;
  dia date;
  archivo boolean := coalesce((p_datos->>'archivado')::boolean,false);
  cursor_fecha timestamptz := (p_datos#>>'{cursor,creado}')::timestamptz;
  cursor_id uuid := (p_datos#>>'{cursor,id}')::uuid;
  datos jsonb;
  resumen jsonb;
begin
  if permiso is null then raise exception 'Operación inválida.' using errcode='22023'; end if;
  perform 1 from privado.nexo_fase8_bitacora_permisos
    where titular=actor and capacidad='leer' and activo for share;
  if not found then raise exception 'Bitácora no autorizada.' using errcode='42501'; end if;
  if permiso<>'leer' then
    perform 1 from privado.nexo_fase8_bitacora_permisos
      where titular=actor and capacidad=permiso and activo for share;
    if not found then raise exception 'Acción no autorizada.' using errcode='42501'; end if;
  end if;

  if p_accion='listar' then
    if (cursor_fecha is null) <> (cursor_id is null) then
      raise exception 'Cursor inválido.' using errcode='22023';
    end if;
    with pagina as (
      select b.* from privado.nexo_fase8_bitacora b
      where titular=actor and archivado=archivo
        and (cursor_id is null or (b.creado,b.id)<(cursor_fecha,cursor_id))
      order by b.creado desc,b.id desc limit 31
    ), filas as (
      select * from pagina order by creado desc,id desc limit 30
    )
    select jsonb_build_object(
      'registros',coalesce((select jsonb_agg(to_jsonb(f)-'titular' order by f.creado desc,f.id desc) from filas f),'[]'::jsonb),
      'cursor',case when (select count(*) from pagina)>30 then
        (select jsonb_build_object('creado',creado,'id',id) from filas order by creado,id limit 1) end
    ) into datos;
    select jsonb_build_object(
      'ganadas',count(*) filter (where resultado='ganada'),
      'perdidas',count(*) filter (where resultado='perdida'),
      'nulas',count(*) filter (where resultado='nula'),
      'pendientes',count(*) filter (where resultado='pendiente'),
      'neto',coalesce(round(sum(case resultado when 'ganada' then monto*(cuota-1) when 'perdida' then -monto else 0 end),2),0),
      'movimientos',coalesce(sum(case tipo when 'deposito' then monto when 'retiro' then -monto else 0 end),0)
    ) into resumen from privado.nexo_fase8_bitacora where titular=actor and not archivado;
    return datos || jsonb_build_object('resumen',resumen,'permisos',
      (select jsonb_agg(capacidad order by capacidad) from privado.nexo_fase8_bitacora_permisos where titular=actor and activo));
  end if;

  if clave is null then raise exception 'Identificador requerido.' using errcode='22023'; end if;
  if p_accion in ('crear','movimiento') then
    clase := case when p_accion='crear' then 'apuesta' else p_datos->>'tipo' end;
    if p_accion='movimiento' and (clase is null or clase not in ('deposito','retiro')) then
      raise exception 'Movimiento inválido.' using errcode='22023';
    end if;
  else
    select * into fila from privado.nexo_fase8_bitacora where titular=actor and id=clave for update;
    if not found then return null; end if;
    if fila.version is distinct from (p_datos->>'version')::integer then return '{"conflicto":true}'::jsonb; end if;
    if fila.archivado and p_accion<>'archivar' then return '{"conflicto":true}'::jsonb; end if;
    clase := fila.tipo;
  end if;

  if p_accion in ('crear','editar','movimiento') then
    dia := (p_datos->>'fecha')::date;
    importe := (p_datos->>'monto')::numeric;
    if dia is null or dia<date '1900-01-01' or dia>date '2200-01-01'
       or jsonb_typeof(p_datos->'concepto') is distinct from 'string'
       or char_length(texto) not between 1 and 160
       or jsonb_typeof(p_datos->'monto') is distinct from 'number'
       or importe not between .01 and 99999999 or round(importe,2)<>importe then
      raise exception 'Registro inválido.' using errcode='22023';
    end if;
    if clase='apuesta' then
      precio := (p_datos->>'cuota')::numeric;
      if jsonb_typeof(p_datos->'cuota') is distinct from 'number'
         or precio not between 1.001 and 1000 or round(precio,3)<>precio then
        raise exception 'Momio decimal inválido.' using errcode='22023';
      end if;
    end if;
  end if;

  if p_accion in ('crear','movimiento') then
    insert into privado.nexo_fase8_bitacora (titular,id,tipo,fecha,concepto,monto,cuota,resultado)
    values (actor,clave,clase,dia,texto,importe,precio,case when clase='apuesta' then 'pendiente' end)
    on conflict (titular,id) do nothing returning * into fila;
    if not found then
      select * into strict fila from privado.nexo_fase8_bitacora where titular=actor and id=clave;
      if (fila.tipo,fila.fecha,fila.concepto,fila.monto,fila.cuota)
         is distinct from (clase,dia,texto,importe,precio) then return '{"conflicto":true}'::jsonb; end if;
    end if;
  elsif p_accion='editar' then
    update privado.nexo_fase8_bitacora set fecha=dia,concepto=texto,monto=importe,cuota=precio,version=version+1
      where titular=actor and id=clave returning * into fila;
  elsif p_accion='resultado' then
    if clase<>'apuesta' or estado is null or estado not in ('pendiente','ganada','perdida','nula') then
      raise exception 'Resultado inválido.' using errcode='22023';
    end if;
    update privado.nexo_fase8_bitacora set resultado=estado,version=version+1
      where titular=actor and id=clave returning * into fila;
  else
    if jsonb_typeof(p_datos->'archivado') is distinct from 'boolean' then
      raise exception 'Estado de archivo inválido.' using errcode='22023';
    end if;
    update privado.nexo_fase8_bitacora set archivado=archivo,version=version+1
      where titular=actor and id=clave returning * into fila;
  end if;
  return to_jsonb(fila)-'titular';
end $function$
;

CREATE OR REPLACE FUNCTION privado.nexo_progol_despachar(p_prueba boolean DEFAULT false)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare clave text;
begin
  if not p_prueba and (
    not exists(select from privado.nexo_progol_control where unico and activo for share)
    or not exists(select from cron.job where jobname='progol' and not active)
  ) then
    raise exception 'El corte de Progol no está activo.' using errcode='42501';
  end if;
  select valor into strict clave from privado.secretos where nombre='github';
  return net.http_post(
    url := 'https://api.github.com/repos/Mcpadrino/bot-apuestas/actions/workflows/progol.yml/dispatches',
    body := jsonb_build_object('ref','nexo/progol-operacion','inputs',jsonb_build_object('prueba',p_prueba::text)),
    headers := jsonb_build_object('Authorization','Bearer '||clave,'Accept','application/vnd.github+json',
      'User-Agent','nexo-progol','X-GitHub-Api-Version','2022-11-28','Content-Type','application/json')
  );
end $function$
;

CREATE OR REPLACE FUNCTION privado.nexo_push_silencio(zona text, desde integer, hasta integer, instante timestamp with time zone)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select case when desde is null then false when desde<hasta then minuto>=desde and minuto<hasta
    else minuto>=desde or minuto<hasta end
  from (select floor(extract(epoch from (instante at time zone zona)::time)/60) as minuto) h
$function$
;

CREATE OR REPLACE FUNCTION privado.nexo_v1_comprobar(p_respaldo text)
 RETURNS void
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
begin
  if not exists(select 1 from privado.nexo_v1_control where unico and activo and respaldo_sha = p_respaldo) then
    raise exception 'La consulta histórica no está habilitada.' using errcode = '42501';
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION privado.nexo_v1_vincular(p_auth_id uuid, p_usuario_web text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_usuario text;
begin
  if not exists(
    select 1 from auth.users where id = p_auth_id and email_confirmed_at is not null and deleted_at is null
  ) then
    raise exception 'La identidad de correo debe estar confirmada.';
  end if;
  select chat_id into v_usuario from public.usuarios
  where usuario_web = lower(trim(p_usuario_web)) and activo;
  if v_usuario is null then raise exception 'La cuenta histórica no está disponible.'; end if;
  insert into privado.nexo_v1_cuentas(auth_id, usuario) values (p_auth_id, v_usuario);
end;
$function$
;

CREATE OR REPLACE FUNCTION privado.social_actor(datos jsonb, respaldo text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare actor uuid;
begin
  perform public.nexo_fase5_personal('leer',datos,respaldo);
  select auth_id into strict actor from privado.nexo_v1_sesiones
    where token_hash=encode(extensions.digest(datos->>'token','sha256'),'hex');
  return actor;
end $function$
;

CREATE OR REPLACE FUNCTION privado.social_autor_objetivo(tipo text, id uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select case tipo
    when 'perfil' then (select p.auth_id from privado.social_perfiles p where p.id=$2)
    when 'publicacion' then (select p.autor from privado.nexo_fase5_publicaciones p where p.id=$2)
    when 'comentario' then (select m.autor from privado.nexo_fase5_comentarios m where m.id=$2)
  end
$function$
;

CREATE OR REPLACE FUNCTION privado.social_avisa(destino uuid, origen uuid, tipo text, evento uuid)
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  insert into privado.social_avisos(destino,origen,tipo,evento)
    select destino,origen,tipo,evento
     where destino<>origen and not privado.social_separados(destino,origen)
       and exists (select from privado.social_identidades where auth_id=destino)
       and exists (select from privado.social_identidades where auth_id=origen)
    on conflict do nothing
$function$
;

CREATE OR REPLACE FUNCTION privado.social_aviso_visible(a privado.social_avisos)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select not privado.social_separados(a.destino,a.origen)
    and exists (select from privado.social_identidades i where i.auth_id=a.origen)
    and case a.tipo
      when 'seguidor' then exists (select from privado.social_seguimientos s where s.evento=a.evento and s.estado='aceptado')
      when 'solicitud' then exists (select from privado.social_seguimientos s where s.evento=a.evento and s.estado='pendiente')
      when 'seguimiento_aceptado' then exists (select from privado.social_seguimientos s where s.evento=a.evento and s.estado='aceptado')
      else exists (
        select from privado.nexo_fase5_comentarios m join privado.nexo_fase5_publicaciones p on p.id=m.publicacion
        where m.id=a.evento and privado.social_visible(a.destino,p) and privado.social_comentario_visible(a.destino,m)
          and (m.padre is null or exists (select from privado.nexo_fase5_comentarios r where r.id=m.padre and privado.social_comentario_visible(a.destino,r)))
      ) end
$function$
;

CREATE OR REPLACE FUNCTION privado.social_comentario_visible(actor uuid, m privado.nexo_fase5_comentarios)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select m.archivada is null
    and (m.autor=actor or exists (select from privado.social_identidades i where i.auth_id=m.autor))
    and not privado.social_separados(actor,m.autor)
    and not exists (select from privado.social_ocultos h where h.tipo='comentario' and h.objetivo=m.id)
$function$
;

CREATE OR REPLACE FUNCTION privado.social_contenido_perfil(actor uuid, otro uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select exists (select from privado.social_identidades i where i.auth_id=otro
    and not privado.social_separados(actor,otro)
    and (actor=otro or not i.privado or privado.social_seguidor(actor,otro)))
$function$
;

CREATE OR REPLACE FUNCTION privado.social_cursor(cursor jsonb, OUT fecha timestamp with time zone, OUT id uuid)
 RETURNS record
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if cursor is null then return; end if;
  if coalesce(cursor->>'id','') !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
     or coalesce(cursor->>'creada','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?Z$' then
    raise exception 'Cursor inválido.' using errcode='22023';
  end if;
  fecha := (cursor->>'creada')::timestamptz;
  id := (cursor->>'id')::uuid;
end $function$
;

CREATE OR REPLACE FUNCTION privado.social_fecha(fecha timestamp with time zone)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select to_char(fecha at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
$function$
;

CREATE OR REPLACE FUNCTION privado.social_permiso(actor uuid, permiso text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  perform 1 from privado.nexo_fase5_permisos where auth_id=actor and capacidad=permiso and activo for no key update;
  if not found then raise exception 'Acción no autorizada.' using errcode='42501'; end if;
end $function$
;

CREATE OR REPLACE FUNCTION privado.social_seguidor(actor uuid, otro uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select exists (select from privado.social_seguimientos where seguidor=actor and seguido=otro and estado='aceptado')
$function$
;

CREATE OR REPLACE FUNCTION privado.social_separados(actor uuid, otro uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select exists (select from privado.social_bloqueos b where activo
    and ((autor=actor and bloqueado=otro) or (autor=otro and bloqueado=actor)))
$function$
;

CREATE OR REPLACE FUNCTION privado.social_visible(actor uuid, p privado.nexo_fase5_publicaciones)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select p.archivada is null
    and not exists (select from privado.social_ocultos h where h.tipo='publicacion' and h.objetivo=p.id)
    and case when p.autor=actor then
      not exists (select from privado.social_perfiles i join privado.social_ocultos h on h.tipo='perfil' and h.objetivo=i.id where i.auth_id=actor)
    else p.visibilidad='comunidad' and privado.social_contenido_perfil(actor,p.autor) end
$function$
;

CREATE OR REPLACE FUNCTION public.admin(p_clave text, p_accion text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_u text := p_datos->>'usuario';
  v_cod text; v_inv privado.invitaciones; v_nombre text; v_chat text; v_res jsonb;
begin
  if not exists(select 1 from privado.secretos where nombre = 'bot' and valor = p_clave) then raise exception 'no autorizado'; end if;

  -- ===== uso (cualquier usuario con sesión; la API pasa su chat_id)
  if p_accion = 'uso' then
    insert into public.uso(dia, usuario, seccion) values ((now() at time zone 'America/Mexico_City')::date, v_u, left(coalesce(p_datos->>'seccion','?'), 30))
    on conflict (dia, usuario, seccion) do update set n = public.uso.n + 1;
    update public.usuarios set ultima_vez = now() where chat_id = v_u;
    return '{}'::jsonb;

  -- ===== avisos a la medida (cada usuario los suyos)
  elsif p_accion = 'avisos_get' then
    return coalesce((select avisos from public.usuarios where chat_id = v_u), '{}'::jsonb);
  elsif p_accion = 'momio_set' then
    update public.usuarios set avisos = coalesce(avisos, '{}'::jsonb) || jsonb_build_object('momio', case when p_datos->>'momio' = 'decimal' then 'decimal' else 'americano' end) where chat_id = v_u;
    return jsonb_build_object('ok', true);
  elsif p_accion = 'avisos_set' then
    update public.usuarios set avisos = (p_datos->'avisos') || coalesce(jsonb_build_object('momio', avisos->'momio') - 'x', '{}'::jsonb) where chat_id = v_u;
    return jsonb_build_object('ok', true);

  -- ===== registro con código (sin Telegram)
  elsif p_accion = 'registro' then
    v_cod := upper(trim(coalesce(p_datos->>'codigo','')));
    select * into v_inv from privado.invitaciones where codigo = v_cod for update;
    if v_inv.codigo is null or v_inv.expira < now() or v_inv.usos >= v_inv.usos_max then
      return jsonb_build_object('error', 'Ese código no existe, ya venció o ya se usó.');
    end if;
    v_nombre := lower(trim(coalesce(p_datos->>'nombre_web','')));
    if v_nombre !~ '^[a-z0-9_.]{3,20}$' then return jsonb_build_object('error', 'El usuario debe tener de 3 a 20 letras, números, punto o guion bajo.'); end if;
    if length(coalesce(p_datos->>'pass','')) < 6 then return jsonb_build_object('error', 'La contraseña debe tener al menos 6 caracteres.'); end if;
    if exists(select 1 from public.usuarios where usuario_web = v_nombre) then return jsonb_build_object('error', 'Ese usuario ya está ocupado. Elige otro.'); end if;
    if length(trim(coalesce(p_datos->>'nombre',''))) < 2 then return jsonb_build_object('error', 'Escribe tu nombre.'); end if;
    v_chat := 'w' || substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 10);
    insert into public.usuarios(chat_id, nombre, banca_inicial, activo, usuario_web, pass_hash, terminos)
    values (v_chat, left(trim(p_datos->>'nombre'), 40), 200, true, v_nombre,
            extensions.crypt(p_datos->>'pass', extensions.gen_salt('bf')),
            jsonb_build_object('v', p_datos->>'v', 'fecha', now(), 'medio', 'registro'));
    update privado.invitaciones set usos = usos + 1 where codigo = v_cod;
    return jsonb_build_object('ok', true, 'chat_id', v_chat);

  -- ===== solo dueño (lo valida la API)
  elsif p_accion = 'invitar' then
    v_cod := upper(substr(translate(encode(extensions.gen_random_bytes(8), 'base64'), '+/=0O1Il', ''), 1, 6));
    insert into privado.invitaciones(codigo, usos_max, expira, nota)
    values (v_cod, greatest(1, least(coalesce((p_datos->>'usos')::int, 1), 100)),
            now() + make_interval(days => greatest(1, least(coalesce((p_datos->>'dias')::int, 7), 60))), left(p_datos->>'nota', 60))
    returning * into v_inv;
    return to_jsonb(v_inv);
  elsif p_accion = 'invitacion_cerrar' then
    update privado.invitaciones set expira = now() where codigo = upper(p_datos->>'codigo');
    return jsonb_build_object('ok', true);
  elsif p_accion = 'estado_set' then
    insert into public.estado_sistema(clave, valor, actualizado) values (p_datos->>'clave', p_datos->'valor', now())
    on conflict (clave) do update set valor = excluded.valor, actualizado = now();
    return jsonb_build_object('ok', true);
  elsif p_accion = 'usuario_activo' then
    update public.usuarios set activo = coalesce((p_datos->>'activo')::boolean, activo) where chat_id = p_datos->>'chat_id';
    update privado.sesiones set expira = now() where chat_id = p_datos->>'chat_id' and not coalesce((p_datos->>'activo')::boolean, true);
    return jsonb_build_object('ok', true);
  elsif p_accion = 'panel' then
    return jsonb_build_object(
      'usuarios', coalesce((select jsonb_agg(jsonb_build_object(
          'chat_id', x.chat_id, 'nombre', x.nombre, 'activo', x.activo, 'web', x.usuario_web is not null,
          'solo_web', x.chat_id like 'w%', 'creado', x.creado, 'ultima_vez', x.ultima_vez,
          'terminos', x.terminos->>'fecha',
          'apuestas', (select count(*) from public.apuestas a where a.usuario = x.chat_id),
          'apuestas_7d', (select count(*) from public.apuestas a where a.usuario = x.chat_id and a.creada > now() - interval '7 days'))
          order by x.ultima_vez desc nulls last) from public.usuarios x), '[]'::jsonb),
      'solicitudes', coalesce((select jsonb_agg(jsonb_build_object('chat_id', split_part(a.clave, ':', 2), 'fecha', a.creado) order by a.creado desc)
          from privado.avisos a where a.clave like 'solicitud:%' and a.creado > now() - interval '30 days'
            and not exists(select 1 from public.usuarios u where u.chat_id = split_part(a.clave, ':', 2) and u.activo)), '[]'::jsonb),
      'invitaciones', coalesce((select jsonb_agg(to_jsonb(i) order by i.creado desc) from privado.invitaciones i where i.expira > now() - interval '7 days'), '[]'::jsonb),
      'opiniones_nuevas', (select count(*) from public.opiniones where estado = 'nueva'),
      'estado', coalesce((select jsonb_object_agg(clave, jsonb_build_object('valor', valor, 'actualizado', actualizado)) from public.estado_sistema), '{}'::jsonb),
      'uso_dias', coalesce((select jsonb_agg(jsonb_build_object('dia', dia, 'usuarios', u, 'vistas', v) order by dia) from (
          select dia, count(distinct usuario) u, sum(n) v from public.uso where dia > current_date - 14 group by dia) d), '[]'::jsonb),
      'uso_secciones', coalesce((select jsonb_agg(jsonb_build_object('seccion', seccion, 'vistas', v, 'usuarios', u) order by v desc) from (
          select seccion, sum(n) v, count(distinct usuario) u from public.uso where dia > current_date - 14 group by seccion) s), '[]'::jsonb),
      'senales_hoy', (select count(*) from public.senales where creada > now() - interval '24 hours'),
      'apuestas_hoy', (select count(*) from public.apuestas where creada > now() - interval '24 hours'));
  end if;
  raise exception 'acción desconocida';
end $function$
;

CREATE OR REPLACE FUNCTION public.bot(p_clave text, p_accion text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_ok boolean;
  v_u text := p_datos->>'usuario';
  v_row public.apuestas;
  v_res jsonb;
begin
  select exists(select 1 from privado.secretos where nombre = 'bot' and valor = p_clave) into v_ok;
  if not v_ok then raise exception 'no autorizado'; end if;

  -- usuarios (el control de quién es dueño se hace en el bot)
  if p_accion = 'usuario' then
    select to_jsonb(x) into v_res from public.usuarios x where chat_id = v_u and activo;
    return coalesce(v_res, 'null'::jsonb);
  elsif p_accion = 'usuarios' then
    select coalesce(jsonb_agg(jsonb_build_object(
             'chat_id', x.chat_id, 'nombre', x.nombre, 'avisos', x.avisos, 'banca_inicial', x.banca_inicial + public.neto_mov(x.chat_id),
             'banca_actual', x.banca_inicial + public.neto_mov(x.chat_id) + coalesce((
                select sum(case a.resultado when 'gana' then a.monto*(a.cuota-1) when 'pierde' then -a.monto else 0 end)
                  from public.apuestas a where a.usuario = x.chat_id and a.cartera = 'bot'), 0))
             order by x.creado), '[]'::jsonb)
      into v_res from public.usuarios x where x.activo and x.chat_id not like 'w%';
    return v_res;
  elsif p_accion = 'agregar' then
    insert into public.usuarios (chat_id, nombre, banca_inicial)
    values (v_u, coalesce(p_datos->>'nombre', ''), coalesce((p_datos->>'banca')::numeric, 200))
    on conflict (chat_id) do update set activo = true, nombre = excluded.nombre
    returning to_jsonb(usuarios.*) into v_res;
    return v_res;
  elsif p_accion = 'quitar' then
    update public.usuarios set activo = false where chat_id = v_u returning to_jsonb(usuarios.*) into v_res;
    return coalesce(v_res, 'null'::jsonb);
  end if;

  if v_u is null or not exists(select 1 from public.usuarios where chat_id = v_u and activo) then
    raise exception 'usuario sin acceso';
  end if;

  if p_accion = 'registrar' then
    insert into public.apuestas (usuario, cartera, partido, seleccion, casa, cuota, prob, monto, anticipado)
    values (v_u, coalesce(nullif(p_datos->>'cartera', ''), 'bot'), coalesce(p_datos->>'partido', ''),
            p_datos->>'seleccion', coalesce(p_datos->>'casa', ''), (p_datos->>'cuota')::numeric,
            nullif(p_datos->>'prob', '')::numeric, (p_datos->>'monto')::numeric,
            case when p_datos ? 'anticipado' then (p_datos->>'anticipado')::boolean end)
    returning * into v_row;
    return to_jsonb(v_row);

  elsif p_accion = 'cashout' then
    -- Cerrada antes de tiempo: lo cobrado define la ganancia (se guardan monto y momio originales)
    update public.apuestas a
       set monto_original = coalesce(a.monto_original, a.monto), cuota_original = coalesce(a.cuota_original, a.cuota),
           cobro = round((p_datos->>'cobro')::numeric, 2), cerrada = now(),
           resultado = case when (p_datos->>'cobro')::numeric > coalesce(a.monto_original, a.monto) + 0.004 then 'gana'
                            when (p_datos->>'cobro')::numeric < coalesce(a.monto_original, a.monto) - 0.004 then 'pierde' else 'nula' end,
           cuota = case when (p_datos->>'cobro')::numeric > coalesce(a.monto_original, a.monto) + 0.004
                        then (p_datos->>'cobro')::numeric / coalesce(a.monto_original, a.monto) else coalesce(a.cuota_original, a.cuota) end,
           monto = case when (p_datos->>'cobro')::numeric < coalesce(a.monto_original, a.monto) - 0.004
                        then coalesce(a.monto_original, a.monto) - (p_datos->>'cobro')::numeric else coalesce(a.monto_original, a.monto) end
     where a.id = (p_datos->>'id')::bigint and a.usuario = v_u and (p_datos->>'cobro')::numeric >= 0
       and (p_datos->>'cobro')::numeric <= coalesce(a.monto_original, a.monto) * coalesce(a.cuota_original, a.cuota) + 0.01
    returning * into v_row;
    if v_row.id is null then raise exception 'Lo cobrado no puede ser más de lo que pagaba si ganaba.'; end if;
    return to_jsonb(v_row);

  elsif p_accion = 'cerrar' then
    update public.apuestas
       set monto = coalesce(monto_original, monto), cuota = coalesce(cuota_original, cuota),
           cobro = null, monto_original = null, cuota_original = null
     where id = (p_datos->>'id')::bigint and usuario = v_u and cobro is not null;
    update public.apuestas
       set resultado = p_datos->>'resultado',
           cerrada = case when p_datos->>'resultado' = 'pendiente' then null else now() end
     where id = (p_datos->>'id')::bigint and usuario = v_u
    returning * into v_row;
    return to_jsonb(v_row);

  elsif p_accion = 'borrar' then
    delete from public.apuestas where id = (p_datos->>'id')::bigint and usuario = v_u returning * into v_row;
    return to_jsonb(v_row);

  elsif p_accion = 'pendientes' then
    select coalesce(jsonb_agg(to_jsonb(a) order by a.creada), '[]'::jsonb) into v_res
      from public.apuestas a where a.usuario = v_u and a.resultado = 'pendiente';
    return v_res;

  elsif p_accion = 'resumen' then
    select jsonb_build_object(
      'banca_inicial', (select banca_inicial + public.neto_mov(chat_id) from public.usuarios where chat_id = v_u),
      'bot', (select jsonb_build_object(
          'cerradas', count(*) filter (where resultado <> 'pendiente'),
          'pendientes', count(*) filter (where resultado = 'pendiente'),
          'en_juego', coalesce(sum(monto) filter (where resultado = 'pendiente'), 0),
          'ganadas', count(*) filter (where resultado = 'gana'),
          'perdidas', count(*) filter (where resultado = 'pierde'),
          'apostado', coalesce(sum(monto) filter (where resultado <> 'pendiente'), 0),
          'ganancia', coalesce(sum(case resultado when 'gana' then monto*(cuota-1) when 'pierde' then -monto else 0 end), 0),
          'esperada', coalesce(sum(case when resultado <> 'pendiente' and prob is not null then monto*(prob*cuota-1) else 0 end), 0))
        from public.apuestas where usuario = v_u and cartera = 'bot'),
      'libre', (select jsonb_build_object(
          'cerradas', count(*) filter (where resultado <> 'pendiente'),
          'pendientes', count(*) filter (where resultado = 'pendiente'),
          'en_juego', coalesce(sum(monto) filter (where resultado = 'pendiente'), 0),
          'ganadas', count(*) filter (where resultado = 'gana'),
          'perdidas', count(*) filter (where resultado = 'pierde'),
          'apostado', coalesce(sum(monto) filter (where resultado <> 'pendiente'), 0),
          'ganancia', coalesce(sum(case resultado when 'gana' then monto*(cuota-1) when 'pierde' then -monto else 0 end), 0))
        from public.apuestas where usuario = v_u and cartera = 'libre')
    ) into v_res;
    return v_res;

  elsif p_accion = 'banca' then
    update public.usuarios set banca_inicial = (p_datos->>'valor')::numeric where chat_id = v_u;
    return jsonb_build_object('banca_inicial', (p_datos->>'valor')::numeric);
  end if;

  raise exception 'acción desconocida: %', p_accion;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.comunidad(p_clave text, p_accion text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_u text := p_datos->>'usuario';
  v_texto text := left(trim(coalesce(p_datos->>'texto', '')), 1000);
  v_link text := nullif(trim(coalesce(p_datos->>'link', '')), '');
  v_img text := nullif(p_datos->>'imagen', '');
  v_res jsonb;
begin
  if not exists(select 1 from privado.secretos where nombre = 'bot' and valor = p_clave) then
    raise exception 'no autorizado';
  end if;
  if v_u is null or not exists(select 1 from public.usuarios where chat_id = v_u and activo) then
    raise exception 'usuario sin acceso';
  end if;

  update public.publicaciones set imagen = null, texto = '', link = null, activa = false
   where activa and expira < now();

  if p_accion = 'feed' then
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', p.id, 'autor', coalesce(nullif(u.nombre, ''), 'Alguien'), 'mio', p.usuario = v_u, 'historia', p.historia,
             'texto', p.texto, 'link', p.link, 'foto', p.imagen is not null, 'creada', p.creada, 'expira', p.expira,
             'apuesta', (select jsonb_build_object('partido', a.partido, 'seleccion', a.seleccion, 'cuota', coalesce(a.cuota_original, a.cuota),
                 'casa', a.casa, 'liga', a.liga, 'logo', a.logo, 'cartera', a.cartera, 'resultado', a.resultado, 'marcador', a.marcador, 'prob', a.prob,
                 'cobro', a.cobro, 'monto', case when p.mostrar_monto then coalesce(a.monto_original, a.monto) end,
                 'valor', case when a.prob is null then null else coalesce(a.cuota_original, a.cuota) * a.prob >= 1.03 end)
               from public.apuestas a where a.id = p.apuesta_id),
             'reacciones', coalesce((select jsonb_object_agg(r.emoji, r.n) from (
                 select emoji, count(*) n from public.reacciones where publicacion_id = p.id and activa group by emoji) r), '{}'::jsonb),
             'mias', coalesce((select jsonb_agg(emoji) from public.reacciones
                 where publicacion_id = p.id and usuario = v_u and activa), '[]'::jsonb))
             order by p.creada), '[]'::jsonb)
      into v_res
      from (select * from public.publicaciones where activa and not muro order by creada desc limit 100) p
      left join public.usuarios u on u.chat_id = p.usuario;
    return v_res;

  elsif p_accion = 'reaccionar' then
    if not exists(select 1 from public.publicaciones where id = (p_datos->>'id')::bigint and activa) then
      return 'null'::jsonb;
    end if;
    insert into public.reacciones (publicacion_id, usuario, emoji)
    values ((p_datos->>'id')::bigint, v_u, p_datos->>'emoji')
    on conflict (publicacion_id, usuario, emoji) do update set activa = not public.reacciones.activa;
    return 'true'::jsonb;

  elsif p_accion = 'imagen' then
    select to_jsonb(imagen) into v_res from public.publicaciones
     where id = (p_datos->>'id')::bigint and activa and imagen is not null;
    return coalesce(v_res, 'null'::jsonb);

  elsif p_accion = 'publicar' then
    if (p_datos->>'apuesta_id') is not null and not exists(select 1 from public.apuestas where id = (p_datos->>'apuesta_id')::bigint and usuario = v_u) then
      return jsonb_build_object('error', 'Esa apuesta no es tuya o ya no existe.');
    end if;
    if v_texto = '' and v_img is null and v_link is null and (p_datos->>'apuesta_id') is null then
      return jsonb_build_object('error', 'Escribe algo, agrega una foto o un link.');
    end if;
    if v_link is not null and (v_link !~ '^https://[^\s]+$' or length(v_link) > 500) then
      return jsonb_build_object('error', 'El link debe empezar con https://');
    end if;
    if v_img is not null and (v_img !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' or length(v_img) > 600000) then
      return jsonb_build_object('error', 'La foto no es válida o es muy grande.');
    end if;
    if coalesce((p_datos->>'muro')::boolean, false) then
      if v_img is null then return jsonb_build_object('error', 'Para tu perfil sube la foto del ticket.'); end if;
      if (select count(*) from public.publicaciones where usuario = v_u and activa and muro) >= 90 then
        return jsonb_build_object('error', 'Tienes 90 tickets en tu perfil. Borra alguno para subir otro.');
      end if;
    elsif (select count(*) from public.publicaciones where usuario = v_u and activa and not muro) >= 20 then
      return jsonb_build_object('error', 'Tienes 20 publicaciones activas. Baja alguna antes de publicar otra.');
    end if;
    insert into public.publicaciones (usuario, texto, link, imagen, expira, apuesta_id, mostrar_monto, historia, muro)
    values (v_u, v_texto, v_link, v_img,
            now() + make_interval(hours => case when coalesce((p_datos->>'muro')::boolean, false) then 24 * 365 * 20
                                                 when coalesce((p_datos->>'historia')::boolean, false) then 24
                                                 when (p_datos->>'apuesta_id') is not null then 168
                                                 else greatest(1, least(coalesce((p_datos->>'horas')::int, 48), 168)) end),
            (p_datos->>'apuesta_id')::bigint, coalesce((p_datos->>'mostrar_monto')::boolean, false), coalesce((p_datos->>'historia')::boolean, false) and not coalesce((p_datos->>'muro')::boolean, false), coalesce((p_datos->>'muro')::boolean, false))
    returning jsonb_build_object('id', id, 'autor', (select nombre from public.usuarios where chat_id = v_u)) into v_res;
    return v_res;

  elsif p_accion = 'bajar' then
    update public.publicaciones set imagen = null, texto = '', link = null, activa = false
     where id = (p_datos->>'id')::bigint and usuario = v_u and activa
       and not exists(select 1 from public.apuestas a where a.id = public.publicaciones.apuesta_id and a.resultado is not null)
    returning jsonb_build_object('id', id) into v_res;
    if v_res is null and exists(select 1 from public.publicaciones p join public.apuestas a on a.id = p.apuesta_id
                                 where p.id = (p_datos->>'id')::bigint and p.usuario = v_u and p.activa and a.resultado is not null) then
      return jsonb_build_object('error', 'Una apuesta compartida que ya se calificó no se puede bajar: así el récord del grupo es real.');
    end if;
    return coalesce(v_res, 'null'::jsonb);
  end if;

  raise exception 'acción desconocida: %', p_accion;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.conviene(p_clave text, p_accion text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_u text := p_datos->>'usuario';
  v_s record; v_res jsonb; v_ant numeric;
begin
  if not exists(select 1 from privado.secretos where nombre = 'bot' and valor = p_clave) then raise exception 'no autorizado'; end if;

  if p_accion in ('cotizar', 'votar') then
    select prob, minima, partido, deporte, inicio into v_s from public.senales
     where evento = p_datos->>'evento' and mercado = p_datos->>'mercado' and seleccion = p_datos->>'seleccion'
     order by creada desc limit 1;
    if v_s is null then return jsonb_build_object('error', 'Esa señal ya no existe.'); end if;
    if v_s.inicio <= now() then return jsonb_build_object('error', 'Ese partido ya empezó.'); end if;
  end if;

  if p_accion = 'cotizar' then
    if (p_datos->>'cuota') is null then
      update public.cotizaciones set cuota = 0, creada = now()
       where usuario = v_u and evento = p_datos->>'evento' and mercado = p_datos->>'mercado'
         and seleccion = p_datos->>'seleccion' and casa = p_datos->>'casa';
      return 'true'::jsonb;
    end if;
    select max(cuota) into v_ant from public.cotizaciones
     where evento = p_datos->>'evento' and mercado = p_datos->>'mercado' and seleccion = p_datos->>'seleccion'
       and casa = p_datos->>'casa' and cuota > 1;
    insert into public.cotizaciones (usuario, evento, mercado, seleccion, partido, deporte, inicio, casa, cuota, prob, minima)
    values (v_u, p_datos->>'evento', p_datos->>'mercado', p_datos->>'seleccion', v_s.partido, v_s.deporte, v_s.inicio,
            p_datos->>'casa', (p_datos->>'cuota')::numeric, v_s.prob, v_s.minima)
    on conflict (usuario, evento, mercado, seleccion, casa)
    do update set cuota = excluded.cuota, prob = excluded.prob, minima = excluded.minima, creada = now();
    return jsonb_build_object('prob', v_s.prob, 'minima', v_s.minima, 'partido', v_s.partido,
      'ventaja', round(v_s.prob * (p_datos->>'cuota')::numeric - 1, 4),
      'nombre', (select nombre from public.usuarios where chat_id = v_u),
      'nuevo_mejor', v_ant is null or (p_datos->>'cuota')::numeric > v_ant);

  elsif p_accion = 'votar' then
    insert into public.votos (usuario, evento, mercado, seleccion, voto, partido, inicio)
    values (v_u, p_datos->>'evento', p_datos->>'mercado', p_datos->>'seleccion', nullif(p_datos->>'voto', ''), v_s.partido, v_s.inicio)
    on conflict (usuario, evento, mercado, seleccion) do update set voto = excluded.voto, creada = now();
    return 'true'::jsonb;

  elsif p_accion = 'estado' then
    -- momios y votos de los partidos que no han empezado
    select jsonb_build_object(
      'cotizaciones', coalesce((select jsonb_agg(jsonb_build_object('evento', c.evento, 'mercado', c.mercado, 'seleccion', c.seleccion,
          'casa', c.casa, 'cuota', c.cuota, 'creada', c.creada, 'mio', c.usuario = v_u, 'nombre', u.nombre))
        from public.cotizaciones c join public.usuarios u on u.chat_id = c.usuario
        where c.inicio > now() and c.cuota > 1), '[]'::jsonb),
      'votos', coalesce((select jsonb_agg(jsonb_build_object('evento', v.evento, 'mercado', v.mercado, 'seleccion', v.seleccion,
          'voto', v.voto, 'mio', v.usuario = v_u, 'nombre', u.nombre))
        from public.votos v join public.usuarios u on u.chat_id = v.usuario
        where v.inicio > now() and v.voto is not null), '[]'::jsonb))
    into v_res;
    return v_res;

  elsif p_accion = 'analisis' then
    with c as (
      select casa, deporte, mercado, evento, seleccion, cuota, prob, minima, prob * cuota - 1 as ventaja
        from public.cotizaciones where cuota > 1 and prob is not null
         and creada > now() - make_interval(days => coalesce((p_datos->>'dias')::int, 90))),
    -- margen de la casa: cuando hay momios de todas las opciones de un mercado (las probabilidades del bot suman 1)
    m as (
      select casa, evento, mercado, sum(1 / mejor) - 1 as margen, sum(p) as cubierto from (
        select casa, evento, mercado, seleccion, max(cuota) mejor, max(prob) p from c group by 1, 2, 3, 4) x
      group by 1, 2, 3 having sum(p) > 0.97)
    select jsonb_build_object(
      'casas', coalesce((select jsonb_agg(jsonb_build_object('casa', casa, 'n', n, 'con_valor', con_valor, 'ventaja', ventaja, 'mejor', mejor,
          'margen', (select round(avg(margen), 4) from m where m.casa = z.casa), 'mercados', (select count(*) from m where m.casa = z.casa))
          order by n desc) from (
        select casa, count(*) n, count(*) filter (where cuota >= minima) con_valor, round(avg(ventaja), 4) ventaja, round(max(ventaja), 4) mejor
          from c group by casa) z), '[]'::jsonb),
      'deportes', coalesce((select jsonb_agg(jsonb_build_object('deporte', deporte, 'n', n, 'con_valor', con_valor, 'ventaja', ventaja)) from (
        select deporte, count(*) n, count(*) filter (where cuota >= minima) con_valor, round(avg(ventaja), 4) ventaja from c group by deporte) d), '[]'::jsonb),
      'mercados', coalesce((select jsonb_agg(jsonb_build_object('mercado', mercado, 'n', n, 'con_valor', con_valor, 'ventaja', ventaja)) from (
        select mercado, count(*) n, count(*) filter (where cuota >= minima) con_valor, round(avg(ventaja), 4) ventaja from c group by mercado) d), '[]'::jsonb),
      'top', coalesce((select jsonb_agg(t) from (
        select jsonb_build_object('partido', x.partido, 'seleccion', x.seleccion, 'casa', x.casa, 'cuota', x.cuota, 'ventaja', round(x.prob * x.cuota - 1, 4),
               'inicio', x.inicio, 'nombre', u.nombre) t
          from public.cotizaciones x join public.usuarios u on u.chat_id = x.usuario
         where x.cuota > 1 and x.prob is not null and x.creada > now() - interval '90 days'
         order by x.prob * x.cuota desc limit 8) y), '[]'::jsonb),
      'votos', (select jsonb_build_object('si', count(*) filter (where voto = 'si'), 'no', count(*) filter (where voto = 'no'))
                  from public.votos where creada > now() - interval '90 days'))
    into v_res;
    return v_res;
  end if;
  raise exception 'acción desconocida: %', p_accion;
end $function$
;

CREATE OR REPLACE FUNCTION public.extras(p_clave text, p_accion text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_u text := p_datos->>'usuario';
  v_ini timestamptz := (date_trunc('week', now() at time zone 'America/Mexico_City')) at time zone 'America/Mexico_City';
  v_res jsonb;
begin
  if not exists(select 1 from privado.secretos where nombre = 'bot' and valor = p_clave) then
    raise exception 'no autorizado';
  end if;

  if p_accion = 'limite' then
    -- valor null = quitar el límite
    update public.usuarios set limite_semanal = nullif(p_datos->>'valor', '')::numeric
     where chat_id = v_u and activo
    returning jsonb_build_object('limite', limite_semanal) into v_res;
    return coalesce(v_res, 'null'::jsonb);

  elsif p_accion = 'estado_limite' then
    -- Apuestas normales (libres) desde el lunes: lo perdido en neto y lo que está en juego
    select jsonb_build_object(
      'limite', (select limite_semanal from public.usuarios where chat_id = v_u),
      'neto', coalesce(sum(case resultado when 'gana' then monto*(cuota-1) when 'pierde' then -monto else 0 end)
                       filter (where resultado <> 'pendiente' and cerrada >= v_ini), 0),
      'en_juego', coalesce(sum(monto) filter (where resultado = 'pendiente'), 0))
      into v_res
      from public.apuestas where usuario = v_u and cartera = 'libre';
    return v_res;

  elsif p_accion = 'semana' then
    -- Resumen de los últimos 7 días para cada usuario activo (y la semana anterior para comparar)
    select coalesce(jsonb_agg(x), '[]'::jsonb) into v_res from (
      select u.chat_id, u.nombre, u.banca_inicial + public.neto_mov(u.chat_id) as banca_inicial,
        (select jsonb_build_object(
           'cerradas', count(*), 'ganadas', count(*) filter (where resultado = 'gana'),
           'perdidas', count(*) filter (where resultado = 'pierde'),
           'apostado', coalesce(sum(monto), 0),
           'neto_bot', coalesce(sum(g) filter (where cartera = 'bot'), 0),
           'neto_libre', coalesce(sum(g) filter (where cartera = 'libre'), 0),
           'mejor', (select jsonb_build_object('seleccion', seleccion, 'ganancia', g2) from (
                      select seleccion, case resultado when 'gana' then monto*(cuota-1) when 'pierde' then -monto else 0 end g2
                        from public.apuestas where usuario = u.chat_id and resultado = 'gana' and cerrada > now() - interval '7 days'
                       order by 2 desc limit 1) m),
           'peor', (select jsonb_build_object('seleccion', seleccion, 'ganancia', -monto) from public.apuestas
                     where usuario = u.chat_id and resultado = 'pierde' and cerrada > now() - interval '7 days'
                     order by monto desc limit 1))
           from (select *, case resultado when 'gana' then monto*(cuota-1) when 'pierde' then -monto else 0 end g
                   from public.apuestas where usuario = u.chat_id and resultado <> 'pendiente'
                    and cerrada > now() - interval '7 days') s) as semana,
        (select coalesce(sum(case resultado when 'gana' then monto*(cuota-1) when 'pierde' then -monto else 0 end), 0)
           from public.apuestas where usuario = u.chat_id and resultado <> 'pendiente'
            and cerrada > now() - interval '14 days' and cerrada <= now() - interval '7 days') as neto_anterior,
        (select count(*) from public.apuestas where usuario = u.chat_id and resultado = 'pendiente') as pendientes,
        (select coalesce(sum(case resultado when 'gana' then monto*(cuota-1) when 'pierde' then -monto else 0 end), 0)
           from public.apuestas where usuario = u.chat_id and cartera = 'bot' and resultado <> 'pendiente') as ganancia_bot_total
      from public.usuarios u where u.activo) x;
    return v_res;
  end if;

  raise exception 'acción desconocida: %', p_accion;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.guru(p_clave text, p_accion text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_res jsonb; v_n int := 0; x jsonb;
begin
  if not exists(select 1 from privado.secretos where nombre = 'bot' and valor = p_clave) then raise exception 'no autorizado'; end if;

  if p_accion = 'guardar' then
    for x in select * from jsonb_array_elements(coalesce(p_datos->'filas', '[]'::jsonb)) loop
      insert into public.pronosticos (evento, ruta, liga, deporte, inicio, local, visita, logo_local, logo_visita, modelo,
                                      p_local, p_empate, p_visita, datos, mercado)
      values (x->>'evento', x->>'ruta', x->>'liga', x->>'deporte', (x->>'inicio')::timestamptz, x->>'local', x->>'visita',
              x->>'logo_local', x->>'logo_visita', x->>'modelo', (x->>'p_local')::numeric, (x->>'p_empate')::numeric,
              (x->>'p_visita')::numeric, coalesce(x->'datos', '{}'::jsonb), x->'mercado')
      on conflict (evento) do update set
        inicio = excluded.inicio, p_local = excluded.p_local, p_empate = excluded.p_empate, p_visita = excluded.p_visita,
        datos = case when excluded.datos ? 'poly' or public.pronosticos.datos->'poly' is null then excluded.datos else excluded.datos || jsonb_build_object('poly', public.pronosticos.datos->'poly') end, mercado = coalesce(excluded.mercado, public.pronosticos.mercado), modelo = excluded.modelo,
        logo_local = excluded.logo_local, logo_visita = excluded.logo_visita, actualizada = now()
      where public.pronosticos.inicio > now();          -- ya no se cambia un pronóstico cuando el partido empezó
      v_n := v_n + 1;
    end loop;
    return to_jsonb(v_n);

  elsif p_accion = 'archivo' then
    insert into public.archivo (evento, ruta, liga, deporte, fecha, local, visita, local_completo, visita_completo, logo_local, logo_visita,
                                goles_local, goles_visita, res, busca)
    select a->>'evento', a->>'ruta', a->>'liga', a->>'deporte', (a->>'fecha')::timestamptz, a->>'local', a->>'visita',
           a->>'local_completo', a->>'visita_completo', a->>'logo_local', a->>'logo_visita',
           (a->>'goles_local')::numeric, (a->>'goles_visita')::numeric, a->>'res', a->>'busca'
      from jsonb_array_elements(coalesce(p_datos->'filas', '[]'::jsonb)) a
    on conflict (evento) do update set goles_local = excluded.goles_local, goles_visita = excluded.goles_visita, res = excluded.res,
      fecha = excluded.fecha, logo_local = excluded.logo_local, logo_visita = excluded.logo_visita, busca = excluded.busca;
    get diagnostics v_n = row_count;
    return to_jsonb(v_n);

  elsif p_accion = 'esquema' then
    return to_jsonb(privado.esquema_sql());

  elsif p_accion = 'archivo_n' then
    select jsonb_build_object('n', count(*), 'desde', min(fecha), 'hasta', max(fecha)) into v_res from public.archivo;
    return v_res;

  elsif p_accion = 'calibrar_datos' then
    select coalesce(jsonb_agg(jsonb_build_object('modelo', modelo, 'p_local', p_local, 'p_empate', p_empate, 'p_visita', p_visita,
             'datos', datos, 'res', res, 'marcador', marcador, 'local', local, 'visita', visita, 'deporte', deporte)), '[]'::jsonb) into v_res
      from public.pronosticos where res in ('L','E','V') and inicio > now() - interval '365 days';
    return v_res;

  elsif p_accion = 'config_get' then
    select to_jsonb(valor) into v_res from public.config where clave = p_datos->>'clave';
    return coalesce(v_res, 'null'::jsonb);

  elsif p_accion = 'config_set' then
    insert into public.config (clave, valor) values (p_datos->>'clave', p_datos->>'valor')
      on conflict (clave) do update set valor = excluded.valor;
    return 'true'::jsonb;

  elsif p_accion = 'buscar' then
    with a as (
      select ar.*,
             dc.p_local dl, dc.p_empate de, dc.p_visita dv, dc.datos dd, dc.mercado dm,
             xg.p_local xl, xg.p_empate xe, xg.p_visita xv, xg.datos xd, xg.mercado xm
        from public.archivo ar
        left join public.pronosticos dc on dc.evento = ar.evento
        left join public.pronosticos xg on xg.evento = 'xg|' || ar.evento
       where (coalesce(p_datos->>'q', '') = '' or ar.busca like '%' || lower(p_datos->>'q') || '%')
         and (coalesce(p_datos->>'ruta', '') = '' or ar.ruta = p_datos->>'ruta')
         and (coalesce(p_datos->>'deporte', '') = '' or ar.deporte = p_datos->>'deporte')
         and ar.fecha >= coalesce(nullif(p_datos->>'desde', '')::timestamptz, '-infinity')
         and ar.fecha <= coalesce(nullif(p_datos->>'hasta', '')::timestamptz, 'infinity')
         and ar.res is not null),
    b as (
      select a.*, coalesce(a.dm, a.xm) pm,
        case when a.dl is null then null else
          (case a.res when 'L' then a.dl when 'E' then coalesce(a.de,0) else a.dv end) = greatest(a.dl, coalesce(a.de,0), a.dv) end ok_g,
        case when a.xl is null then null else
          (case a.res when 'L' then a.xl when 'E' then coalesce(a.xe,0) else a.xv end) = greatest(a.xl, coalesce(a.xe,0), a.xv) end ok_x,
        case when coalesce(a.dm, a.xm) ? 'L' then
          (case a.res when 'L' then (coalesce(a.dm,a.xm)->>'L')::numeric when 'E' then coalesce((coalesce(a.dm,a.xm)->>'E')::numeric,0) else (coalesce(a.dm,a.xm)->>'V')::numeric end)
            = greatest((coalesce(a.dm,a.xm)->>'L')::numeric, coalesce((coalesce(a.dm,a.xm)->>'E')::numeric,0), (coalesce(a.dm,a.xm)->>'V')::numeric) end ok_p
        from a),
    c as (
      select * from b where case coalesce(p_datos->>'filtro', 'todos')
        when 'con' then dl is not null or xl is not null
        when 'guru' then ok_g or ok_x
        when 'pinn' then ok_p
        when 'ninguno' then coalesce(ok_g, false) = false and coalesce(ok_x, false) = false and coalesce(ok_p, false) = false and (dl is not null or xl is not null or pm is not null)
        when 'todos_mal' then ok_g = false and ok_p = false
        else true end)
    select jsonb_build_object(
      'total', (select count(*) from c),
      'resumen', (select jsonb_build_object('con_guru', count(*) filter (where ok_g is not null), 'guru', count(*) filter (where ok_g),
                    'con_xg', count(*) filter (where ok_x is not null), 'xg', count(*) filter (where ok_x),
                    'con_pinn', count(*) filter (where ok_p is not null), 'pinn', count(*) filter (where ok_p)) from c),
      'filas', coalesce((select jsonb_agg(to_jsonb(f) order by f.fecha desc) from (
          select evento, ruta, liga, deporte, fecha, local, visita, logo_local, logo_visita, goles_local, goles_visita, res,
                 dl, de, dv, dd, xl, xe, xv, xd, pm, ok_g, ok_x, ok_p
            from c order by fecha desc
           limit least(coalesce((p_datos->>'n')::int, 60), 2000) offset coalesce((p_datos->>'desde_n')::int, 0)) f), '[]'::jsonb))
      into v_res;
    return v_res;

  elsif p_accion = 'pendientes' then
    select coalesce(jsonb_agg(jsonb_build_object('evento', evento, 'ruta', ruta)), '[]'::jsonb) into v_res
      from public.pronosticos where res is null and inicio < now() - interval '2 hours' and inicio > now() - interval '7 days';
    return v_res;

  elsif p_accion = 'resultado' then
    update public.pronosticos set res = p_datos->>'res', marcador = p_datos->>'marcador'
     where evento = p_datos->>'evento' and res is null;
    return 'true'::jsonb;

  elsif p_accion = 'lista' then
    select coalesce(jsonb_agg(to_jsonb(p) order by p.inicio), '[]'::jsonb) into v_res from public.pronosticos p
     where p.inicio > now() - interval '30 hours' and p.inicio < now() + interval '8 days';
    return v_res;

  elsif p_accion = 'excel' then
    -- para el Excel diario del dueño: todo lo calificado (90 días) y lo que viene
    select coalesce(jsonb_agg(to_jsonb(fx) order by fx.inicio), '[]'::jsonb) into v_res from (
      select evento, liga, deporte, modelo, inicio, local, visita, p_local, p_empate, p_visita, datos, mercado, res, marcador, creada
        from public.pronosticos
       where (res is not null and inicio > now() - interval '90 days') or (res is null and inicio > now() - interval '6 hours')) fx;
    return v_res;

  elsif p_accion = 'historial' then
    -- los últimos 200 partidos ya jugados con lo que dijo cada uno
    select coalesce(jsonb_agg(to_jsonb(h) order by h.inicio desc), '[]'::jsonb) into v_res from (
      select evento, liga, deporte, inicio, local, visita, logo_local, logo_visita, p_local, p_empate, p_visita, mercado, res, marcador, datos
        from public.pronosticos where res in ('L', 'E', 'V') and (modelo = 'xG') = (coalesce(p_datos->>'modelo', '') = 'xG')
       order by inicio desc limit coalesce((p_datos->>'n')::int, 200)) h;
    return v_res;

  elsif p_accion = 'duelo' then
    -- Gurú vs Pinnacle en los últimos N partidos (200 por defecto) donde hay probabilidad de los dos
    with u as (
      select deporte,
             case res when 'L' then p_local when 'E' then coalesce(p_empate, 0) else p_visita end as pg,
             case res when 'L' then (mercado->>'L')::numeric when 'E' then coalesce((mercado->>'E')::numeric, 0) else (mercado->>'V')::numeric end as pm,
             greatest(p_local, coalesce(p_empate, 0), p_visita) = case res when 'L' then p_local when 'E' then coalesce(p_empate, 0) else p_visita end as ag,
             greatest((mercado->>'L')::numeric, coalesce((mercado->>'E')::numeric, 0), (mercado->>'V')::numeric)
               = case res when 'L' then (mercado->>'L')::numeric when 'E' then coalesce((mercado->>'E')::numeric, 0) else (mercado->>'V')::numeric end as am
        from public.pronosticos where res in ('L', 'E', 'V') and (modelo = 'xG') = (coalesce(p_datos->>'modelo', '') = 'xG') and mercado ? 'L'
       order by inicio desc limit coalesce((p_datos->>'n')::int, 200))
    select jsonb_build_object(
      'n', count(*), 'aciertos_guru', count(*) filter (where ag), 'aciertos_pinnacle', count(*) filter (where am),
      'guru_mas_cerca', count(*) filter (where pg > pm + 0.005), 'pinnacle_mas_cerca', count(*) filter (where pm > pg + 0.005),
      'empates', count(*) filter (where abs(pg - pm) <= 0.005),
      'logloss_guru', round(avg(-ln(greatest(pg, 0.001))), 4), 'logloss_pinnacle', round(avg(-ln(greatest(pm, 0.001))), 4))
      into v_res from u;
    return v_res;

  elsif p_accion = 'precision' then
    -- aciertos y Brier (0 = perfecto) del gurú contra el mercado (Pinnacle), últimos 60 días
    with b as (
      select deporte,
             case res when 'L' then p_local when 'E' then coalesce(p_empate, 0) else p_visita end as p_res,
             greatest(p_local, coalesce(p_empate, 0), p_visita) = case res when 'L' then p_local when 'E' then coalesce(p_empate, 0) else p_visita end as acierto,
             power(p_local - (res = 'L')::int, 2) + power(coalesce(p_empate, 0) - (res = 'E')::int, 2) + power(p_visita - (res = 'V')::int, 2) as brier,
             case when mercado is not null then
               power(coalesce((mercado->>'L')::numeric, 0) - (res = 'L')::int, 2) + power(coalesce((mercado->>'E')::numeric, 0) - (res = 'E')::int, 2)
               + power(coalesce((mercado->>'V')::numeric, 0) - (res = 'V')::int, 2) end as brier_m,
             case when mercado is not null then
               power(p_local - (res = 'L')::int, 2) + power(coalesce(p_empate, 0) - (res = 'E')::int, 2) + power(p_visita - (res = 'V')::int, 2) end as brier_mm
        from (select * from public.pronosticos where res in ('L', 'E', 'V') and (modelo = 'xG') = (coalesce(p_datos->>'modelo', '') = 'xG') order by inicio desc limit 200) ult)
    select coalesce(jsonb_agg(jsonb_build_object('deporte', deporte, 'n', n, 'aciertos', aciertos, 'brier', brier,
             'con_mercado', con_mercado, 'brier_guru', brier_mm, 'brier_mercado', brier_m)), '[]'::jsonb) into v_res
      from (select deporte, count(*) n, count(*) filter (where acierto) aciertos, round(avg(brier), 4) brier,
                   count(brier_m) con_mercado, round(avg(brier_mm), 4) brier_mm, round(avg(brier_m), 4) brier_m
              from b group by deporte) z;
    return v_res;
  end if;
  raise exception 'acción desconocida: %', p_accion;
end $function$
;

CREATE OR REPLACE FUNCTION public.jugar(p_clave text, p_accion text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_u text := p_datos->>'usuario';
  v_cat jsonb := '{
    "tacos":   {"n":"Tacos","e":"🌮","p":5,"tipo":"comida"},
    "pizza":   {"n":"Pizza","e":"🍕","p":12,"tipo":"comida"},
    "asada":   {"n":"Carne asada","e":"🥩","p":30,"tipo":"comida"},
    "gorra":   {"n":"Gorra","e":"🧢","p":50,"tipo":"cabeza"},
    "bufanda": {"n":"Bufanda","e":"🧣","p":60,"tipo":"cuello"},
    "lentes":  {"n":"Lentes","e":"🕶️","p":80,"tipo":"ojos"},
    "jersey":  {"n":"Jersey de tu equipo","e":"👕","p":150,"tipo":"cuerpo"},
    "tenis":   {"n":"Tenis","e":"👟","p":200,"tipo":"pies"},
    "audif":   {"n":"Audífonos","e":"🎧","p":400,"tipo":"cabeza"},
    "balon":   {"n":"Balón firmado","e":"⚽","p":800,"tipo":"mano"},
    "reloj":   {"n":"Reloj de oro","e":"⌚","p":1500,"tipo":"mano"},
    "corona":  {"n":"Corona","e":"👑","p":10000,"tipo":"cabeza"},
    "copa":    {"n":"Copa del Mundo","e":"🏆","p":50000,"tipo":"mano"},
    "deportivo":{"n":"Auto deportivo","e":"🏎️","p":120000,"tipo":"fondo"},
    "yate":    {"n":"Yate","e":"🛥️","p":250000,"tipo":"fondo"},
    "jet":     {"n":"Jet privado","e":"✈️","p":2000000,"tipo":"fondo"},
    "estadio": {"n":"Estadio propio","e":"🏟️","p":1000000,"tipo":"fondo"},
    "cohete":  {"n":"Cohete","e":"🚀","p":5000000,"tipo":"fondo"},
    "isla":    {"n":"Isla privada","e":"🏝️","p":10000000,"tipo":"fondo"}
  }'::jsonb;
  v_premio jsonb := '{"logos":1,"penales":2,"canasta":2,"gol_campo":3,"tiro_libre":2,"equipodoku":2}'::jsonb;
  v_res jsonb; v_saldo numeric; v_item jsonb; v_hoy numeric; v_monto numeric;
begin
  if not exists(select 1 from privado.secretos where nombre = 'bot' and valor = p_clave) then raise exception 'no autorizado'; end if;
  insert into public.mascota (usuario) values (v_u) on conflict do nothing;
  -- cartera virtual: lo que has ganado en apuestas ganadas (bot y normales) + premios de juegos - compras
  select coalesce((select sum(monto * (cuota - 1)) from public.apuestas where usuario = v_u and resultado = 'gana'), 0)
       + coalesce((select sum(monto) from public.monedas where usuario = v_u), 0) into v_saldo;

  if p_accion = 'estado' then
    select jsonb_build_object('saldo', round(v_saldo, 2), 'catalogo', v_cat,
      'mascota', to_jsonb(m) - 'usuario', 'horas_sin_comer', round(extract(epoch from now() - m.comida) / 3600, 1),
      'ganado_apuestas', coalesce((select round(sum(monto * (cuota - 1)), 2) from public.apuestas where usuario = v_u and resultado = 'gana'), 0),
      'premios_hoy', coalesce((select sum(monto) from public.monedas where usuario = v_u and concepto like 'juego:%' and creada > date_trunc('day', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City'), 0))
      into v_res from public.mascota m where m.usuario = v_u;
    return v_res;

  elsif p_accion = 'comprar' then
    v_item := v_cat->(p_datos->>'item');
    if v_item is null then return jsonb_build_object('error', 'Ese artículo no existe.'); end if;
    if v_saldo < (v_item->>'p')::numeric then return jsonb_build_object('error', 'No te alcanza. ¡A ganar apuestas (o minijuegos)!'); end if;
    if v_item->>'tipo' <> 'comida' and exists(select 1 from public.mascota where usuario = v_u and items ? (p_datos->>'item')) then
      return jsonb_build_object('error', 'Ya lo tienes.');
    end if;
    insert into public.monedas (usuario, concepto, monto) values (v_u, 'compra:' || (p_datos->>'item'), -(v_item->>'p')::numeric);
    if v_item->>'tipo' = 'comida' then
      update public.mascota set comida = now() where usuario = v_u;
    else
      update public.mascota set items = items || to_jsonb(p_datos->>'item'),
        puestos = (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements_text(puestos) x
                    where v_cat->x->>'tipo' <> v_item->>'tipo') || to_jsonb(p_datos->>'item')
       where usuario = v_u;
    end if;
    return jsonb_build_object('ok', true, 'saldo', round(v_saldo - (v_item->>'p')::numeric, 2));

  elsif p_accion = 'poner' then
    -- pone o quita un accesorio que ya tienes (uno por tipo)
    v_item := v_cat->(p_datos->>'item');
    if v_item is null or not exists(select 1 from public.mascota where usuario = v_u and items ? (p_datos->>'item')) then
      return jsonb_build_object('error', 'No lo tienes.');
    end if;
    update public.mascota set puestos = case when puestos ? (p_datos->>'item')
        then (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements_text(puestos) x where x <> p_datos->>'item')
        else (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements_text(puestos) x where v_cat->x->>'tipo' <> v_item->>'tipo') || to_jsonb(p_datos->>'item') end
     where usuario = v_u;
    return 'true'::jsonb;

  elsif p_accion = 'especie' then
    if p_datos->>'especie' not in ('gato', 'perro', 'lagarto', 'tigre', 'pinguino', 'jirafa') then
      return jsonb_build_object('error', 'Ese animal no está.');
    end if;
    -- la primera vez es gratis; después cuesta $1,000,000 virtuales y se pierden los objetos comprados
    if exists(select 1 from public.mascota where usuario = v_u and especie_elegida) then
      if exists(select 1 from public.mascota where usuario = v_u and especie = p_datos->>'especie') then return 'true'::jsonb; end if;
      if v_saldo < 1000000 then return jsonb_build_object('error', 'Cambiar de mascota cuesta $1,000,000 virtuales y no te alcanza.'); end if;
      insert into public.monedas (usuario, concepto, monto) values (v_u, 'cambio_mascota:' || (p_datos->>'especie'), -1000000);
      update public.mascota set especie = p_datos->>'especie', items = '[]'::jsonb, puestos = '[]'::jsonb where usuario = v_u;
      return jsonb_build_object('ok', true, 'costo', 1000000);
    end if;
    update public.mascota set especie = p_datos->>'especie', especie_elegida = true where usuario = v_u;
    return jsonb_build_object('ok', true, 'costo', 0);

  elsif p_accion = 'nombre' then
    update public.mascota set nombre = left(coalesce(nullif(trim(p_datos->>'nombre'), ''), 'Momio'), 20) where usuario = v_u;
    return 'true'::jsonb;

  elsif p_accion = 'premio' then
    if not (v_premio ? (p_datos->>'juego')) then return jsonb_build_object('error', 'juego'); end if;
    select coalesce(sum(monto), 0) into v_hoy from public.monedas where usuario = v_u and concepto like 'juego:%'
       and creada > date_trunc('day', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City';
    v_monto := least(greatest(least((p_datos->>'puntos')::int, 20), 0) * (v_premio->>(p_datos->>'juego'))::numeric, greatest(60 - v_hoy, 0));
    insert into public.monedas (usuario, concepto, monto, puntos) values (v_u, 'juego:' || (p_datos->>'juego'), v_monto, least((p_datos->>'puntos')::int, 20));
    return jsonb_build_object('ganaste', v_monto, 'tope', v_hoy + v_monto >= 60, 'saldo', round(v_saldo + v_monto, 2));

  elsif p_accion = 'logros' then
    -- revisa qué logros ya cumpliste, guarda los nuevos y te da su premio
    with cumple as (
      select l.k, l.premio, l.ok from (values
        ('primera_ganada', 20, (select count(*) from public.apuestas where usuario = v_u and resultado = 'gana') >= 1),
        ('cinco_ganadas', 50, (select count(*) from public.apuestas where usuario = v_u and resultado = 'gana') >= 5),
        ('veinte_ganadas', 150, (select count(*) from public.apuestas where usuario = v_u and resultado = 'gana') >= 20),
        ('clv_10', 100, (select count(*) from public.apuestas where usuario = v_u and clv > 0) >= 10),
        ('quiniela_5', 50, (select count(*) from public.quiniela_picks q join public.quiniela_res r on r.evento = q.evento and r.res = q.pick where q.usuario = v_u and q.liga <> 'lol/worlds') >= 5),
        ('lol_5', 50, (select count(*) from public.quiniela_picks q join public.quiniela_res r on r.evento = q.evento and r.res = q.pick where q.usuario = v_u and q.liga = 'lol/worlds') >= 5),
        ('reto_ganado', 25, exists(select 1 from public.retos where ganador = v_u)),
        ('parlay_practica', 25, exists(select 1 from public.practica where usuario = v_u and tipo = 'parlay' and estado = 'gana')),
        ('penales_perfecto', 30, exists(select 1 from public.monedas where usuario = v_u and concepto = 'juego:penales' and puntos >= 5)),
        ('canasta_perfecta', 30, exists(select 1 from public.monedas where usuario = v_u and concepto = 'juego:canasta' and puntos >= 5)),
        ('gol_campo_perfecto', 40, exists(select 1 from public.monedas where usuario = v_u and concepto = 'juego:gol_campo' and puntos >= 5)),
        ('logos_10', 30, exists(select 1 from public.monedas where usuario = v_u and concepto = 'juego:logos' and puntos >= 10)),
        ('primera_compra', 10, exists(select 1 from public.monedas where usuario = v_u and concepto like 'compra:%')),
        ('millonario', 0, exists(select 1 from public.monedas where usuario = v_u and concepto like 'cambio_mascota:%')
                              or exists(select 1 from public.mascota where usuario = v_u and items ?| array['estadio', 'jet', 'cohete', 'isla'])),
        ('conviene_10', 40, (select count(*) from public.cotizaciones where usuario = v_u) >= 10)
      ) l(k, premio, ok)),
    nuevos as (
      insert into public.logros (usuario, logro) select v_u, k from cumple where ok on conflict do nothing returning logro)
    select jsonb_build_object(
      'nuevos', coalesce((select jsonb_agg(jsonb_build_object('k', n.logro, 'premio', c.premio)) from nuevos n join cumple c on c.k = n.logro), '[]'::jsonb),
      'tengo', coalesce((select jsonb_object_agg(logro, creada) from public.logros where usuario = v_u), '{}'::jsonb)
                 || coalesce((select jsonb_object_agg(logro, now()) from nuevos), '{}'::jsonb),
      'premios', (select jsonb_object_agg(k, premio) from cumple))
      into v_res;
    -- premio en monedas por cada logro nuevo
    insert into public.monedas (usuario, concepto, monto)
    select v_u, 'logro:' || (x->>'k'), (x->>'premio')::numeric from jsonb_array_elements(v_res->'nuevos') x where (x->>'premio')::numeric > 0;
    return v_res;

  elsif p_accion = 'general' then
    -- tabla general entre amigos (sin dinero real): quinielas, retos, logros, minijuegos y mascota
    select coalesce(jsonb_agg(t order by (t->>'puntos')::numeric desc), '[]'::jsonb) into v_res from (
      select jsonb_build_object('nombre', u.nombre, 'yo', u.chat_id = v_u,
        'quiniela', (select count(*) from public.quiniela_picks q join public.quiniela_res r on r.evento = q.evento and r.res = q.pick where q.usuario = u.chat_id),
        'retos', (select count(*) from public.retos where ganador = u.chat_id),
        'logros', (select count(*) from public.logros where usuario = u.chat_id),
        'juegos', coalesce((select sum(m) from (select max(puntos) m from public.monedas where usuario = u.chat_id and concepto like 'juego:%'
                     and creada > now() - interval '7 days' group by concepto) z), 0),
        'mascota', coalesce((select sum((v_cat->x->>'p')::numeric) from public.mascota ma, jsonb_array_elements_text(ma.items) x where ma.usuario = u.chat_id), 0),
        'puntos', 3 * (select count(*) from public.quiniela_picks q join public.quiniela_res r on r.evento = q.evento and r.res = q.pick where q.usuario = u.chat_id)
                  + 5 * (select count(*) from public.retos where ganador = u.chat_id)
                  + 10 * (select count(*) from public.logros where usuario = u.chat_id)
                  + coalesce((select sum(m) from (select max(puntos) m from public.monedas where usuario = u.chat_id and concepto like 'juego:%'
                     and creada > now() - interval '7 days' group by concepto) z), 0)) t
        from public.usuarios u where u.activo) s;
    return v_res;

  elsif p_accion = 'hambrientos' then
    -- mascotas con más de 30 h sin comer (para el aviso por Telegram)
    select coalesce(jsonb_agg(jsonb_build_object('chat_id', m.usuario, 'nombre', m.nombre, 'especie', m.especie,
             'horas', round(extract(epoch from now() - m.comida) / 3600))), '[]'::jsonb)
      into v_res from public.mascota m join public.usuarios u on u.chat_id = m.usuario and u.activo
     where m.especie_elegida and m.comida < now() - interval '30 hours';
    return v_res;

  elsif p_accion = 'ranking' then
    select jsonb_build_object(
      'juegos', coalesce((select jsonb_agg(jsonb_build_object('juego', juego, 'nombre', nombre, 'mejor', mejor, 'yo', yo) order by juego, mejor desc) from (
          select split_part(m.concepto, ':', 2) juego, u.nombre, max(m.puntos) mejor, bool_or(m.usuario = v_u) yo
            from public.monedas m join public.usuarios u on u.chat_id = m.usuario and u.activo
           where m.concepto like 'juego:%' and m.creada > now() - interval '7 days' group by 1, 2) z), '[]'::jsonb),
      'mascotas', coalesce((select jsonb_agg(jsonb_build_object('nombre', u.nombre, 'mascota', ma.nombre, 'items', jsonb_array_length(ma.items),
          'valor', coalesce((select sum((v_cat->x->>'p')::numeric) from jsonb_array_elements_text(ma.items) x), 0), 'yo', u.chat_id = v_u)
          order by coalesce((select sum((v_cat->x->>'p')::numeric) from jsonb_array_elements_text(ma.items) x), 0) desc)
        from public.mascota ma join public.usuarios u on u.chat_id = ma.usuario and u.activo), '[]'::jsonb))
    into v_res;
    return v_res;
  end if;
  raise exception 'acción desconocida: %', p_accion;
end $function$
;

CREATE OR REPLACE FUNCTION public.mas(p_clave text, p_accion text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_u text := p_datos->>'usuario';
  v_res jsonb;
  v_id bigint;
  v_cuota numeric := 1;
  v_n int;
  v_disp numeric;
  v_p public.practica;
begin
  if not exists(select 1 from privado.secretos where nombre = 'bot' and valor = p_clave) then
    raise exception 'no autorizado';
  end if;

  -- ===================== perfil (equipo favorito, banca de práctica)
  if p_accion = 'lineas2' then return public.mas_lineas();
  elsif p_accion = 'clv_pendientes' then
    -- apuestas del bot sin CLV y las líneas de cierre (último escaneo antes del partido) de los últimos 10 días
    select jsonb_build_object(
      'apuestas', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'partido', partido, 'seleccion', seleccion, 'cuota', cuota,
          'creada', creada)) from public.apuestas where cartera = 'bot' and not clv_revisado and creada > now() - interval '10 days'), '[]'::jsonb),
      'cierres', coalesce((select jsonb_agg(c) from (
          select jsonb_build_object('evento', evento, 'mercado', mercado, 'seleccion', seleccion, 'partido', max(partido),
                 'inicio', min(inicio), 'prob', (array_agg(prob order by creada desc))[1]) c
            from public.senales where inicio > now() - interval '10 days' and creada < inicio and prob is not null
           group by evento, mercado, seleccion) z), '[]'::jsonb))
    into v_res;
    return v_res;
  elsif p_accion = 'clv_set' then
    update public.apuestas set prob_cierre = (p_datos->>'prob')::numeric,
           clv = case when p_datos->>'prob' is null then null else round(cuota * (p_datos->>'prob')::numeric - 1, 4) end,
           clv_revisado = true
     where id = (p_datos->>'id')::bigint;
    return 'true'::jsonb;
  elsif p_accion = 'mov_crear' then
    insert into public.movimientos (usuario, tipo, monto, nota, cartera)
    values (v_u, p_datos->>'tipo', (p_datos->>'monto')::numeric, left(coalesce(p_datos->>'nota', ''), 80),
            case when p_datos->>'cartera' = 'libre' then 'libre' else 'bot' end)
    returning jsonb_build_object('id', id, 'neto', public.neto_mov(v_u)) into v_res;
    return v_res;
  elsif p_accion = 'mov_anular' then
    update public.movimientos set anulado = true where id = (p_datos->>'id')::bigint and usuario = v_u and not anulado;
    return jsonb_build_object('neto', public.neto_mov(v_u));
  elsif p_accion = 'movimientos' then
    select jsonb_build_object('neto', public.neto_mov(v_u), 'libre', public.neto_libre(v_u), 'lista', coalesce((select jsonb_agg(to_jsonb(m) order by m.creada desc)
      from public.movimientos m where m.usuario = v_u and not m.anulado), '[]'::jsonb)) into v_res;
    return v_res;
  elsif p_accion = 'perfil' then
    select jsonb_build_object('chat_id', u.chat_id, 'nombre', u.nombre, 'tema', u.tema, 'equipo_fav', u.equipo_fav,
      'practica_banca', u.practica_banca + coalesce((select sum(ganancia) from public.practica p
                         where p.usuario = u.chat_id and p.estado <> 'pendiente' and not p.oculta and p.torneo is null), 0),
      'practica_en_juego', coalesce((select sum(monto) from public.practica p where p.usuario = u.chat_id and p.estado = 'pendiente' and p.torneo is null), 0),
      'amigos', (select coalesce(jsonb_agg(jsonb_build_object('chat_id', x.chat_id, 'nombre', x.nombre) order by x.nombre), '[]'::jsonb)
                   from public.usuarios x where x.activo and x.chat_id <> u.chat_id))
      into v_res from public.usuarios u where u.chat_id = v_u and u.activo;
    return coalesce(v_res, 'null'::jsonb);

  elsif p_accion = 'fav' then
    update public.usuarios set equipo_fav = case when p_datos ? 'equipo' and jsonb_typeof(p_datos->'equipo') = 'object' then p_datos->'equipo' else null end
     where chat_id = v_u and activo returning jsonb_build_object('equipo_fav', equipo_fav) into v_res;
    return coalesce(v_res, 'null'::jsonb);

  elsif p_accion = 'tema' then
    -- diseño de la página de cada quien (colores, fondo, menú, inicio); máximo ~8 KB
    if length(coalesce(p_datos->>'tema', '')) > 8000 then return jsonb_build_object('error', 'Diseño demasiado grande'); end if;
    update public.usuarios set tema = p_datos->'tema' where chat_id = v_u and activo;
    return 'true'::jsonb;

  elsif p_accion = 'favoritos' then
    select coalesce(jsonb_agg(jsonb_build_object('chat_id', chat_id, 'nombre', nombre, 'equipo', equipo_fav)), '[]'::jsonb)
      into v_res from public.usuarios where activo and equipo_fav is not null;
    return v_res;

  elsif p_accion = 'aviso' then
    -- true solo la primera vez (para no avisar dos veces lo mismo)
    insert into privado.avisos (usuario, clave) values (v_u, p_datos->>'clave') on conflict do nothing;
    get diagnostics v_n = row_count;
    return to_jsonb(v_n > 0);

  -- ===================== movimiento de líneas
  elsif p_accion = 'lineas' then
    select coalesce(jsonb_agg(x order by x->>'inicio'), '[]'::jsonb) into v_res from (
      select jsonb_build_object('evento', evento, 'partido', max(partido), 'deporte', max(deporte), 'inicio', min(inicio),
               'mercado', mercado, 'seleccion', seleccion,
               'serie', jsonb_agg(jsonb_build_array(creada, prob) order by creada)) x
        from public.senales
       where inicio > now() - interval '3 hours' and creada > now() - interval '4 days' and prob is not null
       group by evento, mercado, seleccion) t;
    return v_res;

  -- ===================== quiniela
  elsif p_accion = 'quiniela_pick' then
    if (p_datos->>'inicio')::timestamptz <= now() then
      return jsonb_build_object('error', 'Ese partido ya empezó.');
    end if;
    insert into public.quiniela_picks (usuario, evento, liga, partido, inicio, pick)
    values (v_u, p_datos->>'evento', coalesce(p_datos->>'liga', 'soccer/mex.1'), left(coalesce(p_datos->>'partido', ''), 120),
            (p_datos->>'inicio')::timestamptz, p_datos->>'pick')
    on conflict (usuario, evento) do update set pick = excluded.pick, creada = now()
      where public.quiniela_picks.inicio > now();
    return 'true'::jsonb;

  elsif p_accion = 'quiniela' then
    -- picks de todos (solo se ven los de otros cuando el partido ya empezó), resultados y tabla
    select jsonb_build_object(
      'picks', coalesce((select jsonb_agg(jsonb_build_object('usuario', q.usuario, 'nombre', u.nombre, 'evento', q.evento, 'partido', q.partido, 'inicio', q.inicio, 'mio', q.usuario = v_u,
                 'pick', case when q.usuario = v_u or q.inicio <= now() then q.pick else null end))
               from public.quiniela_picks q join public.usuarios u on u.chat_id = q.usuario and u.activo
              where q.inicio > now() - interval '10 days' and q.liga <> 'lol/worlds'), '[]'::jsonb),
      'res', coalesce((select jsonb_object_agg(r.evento, jsonb_build_object('res', r.res, 'marcador', r.marcador))
               from public.quiniela_res r where r.guardado > now() - interval '12 days'), '{}'::jsonb),
      'tabla', coalesce((select jsonb_agg(t order by (t->>'puntos')::int desc, (t->>'jugados')::int) from (
               select jsonb_build_object('nombre', u.nombre, 'yo', u.chat_id = v_u,
                        'puntos', count(*) filter (where r.res = q.pick), 'jugados', count(r.evento)) t
                 from public.quiniela_picks q join public.usuarios u on u.chat_id = q.usuario and u.activo
                 left join public.quiniela_res r on r.evento = q.evento
                where q.inicio > now() - interval '10 days' and q.liga <> 'lol/worlds'
                group by u.chat_id, u.nombre) s), '[]'::jsonb))
      into v_res;
    return v_res;

  elsif p_accion = 'lol_quiniela' then
    -- pick'em del Mundial de LoL: picks (los de otros se ven cuando empieza la serie), resultados y tabla
    select jsonb_build_object(
      'picks', coalesce((select jsonb_agg(jsonb_build_object('nombre', u.nombre, 'evento', q.evento, 'mio', q.usuario = v_u,
                 'pick', case when q.usuario = v_u or q.inicio <= now() then q.pick else null end))
               from public.quiniela_picks q join public.usuarios u on u.chat_id = q.usuario and u.activo where q.liga = 'lol/worlds'), '[]'::jsonb),
      'res', coalesce((select jsonb_object_agg(r.evento, r.res) from public.quiniela_res r where r.evento like 'lol:%'), '{}'::jsonb),
      'tabla', coalesce((select jsonb_agg(t order by (t->>'puntos')::int desc, (t->>'jugados')::int) from (
               select jsonb_build_object('nombre', u.nombre, 'yo', u.chat_id = v_u,
                        'puntos', count(*) filter (where r.res = q.pick), 'jugados', count(r.evento)) t
                 from public.quiniela_picks q join public.usuarios u on u.chat_id = q.usuario and u.activo
                 left join public.quiniela_res r on r.evento = q.evento
                where q.liga = 'lol/worlds' group by u.chat_id, u.nombre) s), '[]'::jsonb))
      into v_res;
    return v_res;

  elsif p_accion = 'quiniela_pendientes' then
    select coalesce(jsonb_agg(distinct jsonb_build_object('evento', q.evento, 'liga', q.liga, 'inicio', q.inicio)), '[]'::jsonb)
      into v_res from public.quiniela_picks q
     where q.inicio < now() - interval '100 minutes' and q.inicio > now() - interval '5 days'
       and not exists (select 1 from public.quiniela_res r where r.evento = q.evento);
    return v_res;

  elsif p_accion = 'quiniela_res' then
    insert into public.quiniela_res (evento, res, marcador) values (p_datos->>'evento', p_datos->>'res', p_datos->>'marcador')
    on conflict (evento) do nothing;
    return 'true'::jsonb;

  -- ===================== retos 1 vs 1
  elsif p_accion = 'reto_crear' then
    if (p_datos->>'inicio')::timestamptz <= now() then return jsonb_build_object('error', 'Ese partido ya empezó.'); end if;
    if not exists(select 1 from public.usuarios where chat_id = p_datos->>'rival' and activo) or p_datos->>'rival' = v_u then
      return jsonb_build_object('error', 'Elige a un amigo que tenga acceso.');
    end if;
    insert into public.retos (retador, rival, evento, liga, partido, inicio, local, visita, logo_local, logo_visita, lado, premio)
    values (v_u, p_datos->>'rival', p_datos->>'evento', p_datos->>'liga', left(p_datos->>'partido', 120),
            (p_datos->>'inicio')::timestamptz, p_datos->>'local', p_datos->>'visita', p_datos->>'logo_local', p_datos->>'logo_visita',
            p_datos->>'lado', left(coalesce(p_datos->>'premio', ''), 80))
    returning jsonb_build_object('id', id, 'retador_nombre', (select nombre from public.usuarios where chat_id = v_u)) into v_res;
    return v_res;

  elsif p_accion = 'reto_responder' then
    update public.retos set estado = case when (p_datos->>'acepta')::boolean then 'aceptado' else 'rechazado' end
     where id = (p_datos->>'id')::bigint and rival = v_u and estado = 'pendiente' and inicio > now()
    returning to_jsonb(retos.*) || jsonb_build_object('rival_nombre', (select nombre from public.usuarios where chat_id = v_u)) into v_res;
    return coalesce(v_res, 'null'::jsonb);

  elsif p_accion = 'reto_cancelar' then
    update public.retos set estado = 'cancelado' where id = (p_datos->>'id')::bigint and retador = v_u and estado = 'pendiente'
    returning jsonb_build_object('id', id) into v_res;
    return coalesce(v_res, 'null'::jsonb);

  elsif p_accion = 'retos' then
    select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object(
             'retador_nombre', (select nombre from public.usuarios where chat_id = r.retador),
             'rival_nombre', (select nombre from public.usuarios where chat_id = r.rival)) order by r.creada desc), '[]'::jsonb)
      into v_res from public.retos r
     where (r.retador = v_u or r.rival = v_u) and r.creada > now() - interval '30 days' and r.estado <> 'cancelado';
    return v_res;

  elsif p_accion = 'retos_abiertos' then
    select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) into v_res from public.retos r
     where r.estado = 'aceptado' and r.inicio < now() - interval '90 minutes';
    -- los pendientes que nadie aceptó antes del partido se cancelan
    update public.retos set estado = 'cancelado' where estado = 'pendiente' and inicio <= now();
    return v_res;

  elsif p_accion = 'reto_cerrar' then
    update public.retos set estado = 'terminado', ganador = p_datos->>'ganador', marcador = p_datos->>'marcador'
     where id = (p_datos->>'id')::bigint and estado = 'aceptado'
    returning to_jsonb(retos.*) || jsonb_build_object(
      'retador_nombre', (select nombre from public.usuarios where chat_id = retos.retador),
      'rival_nombre', (select nombre from public.usuarios where chat_id = retos.rival)) into v_res;
    return coalesce(v_res, 'null'::jsonb);

  -- ===================== modo práctica
  elsif p_accion = 'practica_crear' then
    select count(*), coalesce(exp(sum(ln(minima))), 1) into v_n, v_cuota
      from public.senales where id in (select (jsonb_array_elements_text(p_datos->'senales'))::bigint)
       and inicio > now() and minima > 1;
    if v_n = 0 or v_n <> jsonb_array_length(p_datos->'senales') then
      return jsonb_build_object('error', 'Alguna selección ya empezó o no está disponible.');
    end if;
    if v_n > 1 and (select count(distinct evento) from public.senales
                     where id in (select (jsonb_array_elements_text(p_datos->'senales'))::bigint)) <> v_n then
      return jsonb_build_object('error', 'En un parlay no puedes repetir partido.');
    end if;
    select (p->>'practica_banca')::numeric - (p->>'practica_en_juego')::numeric into v_disp
      from (select public.mas(p_clave, 'perfil', jsonb_build_object('usuario', v_u)) p) z;
    if (p_datos->>'monto')::numeric > coalesce(v_disp, 0) then
      return jsonb_build_object('error', 'No te alcanza la banca de práctica.');
    end if;
    insert into public.practica (usuario, tipo, monto, cuota)
    values (v_u, case when v_n > 1 then 'parlay' else 'simple' end, (p_datos->>'monto')::numeric, round(v_cuota, 3))
    returning id into v_id;
    insert into public.practica_piernas (practica_id, senal_id, evento, partido, deporte, inicio, mercado, seleccion, cuota)
    select v_id, id, evento, partido, deporte, inicio, mercado, seleccion, minima
      from public.senales where id in (select (jsonb_array_elements_text(p_datos->'senales'))::bigint);
    return jsonb_build_object('id', v_id, 'cuota', round(v_cuota, 3));

  elsif p_accion = 'practica' then
    select coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object('piernas',
             (select jsonb_agg(to_jsonb(g) order by g.inicio) from public.practica_piernas g where g.practica_id = p.id))
             order by p.creada desc), '[]'::jsonb)
      into v_res from public.practica p
     where p.usuario = v_u and not p.oculta and p.torneo is null and (p.estado = 'pendiente' or p.cerrada > now() - interval '7 days');
    return v_res;

  elsif p_accion = 'practica_pendientes' then
    select coalesce(jsonb_agg(to_jsonb(g)), '[]'::jsonb) into v_res from public.practica_piernas g
      join public.practica p on p.id = g.practica_id and p.estado = 'pendiente'
     where g.resultado = 'pendiente' and g.inicio < now() - interval '100 minutes' and g.inicio > now() - interval '5 days';
    return v_res;

  elsif p_accion = 'practica_pierna' then
    update public.practica_piernas set resultado = p_datos->>'resultado', marcador = left(p_datos->>'marcador', 120)
     where id = (p_datos->>'id')::bigint and resultado = 'pendiente' returning practica_id into v_id;
    if v_id is null then return 'null'::jsonb; end if;
    if not exists(select 1 from public.practica_piernas where practica_id = v_id and resultado = 'pendiente')
       or exists(select 1 from public.practica_piernas where practica_id = v_id and resultado = 'pierde') then
      update public.practica p set
        estado = case when exists(select 1 from public.practica_piernas where practica_id = v_id and resultado = 'pierde') then 'pierde'
                      when not exists(select 1 from public.practica_piernas where practica_id = v_id and resultado = 'gana') then 'nula'
                      else 'gana' end,
        cerrada = now()
       where p.id = v_id and p.estado = 'pendiente' returning * into v_p;
      if v_p.id is not null then
        update public.practica set ganancia = case v_p.estado
            when 'pierde' then -v_p.monto
            when 'nula' then 0
            else v_p.monto * (coalesce((select exp(sum(ln(cuota))) from public.practica_piernas
                                         where practica_id = v_id and resultado = 'gana'), 1) - 1) end
         where id = v_id;
        return (select to_jsonb(p) from public.practica p where p.id = v_id);
      end if;
    end if;
    return 'true'::jsonb;

  elsif p_accion = 'practica_reiniciar' then
    update public.practica set oculta = true where usuario = v_u and estado <> 'pendiente';
    update public.usuarios set practica_banca = 1000 where chat_id = v_u;
    return 'true'::jsonb;

  -- ===================== respaldo mensual
  elsif p_accion = 'respaldo' then
    select coalesce(jsonb_agg(jsonb_build_object('chat_id', u.chat_id, 'nombre', u.nombre,
             'apuestas', coalesce((select jsonb_agg(to_jsonb(a) - 'descartados' - 'evento' order by a.creada)
                                     from public.apuestas a where a.usuario = u.chat_id), '[]'::jsonb))), '[]'::jsonb)
      into v_res from public.usuarios u where u.activo;
    return v_res;
  end if;

  raise exception 'acción desconocida: %', p_accion;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.mas_lineas()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(x order by x->>'inicio'), '[]'::jsonb) from (
    select jsonb_build_object('evento', evento, 'partido', max(partido), 'deporte', max(deporte), 'inicio', min(inicio),
             'mercado', mercado, 'seleccion', seleccion,
             'id', (array_agg(id order by creada desc))[1], 'minima', (array_agg(minima order by creada desc))[1],
             'pin', (array_agg(pin order by creada desc) filter (where pin is not null))[1],
             'minima_pa', (array_agg(minima_pa order by creada desc))[1], 'poly', (array_agg(poly order by creada desc))[1],
             'serie', jsonb_agg(jsonb_build_array(creada, prob) order by creada)) x
      from public.senales
     where inicio > now() - interval '3 hours' and creada > now() - interval '4 days' and prob is not null
     group by evento, mercado, seleccion) t
$function$
;

CREATE OR REPLACE FUNCTION public.melate(p_clave text, p_accion text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_res jsonb; f jsonb;
begin
  if not exists(select 1 from privado.secretos where nombre = 'bot' and valor = p_clave) then raise exception 'no autorizado'; end if;

  if p_accion = 'guardar' then
    -- pronósticos de cada teoría para el PRÓXIMO sorteo (si ya existen no se tocan: no se puede "corregir" después)
    for f in select * from jsonb_array_elements(coalesce(p_datos->'filas', '[]'::jsonb)) loop
      insert into public.melate_registro (juego, concurso, teoria, combo)
      values (f->>'juego', (f->>'concurso')::int, f->>'teoria', array(select jsonb_array_elements_text(f->'combo')::int))
      on conflict (juego, concurso, teoria) do nothing;
    end loop;
    return 'true'::jsonb;

  elsif p_accion = 'calificar' then
    -- resultados oficiales: califica los pronósticos de ese concurso
    for f in select * from jsonb_array_elements(coalesce(p_datos->'sorteos', '[]'::jsonb)) loop
      update public.melate_registro r set
        salio = array(select jsonb_array_elements_text(f->'nums')::int),
        adicional = nullif((f->>'adicional')::int, 0),
        fecha_sorteo = (f->>'fecha')::date,
        aciertos = (select count(*) from unnest(r.combo) x where x = any(array(select jsonb_array_elements_text(f->'nums')::int))),
        con_adicional = nullif((f->>'adicional')::int, 0) = any(r.combo),
        -- cuenta solo si se guardó antes del sorteo (los sorteos son en la noche, hora de CDMX)
        a_tiempo = r.creado < (((f->>'fecha')::date + time '19:00') at time zone 'America/Mexico_City'),
        calificado = now()
      where r.juego = f->>'juego' and r.concurso = (f->>'concurso')::int and r.calificado is null;
    end loop;
    return 'true'::jsonb;

  elsif p_accion = 'progol_guardar' then
    -- las probabilidades se pueden actualizar hasta que empieza el primer partido; después quedan congeladas
    insert into public.progol (juego, concurso, datos) values (coalesce(p_datos->>'juego', 'progol'), (p_datos->>'concurso')::int, p_datos->'datos')
    on conflict (juego, concurso) do update set datos = excluded.datos, actualizado = now()
      where now() < coalesce((public.progol.datos->>'cierre')::timestamptz, now() + interval '1 day');
    return 'true'::jsonb;

  elsif p_accion = 'progol_resultados' then
    for f in select * from jsonb_array_elements(coalesce(p_datos->'concursos', '[]'::jsonb)) loop
      update public.progol set resultados = coalesce(resultados, '{}'::jsonb) || coalesce(f->'resultados', jsonb_build_object('progol', f->'progol', 'revancha', f->'revancha')), actualizado = now()
       where juego = coalesce(f->>'juego', 'progol') and concurso = (f->>'concurso')::int;
    end loop;
    return 'true'::jsonb;

  elsif p_accion = 'progol_ver' then
    select coalesce(jsonb_agg(jsonb_build_object('juego', juego, 'concurso', concurso, 'datos', datos, 'resultados', resultados, 'creado', creado, 'actualizado', actualizado)
           order by juego, concurso desc), '[]'::jsonb) into v_res
      from (select *, row_number() over (partition by juego order by concurso desc) rn from public.progol) x where rn <= 30;
    return v_res;

  elsif p_accion = 'ver' then
    select jsonb_build_object(
      'resumen', coalesce((select jsonb_agg(x order by x->>'teoria') from (
          select jsonb_build_object('teoria', teoria, 'sorteos', count(*),
            'a0', count(*) filter (where aciertos = 0), 'a1', count(*) filter (where aciertos = 1), 'a2', count(*) filter (where aciertos = 2),
            'a3', count(*) filter (where aciertos = 3), 'a4', count(*) filter (where aciertos = 4), 'a5', count(*) filter (where aciertos = 5),
            'a6', count(*) filter (where aciertos = 6), 'prom', round(avg(aciertos), 3), 'mejor', max(aciertos)) x
          from public.melate_registro where juego = p_datos->>'juego' and calificado is not null and a_tiempo group by teoria) t), '[]'::jsonb),
      'sorteos', coalesce((select jsonb_agg(s order by (s->>'concurso')::int desc) from (
          select jsonb_build_object('concurso', concurso, 'fecha', max(fecha_sorteo), 'salio', (jsonb_agg(to_jsonb(salio)) filter (where salio is not null))->0, 'adicional', max(adicional),
            'creado', min(creado), 'calificado', bool_and(calificado is not null), 'a_tiempo', bool_and(coalesce(a_tiempo, true)),
            'teorias', jsonb_agg(jsonb_build_object('teoria', teoria, 'combo', combo, 'aciertos', aciertos, 'adic', con_adicional) order by teoria)) s
          from public.melate_registro where juego = p_datos->>'juego' group by concurso order by concurso desc limit 40) q), '[]'::jsonb)
    ) into v_res;
    return v_res;
  end if;
  raise exception 'acción desconocida: %', p_accion;
end; $function$
;

CREATE OR REPLACE FUNCTION public.neto_libre(u text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('depositado', coalesce(sum(monto) filter (where tipo = 'deposito'), 0),
                            'retirado', coalesce(sum(monto) filter (where tipo = 'retiro'), 0))
    from public.movimientos where usuario = u and not anulado and cartera = 'libre'
$function$
;

CREATE OR REPLACE FUNCTION public.neto_mov(u text)
 RETURNS numeric
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(sum(case tipo when 'deposito' then monto else -monto end), 0) from public.movimientos where usuario = u and not anulado and cartera = 'bot'
$function$
;

CREATE OR REPLACE FUNCTION public.nexo_beta_bitacora(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid;
begin
  perform privado.nexo_v1_comprobar(p_respaldo);
  select s.auth_id into actor from privado.nexo_beta_sesiones s
    join auth.users a on a.id=s.auth_id and a.deleted_at is null and a.email_confirmed_at is not null
    join privado.nexo_beta_invitados g on g.auth_id=s.auth_id and g.suspendida is null
    join privado.nexo_beta_bitacora_permisos p on p.auth_id=s.auth_id and p.activo
    where s.hash=encode(extensions.digest(coalesce(p_datos->>'token',''),'sha256'),'hex')
      and s.vence>now() for share of g,p;
  if not found then raise exception 'Bitácora de invitado no autorizada.' using errcode='42501'; end if;
  if p_accion='permiso' then
    return to_jsonb(exists(select from privado.nexo_fase8_bitacora_permisos
      where titular=actor and capacidad='leer' and activo));
  end if;
  return privado.nexo_fase8_bitacora_operar(actor,p_accion,p_datos);
end $function$
;

CREATE OR REPLACE FUNCTION public.nexo_fase5_avisos(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := privado.social_actor(p_datos,p_respaldo);
  aviso text := p_datos->>'id';
  historico jsonb;
  sociales bigint;
begin
  if p_accion='bandeja_leer' and aviso like 'social:%' then
    perform privado.social_permiso(actor,'bandeja_leer');
    update privado.social_avisos a set leido=now()
      where a.id=substring(aviso from 8)::uuid and a.destino=actor and a.leido is null and privado.social_aviso_visible(a);
    return '{"ok":true}'::jsonb;
  end if;
  historico := privado.nexo_fase5_avisos(p_accion,p_datos,p_respaldo);
  if p_accion='bandeja_leer_todo' then
    update privado.social_avisos a set leido=now()
      where a.destino=actor and a.leido is null and privado.social_aviso_visible(a);
  elsif p_accion in ('bandeja','bandeja_n') then
    select count(*) into sociales from privado.social_avisos a
      where a.destino=actor and a.leido is null and a.creado>now()-interval '30 days' and privado.social_aviso_visible(a);
    if p_accion='bandeja_n' then return jsonb_build_object('n',(historico->>'n')::bigint+sociales); end if;
    return historico || jsonb_build_object(
      'no_leidas',(historico->>'no_leidas')::bigint+sociales,
      'lista',(with registros as (
        select jsonb_build_object('id','social:'||a.id,'tipo','comunidad','social_tipo',a.tipo,'creado',a.creado,'leido',a.leido,
          'titulo',case a.tipo when 'seguidor' then 'Tienes un nuevo seguidor'
            when 'solicitud' then 'Tienes una solicitud de seguimiento'
            when 'seguimiento_aceptado' then 'Aceptaron tu solicitud de seguimiento'
            when 'respuesta' then 'Respondieron a tu comentario' else 'Comentaron tu publicación' end,
          'url',case when a.tipo in ('comentario','respuesta') then '#comunidad' else '#perfil' end) as aviso
        from privado.social_avisos a where a.destino=actor and privado.social_aviso_visible(a)
        order by a.creado desc,a.id desc limit 80
      ), total as (
        select r.aviso from registros r union all select value from jsonb_array_elements(historico->'lista')
      ), visibles as (
        select t.aviso as fila from total t order by (t.aviso->>'creado')::timestamptz desc,t.aviso->>'id' limit 80
      ) select coalesce(jsonb_agg(v.fila order by (v.fila->>'creado')::timestamptz desc,v.fila->>'id'),'[]'::jsonb) from visibles v));
  end if;
  return historico;
end $function$
;

CREATE OR REPLACE FUNCTION public.nexo_fase5_comentarios(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := privado.social_actor(p_datos,p_respaldo);
  post uuid := (p_datos->>'publicacion')::uuid;
  v_padre uuid := (p_datos->>'padre')::uuid;
  id_comentario uuid := (p_datos->>'id')::uuid;
  autor_post uuid;
  autor_padre uuid;
  ultimo record;
  resultado jsonb;
begin
  select p.autor into autor_post from privado.nexo_fase5_publicaciones p
    where p.id=post and privado.social_visible(actor,p) for share;
  if not found then raise exception 'Hilo no disponible.' using errcode='42501'; end if;
  if v_padre is not null then
    select r.autor into autor_padre from privado.nexo_fase5_comentarios r
      where r.publicacion=post and r.id=v_padre and r.padre is null and privado.social_comentario_visible(actor,r) for share;
    if not found then raise exception 'Hilo no disponible.' using errcode='42501'; end if;
  end if;
  if p_accion='comentarios_nexo' then
    select * into ultimo from privado.social_cursor(p_datos->'cursor');
    return (with pagina as (
      select m.id,m.texto,m.creada,m.autor=actor mio,coalesce(i.nombre,'Tú') autor,i.id autor_id
      from privado.nexo_fase5_comentarios m left join privado.social_identidades i on i.auth_id=m.autor
      where m.publicacion=post and m.padre is not distinct from v_padre and m.archivada is null
        and privado.social_comentario_visible(actor,m)
        and (ultimo.id is null or (m.creada,m.id)>(ultimo.fecha,ultimo.id))
      order by m.creada,m.id limit 21
    ), visibles as (select * from pagina order by creada,id limit 20)
    select jsonb_build_object('lista',coalesce((select jsonb_agg(to_jsonb(v) order by v.creada,v.id) from visibles v),'[]'::jsonb),
      'siguiente',case when (select count(*) from pagina)>20 then
        (select jsonb_build_object('id',v.id,'creada',privado.social_fecha(v.creada)) from visibles v order by v.creada desc,v.id desc limit 1) end,
      'comentar',exists (select from privado.social_identidades i join privado.nexo_fase5_permisos a using(auth_id)
        where i.auth_id=actor and a.activo and a.capacidad='comentar'),
      'archivar',exists (select from privado.social_identidades i join privado.nexo_fase5_permisos a using(auth_id)
        where i.auth_id=actor and a.activo and a.capacidad='archivar_comentario'),
      'reportar',exists (select from privado.social_identidades i join privado.nexo_fase5_permisos a using(auth_id)
        where i.auth_id=actor and a.activo and a.capacidad='social_reportar')));
  end if;
  if not exists (select from privado.social_identidades where auth_id=actor) then raise exception 'Activa tu perfil social primero.' using errcode='42501'; end if;
  resultado := privado.nexo_fase5_comentarios(p_accion,p_datos,p_respaldo);
  if p_accion='comentar' and resultado ? 'id' then
    perform privado.social_avisa(autor_post,actor,case when autor_post=autor_padre then 'respuesta' else 'comentario' end,id_comentario);
    if autor_padre is not null and autor_padre<>autor_post then perform privado.social_avisa(autor_padre,actor,'respuesta',id_comentario); end if;
  end if;
  return resultado;
end $function$
;

CREATE OR REPLACE FUNCTION public.nexo_fase5_medios(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_auth uuid;
  v_cambio jsonb := p_datos->'cambio';
  v_base64 text;
begin
  -- Reuse the established approval, verified identity and session lock.
  perform public.nexo_fase5_personal('leer', p_datos, p_respaldo);
  select auth_id into strict v_auth from privado.nexo_v1_sesiones
    where token_hash = encode(extensions.digest(p_datos->>'token', 'sha256'), 'hex');

  if p_accion = 'leer' then
    return (select coalesce(jsonb_object_agg(clase, case when jpeg is null then null
      else 'data:image/jpeg;base64,' || replace(encode(jpeg, 'base64'), chr(10), '') end), '{}'::jsonb)
      from privado.nexo_fase5_medios where auth_id = v_auth);
  end if;
  if p_accion not in ('avatar', 'portada') then
    raise exception 'Operación de imagen inválida.' using errcode = '22023';
  end if;
  perform 1 from privado.nexo_fase5_permisos
    where auth_id = v_auth and capacidad = p_accion and activo for share;
  if not found then raise exception 'Escritura deshabilitada para esta cuenta.' using errcode = '42501'; end if;
  if v_cambio is null or jsonb_typeof(v_cambio) not in ('null', 'string') then
    raise exception 'Imagen inválida.' using errcode = '22023';
  end if;
  if v_cambio <> 'null'::jsonb then
    v_base64 := v_cambio #>> '{}';
    if length(v_base64) > 253336 or v_base64 !~ '^[a-zA-Z0-9+/]+={0,2}$' or length(v_base64) % 4 <> 0 then
      raise exception 'Imagen inválida.' using errcode = '22023';
    end if;
  end if;
  insert into privado.nexo_fase5_medios(auth_id, clase, jpeg)
    values (v_auth, p_accion, decode(v_base64, 'base64'))
  on conflict (auth_id, clase) do update set jpeg = excluded.jpeg;
  return jsonb_build_object('ok', true);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.nexo_fase5_personal(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_auth uuid;
  v_token text := p_datos->>'token';
  v_cambio jsonb := p_datos->'cambio';
  v_equipo jsonb;
  v_lista jsonb;
begin
  perform privado.nexo_v1_comprobar(p_respaldo);
  if v_token is null or v_token !~ '^[0-9a-f]{64}$' then
    raise exception 'Sesión no válida.' using errcode = '42501';
  end if;

  select s.auth_id into v_auth
  from privado.nexo_v1_sesiones s
  join privado.nexo_v1_cuentas c on c.auth_id = s.auth_id
  join auth.users a on a.id = s.auth_id and a.email_confirmed_at is not null and a.deleted_at is null
  join public.usuarios u on u.chat_id = c.usuario and u.activo
  where s.token_hash = encode(extensions.digest(v_token, 'sha256'), 'hex') and s.expira > now()
  for share of s;
  if v_auth is null then raise exception 'Sesión no válida.' using errcode = '42501'; end if;

  if p_accion = 'leer' then
    return jsonb_build_object(
      'capacidades', (select coalesce(jsonb_agg(capacidad order by capacidad), '[]'::jsonb)
                      from privado.nexo_fase5_permisos where auth_id = v_auth and activo),
      'personal', (select jsonb_build_object('perfil', perfil, 'tema', tema)
                    || case when equipo is null then '{}'::jsonb else jsonb_build_object('equipo_fav', equipo) end
                   from privado.nexo_fase5_personal where auth_id = v_auth)
    );
  end if;

  -- El bloqueo serializa la retirada del permiso con la escritura ya iniciada.
  perform 1 from privado.nexo_fase5_permisos
    where auth_id = v_auth and capacidad = p_accion and activo for share;
  if not found then raise exception 'Escritura deshabilitada para esta cuenta.' using errcode = '42501'; end if;

  case p_accion
    when 'perfil_texto' then
      if jsonb_typeof(v_cambio) is distinct from 'object'
        or (v_cambio - array['nombre', 'bio', 'frase']) <> '{}'::jsonb
        or jsonb_typeof(v_cambio->'nombre') is distinct from 'string'
        or char_length(btrim(v_cambio->>'nombre')) not between 2 and 50
        or jsonb_typeof(v_cambio->'bio') is distinct from 'string' or char_length(v_cambio->>'bio') > 140
        or jsonb_typeof(v_cambio->'frase') is distinct from 'string' or char_length(v_cambio->>'frase') > 40 then
        raise exception 'Texto de perfil inválido.' using errcode = '22023';
      end if;
      insert into privado.nexo_fase5_personal(auth_id, perfil)
        values (v_auth, jsonb_set(v_cambio, '{nombre}', to_jsonb(btrim(v_cambio->>'nombre'))))
      on conflict (auth_id) do update set perfil = excluded.perfil, actualizado = now();
    when 'tema' then
      if jsonb_typeof(v_cambio) is distinct from 'object' or v_cambio = '{}'::jsonb
        or octet_length(v_cambio::text) > 8000
        or (v_cambio - array['estilo', 'preset', 'acento', 'modo', 'fondo', 'fuerza', 'letra',
                              'esquinas', 'favs', 'ocultos', 'inicio', 'inicioOcultas']) <> '{}'::jsonb then
        raise exception 'Preferencias inválidas.' using errcode = '22023';
      end if;
      if (v_cambio ? 'estilo' and not coalesce(v_cambio->>'estilo' in ('clasico','libreta','estadio','estampas'), false))
        or (v_cambio ? 'preset' and not coalesce(v_cambio->>'preset' in
          ('original','editorial','estadio','minimal','neon','equipo','clasico','retro','propio'), false))
        or (v_cambio ? 'modo' and not coalesce(v_cambio->>'modo' in ('auto','claro','oscuro'), false))
        or (v_cambio ? 'fuerza' and (jsonb_typeof(v_cambio->'fuerza') <> 'number' or v_cambio->>'fuerza' !~ '^(100|[0-9]{1,2})$'))
        or (v_cambio ? 'letra' and not coalesce(v_cambio->>'letra' in ('chica','normal','grande'), false))
        or (v_cambio ? 'esquinas' and not coalesce(v_cambio->>'esquinas' in ('redondas','cuadradas'), false))
        or (v_cambio ? 'acento' and v_cambio->'acento' <> 'null'::jsonb and v_cambio->>'acento' !~ '^#[0-9a-fA-F]{6}$')
        or (v_cambio ? 'fondo' and (jsonb_typeof(v_cambio->'fondo') <> 'object'
          or not coalesce(v_cambio->'fondo'->>'tipo' in ('ninguno','degradado','club','escudo','galeria'), false)
          or ((v_cambio->'fondo') - array['tipo','foto','nombre','credito']) <> '{}'::jsonb
          or ((v_cambio->'fondo') ? 'foto' and not coalesce(v_cambio->'fondo'->>'foto' ~ '^https://(upload\.wikimedia\.org|([a-z0-9-]+\.)?espncdn\.com)/[a-zA-Z0-9./_%?=&~:+@,()-]+$', false))))
        or (v_cambio ? 'favs' and jsonb_typeof(v_cambio->'favs') <> 'array')
        or (v_cambio ? 'ocultos' and jsonb_typeof(v_cambio->'ocultos') <> 'array')
        or (v_cambio ? 'inicio' and jsonb_typeof(v_cambio->'inicio') not in ('array','null'))
        or (v_cambio ? 'inicioOcultas' and jsonb_typeof(v_cambio->'inicioOcultas') <> 'array') then
        raise exception 'Preferencias inválidas.' using errcode = '22023';
      end if;
      for v_lista in select value from jsonb_each(v_cambio)
        where key in ('favs','ocultos','inicio','inicioOcultas') and jsonb_typeof(value) = 'array'
      loop
        if jsonb_array_length(v_lista) > 60 or exists (
          select from jsonb_array_elements(v_lista) as e(value)
          where jsonb_typeof(e.value) <> 'string' or (e.value #>> '{}') !~ '^[a-z][a-z0-9_-]{0,29}$'
        ) then raise exception 'Lista de preferencias inválida.' using errcode = '22023'; end if;
      end loop;
      insert into privado.nexo_fase5_personal as p(auth_id, tema) values (v_auth, v_cambio)
      on conflict (auth_id) do update set tema = p.tema || excluded.tema, actualizado = now();
    when 'fav' then
      v_equipo := v_cambio;
      if v_equipo is null or (v_equipo <> 'null'::jsonb and (
        jsonb_typeof(v_equipo) <> 'object' or octet_length(v_equipo::text) > 4096
        or not coalesce(v_equipo->>'k' ~ '^[0-9]{1,3}\.[0-9]{1,16}$', false)
        or not coalesce(v_equipo->>'id' = split_part(v_equipo->>'k', '.', 2), false)
        or not coalesce(v_equipo->>'ruta' ~ '^[a-z0-9.-]+/[a-z0-9.-]+$', false)
        or not coalesce(v_equipo->>'intensidad' in ('poco','mucho'), false)
      )) then raise exception 'Equipo inválido.' using errcode = '22023'; end if;
      insert into privado.nexo_fase5_personal(auth_id, equipo) values (v_auth, v_equipo)
      on conflict (auth_id) do update set equipo = excluded.equipo, actualizado = now();
      return jsonb_build_object('equipo_fav', v_equipo);
    else
      raise exception 'Operación personal desconocida.' using errcode = '22023';
  end case;
  return jsonb_build_object('ok', true);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.nexo_fase5_publicaciones(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := privado.social_actor(p_datos,p_respaldo);
  modo text := coalesce(p_datos->>'modo','cronologico');
  v_perfil uuid := nullif(p_datos->>'perfil','')::uuid;
  ultimo record;
begin
  if p_accion <> 'publicaciones_nexo' then
    if not exists (select from privado.social_identidades where auth_id=actor) then
      raise exception 'Activa tu perfil social primero.' using errcode='42501';
    end if;
    return privado.nexo_fase5_publicaciones(p_accion,p_datos,p_respaldo);
  end if;
  if modo not in ('cronologico','seguidos','guardados','perfil') or (modo='perfil' and v_perfil is null) then
    raise exception 'Filtro inválido.' using errcode='22023';
  end if;
  select * into ultimo from privado.social_cursor(p_datos->'cursor');
  return (with pagina as (
    select p.id,p.texto,p.enlace,p.visibilidad,p.creada,p.version,p.autor=actor mio,
      coalesce(i.nombre,nullif(s.perfil->>'nombre',''),u.nombre) autor,i.id autor_id,
      g.publicacion is not null guardado
    from privado.nexo_fase5_publicaciones p
    join privado.nexo_v1_cuentas c on c.auth_id=p.autor
    join public.usuarios u on u.chat_id=c.usuario and u.activo
    left join privado.nexo_fase5_personal s on s.auth_id=p.autor
    left join privado.social_identidades i on i.auth_id=p.autor
    left join privado.social_guardados g on g.usuario=actor and g.publicacion=p.id
    where p.archivada is null and privado.social_visible(actor,p)
      and (ultimo.id is null or (p.creada,p.id)<(ultimo.fecha,ultimo.id))
      and case modo
        when 'seguidos' then privado.social_seguidor(actor,p.autor)
        when 'guardados' then g.publicacion is not null
        when 'perfil' then i.id=v_perfil
        else true end
    order by p.creada desc,p.id desc limit 21
  ), visibles as (select * from pagina order by creada desc,id desc limit 20)
  select jsonb_build_object(
    'lista',coalesce((select jsonb_agg(to_jsonb(v) order by v.creada desc,v.id desc) from visibles v),'[]'::jsonb),
    'siguiente', case when (select count(*) from pagina)>20 then
      (select jsonb_build_object('id',v.id,'creada',privado.social_fecha(v.creada)) from visibles v order by v.creada,v.id limit 1) end,
    'permisos',case when exists (select from privado.social_identidades i where i.auth_id=actor) then
      coalesce((select jsonb_agg(capacidad) from privado.nexo_fase5_permisos
        where auth_id=actor and activo and capacidad in ('publicar_permanente','editar_publicacion','archivar_publicacion','social_guardar','social_reportar')),'[]'::jsonb)
      else '[]'::jsonb end));
end $function$
;

CREATE OR REPLACE FUNCTION public.nexo_fase5_social(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  accion alias for $1;
  datos alias for $2;
  respaldo alias for $3;
  actor uuid := privado.social_actor(datos,respaldo);
  v_objetivo uuid := nullif(datos->>'id','')::uuid;
  otro uuid;
  perfil privado.social_identidades%rowtype;
  evento uuid;
  v_estado text;
  modo text := datos->>'modo';
  v_tipo text := datos->>'tipo';
  consulta text := coalesce(datos->>'consulta','');
  despues text := coalesce(datos->>'despues','');
  permiso text;
  reporte privado.social_reportes%rowtype;
  visible boolean;
  permisos jsonb;
begin
  if accion = 'imagen_historica' then
    return (select to_jsonb(p.imagen) from public.publicaciones p
      join privado.nexo_v1_cuentas c on c.usuario=p.usuario and c.auth_id=actor
      where p.id=(datos->>'id_historico')::bigint and p.activa and p.expira>now());
  end if;

  if accion = 'social_perfil_leer' then
    select i.* into perfil from privado.social_identidades i
      where (v_objetivo is null and i.auth_id=actor or i.id=v_objetivo)
        and not privado.social_separados(actor,i.auth_id);
    select coalesce(jsonb_agg(capacidad),'[]'::jsonb) into permisos
      from privado.nexo_fase5_permisos where auth_id=actor and activo and capacidad like 'social\_%';
    if perfil.id is null then
      if v_objetivo is not null or exists (select from privado.social_perfiles where auth_id=actor) then return null; end if;
      return jsonb_build_object('mio',true,'perfil',null,'permisos',permisos);
    end if;
    visible := privado.social_contenido_perfil(actor,perfil.auth_id);
    return jsonb_build_object('mio',perfil.auth_id=actor,'permisos',permisos,'perfil',jsonb_build_object(
      'id',perfil.id,'alias',perfil.alias,'nombre',perfil.nombre,'privado',perfil.privado,
      'bio',case when visible then perfil.bio end,'puede_ver',visible,
      'seguidores',case when visible then (select count(*) from privado.social_seguimientos s
        join privado.social_identidades i on i.auth_id=s.seguidor
        where s.seguido=perfil.auth_id and s.estado='aceptado' and not privado.social_separados(actor,i.auth_id)) end,
      'seguidos',case when visible then (select count(*) from privado.social_seguimientos s
        join privado.social_identidades i on i.auth_id=s.seguido
        where s.seguidor=perfil.auth_id and s.estado='aceptado' and not privado.social_separados(actor,i.auth_id)) end,
      'descubrible',case when perfil.auth_id=actor then perfil.descubrible end,
      'seguimiento',(select s.estado from privado.social_seguimientos s where s.seguidor=actor and s.seguido=perfil.auth_id)
    ));
  end if;

  if accion = 'social_personas' then
    if modo not in ('buscar','seguidores','seguidos','solicitudes','bloqueados') or modo is null
       or (modo='buscar' and consulta !~ '^[a-z0-9_]{2,24}$')
       or (despues<>'' and despues !~ '^[a-z0-9_]{3,24}$') then
      raise exception 'Filtro inválido.' using errcode='22023';
    end if;
    if not exists (select from privado.social_identidades where auth_id=actor) then return '{"lista":[],"siguiente":null}'::jsonb; end if;
    return (with pagina as (
      select i.id,i.alias,i.nombre,i.privado
        from privado.social_identidades i
       where i.auth_id<>actor and i.alias>despues and (
         (modo='bloqueados' and exists (select from privado.social_bloqueos b where b.autor=actor and b.bloqueado=i.auth_id and b.activo))
         or (not privado.social_separados(actor,i.auth_id) and case modo
           when 'buscar' then i.descubrible and i.alias like replace(consulta,'_','\_') || '%'
           when 'seguidores' then privado.social_seguidor(i.auth_id,actor)
           when 'seguidos' then privado.social_seguidor(actor,i.auth_id)
           when 'solicitudes' then exists (select from privado.social_seguimientos s where s.seguidor=i.auth_id and s.seguido=actor and s.estado='pendiente')
           else false end)
       ) order by i.alias limit 31
    ), pagina_visible as (select * from pagina order by alias limit 30)
    select jsonb_build_object('lista',coalesce((select jsonb_agg(to_jsonb(p) order by p.alias) from pagina_visible p),'[]'::jsonb),
      'siguiente',case when (select count(*) from pagina)>30 then (select max(alias) from pagina_visible) end));
  end if;

  permiso := case accion when 'social_perfil_guardar' then 'social_perfil'
    when 'social_seguimiento' then 'social_seguir' when 'social_responder' then 'social_solicitudes'
    when 'social_bloqueo' then 'social_bloquear' when 'social_guardado' then 'social_guardar'
    when 'social_reporte' then 'social_reportar' when 'social_moderacion' then 'social_moderar'
    when 'social_moderar' then 'social_moderar' end;
  if permiso is null then raise exception 'Acción inválida.' using errcode='22023'; end if;
  perform privado.social_permiso(actor,permiso);

  if accion = 'social_perfil_guardar' then
    if consulta !~ '^[a-z0-9_]{3,24}$' or jsonb_typeof(datos->'privado') is distinct from 'boolean'
       or jsonb_typeof(datos->'descubrible') is distinct from 'boolean' then
      raise exception 'Perfil inválido.' using errcode='22023';
    end if;
    if exists (select from privado.social_perfiles p join privado.social_ocultos h on h.tipo='perfil' and h.objetivo=p.id
                where p.auth_id=actor) then raise exception 'Perfil no disponible.' using errcode='42501'; end if;
    begin
      insert into privado.social_perfiles (auth_id,alias,privado,descubrible)
        values (actor,consulta,(datos->>'privado')::boolean,(datos->>'descubrible')::boolean)
      on conflict(auth_id) do update set alias=excluded.alias,privado=excluded.privado,descubrible=excluded.descubrible;
    exception when unique_violation then
      return '{"conflicto":true}'::jsonb;
    end;
    return '{"ok":true}'::jsonb;
  end if;

  if accion = 'social_moderacion' then
    if modo not in ('pendiente','resuelto') or modo is null then raise exception 'Filtro inválido.' using errcode='22023'; end if;
    return (select jsonb_build_object('lista',coalesce(jsonb_agg(to_jsonb(q) order by q.creado desc,q.id desc),'[]'::jsonb))
      from (select r.id,r.tipo,r.motivo,r.detalle,r.estado,r.creado,
         case r.tipo
           when 'perfil' then (select alias from privado.social_perfiles p where p.id=r.objetivo)
           when 'publicacion' then (select left(texto,300) from privado.nexo_fase5_publicaciones p where p.id=r.objetivo)
           when 'comentario' then (select left(texto,300) from privado.nexo_fase5_comentarios c where c.id=r.objetivo) end muestra,
         exists (select from privado.social_ocultos h where h.tipo=r.tipo and h.objetivo=r.objetivo) oculto
        from privado.social_reportes r where (r.estado='pendiente')=(modo='pendiente') and r.autor<>actor
          and privado.social_autor_objetivo(r.tipo,r.objetivo) is distinct from actor
        order by r.creado desc,r.id desc limit 50) q);
  end if;
  if accion = 'social_moderar' then
    if modo not in ('descartado','ocultado','restaurado') or modo is null then raise exception 'Decisión inválida.' using errcode='22023'; end if;
    select r.* into reporte from privado.social_reportes r where r.id=v_objetivo for update;
    if not found or reporte.autor=actor or privado.social_autor_objetivo(reporte.tipo,reporte.objetivo)=actor then
      return '{"conflicto":true}'::jsonb;
    end if;
    perform pg_advisory_xact_lock(hashtextextended(reporte.tipo || ':' || reporte.objetivo::text,0));
    if (reporte.estado<>'pendiente' and modo<>'restaurado')
       or (modo='restaurado' and not exists (select from privado.social_ocultos h where h.tipo=reporte.tipo and h.objetivo=reporte.objetivo)) then
      return '{"conflicto":true}'::jsonb;
    end if;
    if modo='ocultado' then insert into privado.social_ocultos values (reporte.tipo,reporte.objetivo) on conflict do nothing;
    elsif modo='restaurado' then delete from privado.social_ocultos h where h.tipo=reporte.tipo and h.objetivo=reporte.objetivo;
    end if;
    update privado.social_reportes set estado=modo where id=v_objetivo;
    insert into privado.social_moderacion (reporte,moderador,decision) values (v_objetivo,actor,modo);
    return '{"ok":true}'::jsonb;
  end if;

  if not exists (select from privado.social_identidades where auth_id=actor) then
    raise exception 'Activa tu perfil social primero.' using errcode='42501';
  end if;
  if accion = 'social_guardado' then
    if modo='quitar' then delete from privado.social_guardados where usuario=actor and publicacion=v_objetivo;
    elsif modo='guardar' then
      insert into privado.social_guardados(usuario,publicacion)
        select actor,p.id from privado.nexo_fase5_publicaciones p where p.id=v_objetivo and privado.social_visible(actor,p)
      on conflict do nothing;
      if not exists (select from privado.nexo_fase5_publicaciones p where p.id=v_objetivo and privado.social_visible(actor,p)) then
        raise exception 'Publicación no disponible.' using errcode='42501';
      end if;
    else raise exception 'Acción inválida.' using errcode='22023'; end if;
    return '{"ok":true}'::jsonb;
  end if;
  if accion = 'social_reporte' then
    if v_tipo not in ('perfil','publicacion','comentario') or v_tipo is null or v_objetivo is null
       or coalesce(datos->>'motivo','') not in ('acoso','spam','contenido','otro')
       or char_length(coalesce(datos->>'detalle',''))>500 then
      raise exception 'Reporte inválido.' using errcode='22023';
    end if;
    if v_tipo='perfil' then
      select i.auth_id into otro from privado.social_identidades i where i.id=v_objetivo and not privado.social_separados(actor,i.auth_id);
    elsif v_tipo='publicacion' then
      select p.autor into otro from privado.nexo_fase5_publicaciones p where p.id=v_objetivo and privado.social_visible(actor,p);
    else
      select c.autor into otro from privado.nexo_fase5_comentarios c join privado.nexo_fase5_publicaciones p on p.id=c.publicacion
        where c.id=v_objetivo and privado.social_visible(actor,p) and privado.social_comentario_visible(actor,c)
          and (c.padre is null or exists (select from privado.nexo_fase5_comentarios r where r.id=c.padre and privado.social_comentario_visible(actor,r)));
    end if;
    if otro is null or otro=actor then raise exception 'Contenido no disponible.' using errcode='42501'; end if;
    if exists (select from privado.social_reportes r where r.autor=actor and r.tipo=v_tipo and r.objetivo=v_objetivo) then return '{"ok":true}'::jsonb; end if;
    if (select count(*) from (select 1 from privado.social_reportes where autor=actor and creado>now()-interval '1 day' limit 10) r)=10 then
      return '{"limite":true}'::jsonb;
    end if;
    insert into privado.social_reportes(autor,tipo,objetivo,motivo,detalle)
      values(actor,v_tipo,v_objetivo,datos->>'motivo',coalesce(datos->>'detalle','')) on conflict do nothing;
    return '{"ok":true}'::jsonb;
  end if;

  select p.auth_id into otro from privado.social_perfiles p where p.id=v_objetivo;
  if otro is null or otro=actor then raise exception 'Perfil no disponible.' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(least(actor,otro)::text || ':' || greatest(actor,otro)::text,1));
  if accion = 'social_bloqueo' then
    if modo not in ('bloquear','desbloquear') or modo is null then raise exception 'Acción inválida.' using errcode='22023'; end if;
    if modo='bloquear' and not exists (select from privado.social_identidades where auth_id=otro) then
      raise exception 'Perfil no disponible.' using errcode='42501';
    end if;
    insert into privado.social_bloqueos(autor,bloqueado,activo) values(actor,otro,modo='bloquear')
      on conflict(autor,bloqueado) do update set activo=excluded.activo;
    if modo='bloquear' then
      update privado.social_seguimientos s set estado='retirado',actualizado=now()
        where (s.seguidor=actor and s.seguido=otro or s.seguidor=otro and s.seguido=actor) and s.estado<>'retirado';
    end if;
    return '{"ok":true}'::jsonb;
  end if;
  if privado.social_separados(actor,otro) or not exists (select from privado.social_identidades where auth_id=otro) then
    raise exception 'Perfil no disponible.' using errcode='42501';
  end if;
  if accion='social_responder' then
    if modo not in ('aceptar','rechazar') or modo is null then raise exception 'Acción inválida.' using errcode='22023'; end if;
    update privado.social_seguimientos s set estado=case when modo='aceptar' then 'aceptado' else 'retirado' end,actualizado=now()
      where s.seguidor=otro and s.seguido=actor and s.estado='pendiente' returning s.evento into evento;
    if evento is null then return '{"conflicto":true}'::jsonb; end if;
    if modo='aceptar' then perform privado.social_avisa(otro,actor,'seguimiento_aceptado',evento); end if;
    return '{"ok":true}'::jsonb;
  end if;
  if modo='dejar' then
    update privado.social_seguimientos s set estado='retirado',actualizado=now()
      where s.seguidor=actor and s.seguido=otro and s.estado<>'retirado';
  elsif modo='seguir' then
    if exists (select from privado.social_seguimientos s where s.seguidor=actor and s.seguido=otro and s.estado<>'retirado') then
      return '{"ok":true}'::jsonb;
    end if;
    if (select count(*) from (select 1 from privado.social_seguimientos s
         where s.seguidor=actor and s.actualizado>now()-interval '1 minute' limit 20) r)=20 then return '{"limite":true}'::jsonb; end if;
    if exists (select from privado.social_seguimientos s where s.seguidor=actor and s.seguido=otro
         and s.estado='retirado' and s.actualizado>now()-interval '1 minute') then return '{"limite":true}'::jsonb; end if;
    select case when p.privado then 'pendiente' else 'aceptado' end into v_estado
      from privado.social_perfiles p where p.auth_id=otro for share;
    insert into privado.social_seguimientos(seguidor,seguido,estado) values(actor,otro,v_estado)
      on conflict(seguidor,seguido) do update set estado=excluded.estado,evento=excluded.evento,actualizado=now()
      returning social_seguimientos.evento into evento;
    perform privado.social_avisa(otro,actor,case when v_estado='pendiente' then 'solicitud' else 'seguidor' end,evento);
  else
    raise exception 'Acción inválida.' using errcode='22023';
  end if;
  return '{"ok":true}'::jsonb;
end $function$
;

CREATE OR REPLACE FUNCTION public.nexo_fase7_experiencia(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := privado.social_actor(p_datos,p_respaldo);
  experiencia jsonb := p_datos->'experiencia';
  nivel text := experiencia->>'nivel';
  efectos jsonb := experiencia->'fx';
  campos constant text[] := array['v','experiencia','origen','ambiente','material','nivel','fx'];
  fx constant text[] := array['transparencia','desenfoque','animaciones','iluminacion'];
begin
  if p_accion='leer' then
    return jsonb_build_object('experiencia_visual', (select valor from privado.nexo_fase7_experiencia where auth_id=actor));
  end if;
  if p_accion is distinct from 'guardar' then raise exception 'Operación inválida.' using errcode='22023'; end if;
  perform privado.social_permiso(actor,'tema');
  if jsonb_typeof(experiencia) is distinct from 'object' or not experiencia ?& campos or experiencia-campos<>'{}'::jsonb
     or experiencia->'v' <> '2'::jsonb or experiencia->>'origen' is distinct from 'usuario'
     or not coalesce(experiencia->>'experiencia' in ('liquid','obsidian','nexo-editorial','atmosphere','propia'),false)
     or not coalesce(experiencia->'ambiente'='null'::jsonb or experiencia->>'ambiente' in ('off','sutil','equilibrada','inmersiva'),false)
     or not coalesce(experiencia->>'material' in ('auto','liquid','solido'),false) then
    raise exception 'Experiencia inválida.' using errcode='22023';
  end if;
  if nivel is null then
    if experiencia->'nivel'<>'null'::jsonb or efectos<>'null'::jsonb then raise exception 'Efectos inválidos.' using errcode='22023'; end if;
  elsif nivel not in ('ligero','equilibrado','completo','medida') or jsonb_typeof(efectos) is distinct from 'object'
    or not efectos ?& fx or efectos-fx<>'{}'::jsonb
    or exists (select from jsonb_each(efectos) j where jsonb_typeof(j.value)<>'boolean')
    or (nivel<>'medida' and exists (select from jsonb_each_text(efectos) j where j.value::boolean<>(nivel<>'ligero'))) then
    raise exception 'Efectos inválidos.' using errcode='22023';
  end if;
  insert into privado.nexo_fase7_experiencia(auth_id,valor) values(actor,experiencia)
    on conflict(auth_id) do update set valor=excluded.valor,actualizado=now();
  return jsonb_build_object('experiencia_visual',experiencia);
end $function$
;

CREATE OR REPLACE FUNCTION public.nexo_fase8_bitacora(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select privado.nexo_fase8_bitacora_operar(privado.social_actor(p_datos,p_respaldo),p_accion,p_datos)
$function$
;

CREATE OR REPLACE FUNCTION public.nexo_fase8_interacciones(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := privado.social_actor(p_datos,p_respaldo);
  permiso text := case p_accion when 'historias' then 'leer' when 'reacciones' then 'leer'
    when 'publicar' then 'publicar' when 'archivar' then 'archivar' when 'reaccionar' then 'reaccionar' end;
  clave uuid := (p_datos->>'id')::uuid;
  historia privado.nexo_fase8_historias;
  mensaje text := btrim(p_datos->>'texto');
  ambito text := p_datos->>'visibilidad';
  permisos jsonb;
begin
  if permiso is null then raise exception 'Operación inválida.' using errcode='22023'; end if;
  if not exists (select from privado.social_identidades where auth_id=actor) then
    raise exception 'Perfil social no disponible.' using errcode='42501';
  end if;
  perform 1 from privado.nexo_fase8_interaccion_permisos where titular=actor and capacidad='leer' and activo for share;
  if not found then raise exception 'Interacción no autorizada.' using errcode='42501'; end if;
  if permiso<>'leer' then
    perform 1 from privado.nexo_fase8_interaccion_permisos where titular=actor and capacidad=permiso and activo for share;
    if not found then raise exception 'Interacción no autorizada.' using errcode='42501'; end if;
  end if;
  select jsonb_agg(capacidad order by capacidad) into permisos
  from privado.nexo_fase8_interaccion_permisos where titular=actor and activo;

  if p_accion='historias' then
    return jsonb_build_object('permisos',permisos,'historias',coalesce((
      select jsonb_agg(to_jsonb(h) order by h.creada desc,h.id)
      from (
        select s.id,s.texto,s.visibilidad,s.creada,s.autor=actor as mia,i.nombre,i.id as perfil
        from privado.nexo_fase8_historias s join privado.social_identidades i on i.auth_id=s.autor
        where not s.archivada and s.creada>now()-interval '24 hours'
          and (s.autor=actor or (s.visibilidad='seguidores' and privado.social_contenido_perfil(actor,s.autor)
            and privado.social_seguidor(actor,s.autor)))
        order by s.creada desc,s.id limit 50
      ) h
    ),'[]'::jsonb));
  elsif p_accion='reacciones' then
    if jsonb_typeof(p_datos->'ids') is distinct from 'array' or jsonb_array_length(p_datos->'ids')>30 then
      raise exception 'Publicaciones inválidas.' using errcode='22023';
    end if;
    return jsonb_build_object('puede_reaccionar',permisos ? 'reaccionar','reacciones',coalesce((
      select jsonb_object_agg(p.id,jsonb_build_object(
        'total',(select count(*) from privado.nexo_fase8_reacciones r
                 join privado.social_identidades i on i.auth_id=r.autor
                 where r.publicacion=p.id and r.activa and not privado.social_separados(actor,r.autor)),
        'mia',exists (select from privado.nexo_fase8_reacciones r where r.publicacion=p.id and r.autor=actor and r.activa)
      ))
      from privado.nexo_fase5_publicaciones p
      where p.id in (select value::uuid from jsonb_array_elements_text(p_datos->'ids'))
        and privado.social_visible(actor,p)
    ),'{}'::jsonb));
  end if;

  if clave is null then raise exception 'Identificador requerido.' using errcode='22023'; end if;
  if p_accion='publicar' then
    if jsonb_typeof(p_datos->'texto') is distinct from 'string' or char_length(mensaje) not between 1 and 300
       or ambito is null or ambito not in ('privada','seguidores') then
      raise exception 'Historia inválida.' using errcode='22023';
    end if;
    perform pg_advisory_xact_lock(hashtextextended(actor::text,8));
    select * into historia from privado.nexo_fase8_historias where id=clave;
    if found then
      if historia.autor=actor and historia.texto=mensaje and historia.visibilidad=ambito then
        return jsonb_build_object('id',clave);
      end if;
      return '{"conflicto":true}'::jsonb;
    end if;
    if (select count(*) from privado.nexo_fase8_historias where autor=actor and creada>now()-interval '24 hours')>=10 then
      return '{"limite":true}'::jsonb;
    end if;
    insert into privado.nexo_fase8_historias (id,autor,texto,visibilidad)
    values (clave,actor,mensaje,ambito) on conflict (id) do nothing;
  elsif p_accion='archivar' then
    update privado.nexo_fase8_historias set archivada=true where id=clave and autor=actor;
  else
    if jsonb_typeof(p_datos->'activa') is distinct from 'boolean' then
      raise exception 'Reacción inválida.' using errcode='22023';
    end if;
    perform 1 from privado.nexo_fase5_publicaciones p
      where p.id=clave and p.autor<>actor and privado.social_visible(actor,p) for share;
    if not found then return null; end if;
    insert into privado.nexo_fase8_reacciones(publicacion,autor,activa)
    values (clave,actor,(p_datos->>'activa')::boolean)
    on conflict (publicacion,autor) do update set activa=excluded.activa;
  end if;
  if not found then return null; end if;
  return jsonb_build_object('id',clave);
end $function$
;

CREATE OR REPLACE FUNCTION public.nexo_fase8_invitados(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  objetivo uuid := (p_datos->>'id')::uuid;
  huella text := encode(extensions.digest(coalesce(p_datos->>'token',''),'sha256'),'hex');
  hash_correo text := encode(extensions.digest(lower(btrim(coalesce(p_datos->>'email',''))),'sha256'),'hex');
  codigo text;
  dias integer;
  actor uuid;
  invitacion privado.nexo_beta_invitaciones;
  perfil_v jsonb;
begin
  perform privado.nexo_v1_comprobar(p_respaldo);
  if p_accion in ('administracion','crear','revocar','suspender','reactivar','cerrar_sesiones') then
    actor := privado.social_actor(p_datos,p_respaldo);
    if not exists(select from privado.nexo_beta_invitadores a where a.auth_id=actor and a.activo for update) then
      return null;
    end if;
    if p_accion='administracion' then
      return jsonb_build_object('invitaciones',(
        select coalesce(jsonb_agg(to_jsonb(i)),'[]'::jsonb) from (
          select id,creada,vence,revocada,utilizada from privado.nexo_beta_invitaciones order by creada desc limit 50
        ) i
      ),'cuentas',(
        select coalesce(jsonb_agg(to_jsonb(g)),'[]'::jsonb) from (
          select auth_id as id,perfil->>'nombre' as nombre,creada,suspendida,bienvenida
          from privado.nexo_beta_invitados order by creada desc limit 50
        ) g
      ),'auditoria',(
        select coalesce(jsonb_agg(to_jsonb(evento) order by fecha desc,id desc),'[]'::jsonb) from (
          select a.id,a.accion,a.objetivo,a.fecha from privado.nexo_beta_auditoria a order by a.fecha desc,a.id desc limit 50
        ) evento
      ));
    elsif p_accion='crear' then
      dias := (p_datos->>'dias')::integer;
      if dias is null or dias not between 1 and 7 or not coalesce(
        char_length(p_datos->>'email')<=254 and p_datos->>'email' ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$',false) then
        raise exception 'Invitación inválida.' using errcode='22023';
      end if;
      if (select count(*) from privado.nexo_beta_invitaciones where autor=actor and creada>now()-interval '1 day')>=15 then
        return '{"limite":true}'::jsonb;
      end if;
      codigo := upper(encode(extensions.gen_random_bytes(16),'hex'));
      insert into privado.nexo_beta_invitaciones(codigo_hash,correo_hash,autor,vence)
      values(encode(extensions.digest(codigo,'sha256'),'hex'),hash_correo,actor,now()+make_interval(days=>dias))
      returning id into objetivo;
    elsif p_accion='revocar' then
      update privado.nexo_beta_invitaciones set revocada=now()
        where id=objetivo and revocada is null and utilizada is null;
      if not found then return null; end if;
    elsif p_accion='cerrar_sesiones' then
      if not exists(select from privado.nexo_beta_invitados where auth_id=objetivo for update) then return null; end if;
      delete from privado.nexo_beta_sesiones where auth_id=objetivo;
    else
      update privado.nexo_beta_invitados set suspendida=case when p_accion='suspender' then now() end
        where auth_id=objetivo and (suspendida is null)=(p_accion='suspender');
      if not found then return null; end if;
      if p_accion='suspender' then delete from privado.nexo_beta_sesiones where auth_id=objetivo; end if;
    end if;
    insert into privado.nexo_beta_auditoria(actor,accion,objetivo) values(actor,p_accion,objetivo);
    return jsonb_build_object('ok',true,'id',objetivo,'codigo',codigo);
  elsif p_accion='reservar' then
    codigo := p_datos->>'codigo';
    if codigo is null or codigo !~ '^[A-F0-9]{32}$' then return null; end if;
    select * into invitacion from privado.nexo_beta_invitaciones i
      where i.codigo_hash=encode(extensions.digest(codigo,'sha256'),'hex') and i.correo_hash=hash_correo
        and i.vence>now() and i.revocada is null and i.utilizada is null
        and exists(select from privado.nexo_beta_invitadores a where a.auth_id=i.autor and a.activo)
        and (i.reservado is null or i.reservado<now()-interval '3 minutes')
        order by creada limit 1 for update;
    if not found then return null; end if;
    objetivo := gen_random_uuid();
    update privado.nexo_beta_invitaciones set reservado=now(),intento=objetivo where id=invitacion.id;
    return to_jsonb(objetivo);
  elsif p_accion='preparar' then
    update privado.nexo_beta_invitaciones i set preparada=objetivo
      where i.intento=(p_datos->>'intento')::uuid and i.vence>now() and i.revocada is null and i.utilizada is null
        and exists(select from privado.nexo_beta_invitadores a where a.auth_id=i.autor and a.activo)
        and (i.preparada is null or i.preparada=objetivo)
        and exists(select from auth.users a where a.id=objetivo and a.invited_at is not null and a.deleted_at is null
          and encode(extensions.digest(lower(a.email),'sha256'),'hex')=i.correo_hash)
        and not exists(select from privado.nexo_v1_cuentas c where c.auth_id=objetivo)
        and not exists(select from privado.nexo_beta_invitados g where g.auth_id=objetivo);
    return to_jsonb(found);
  elsif p_accion in ('comprobar_alta','activar','sesion') then
    if p_accion<>'sesion' then
      select i.* into invitacion from privado.nexo_beta_invitaciones i
        join auth.users a on a.id=i.preparada and a.deleted_at is null and a.email_confirmed_at is not null
        where i.preparada=objetivo and i.revocada is null and i.vence>now() and i.utilizada is null
          and exists(select from privado.nexo_beta_invitadores p where p.auth_id=i.autor and p.activo)
          and encode(extensions.digest(lower(a.email),'sha256'),'hex')=i.correo_hash
          and not exists(select from privado.nexo_v1_cuentas c where c.auth_id=objetivo)
        for update of i;
      if not found then return null; end if;
      if p_accion='comprobar_alta' then return 'true'::jsonb; end if;
      insert into privado.nexo_beta_invitados(auth_id,invitacion) values(objetivo,invitacion.id);
      update privado.nexo_beta_invitaciones set utilizada=now() where id=invitacion.id;
    end if;
    if not exists(select from privado.nexo_beta_invitados g join auth.users a on a.id=g.auth_id
      where g.auth_id=objetivo and g.suspendida is null and a.deleted_at is null and a.email_confirmed_at is not null for share of g) then
      return null;
    end if;
    codigo := encode(extensions.gen_random_bytes(32),'hex');
    insert into privado.nexo_beta_sesiones(hash,auth_id,vence)
      values(encode(extensions.digest(codigo,'sha256'),'hex'),objetivo,now()+interval '7 days');
    return jsonb_build_object('token',codigo);
  elsif p_accion='revocar_sesiones' then
    delete from privado.nexo_beta_sesiones where auth_id=objetivo;
    return 'true'::jsonb;
  elsif p_accion='salir' then
    delete from privado.nexo_beta_sesiones where hash=huella;
    return 'true'::jsonb;
  end if;

  select s.auth_id into actor from privado.nexo_beta_sesiones s
    join auth.users a on a.id=s.auth_id and a.deleted_at is null and a.email_confirmed_at is not null
    join privado.nexo_beta_invitados g on g.auth_id=s.auth_id and g.suspendida is null
    where s.hash=huella and s.vence>now();
  if not found then return null; end if;
  if p_accion='correo' then return (select to_jsonb(a.email) from auth.users a where a.id=actor); end if;
  if p_accion='perfil' then
    return (select perfil || jsonb_build_object('invitado',true,'bienvenida',bienvenida,
      'tema',tema,'equipo_fav',equipo,'experiencia_visual',experiencia,'privado',privado)
      from privado.nexo_beta_invitados where auth_id=actor);
  end if;
  perfil_v := p_datos->'valor';
  if octet_length(coalesce(perfil_v::text,''))>10000 then raise exception 'Preferencias inválidas.' using errcode='22023'; end if;
  if p_accion='perfil_texto' and jsonb_typeof(perfil_v)='object'
    and char_length(btrim(perfil_v->>'nombre')) between 2 and 50 then
    update privado.nexo_beta_invitados set perfil=perfil_v where auth_id=actor and suspendida is null;
  elsif p_accion='tema' and jsonb_typeof(perfil_v)='object' then
    update privado.nexo_beta_invitados set tema=tema||perfil_v where auth_id=actor and suspendida is null;
  elsif p_accion='fav' and (perfil_v='null'::jsonb or jsonb_typeof(perfil_v)='object') then
    update privado.nexo_beta_invitados set equipo=nullif(perfil_v,'null'::jsonb) where auth_id=actor and suspendida is null;
    return jsonb_build_object('equipo_fav',perfil_v);
  elsif p_accion='experiencia' and jsonb_typeof(perfil_v)='object' then
    update privado.nexo_beta_invitados set experiencia=perfil_v where auth_id=actor and suspendida is null;
    return jsonb_build_object('experiencia_visual',perfil_v);
  elsif p_accion='bienvenida' and jsonb_typeof(perfil_v->'privado')='boolean'
    and char_length(btrim(perfil_v->>'nombre')) between 2 and 50 then
    update privado.nexo_beta_invitados set perfil=perfil||jsonb_build_object('nombre',perfil_v->>'nombre'),
      privado=(perfil_v->>'privado')::boolean,bienvenida=true where auth_id=actor and suspendida is null;
  else
    raise exception 'Operación de cuenta inválida.' using errcode='22023';
  end if;
  if not found then return null; end if;
  return '{"ok":true}'::jsonb;
end $function$
;

CREATE OR REPLACE FUNCTION public.nexo_fase8_push(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := privado.social_actor(p_datos,p_respaldo);
  dispositivo uuid := (p_datos->>'id')::uuid;
  cuenta privado.nexo_fase8_push_cuentas;
  selecciones text[];
  zona_v text := p_datos->>'zona';
  desde int := (p_datos->>'desde')::int;
  hasta int := (p_datos->>'hasta')::int;
begin
  select * into cuenta from privado.nexo_fase8_push_cuentas where titular=actor and activo for update;
  if not found then raise exception 'Push no autorizado.' using errcode='42501'; end if;
  if p_accion='estado' then
    return jsonb_build_object('tipos',cuenta.tipos,'zona',cuenta.zona,'desde',cuenta.silencio_desde,'hasta',cuenta.silencio_hasta,
      'dispositivos',coalesce((select jsonb_agg(jsonb_build_object('id',id,'nombre',nombre) order by activado desc)
        from privado.nexo_fase8_push_dispositivos where titular=actor and endpoint is not null),'[]'::jsonb));
  elsif p_accion='destino' then
    return (select case
      when a.tipo='solicitud' then jsonb_build_object('tipo','solicitudes')
      when a.tipo in ('seguidor','seguimiento_aceptado') then jsonb_build_object('tipo','perfil','perfil',i.id)
      else jsonb_build_object('tipo','comentario','publicacion',p.id,'texto',p.texto,
        'comentario',m.texto,'respuesta',a.tipo='respuesta') end
      from privado.social_avisos a join privado.social_identidades i on i.auth_id=a.origen
      left join privado.nexo_fase5_comentarios m on m.id=a.evento and a.tipo in ('comentario','respuesta')
      left join privado.nexo_fase5_publicaciones p on p.id=m.publicacion
      where a.id=dispositivo and a.destino=actor and privado.social_aviso_visible(a));
  elsif p_accion='preferencias' then
    if jsonb_typeof(p_datos->'tipos') is distinct from 'array' or jsonb_array_length(p_datos->'tipos')>5
       or not exists (select from pg_timezone_names where name=zona_v) then
      raise exception 'Preferencias inválidas.' using errcode='22023';
    end if;
    select array(select distinct value from jsonb_array_elements_text(p_datos->'tipos') order by value) into selecciones;
    update privado.nexo_fase8_push_cuentas set tipos=selecciones,zona=zona_v,silencio_desde=desde,silencio_hasta=hasta where titular=actor;
  elsif dispositivo is null then
    raise exception 'Identificador requerido.' using errcode='22023';
  elsif p_accion='alta' then
    if not exists (select from privado.nexo_fase8_push_dispositivos where titular=actor and id=dispositivo and endpoint is not null)
       and (select count(*) from privado.nexo_fase8_push_dispositivos where titular=actor and endpoint is not null)>=5 then
      return '{"limite":true}'::jsonb;
    end if;
    begin
      insert into privado.nexo_fase8_push_dispositivos(titular,id,nombre,endpoint,p256dh,auth)
      values (actor,dispositivo,btrim(p_datos->>'nombre'),p_datos->>'endpoint',p_datos->>'p256dh',p_datos->>'auth')
      on conflict (titular,id) do update
        set nombre=excluded.nombre,endpoint=excluded.endpoint,p256dh=excluded.p256dh,auth=excluded.auth,
            activado=case when nexo_fase8_push_dispositivos.endpoint is distinct from excluded.endpoint then now()
              else nexo_fase8_push_dispositivos.activado end;
    exception when unique_violation then return '{"conflicto":true}'::jsonb;
    end;
  elsif p_accion='baja' then
    update privado.nexo_fase8_push_dispositivos set endpoint=null,p256dh=null,auth=null where titular=actor and id=dispositivo;
  elsif p_accion='prueba' then
    if cuenta.prueba_programada>now()-interval '2 minutes' then return '{"limite":true}'::jsonb; end if;
    if not exists (select from privado.nexo_fase8_push_dispositivos where titular=actor and id=dispositivo and endpoint is not null)
      then return null; end if;
    update privado.nexo_fase8_push_cuentas set prueba_programada=now() where titular=actor;
    insert into privado.nexo_fase8_push_cola(titular,dispositivo,llave,tipo,siguiente)
    values (actor,dispositivo,'prueba:'||gen_random_uuid()::text,'prueba',now()+interval '15 seconds');
    return jsonb_build_object('programada',true);
  else
    raise exception 'Operación inválida.' using errcode='22023';
  end if;
  return '{"ok":true}'::jsonb;
end $function$
;

CREATE OR REPLACE FUNCTION public.nexo_fase8_push_diagnostico(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := privado.social_actor(p_datos,p_respaldo);
  dispositivo_id uuid := (p_datos->>'id')::uuid;
  dispositivo privado.nexo_fase8_push_dispositivos;
  cuenta privado.nexo_fase8_push_cuentas;
  prueba privado.nexo_fase8_push_cola;
  prueba_id uuid;
  demora integer := (p_datos->>'demora')::integer;
  fecha timestamptz;
  coincide boolean;
  silencio boolean;
begin
  select * into cuenta from privado.nexo_fase8_push_cuentas where titular=actor and activo for update;
  if not found then raise exception 'Push no autorizado.' using errcode='42501'; end if;
  select * into dispositivo from privado.nexo_fase8_push_dispositivos
    where (titular,id)=(actor,dispositivo_id);
  coincide := coalesce(p_datos->>'huella' = encode(extensions.digest(
    dispositivo.endpoint||chr(10)||dispositivo.p256dh||chr(10)||dispositivo.auth,'sha256'),'hex'),false);
  silencio := privado.nexo_push_silencio(cuenta.zona,cuenta.silencio_desde,cuenta.silencio_hasta,now());
  if p_accion='estado' then
    select * into prueba from privado.nexo_fase8_push_cola q
      where (q.titular,q.dispositivo)=(actor,dispositivo_id) and q.tipo='prueba'
      order by q.creado desc limit 1;
    return jsonb_build_object('suscrito',dispositivo.endpoint is not null,'coincide',coincide,
      'suscrito_en',dispositivo.activado,'silencio',silencio,
      'prueba',case when prueba.llave is not null then jsonb_build_object(
        'id',split_part(prueba.llave,':',2),
        'creada',prueba.creado,'programada',coalesce(prueba.programado_en,prueba.creado+interval '15 seconds'),
        'intento',coalesce(prueba.intento_en,case when prueba.intentos>0 then prueba.siguiente-interval '3 minutes' end),
        'siguiente',case when not prueba.terminado then prueba.siguiente end,
        'intentos',prueba.intentos,'http',prueba.proveedor_http,
        'estado',case
          when prueba.resultado='enviado' and prueba.proveedor_http between 200 and 299 then 'aceptada'
          when prueba.resultado='expirado' then 'expirada'
          when prueba.terminado and prueba.resultado is null then 'procesada_sin_respuesta'
          when prueba.terminado then 'fallida'
          when prueba.creado<dispositivo.activado then 'suscripcion_cambio'
          when dispositivo.endpoint is null then 'sin_suscripcion'
          when prueba.creado<=now()-interval '10 minutes' then 'vencida'
          when prueba.resultado='reintentar' then 'reintento'
          when prueba.despacho is not null then 'procesando'
          when silencio and prueba.siguiente<=now() then 'silencio'
          else 'programada' end) end);
  elsif p_accion='programar' then
    if demora is null or demora not in (0,30) then raise exception 'Demora inválida.' using errcode='22023'; end if;
    if not coincide then return '{"sin_suscripcion":true}'::jsonb; end if;
    if silencio then return '{"silencio":true}'::jsonb; end if;
    if cuenta.prueba_programada>now()-interval '2 minutes' then return '{"limite":true}'::jsonb; end if;
    fecha := now()+make_interval(secs=>demora);
    prueba_id := gen_random_uuid();
    update privado.nexo_fase8_push_cuentas set prueba_programada=now() where titular=actor;
    insert into privado.nexo_fase8_push_cola(titular,dispositivo,llave,tipo,siguiente,programado_en)
      values(actor,dispositivo_id,'prueba:'||prueba_id::text,'prueba',fecha,fecha);
    return jsonb_build_object('id',prueba_id,'programada',fecha);
  end if;
  raise exception 'Operación inválida.' using errcode='22023';
end $function$
;

CREATE OR REPLACE FUNCTION public.nexo_fase8_push_eventos_job(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  despacho_id uuid := gen_random_uuid();
  fuente privado.nexo_fase8_push_fuentes;
  respuesta jsonb;
begin
  if not coalesce((select activo and respaldo_sha=p_respaldo from privado.nexo_v1_control where unico),false) then
    raise exception 'Entrega no autorizada.' using errcode='42501';
  end if;
  if p_accion='agenda' then
    insert into privado.nexo_fase8_push_fuentes(tipo,ruta,equipo)
      select distinct tipo,ruta,equipo from privado.nexo_push_favoritos on conflict do nothing;
    with reserva as (
      select f.tipo,f.ruta,f.equipo from privado.nexo_fase8_push_fuentes f
      where f.siguiente<=now() and exists (select from privado.nexo_push_favoritos p
        where (p.tipo,p.ruta,p.equipo)=(f.tipo,f.ruta,f.equipo))
      order by f.siguiente,f.tipo,f.ruta,f.equipo for update of f skip locked limit 3
    ), turnos as (
      update privado.nexo_fase8_push_fuentes f set turno=gen_random_uuid(),siguiente=now()+interval '5 minutes'
      from reserva r where (f.tipo,f.ruta,f.equipo)=(r.tipo,r.ruta,r.equipo)
      returning f.tipo,f.ruta,f.equipo,f.turno
    )
    select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into respuesta from turnos t;
    return respuesta;
  elsif p_accion='registrar' then
    select * into fuente from privado.nexo_fase8_push_fuentes f
    where (f.tipo,f.ruta,f.equipo)=(p_datos->>'tipo',p_datos->>'ruta',p_datos->>'equipo')
      and f.turno=(p_datos->>'turno')::uuid and f.siguiente>now() for update;
    if not found then return '{"ok":false}'::jsonb; end if;
    if jsonb_typeof(p_datos->'eventos') is distinct from 'array' or jsonb_array_length(p_datos->'eventos')>12 then
      raise exception 'Eventos inválidos.' using errcode='22023';
    end if;
    with candidatos as (
      select distinct on (item->>'id') item->>'id' as ref,item
      from jsonb_array_elements(p_datos->'eventos') item
      where item->>'id' ~ '^[0-9]{1,20}$' and (fuente.tipo='resultado' or
        (char_length(item->>'titulo') between 1 and 240 and char_length(item->>'enlace')<=600
         and item->>'enlace' ~ '^https://(www|espndeportes)\.espn\.com(\.mx)?/[^[:space:]]+$'))
      order by item->>'id'
    ), nuevos as (
      insert into privado.nexo_fase8_push_vistos(tipo,ruta,equipo,referencia)
      select fuente.tipo,fuente.ruta,fuente.equipo,c.ref from candidatos c
      on conflict do nothing returning referencia
    )
    insert into privado.nexo_fase8_push_eventos(titular,tipo,referencia,detalle)
      select f.titular,fuente.tipo,fuente.ruta||':'||c.ref,
        jsonb_build_object('ruta',fuente.ruta,'equipo',fuente.equipo,'id',c.ref) ||
          case when fuente.tipo='noticia' then jsonb_build_object('titulo',c.item->>'titulo','enlace',c.item->>'enlace') else '{}'::jsonb end
      from nuevos n join candidatos c on c.ref=n.referencia
      join privado.nexo_push_favoritos f on (f.tipo,f.ruta,f.equipo)=(fuente.tipo,fuente.ruta,fuente.equipo)
      where fuente.iniciada
      on conflict do nothing;
    update privado.nexo_fase8_push_fuentes set iniciada=true,turno=null,
      siguiente=now()+case when fuente.tipo='resultado' then interval '15 minutes' else interval '1 hour' end
      where (tipo,ruta,equipo)=(fuente.tipo,fuente.ruta,fuente.equipo);
    return '{"ok":true}'::jsonb;
  elsif p_accion='cuenta' then
    insert into privado.nexo_fase8_push_eventos(titular,tipo,referencia,detalle)
    select c.titular,'cuenta','clave:' || (p_datos->>'cambio'),'{}'::jsonb
    from privado.nexo_fase8_push_cuentas c join privado.nexo_v1_cuentas v on v.auth_id=c.titular
    join public.usuarios u on u.chat_id=v.usuario and u.activo
    where c.activo and c.titular=(p_datos->>'id')::uuid and 'cuenta'=any(c.tipos_eventos)
      and p_datos->>'cambio' ~ '^[0-9T:Z+.\-]{20,40}$'
    on conflict do nothing;
    return '{"ok":true}'::jsonb;
  elsif p_accion='lote' then
    insert into privado.nexo_fase8_push_cola(titular,dispositivo,llave,tipo,evento,creado)
    select e.titular,d.id,'evento:'||e.id::text,e.tipo,e.id,e.creado from privado.nexo_fase8_push_eventos e
    join privado.nexo_fase8_push_cuentas c on c.titular=e.titular and c.activo and e.tipo=any(c.tipos_eventos)
    join privado.nexo_fase8_push_dispositivos d on d.titular=e.titular and d.endpoint is not null and d.activado<=e.creado
    where e.creado>now()-interval '24 hours' and not exists (select from privado.nexo_fase8_push_cola q
      where (q.titular,q.dispositivo,q.llave)=(e.titular,d.id,'evento:'||e.id::text))
    order by e.creado limit 200 on conflict do nothing;
    with reserva as (
      select q.titular,q.dispositivo,q.llave from privado.nexo_fase8_push_cola q
      join privado.nexo_fase8_push_eventos e on e.id=q.evento and e.titular=q.titular and e.tipo=q.tipo
      join privado.nexo_fase8_push_cuentas c on c.titular=q.titular and c.activo and e.tipo=any(c.tipos_eventos)
      join privado.nexo_v1_cuentas v on v.auth_id=c.titular
      join public.usuarios u on u.chat_id=v.usuario and u.activo
      join privado.nexo_fase8_push_dispositivos d on (d.titular,d.id)=(q.titular,q.dispositivo)
      where d.endpoint is not null and q.creado>=d.activado and q.creado>now()-interval '24 hours'
        and not q.terminado and q.intentos<3 and q.siguiente<=now()
        and not privado.nexo_push_silencio(c.zona,c.silencio_desde,c.silencio_hasta,now())
        and (e.tipo='cuenta' or exists (
          select from privado.nexo_push_favoritos f where f.titular=e.titular and f.tipo=e.tipo
            and f.ruta=e.detalle->>'ruta' and f.equipo=e.detalle->>'equipo'))
      order by q.siguiente,q.llave for update of q skip locked limit 5
    ), tomadas as (
      update privado.nexo_fase8_push_cola q set despacho=despacho_id,intentos=q.intentos+1,siguiente=now()+interval '3 minutes'
      from reserva r where (q.titular,q.dispositivo,q.llave)=(r.titular,r.dispositivo,r.llave) returning q.*
    )
    select coalesce(jsonb_agg(jsonb_build_object('despacho',q.despacho,'dispositivo',q.dispositivo,
      'llave',q.llave,'tipo',q.tipo,'aviso',q.evento,'endpoint',d.endpoint,'p256dh',d.p256dh,'auth',d.auth)),'[]'::jsonb)
    into respuesta from tomadas q join privado.nexo_fase8_push_dispositivos d on (d.titular,d.id)=(q.titular,q.dispositivo);
    return respuesta;
  end if;
  raise exception 'Operación inválida.' using errcode='22023';
end $function$
;

CREATE OR REPLACE FUNCTION public.nexo_fase8_push_eventos_usuario(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := privado.social_actor(p_datos,p_respaldo);
  selecciones text[];
  respuesta jsonb;
begin
  if not exists (select from privado.nexo_fase8_push_cuentas where titular=actor and activo for update) then
    raise exception 'Push no autorizado.' using errcode='42501';
  end if;
  if p_accion='estado' then
    respuesta := public.nexo_fase8_push('estado',p_datos,p_respaldo);
    return respuesta || jsonb_build_object('tipos',(respuesta->'tipos') ||
      (select to_jsonb(tipos_eventos) from privado.nexo_fase8_push_cuentas where titular=actor), 'eventos',true);
  elsif p_accion='preferencias' then
    if jsonb_typeof(p_datos->'tipos') is distinct from 'array' or jsonb_array_length(p_datos->'tipos')>8 then
      raise exception 'Preferencias inválidas.' using errcode='22023';
    end if;
    select array(select distinct value from jsonb_array_elements_text(p_datos->'tipos')) into selecciones;
    if not selecciones <@ array['comentario','respuesta','seguidor','solicitud','seguimiento_aceptado','resultado','noticia','cuenta'] then
      raise exception 'Preferencias inválidas.' using errcode='22023';
    end if;
    respuesta := public.nexo_fase8_push('preferencias',p_datos || jsonb_build_object('tipos',
      array(select t from unnest(selecciones) t where t not in ('resultado','noticia','cuenta'))),p_respaldo);
    update privado.nexo_fase8_push_cuentas set tipos_eventos=
      array(select t from unnest(selecciones) t where t in ('resultado','noticia','cuenta')) where titular=actor;
    return respuesta;
  elsif p_accion='destino' then
    select e.detalle || jsonb_build_object('tipo',e.tipo) into respuesta
    from privado.nexo_fase8_push_eventos e where e.id=(p_datos->>'id')::uuid and e.titular=actor
      and (e.tipo='cuenta' or exists (
        select from privado.nexo_push_favoritos f where f.titular=actor and f.tipo=e.tipo
          and f.ruta=e.detalle->>'ruta' and f.equipo=e.detalle->>'equipo'));
    return coalesce(respuesta,public.nexo_fase8_push('destino',p_datos,p_respaldo));
  end if;
  raise exception 'Operación inválida.' using errcode='22023';
end $function$
;

CREATE OR REPLACE FUNCTION public.nexo_fase8_push_job(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  resultado jsonb;
  lote uuid := gen_random_uuid();
  recibido uuid := (p_datos->>'despacho')::uuid;
  entrega privado.nexo_fase8_push_cola;
  http_status integer := (p_datos->>'http')::integer;
  prueba_id uuid := (p_datos->>'prueba')::uuid;
begin
  if not coalesce((select activo and respaldo_sha=p_respaldo from privado.nexo_v1_control where unico),false) then
    raise exception 'Entrega no autorizada.' using errcode='42501';
  end if;
  if p_accion in ('lote','prueba') then
    if p_accion='lote' then
    insert into privado.nexo_fase8_push_cola(titular,dispositivo,llave,tipo,aviso,creado)
    select a.destino,d.id,'social:'||a.id::text,a.tipo,a.id,a.creado
    from privado.social_avisos a
      join privado.nexo_fase8_push_cuentas c on c.titular=a.destino and c.activo and a.tipo=any(c.tipos)
      join privado.nexo_fase8_push_dispositivos d on d.titular=a.destino and d.endpoint is not null and d.activado<=a.creado
    where a.leido is null and a.creado>now()-interval '24 hours' and privado.social_aviso_visible(a)
      and not exists (select from privado.nexo_fase8_push_cola q
        where q.titular=a.destino and q.dispositivo=d.id and q.llave='social:'||a.id::text)
    order by a.creado limit 200 on conflict do nothing;
    end if;
    with reserva as (
      select q.titular,q.dispositivo,q.llave
      from privado.nexo_fase8_push_cola q
        join privado.nexo_fase8_push_cuentas c on c.titular=q.titular and c.activo
        join privado.nexo_fase8_push_dispositivos d on d.titular=q.titular and d.id=q.dispositivo
      where d.endpoint is not null and q.creado>=d.activado and q.creado>now()-interval '24 hours'
        and (q.tipo<>'prueba' or q.creado>now()-interval '10 minutes')
        and (p_accion='lote' or (q.tipo='prueba' and q.llave='prueba:'||prueba_id::text))
        and not q.terminado and q.intentos<3 and q.siguiente<=now()
        and (q.tipo='prueba' or (q.tipo=any(c.tipos) and exists (
            select from privado.social_avisos a where a.id=q.aviso and a.leido is null and privado.social_aviso_visible(a))))
        and not privado.nexo_push_silencio(c.zona,c.silencio_desde,c.silencio_hasta,now())
      order by q.siguiente,q.llave for update of q skip locked limit 15
    ), tomadas as (
      update privado.nexo_fase8_push_cola q set despacho=lote,intentos=q.intentos+1,siguiente=now()+interval '3 minutes',
        intento_en=now(),resultado=null,proveedor_http=null
      from reserva r where (q.titular,q.dispositivo,q.llave)=(r.titular,r.dispositivo,r.llave) returning q.*
    )
    select coalesce(jsonb_agg(jsonb_build_object('despacho',q.despacho,'dispositivo',q.dispositivo,
      'llave',q.llave,'tipo',q.tipo,'aviso',q.aviso,'endpoint',d.endpoint,'p256dh',d.p256dh,'auth',d.auth)),'[]'::jsonb)
    into resultado from tomadas q join privado.nexo_fase8_push_dispositivos d on (d.titular,d.id)=(q.titular,q.dispositivo);
    return resultado;
  elsif p_accion='confirma' and p_datos->>'estado' in ('enviado','expirado','reintentar','descartar') then
    update privado.nexo_fase8_push_cola set terminado=(p_datos->>'estado'<>'reintentar' or intentos>=3),despacho=null,
      resultado=p_datos->>'estado',proveedor_http=http_status
    where despacho=recibido and dispositivo=(p_datos->>'dispositivo')::uuid and llave=p_datos->>'llave'
    returning * into entrega;
    if found and p_datos->>'estado'='expirado' then
      update privado.nexo_fase8_push_dispositivos set endpoint=null,p256dh=null,auth=null
      where titular=entrega.titular and id=entrega.dispositivo and endpoint=p_datos->>'endpoint';
    end if;
    return '{"ok":true}'::jsonb;
  end if;
  raise exception 'Operación inválida.' using errcode='22023';
end $function$
;

CREATE OR REPLACE FUNCTION public.nexo_progol_operacion(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  cambios integer := 0;
  filas integer;
  fila jsonb;
  juego_v text;
  concurso_v integer;
begin
  perform privado.nexo_v1_comprobar(p_respaldo);
  if not coalesce((select activo from privado.nexo_progol_control where unico for share),false) then
    raise exception 'Escritor de Progol en pausa.' using errcode='42501';
  end if;
  if to_regclass('cron.job') is not null then
    if not exists(select from cron.job where jobname='progol' and not active) then
      raise exception 'La tarea histórica de Progol sigue activa o no está identificada.' using errcode='42501';
    end if;
  end if;
  perform pg_advisory_xact_lock(24515);
  if p_accion='guardar' then
    juego_v := p_datos->>'juego';
    concurso_v := (p_datos->>'concurso')::int;
    if concurso_v is null or concurso_v<1 or juego_v is null or juego_v not in ('progol','media','protouch')
      or jsonb_typeof(p_datos->'datos') is distinct from 'object' or octet_length((p_datos->'datos')::text)>80000 then
      raise exception 'Concurso inválido.' using errcode='22023';
    end if;
    insert into public.progol (juego,concurso,datos) values(juego_v,concurso_v,p_datos->'datos')
    on conflict (juego,concurso) do update set datos=excluded.datos, actualizado=now()
      where public.progol.datos is distinct from excluded.datos
        and now()<coalesce((public.progol.datos->>'cierre')::timestamptz,now()+interval '1 day');
    get diagnostics cambios=row_count;
  elsif p_accion='resultados' then
    if jsonb_typeof(p_datos->'concursos') is distinct from 'array'
      or jsonb_array_length(p_datos->'concursos')>30 or octet_length(p_datos::text)>120000 then
      raise exception 'Resultados inválidos.' using errcode='22023';
    end if;
    for fila in select value from jsonb_array_elements(p_datos->'concursos') loop
      juego_v := fila->>'juego';
      concurso_v := (fila->>'concurso')::int;
      if concurso_v is null or concurso_v<1 or juego_v is null or juego_v not in ('progol','media','protouch')
        or jsonb_typeof(fila->'resultados') is distinct from 'object' then
        raise exception 'Resultado inválido.' using errcode='22023';
      end if;
      update public.progol set resultados=coalesce(resultados,'{}'::jsonb)||(fila->'resultados'),actualizado=now()
        where juego=juego_v and concurso=concurso_v
          and resultados is distinct from coalesce(resultados,'{}'::jsonb)||(fila->'resultados');
      get diagnostics filas=row_count;
      cambios := cambios+filas;
    end loop;
  else raise exception 'Operación inválida.' using errcode='22023';
  end if;
  return jsonb_build_object('cambios',cambios);
end $function$
;

CREATE OR REPLACE FUNCTION public.nexo_reanudar_invitacion(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  intento_v uuid := (p_datos->>'intento')::uuid;
  correo_v text := lower(btrim(p_datos->>'email'));
  cuenta uuid;
  invitacion uuid;
begin
  perform privado.nexo_v1_comprobar(p_respaldo);
  if p_accion is distinct from 'reanudar' or intento_v is null or correo_v is null then return false; end if;
  begin
    select id into strict cuenta from auth.users
      where lower(email)=correo_v and invited_at is not null
        and email_confirmed_at is not null and deleted_at is null for update;
  exception when no_data_found or too_many_rows then
    return false;
  end;
  if exists(select from privado.nexo_v1_cuentas where auth_id=cuenta)
    or exists(select from privado.nexo_beta_invitados where auth_id=cuenta) then return false; end if;
  select id into invitacion from privado.nexo_beta_invitaciones i
    where i.intento=intento_v and i.reservado>now()-interval '3 minutes'
      and i.correo_hash=encode(extensions.digest(correo_v,'sha256'),'hex')
      and i.vence>now() and i.revocada is null and i.utilizada is null
      and (i.preparada is null or i.preparada=cuenta)
      and exists(select from privado.nexo_beta_invitadores j where j.auth_id=i.autor and j.activo)
    for update;
  if not found then return false; end if;
  if exists(select from privado.nexo_beta_invitaciones
      where preparada=cuenta and id<>invitacion and revocada is null and utilizada is null and vence>now()) then
    return false;
  end if;
  update privado.nexo_beta_invitaciones set revocada=now()
    where preparada=cuenta and id<>invitacion and revocada is null and utilizada is null and vence<=now();
  update privado.nexo_beta_invitaciones set preparada=cuenta where id=invitacion;
  return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.nexo_v1_comunidad(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_usuario text := p_datos->>'usuario';
begin
  perform privado.nexo_v1_comprobar(p_respaldo);
  if not exists(select 1 from privado.nexo_v1_cuentas c join public.usuarios u on u.chat_id = c.usuario
                where c.usuario = v_usuario and u.activo) then
    raise exception 'Sin permiso de consulta.' using errcode = '42501';
  end if;

  if p_accion = 'imagen' then
    return (select to_jsonb(imagen) from public.publicaciones
      where id = (p_datos->>'id')::bigint and activa and expira > now() and imagen is not null);
  elsif p_accion = 'feed' then
    return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'autor', coalesce(nullif(u.nombre, ''), 'Alguien'),
      'uid', public.uid_publico(p.usuario), 'mio', p.usuario = v_usuario, 'historia', p.historia,
      'texto', p.texto, 'link', p.link, 'foto', p.imagen is not null, 'creada', p.creada, 'expira', p.expira,
      'apuesta', (select jsonb_build_object(
        'partido', a.partido, 'seleccion', a.seleccion, 'cuota', coalesce(a.cuota_original, a.cuota), 'casa', a.casa,
        'liga', a.liga, 'logo', a.logo, 'cartera', a.cartera, 'resultado', a.resultado, 'marcador', a.marcador, 'prob', a.prob,
        'monto', case when p.mostrar_monto then coalesce(a.monto_original, a.monto) end,
        'cobro', case when p.mostrar_monto then a.cobro end,
        'valor', case when a.prob is null then null else coalesce(a.cuota_original, a.cuota) * a.prob >= 1.03 end
      ) from public.apuestas a where a.id = p.apuesta_id and a.usuario = p.usuario),
      'reacciones', coalesce((select jsonb_object_agg(r.emoji, r.total) from (
        select emoji, count(*) total from public.reacciones
        where publicacion_id = p.id and activa group by emoji) r), '{}'::jsonb),
      'mias', coalesce((select jsonb_agg(emoji) from public.reacciones
        where publicacion_id = p.id and usuario = v_usuario and activa), '[]'::jsonb)
    ) order by p.creada, p.id), '[]'::jsonb)
    from (select * from public.publicaciones
      where activa and not muro and expira > now()
      order by creada desc, id desc limit 100) p
    left join public.usuarios u on u.chat_id = p.usuario);
  end if;
  raise exception 'Operación de consulta desconocida.';
end;
$function$
;

CREATE OR REPLACE FUNCTION public.nexo_v1_identidad(p_accion text, p_datos jsonb, p_respaldo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid;
  v_token text;
  v_usuario text := p_datos->>'usuario';
  v_hash text := encode(extensions.digest(coalesce(p_datos->>'token', ''), 'sha256'), 'hex');
begin
  perform privado.nexo_v1_comprobar(p_respaldo);
  if p_accion = 'estado' then return 'true'::jsonb; end if;

  if p_accion = 'resolver' then
    return (select to_jsonb(c.usuario)
      from privado.nexo_v1_sesiones s
      join privado.nexo_v1_cuentas c on c.auth_id = s.auth_id
      join auth.users a on a.id = c.auth_id and a.email_confirmed_at is not null and a.deleted_at is null
      join public.usuarios u on u.chat_id = c.usuario and u.activo
      where s.token_hash = v_hash and s.expira > now());
  elsif p_accion = 'salir' then
    update privado.nexo_v1_sesiones set expira = now() where token_hash = v_hash and expira > now();
    return 'true'::jsonb;
  elsif p_accion = 'correo' then
    return (select to_jsonb(a.email)
      from privado.nexo_v1_cuentas c
      join auth.users a on a.id = c.auth_id and a.email_confirmed_at is not null and a.deleted_at is null
      join public.usuarios u on u.chat_id = c.usuario and u.activo
      where c.usuario = v_usuario);
  elsif p_accion = 'terminos' then
    return (select coalesce(c.terminos, u.terminos, '{}'::jsonb)
      from privado.nexo_v1_cuentas c join public.usuarios u on u.chat_id = c.usuario
      where c.usuario = v_usuario and u.activo);
  elsif p_accion = 'aceptar_terminos' then
    update privado.nexo_v1_cuentas
    set terminos = jsonb_build_object('v', '2026-11-10', 'fecha', now(), 'medio', 'nexo')
    where usuario = v_usuario;
    return 'true'::jsonb;
  end if;

  v_id := (p_datos->>'id')::uuid;
  if p_accion = 'revocar' then
    update privado.nexo_v1_sesiones set expira = now() where auth_id = v_id and expira > now();
    return 'true'::jsonb;
  elsif p_accion = 'sesion' then
    if not exists(
      select 1 from privado.nexo_v1_cuentas c
      join auth.users a on a.id = c.auth_id and a.email_confirmed_at is not null and a.deleted_at is null
      join public.usuarios u on u.chat_id = c.usuario and u.activo
      where c.auth_id = v_id
    ) then return null; end if;
    v_token := encode(extensions.gen_random_bytes(32), 'hex');
    insert into privado.nexo_v1_sesiones (token_hash, auth_id, expira)
    values (encode(extensions.digest(v_token, 'sha256'), 'hex'), v_id, now() + interval '7 days');
    return jsonb_build_object('token', v_token);
  end if;
  raise exception 'Operación de identidad desconocida.';
end;
$function$
;

CREATE OR REPLACE FUNCTION public.notif(p_clave text, p_accion text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_res jsonb; v_u text := p_datos->>'usuario'; v_hoy date := (now() at time zone 'America/Mexico_City')::date;
begin
  if not exists(select 1 from privado.secretos where nombre = 'bot' and valor = p_clave) then raise exception 'no autorizado'; end if;

  if p_accion = 'vapid' then
    return to_jsonb((select valor from privado.secretos where nombre = 'vapid_privada'));

  elsif p_accion = 'alta' then
    insert into public.push_subs (endpoint, usuario, p256dh, auth, nombre)
    values (p_datos->>'endpoint', v_u, p_datos->>'p256dh', p_datos->>'auth', left(p_datos->>'nombre', 60))
    on conflict (endpoint) do update set usuario = excluded.usuario, p256dh = excluded.p256dh, auth = excluded.auth,
      nombre = coalesce(excluded.nombre, public.push_subs.nombre), activo = true, fallos = 0;
    return 'true'::jsonb;

  elsif p_accion = 'baja' then
    update public.push_subs set activo = false where endpoint = p_datos->>'endpoint' and (v_u is null or usuario = v_u);
    return 'true'::jsonb;

  elsif p_accion = 'mis' then
    select coalesce(jsonb_agg(jsonb_build_object('endpoint', endpoint, 'nombre', nombre, 'creado', creado, 'ultimo', ultimo) order by creado), '[]'::jsonb)
      into v_res from public.push_subs where usuario = v_u and activo;
    return v_res;

  elsif p_accion = 'destinos' then
    -- celulares activos (de usuarios activos), opcionalmente solo de ciertos usuarios
    select coalesce(jsonb_agg(jsonb_build_object('usuario', s.usuario, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
             'avisos', coalesce(u.avisos, '{}'::jsonb))), '[]'::jsonb)
      into v_res
      from public.push_subs s join public.usuarios u on u.chat_id = s.usuario
     where s.activo and coalesce(u.activo, true)
       and (p_datos->'usuarios' is null or jsonb_typeof(p_datos->'usuarios') <> 'array' or s.usuario in (select jsonb_array_elements_text(p_datos->'usuarios')));
    return v_res;

  elsif p_accion = 'gente' then
    -- usuarios activos con sus preferencias (para avisos por Telegram de los tipos nuevos)
    select coalesce(jsonb_agg(jsonb_build_object('usuario', chat_id, 'nombre', nombre, 'avisos', coalesce(avisos, '{}'::jsonb))), '[]'::jsonb)
      into v_res from public.usuarios
     where coalesce(activo, true)
       and (p_datos->'usuarios' is null or jsonb_typeof(p_datos->'usuarios') <> 'array' or chat_id in (select jsonb_array_elements_text(p_datos->'usuarios')));
    return v_res;

  elsif p_accion = 'enviado' then
    update public.push_subs set ultimo = now(), fallos = 0 where endpoint = p_datos->>'endpoint';
    return 'true'::jsonb;

  elsif p_accion = 'fallo' then
    update public.push_subs set fallos = fallos + 1,
      activo = case when (p_datos->>'gone')::boolean or fallos >= 9 then false else activo end
     where endpoint = p_datos->>'endpoint';
    return 'true'::jsonb;

  elsif p_accion = 'resumen_quienes' then
    -- a quién le toca su resumen a esta hora (hora del centro de México) y este día (0 = domingo)
    select coalesce(jsonb_agg(jsonb_build_object('usuario', chat_id, 'nombre', nombre, 'avisos', avisos)), '[]'::jsonb) into v_res
      from public.usuarios
     where coalesce(activo, true)
       and coalesce((avisos->'resumen'->>'activo')::boolean, false)
       and (avisos->'resumen'->>'hora')::int = (p_datos->>'hora')::int
       and (avisos->'resumen'->'dias' is null or jsonb_typeof(avisos->'resumen'->'dias') <> 'array'
            or jsonb_array_length(avisos->'resumen'->'dias') = 0
            or (avisos->'resumen'->'dias') @> to_jsonb((p_datos->>'dia')::int));
    return v_res;

  elsif p_accion = 'resumen' then
    with a as (
      select cartera, resultado, monto, cuota, creada,
             (cerrada at time zone 'America/Mexico_City')::date dia,
             case resultado when 'gana' then monto*(cuota-1) when 'pierde' then -monto else 0 end g
        from public.apuestas where usuario = v_u)
    select jsonb_build_object(
      'nombre', (select nombre from public.usuarios where chat_id = v_u),
      'banca_bot', (select banca_inicial + public.neto_mov(chat_id) from public.usuarios where chat_id = v_u)
                   + coalesce((select sum(g) from a where cartera = 'bot'), 0),
      'en_juego', coalesce((select sum(monto) from a where resultado = 'pendiente'), 0),
      'pendientes', (select count(*) from a where resultado = 'pendiente'),
      'hoy', (select jsonb_build_object('n', count(*), 'g', coalesce(sum(g), 0), 'gan', count(*) filter (where resultado = 'gana'), 'per', count(*) filter (where resultado = 'pierde'))
                from a where resultado <> 'pendiente' and dia = v_hoy),
      'ayer', (select jsonb_build_object('n', count(*), 'g', coalesce(sum(g), 0)) from a where resultado <> 'pendiente' and dia = v_hoy - 1),
      'semana', (select jsonb_build_object('n', count(*), 'g', coalesce(sum(g), 0), 'gan', count(*) filter (where resultado = 'gana'), 'per', count(*) filter (where resultado = 'pierde'))
                from a where resultado <> 'pendiente' and dia > v_hoy - 7),
      'mes', (select jsonb_build_object('n', count(*), 'g', coalesce(sum(g), 0)) from a where resultado <> 'pendiente' and date_trunc('month', dia) = date_trunc('month', v_hoy)),
      'senales_hoy', (select count(distinct evento) from public.senales where (creada at time zone 'America/Mexico_City')::date = v_hoy),
      'progol', (select jsonb_agg(jsonb_build_object('juego', juego, 'concurso', concurso, 'cierre', datos->>'cierre'))
                   from public.progol where resultados is null and coalesce((datos->>'cierre')::timestamptz, now()) > now())
    ) into v_res;
    return v_res;

  elsif p_accion = 'bandeja_guardar' then
    with ins as (
      insert into public.avisos_bandeja (usuario, tipo, titulo, cuerpo, url, img)
      select f->>'usuario', f->>'tipo', left(f->>'titulo', 120), left(f->>'cuerpo', 600), left(f->>'url', 200),
             case when jsonb_typeof(f->'img') = 'object' then f->'img' end
        from jsonb_array_elements(coalesce(p_datos->'filas', '[]'::jsonb)) f
       where coalesce(f->>'usuario', '') <> '' and coalesce(f->>'titulo', '') <> ''
      returning id, usuario)
    select coalesce(jsonb_object_agg(usuario, id), '{}'::jsonb) into v_res from ins;
    return v_res;

  elsif p_accion = 'bandeja' then
    select jsonb_build_object(
      'no_leidas', (select count(*) from public.avisos_bandeja where usuario = v_u and leido is null and creado > now() - interval '30 days'),
      'lista', coalesce((select jsonb_agg(to_jsonb(b) order by b.creado desc) from (
          select id, tipo, titulo, cuerpo, url, img, creado, leido from public.avisos_bandeja
           where usuario = v_u order by creado desc limit 80) b), '[]'::jsonb)) into v_res;
    return v_res;

  elsif p_accion = 'bandeja_n' then
    return to_jsonb((select count(*) from public.avisos_bandeja where usuario = v_u and leido is null and creado > now() - interval '30 days'));

  elsif p_accion = 'bandeja_leer' then
    update public.avisos_bandeja set leido = now()
     where usuario = v_u and leido is null and (p_datos->>'id' is null or id = (p_datos->>'id')::bigint);
    return 'true'::jsonb;

  elsif p_accion = 'marca_get' then
    return (select valor from public.avisos_marcas where clave = p_datos->>'clave');

  elsif p_accion = 'marca_set' then
    insert into public.avisos_marcas (clave, valor) values (p_datos->>'clave', p_datos->'valor')
    on conflict (clave) do update set valor = excluded.valor, actualizado = now();
    return 'true'::jsonb;
  end if;
  raise exception 'acción desconocida: %', p_accion;
end; $function$
;

CREATE OR REPLACE FUNCTION public.opinion(p_clave text, p_accion text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_u text := p_datos->>'usuario';
  v_id bigint;
  v_r public.opiniones;
begin
  if not exists(select 1 from privado.secretos where nombre = 'bot' and valor = p_clave) then
    raise exception 'no autorizado';
  end if;

  if p_accion = 'crear' then
    if length(trim(coalesce(p_datos->>'texto',''))) < 3 then raise exception 'Escribe tu comentario'; end if;
    if (select count(*) from public.opiniones where usuario = v_u and creado > now() - interval '1 hour') >= 10 then
      raise exception 'Ya mandaste muchas en la última hora, gracias. Intenta más tarde.';
    end if;
    insert into public.opiniones(usuario, tipo, estrellas, texto, seccion)
    values (v_u, coalesce(nullif(p_datos->>'tipo',''),'idea'), nullif(p_datos->>'estrellas','')::int,
            left(trim(p_datos->>'texto'), 1000), left(nullif(p_datos->>'seccion',''), 40))
    returning * into v_r;
    return to_jsonb(v_r) || jsonb_build_object('nombre', (select nombre from public.usuarios where chat_id = v_u));

  elsif p_accion = 'lista' then
    -- todas (con nombre y votos); el que pide ve marcado lo suyo
    return coalesce((select jsonb_agg(x order by x.ord, x.creado desc) from (
      select o.id, o.tipo, o.estrellas, o.texto, o.seccion, o.estado, o.respuesta, o.creado, o.actualizado,
             coalesce(u.nombre, 'Alguien') nombre, (o.usuario = v_u) mia,
             cardinality(o.votos) votos, (v_u = any(o.votos)) vote,
             case when o.estado in ('hecha','no') then 1 else 0 end ord
      from public.opiniones o left join public.usuarios u on u.chat_id = o.usuario
      where o.creado > now() - interval '120 days' limit 200) x), '[]'::jsonb);

  elsif p_accion = 'votar' then
    v_id := (p_datos->>'id')::bigint;
    update public.opiniones set votos = case when v_u = any(votos) then array_remove(votos, v_u) else votos || v_u end
    where id = v_id and usuario <> v_u;
    return jsonb_build_object('ok', true);

  elsif p_accion = 'estado' then
    -- solo el dueño (lo valida la API)
    v_id := (p_datos->>'id')::bigint;
    update public.opiniones set
      estado = coalesce(nullif(p_datos->>'estado',''), estado),
      respuesta = coalesce(nullif(p_datos->>'respuesta',''), respuesta),
      actualizado = now()
    where id = v_id returning * into v_r;
    if v_r.id is null then raise exception 'No existe esa opinión'; end if;
    return to_jsonb(v_r);

  elsif p_accion = 'resumen' then
    return jsonb_build_object(
      'nuevas', (select count(*) from public.opiniones where estado = 'nueva'),
      'promedio', (select round(avg(estrellas)::numeric, 1) from public.opiniones where estrellas is not null),
      'calificaciones', (select count(*) from public.opiniones where estrellas is not null),
      'hechas', (select count(*) from public.opiniones where estado = 'hecha'));
  end if;
  raise exception 'acción desconocida';
end $function$
;

CREATE OR REPLACE FUNCTION public.perfiles(p_clave text, p_accion text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_u text := p_datos->>'usuario';
  v_obj text;
  v_p jsonb;
  v_res jsonb;
begin
  if not exists(select 1 from privado.secretos where nombre = 'bot' and valor = p_clave) then raise exception 'no autorizado'; end if;
  if v_u is null or not exists(select 1 from public.usuarios where chat_id = v_u and activo) then raise exception 'usuario sin acceso'; end if;

  if p_accion = 'avatares' then
    -- caritas de todos los usuarios activos (para historias y comunidad)
    select coalesce(jsonb_object_agg(public.uid_publico(u.chat_id), jsonb_build_object(
             'nombre', coalesce(nullif(u.nombre, ''), 'Alguien'), 'emoji', u.perfil->>'emoji', 'color', u.perfil->>'color',
             'foto', u.perfil->>'foto', 'yo', u.chat_id = v_u)), '{}'::jsonb)
      into v_res from public.usuarios u where u.activo;
    return v_res;

  elsif p_accion = 'ver' then
    select chat_id into v_obj from public.usuarios where activo and public.uid_publico(chat_id) = p_datos->>'uid';
    if v_obj is null then return 'null'::jsonb; end if;
    with c as (select a.*, coalesce(a.cuota_original, a.cuota) cq,
                 case when a.resultado = 'gana' then a.monto * (a.cuota - 1) when a.resultado = 'pierde' then -a.monto else 0 end g
               from public.apuestas a where a.usuario = v_obj and a.resultado in ('gana','pierde','nula')),
         r as (select resultado, row_number() over (order by coalesce(cerrada, creada) desc) n from c where resultado <> 'nula'),
         racha as (select count(*) k from r where n < coalesce((select min(n) from r where resultado = 'pierde'), 1e9))
    select jsonb_build_object(
      'uid', p_datos->>'uid', 'mio', v_obj = v_u,
      'nombre', coalesce(nullif(u.nombre, ''), 'Alguien'), 'desde', u.creado, 'perfil', u.perfil - 'foto', 'foto', u.perfil->>'foto',
      'equipo', u.equipo_fav,
      'mascota', (select jsonb_build_object('especie', m.especie, 'nombre', m.nombre) from public.mascota m where m.usuario = v_obj),
      'logros', coalesce((select jsonb_agg(l.logro order by l.creada) from public.logros l where l.usuario = v_obj), '[]'::jsonb),
      'stats', (select jsonb_build_object(
          'cerradas', count(*) filter (where resultado <> 'nula'),
          'ganadas', count(*) filter (where resultado = 'gana'),
          'perdidas', count(*) filter (where resultado = 'pierde'),
          'roi', case when sum(monto) filter (where resultado <> 'nula') > 0 then round(sum(g) / sum(monto) filter (where resultado <> 'nula') * 100, 1) end,
          'neto', case when v_obj = v_u or coalesce((u.perfil->>'mostrar_dinero')::boolean, false) then round(sum(g), 2) end,
          'racha', (select k from racha),
          'disciplina', case when count(*) filter (where prob is not null and resultado <> 'nula') >= 3 then
              round(100.0 * count(*) filter (where prob is not null and resultado <> 'nula' and cq * prob >= 1.03) / count(*) filter (where prob is not null and resultado <> 'nula')) end,
          'mejor', (select jsonb_build_object('seleccion', x.seleccion, 'cuota', x.cq, 'partido', x.partido) from c x where x.resultado = 'gana' order by x.cq desc limit 1),
          'clv', (select round(avg(clv) * 100, 1) from public.apuestas where usuario = v_obj and clv is not null)
        ) from c),
      'muro', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'texto', p.texto, 'creada', p.creada, 'link', p.link,
             'reacciones', (select count(*) from public.reacciones r where r.publicacion_id = p.id and r.activa),
             'apuesta', (select jsonb_build_object('seleccion', a.seleccion, 'cuota', coalesce(a.cuota_original, a.cuota), 'resultado', a.resultado, 'partido', a.partido, 'casa', a.casa)
                         from public.apuestas a where a.id = p.apuesta_id)) order by p.creada desc)
           from (select * from public.publicaciones where usuario = v_obj and activa and muro order by creada desc limit 90) p), '[]'::jsonb),
      'historias', (select count(*) from public.publicaciones where usuario = v_obj and activa and historia and expira > now())
    ) into v_res from public.usuarios u where u.chat_id = v_obj;
    return v_res;

  elsif p_accion = 'editar' then
    v_p := coalesce(p_datos->'perfil', '{}'::jsonb);
    if (v_p->>'foto') is not null and ((v_p->>'foto') !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' or length(v_p->>'foto') > 90000) then
      return jsonb_build_object('error', 'La foto no es válida o es muy pesada.');
    end if;
    if (v_p->>'portada_foto') is not null and ((v_p->>'portada_foto') !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' or length(v_p->>'portada_foto') > 260000) then
      return jsonb_build_object('error', 'La foto de portada no es válida o es muy pesada.');
    end if;
    if (v_p->>'color') is not null and (v_p->>'color') !~ '^#[0-9a-fA-F]{6}$' then return jsonb_build_object('error', 'Color inválido.'); end if;
    update public.usuarios set perfil = jsonb_strip_nulls(jsonb_build_object(
        'bio', left(trim(coalesce(v_p->>'bio', '')), 140),
        'emoji', left(v_p->>'emoji', 8), 'color', v_p->>'color', 'foto', v_p->>'foto',
        'portada', left(v_p->>'portada', 20), 'portada_foto', v_p->>'portada_foto', 'frase', left(trim(coalesce(v_p->>'frase', '')), 40),
        'mostrar_dinero', coalesce((v_p->>'mostrar_dinero')::boolean, false)))
     where chat_id = v_u and activo;
    return 'true'::jsonb;
  end if;
  raise exception 'acción desconocida: %', p_accion;
end; $function$
;

CREATE OR REPLACE FUNCTION public.resultados(p_clave text, p_accion text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_res jsonb;
begin
  if not exists(select 1 from privado.secretos where nombre = 'bot' and valor = p_clave) then
    raise exception 'no autorizado';
  end if;

  if p_accion = 'pendientes' then
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', a.id, 'usuario', a.usuario, 'cartera', a.cartera, 'partido', a.partido, 'seleccion', a.seleccion,
             'cuota', a.cuota, 'monto', a.monto, 'creada', a.creada, 'evento', a.evento, 'descartados', a.descartados, 'anticipado', a.anticipado)), '[]'::jsonb)
      into v_res
      from public.apuestas a join public.usuarios u on u.chat_id = a.usuario and u.activo
     where a.resultado = 'pendiente' and a.creada > now() - interval '5 days';
    return v_res;

  elsif p_accion = 'proponer' then
    update public.apuestas
       set evento = p_datos->>'evento', marcador = left(p_datos->>'marcador', 200),
           logo = coalesce(nullif(logo, ''), left(p_datos->>'logo', 400))
     where id = (p_datos->>'id')::bigint and resultado = 'pendiente'
       and evento is distinct from p_datos->>'evento'
       and not (p_datos->>'evento' = any(descartados))
    returning jsonb_build_object('id', id) into v_res;
    return coalesce(v_res, 'null'::jsonb);

  elsif p_accion = 'descartar' then
    update public.apuestas
       set descartados = array_append(descartados, evento), evento = null, marcador = null
     where id = (p_datos->>'id')::bigint and usuario = p_datos->>'usuario'
    returning jsonb_build_object('id', id) into v_res;
    return coalesce(v_res, 'null'::jsonb);

  elsif p_accion = 'logo' then
    update public.apuestas
       set logo = coalesce(logo, left(p_datos->>'logo', 400)),
           liga = coalesce(liga, left(p_datos->>'liga', 40)),
           liga_logo = coalesce(liga_logo, left(p_datos->>'liga_logo', 400))
     where id = (p_datos->>'id')::bigint
    returning jsonb_build_object('id', id) into v_res;
    return coalesce(v_res, 'null'::jsonb);

  elsif p_accion = 'logo_forzar' then
    -- El usuario eligió el club correcto: reemplaza logo y liga (solo en sus propias apuestas)
    update public.apuestas
       set logo = left(p_datos->>'logo', 400), liga = left(p_datos->>'liga', 40), liga_logo = left(p_datos->>'liga_logo', 400)
     where id = (p_datos->>'id')::bigint and usuario = p_datos->>'usuario'
    returning jsonb_build_object('id', id) into v_res;
    return coalesce(v_res, 'null'::jsonb);
  end if;

  raise exception 'acción desconocida: %', p_accion;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.senal(p_clave text, p_accion text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_res jsonb;
  v_s public.senales;
begin
  if not exists(select 1 from privado.secretos where nombre = 'bot' and valor = p_clave) then
    raise exception 'no autorizado';
  end if;

  if p_accion = 'guardar' then
    with nuevas as (
      insert into public.senales (lote, evento, partido, deporte, inicio, mercado, seleccion, prob, minima, pin, minima_pa, poly)
      select p_datos->>'lote', f->>'evento', left(f->>'partido', 120), coalesce(f->>'deporte', ''),
             nullif(f->>'inicio', '')::timestamptz, f->>'mercado', left(f->>'seleccion', 120),
             nullif(f->>'prob', '')::numeric, nullif(f->>'minima', '')::numeric, nullif(f->>'pin', '')::numeric, nullif(f->>'minima_pa', '')::numeric, nullif(f->>'poly', '')::numeric
        from jsonb_array_elements(p_datos->'filas') f
      returning id, evento, mercado, seleccion)
    select coalesce(jsonb_agg(to_jsonb(nuevas)), '[]'::jsonb) into v_res from nuevas;
    return v_res;

  elsif p_accion = 'hermanas' then
    select * into v_s from public.senales where id = (p_datos->>'id')::bigint;
    if v_s.id is null then return 'null'::jsonb; end if;
    select jsonb_build_object('partido', v_s.partido, 'inicio', v_s.inicio,
             'opciones', coalesce(jsonb_agg(to_jsonb(s) order by s.id), '[]'::jsonb))
      into v_res from public.senales s where s.lote = v_s.lote and s.evento = v_s.evento;
    return v_res;

  elsif p_accion = 'esperar' then
    insert into privado.esperas (chat_id, senal_id, expira)
    values (p_datos->>'usuario', (p_datos->>'id')::bigint, now() + interval '15 minutes')
    on conflict (chat_id) do update set senal_id = excluded.senal_id, expira = excluded.expira;
    select to_jsonb(s) into v_res from public.senales s where id = (p_datos->>'id')::bigint;
    return coalesce(v_res, 'null'::jsonb);

  elsif p_accion = 'espera' then
    select to_jsonb(s) into v_res
      from privado.esperas e join public.senales s on s.id = e.senal_id
     where e.chat_id = p_datos->>'usuario' and e.expira > now();
    return coalesce(v_res, 'null'::jsonb);

  elsif p_accion = 'fin' then
    update privado.esperas set expira = now() where chat_id = p_datos->>'usuario';
    return 'true'::jsonb;
  end if;

  raise exception 'acción desconocida: %', p_accion;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.terminos(p_clave text, p_accion text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_u text := p_datos->>'usuario';
begin
  if not exists(select 1 from privado.secretos where nombre = 'bot' and valor = p_clave) then raise exception 'no autorizado'; end if;
  if p_accion = 'estado' then
    return coalesce((select terminos from public.usuarios where chat_id = v_u), '{}'::jsonb);
  elsif p_accion = 'aceptar' then
    update public.usuarios set terminos = jsonb_build_object('v', p_datos->>'v', 'fecha', now(), 'medio', p_datos->>'medio') where chat_id = v_u;
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'acción desconocida';
end $function$
;

CREATE OR REPLACE FUNCTION public.torneo(p_clave text, p_accion text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_u text := p_datos->>'usuario';
  v_hoy date := (now() at time zone 'America/Mexico_City')::date;
  v_sem date := v_hoy - (extract(isodow from v_hoy)::int - 1);       -- lunes de esta semana
  v_fin timestamptz := ((v_sem + 7)::timestamp at time zone 'America/Mexico_City');   -- lunes 00:00 siguiente
  v_n int; v_cuota numeric; v_id bigint; v_disp numeric; v_res jsonb; v_ant date; r record; v_pos int := 0;
  PREMIOS numeric[] := array[500, 300, 150];
begin
  if not exists(select 1 from privado.secretos where nombre = 'bot' and valor = p_clave) then raise exception 'no autorizado'; end if;

  if p_accion = 'estado' then
    v_ant := v_sem - 7;
    return jsonb_build_object(
      'semana', v_sem, 'termina', v_fin,
      'banca', 1000 + coalesce((select sum(ganancia) from public.practica where usuario = v_u and torneo = v_sem and estado <> 'pendiente'), 0),
      'en_juego', coalesce((select sum(monto) from public.practica where usuario = v_u and torneo = v_sem and estado = 'pendiente'), 0),
      'mias', coalesce((select jsonb_agg(to_jsonb(p) || jsonb_build_object('piernas',
                 (select jsonb_agg(to_jsonb(g) order by g.inicio) from public.practica_piernas g where g.practica_id = p.id)) order by p.creada desc)
               from public.practica p where p.usuario = v_u and p.torneo = v_sem), '[]'::jsonb),
      'tabla', coalesce((select jsonb_agg(t order by (t->>'banca')::numeric desc, (t->>'n')::int desc) from (
          select jsonb_build_object('nombre', u.nombre, 'yo', u.chat_id = v_u,
                   'banca', 1000 + coalesce(sum(p.ganancia) filter (where p.estado <> 'pendiente'), 0),
                   'en_juego', coalesce(sum(p.monto) filter (where p.estado = 'pendiente'), 0),
                   'n', count(*), 'ganadas', count(*) filter (where p.estado = 'gana')) t
            from public.practica p join public.usuarios u on u.chat_id = p.usuario
           where p.torneo = v_sem group by u.chat_id, u.nombre) z), '[]'::jsonb),
      'anterior', coalesce((select jsonb_agg(t order by (t->>'banca')::numeric desc) from (
          select jsonb_build_object('nombre', u.nombre, 'yo', u.chat_id = v_u,
                   'banca', 1000 + coalesce(sum(p.ganancia) filter (where p.estado <> 'pendiente'), 0), 'n', count(*)) t
            from public.practica p join public.usuarios u on u.chat_id = p.usuario
           where p.torneo = v_ant group by u.chat_id, u.nombre having count(*) >= 3) z), '[]'::jsonb),
      'campeonatos', (select count(*) from public.monedas where usuario = v_u and concepto = 'torneo_1'));

  elsif p_accion = 'crear' then
    select count(*), coalesce(exp(sum(ln(minima))), 1) into v_n, v_cuota
      from public.senales where id in (select (jsonb_array_elements_text(p_datos->'senales'))::bigint)
       and inicio > now() and inicio < v_fin and minima > 1;
    if v_n = 0 or v_n <> jsonb_array_length(p_datos->'senales') then
      return jsonb_build_object('error', 'Alguna selección ya empezó, no está disponible o se juega después del domingo (el torneo cierra el domingo).');
    end if;
    if v_n > 1 and (select count(distinct evento) from public.senales
                     where id in (select (jsonb_array_elements_text(p_datos->'senales'))::bigint)) <> v_n then
      return jsonb_build_object('error', 'En un parlay no puedes repetir partido.');
    end if;
    v_disp := 1000 + coalesce((select sum(ganancia) from public.practica where usuario = v_u and torneo = v_sem and estado <> 'pendiente'), 0)
                   - coalesce((select sum(monto) from public.practica where usuario = v_u and torneo = v_sem and estado = 'pendiente'), 0);
    if coalesce((p_datos->>'monto')::numeric, 0) <= 0 or (p_datos->>'monto')::numeric > v_disp then
      return jsonb_build_object('error', 'No te alcanza la banca del torneo.');
    end if;
    insert into public.practica (usuario, tipo, monto, cuota, torneo)
    values (v_u, case when v_n > 1 then 'parlay' else 'simple' end, (p_datos->>'monto')::numeric, round(v_cuota, 3), v_sem)
    returning id into v_id;
    insert into public.practica_piernas (practica_id, senal_id, evento, partido, deporte, inicio, mercado, seleccion, cuota)
    select v_id, id, evento, partido, deporte, inicio, mercado, seleccion, minima
      from public.senales where id in (select (jsonb_array_elements_text(p_datos->'senales'))::bigint);
    return jsonb_build_object('id', v_id, 'cuota', round(v_cuota, 3));

  elsif p_accion = 'premiar' then
    -- se llama seguido (resultados cada 15 min); premia la semana pasada una sola vez, cuando ya no hay pendientes (o pasó el miércoles)
    v_ant := v_sem - 7;
    if exists(select 1 from privado.avisos where usuario = 'torneo' and clave = 'premiado:' || v_ant) then return '[]'::jsonb; end if;
    if not exists(select 1 from public.practica where torneo = v_ant) then return '[]'::jsonb; end if;
    if exists(select 1 from public.practica where torneo = v_ant and estado = 'pendiente') and v_hoy < v_sem + 2 then return '[]'::jsonb; end if;
    insert into privado.avisos(usuario, clave) values ('torneo', 'premiado:' || v_ant);
    v_res := '[]'::jsonb;
    for r in select p.usuario, u.nombre, 1000 + coalesce(sum(p.ganancia) filter (where p.estado <> 'pendiente'), 0) banca, count(*) n
               from public.practica p join public.usuarios u on u.chat_id = p.usuario
              where p.torneo = v_ant group by p.usuario, u.nombre having count(*) >= 3
              order by 3 desc, 4 desc loop
      v_pos := v_pos + 1;
      if v_pos <= 3 then
        insert into public.monedas (usuario, concepto, monto, puntos) values (r.usuario, 'torneo_' || v_pos, PREMIOS[v_pos], 0);
        if v_pos = 1 then insert into public.logros (usuario, logro) values (r.usuario, 'torneo_campeon') on conflict do nothing; end if;
      end if;
      v_res := v_res || jsonb_build_object('usuario', r.usuario, 'nombre', r.nombre, 'pos', v_pos, 'banca', r.banca, 'n', r.n,
                                           'premio', case when v_pos <= 3 then PREMIOS[v_pos] else 0 end);
    end loop;
    return jsonb_build_object('semana', v_ant, 'tabla', v_res);
  end if;
  raise exception 'acción desconocida';
end $function$
;

CREATE OR REPLACE FUNCTION public.uid_publico(p_chat text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$ select left(md5('perfil:' || p_chat), 12) $function$
;

CREATE OR REPLACE FUNCTION public.web(p_clave text, p_accion text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_chat text;
  v_token text;
  v_u public.usuarios;
  v_nombre text := lower(trim(coalesce(p_datos->>'nombre_web', '')));
begin
  if not exists(select 1 from privado.secretos where nombre = 'bot' and valor = p_clave) then
    raise exception 'no autorizado';
  end if;

  if p_accion = 'cuenta' then
    if v_nombre !~ '^[a-z0-9_.]{3,20}$' then
      return jsonb_build_object('error', 'El usuario debe tener de 3 a 20 letras, números, punto o guion bajo.');
    end if;
    if length(coalesce(p_datos->>'pass', '')) < 6 then
      return jsonb_build_object('error', 'La contraseña debe tener al menos 6 caracteres.');
    end if;
    if exists(select 1 from public.usuarios where usuario_web = v_nombre and chat_id <> p_datos->>'usuario') then
      return jsonb_build_object('error', 'Ese usuario ya está ocupado. Elige otro.');
    end if;
    update public.usuarios
       set usuario_web = v_nombre,
           pass_hash = extensions.crypt(p_datos->>'pass', extensions.gen_salt('bf')),
           fallos = 0, bloqueo = null
     where chat_id = p_datos->>'usuario' and activo
    returning * into v_u;
    if v_u.chat_id is null then return jsonb_build_object('error', 'No tienes acceso al bot.'); end if;
    update privado.sesiones set expira = now() where chat_id = v_u.chat_id and expira > now();
    return jsonb_build_object('ok', true, 'usuario_web', v_nombre);

  elsif p_accion = 'login' then
    select * into v_u from public.usuarios where usuario_web = v_nombre and activo;
    if v_u.chat_id is null then
      return jsonb_build_object('error', 'Usuario o contraseña incorrectos.');
    end if;
    if v_u.bloqueo is not null and v_u.bloqueo > now() then
      return jsonb_build_object('error', 'Demasiados intentos. Espera 15 minutos o cambia tu contraseña desde el bot.');
    end if;
    if v_u.pass_hash is null or extensions.crypt(coalesce(p_datos->>'pass', ''), v_u.pass_hash) <> v_u.pass_hash then
      update public.usuarios
         set fallos = fallos + 1,
             bloqueo = case when fallos + 1 >= 5 then now() + interval '15 minutes' else bloqueo end
       where chat_id = v_u.chat_id;
      return jsonb_build_object('error', 'Usuario o contraseña incorrectos.');
    end if;
    update public.usuarios set fallos = 0, bloqueo = null where chat_id = v_u.chat_id;
    v_token := encode(extensions.gen_random_bytes(32), 'hex');
    insert into privado.sesiones (token_hash, chat_id)
    values (encode(extensions.digest(v_token, 'sha256'), 'hex'), v_u.chat_id);
    return jsonb_build_object('token', v_token);

  elsif p_accion = 'sesion' then
    select s.chat_id into v_chat
      from privado.sesiones s join public.usuarios u on u.chat_id = s.chat_id and u.activo
     where s.token_hash = encode(extensions.digest(coalesce(p_datos->>'token', ''), 'sha256'), 'hex')
       and s.expira > now();
    return coalesce(to_jsonb(v_chat), 'null'::jsonb);

  elsif p_accion = 'salir' then
    update privado.sesiones set expira = now()
     where token_hash = encode(extensions.digest(coalesce(p_datos->>'token', ''), 'sha256'), 'hex');
    return 'true'::jsonb;

  elsif p_accion = 'todas' then
    return jsonb_build_object(
      'nombre', (select nombre from public.usuarios where chat_id = p_datos->>'usuario'),
      'usuario_web', (select usuario_web from public.usuarios where chat_id = p_datos->>'usuario'),
      'banca', (select banca_inicial + public.neto_mov(chat_id) from public.usuarios where chat_id = p_datos->>'usuario'),
      'limite', (select limite_semanal from public.usuarios where chat_id = p_datos->>'usuario'),
      'apuestas', coalesce((select jsonb_agg(to_jsonb(a) order by a.creada desc)
                              from public.apuestas a where a.usuario = p_datos->>'usuario'), '[]'::jsonb));
  end if;

  raise exception 'acción desconocida: %', p_accion;
end;
$function$
;

-- ======================= permisos: el navegador NO entra directo a las tablas, todo pasa por las funciones
revoke all on all tables in schema public from anon, authenticated;
revoke all on all tables in schema privado from anon, authenticated;

-- ======================= secretos (CAMBIA los valores)
-- "bot": una clave larga inventada por ti; va también en Vercel como BOT_CLAVE.
-- "github": un token de GitHub (fine-grained, permiso Actions: write en tu repo) para disparar los procesos a su hora.
insert into privado.secretos (nombre, valor) values ('bot', 'CAMBIA-ESTO-POR-UNA-CLAVE-LARGA'), ('github', 'CAMBIA-ESTO-POR-TU-TOKEN-DE-GITHUB')
  on conflict (nombre) do nothing;

-- ======================= horarios (UTC). Antes edita privado.disparar con TU usuario/repositorio de GitHub.
select cron.schedule('alertas-manana', '0 13 * * *', 'select privado.disparar(''alertas.yml'')');
select cron.schedule('alertas-tarde', '0 0 * * *', 'select privado.disparar(''alertas.yml'')');
select cron.schedule('guru-excel', '45 13 * * *', 'select privado.disparar(''guru_excel.yml'', ''{"prueba":"false"}'')');
select cron.schedule('guru-manana', '25 13 * * *', 'select privado.disparar(''pronosticos.yml'', ''{"prueba":"false"}'')');
select cron.schedule('guru-tarde', '25 0 * * *', 'select privado.disparar(''pronosticos.yml'', ''{"prueba":"false"}'')');
select cron.schedule('melate-registro', '7 * * * *', 'select net.http_get(''https://bot-apuestas-telegram.vercel.app/api/melate?op=registro&juego=todos'', timeout_milliseconds => 30000)');
select cron.schedule('nexo-fase8-push', '* * * * *', 'select net.http_post(url := ''https://bot-apuestas-telegram-git-nexo-beta-ambarcake.vercel.app/api/automatizacion'',
          headers := jsonb_build_object(''content-type'',''application/json'',''x-nexo-push-job'',
            (select decrypted_secret from vault.decrypted_secrets where name=''nexo_fase8_push_job'')),
          body := ''{"op":"nexo_push"}''::jsonb, timeout_milliseconds := 25000)');
select cron.schedule('nexo-progol-operativo', '23 1,7,13,19 * * *', 'select privado.nexo_progol_despachar()');
select cron.schedule('progol', '23 1,7,13,19 * * *', 'select privado.disparar(''progol.yml'', ''{"prueba":"false"}'')');
select cron.schedule('respaldo-mes', '7 15 1 * *', 'select privado.disparar(''respaldo.yml'', ''{"prueba":"false"}'')');
select cron.schedule('resultados-15min', '2,17,32,47 0-7,12-23 * * *', 'select privado.disparar(''resultados.yml'', ''{"prueba":"false"}'')');
select cron.schedule('resultados-madrugada', '17 8-11 * * *', 'select privado.disparar(''resultados.yml'', ''{"prueba":"false"}'')');
select cron.schedule('resumen-lunes', '0 3 * * 1', 'select privado.disparar(''resumen.yml'', ''{"prueba":"false"}'')');
select cron.schedule('resumen-push', '1 * * * *', 'select net.http_post(url := ''https://bot-apuestas-telegram.vercel.app/api/telegram?resumen_push=1'', headers := jsonb_build_object(''content-type'', ''application/json'', ''x-bot-clave'', (select valor from privado.secretos where nombre = ''bot'')), body := ''{}''::jsonb, timeout_milliseconds := 30000)');
