-- SETII / FLOTAIA
-- Migracion propuesta: Inspeccion preoperacional 1.0
-- REVISION 8 - SEGURIDAD DE FUNCION Y ACTUALIZACION AUTOMATICA
-- BORRADOR PARA REVISION. NO EJECUTAR EN PRODUCCION SIN APROBACION.
--
-- Verificado: FK objetivo UUID; current.id = public.usuarios.id;
-- backend PostgreSQL se conecta como postgres con rolbypassrls=true.
-- Los privilegios predeterminados de postgres en public conceden
-- privilegios amplios sobre tablas nuevas a anon/authenticated/service_role.
--
-- Esta migracion revoca esos privilegios en la tabla nueva y habilita RLS
-- sin politicas para clientes. El backend postgres opera mediante API.
-- No modifica tablas ni politicas existentes. No crea turnos.
-- Fotos: rutas del bucket flotaia-evidencias. Combustible: rayitas, sin %.

BEGIN;

CREATE TABLE IF NOT EXISTS public.flotaia_inspecciones_preoperacionales (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
    conductor_id uuid NOT NULL REFERENCES public.conductores(id) ON DELETE RESTRICT,
    vehiculo_id uuid NOT NULL REFERENCES public.vehiculos(id) ON DELETE RESTRICT,
    asignacion_id uuid NOT NULL REFERENCES public.asignaciones(id) ON DELETE RESTRICT,
    turno_id uuid NULL REFERENCES public.flotaia_turnos(id) ON DELETE RESTRICT,

    checklist_json jsonb NOT NULL
        CHECK (jsonb_typeof(checklist_json) = 'object'),
    kilometraje bigint NOT NULL CHECK (kilometraje >= 0),

    combustible_tipo varchar(30) NOT NULL
        CHECK (combustible_tipo IN (
            'Gasolina',
            'Diésel',
            'Gas Natural',
            'Eléctrico',
            'Gasolina & GNV'
        )),

    gasolina_barras smallint NULL
        CHECK (gasolina_barras BETWEEN 0 AND 5),
    gnv_barras smallint NULL
        CHECK (gnv_barras BETWEEN 0 AND 5),
    diesel_barras smallint NULL
        CHECK (diesel_barras BETWEEN 0 AND 5),
    bateria_porcentaje smallint NULL
        CHECK (bateria_porcentaje BETWEEN 0 AND 100),

    CONSTRAINT flotaia_inspeccion_combustible_coherente_chk
        CHECK (
            (
                combustible_tipo = 'Gasolina'
                AND gasolina_barras IS NOT NULL
                AND gnv_barras IS NULL
                AND diesel_barras IS NULL
                AND bateria_porcentaje IS NULL
            )
            OR
            (
                combustible_tipo = 'Diésel'
                AND gasolina_barras IS NULL
                AND gnv_barras IS NULL
                AND diesel_barras IS NOT NULL
                AND bateria_porcentaje IS NULL
            )
            OR
            (
                combustible_tipo = 'Gas Natural'
                AND gasolina_barras IS NULL
                AND gnv_barras IS NOT NULL
                AND diesel_barras IS NULL
                AND bateria_porcentaje IS NULL
            )
            OR
            (
                combustible_tipo = 'Eléctrico'
                AND gasolina_barras IS NULL
                AND gnv_barras IS NULL
                AND diesel_barras IS NULL
                AND bateria_porcentaje IS NOT NULL
            )
            OR
            (
                combustible_tipo = 'Gasolina & GNV'
                AND gasolina_barras IS NOT NULL
                AND gnv_barras IS NOT NULL
                AND diesel_barras IS NULL
                AND bateria_porcentaje IS NULL
            )
        ),

    observaciones text NULL,
    fotos_json jsonb NOT NULL DEFAULT '[]'::jsonb
        CHECK (jsonb_typeof(fotos_json) = 'array'),

    estado varchar(20) NOT NULL DEFAULT 'PENDIENTE'
        CHECK (estado IN ('PENDIENTE', 'AUTORIZADA', 'RECHAZADA', 'INICIADA')),
    enviado_at timestamptz NOT NULL DEFAULT now(),
    revisado_por uuid NULL REFERENCES public.usuarios(id) ON DELETE RESTRICT,
    revisado_at timestamptz NULL,
    comentario_revision text NULL,
    iniciada_at timestamptz NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT flotaia_inspeccion_estado_consistencia_chk CHECK (
        (estado = 'PENDIENTE'
         AND revisado_por IS NULL AND revisado_at IS NULL
         AND turno_id IS NULL AND iniciada_at IS NULL)
        OR
        (estado IN ('AUTORIZADA', 'RECHAZADA')
         AND revisado_por IS NOT NULL AND revisado_at IS NOT NULL
         AND turno_id IS NULL AND iniciada_at IS NULL)
        OR
        (estado = 'INICIADA'
         AND revisado_por IS NOT NULL AND revisado_at IS NOT NULL
         AND turno_id IS NOT NULL AND iniciada_at IS NOT NULL)
    )
);

-- Bloquea acceso directo de clientes y service_role a esta tabla.
REVOKE ALL PRIVILEGES
ON TABLE public.flotaia_inspecciones_preoperacionales
FROM PUBLIC, anon, authenticated, service_role;

-- Sin politicas RLS para clientes. Backend postgres valida cada operacion.
ALTER TABLE public.flotaia_inspecciones_preoperacionales
ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX IF NOT EXISTS flotaia_inspeccion_asignacion_activa_uq
ON public.flotaia_inspecciones_preoperacionales (asignacion_id)
WHERE estado IN ('PENDIENTE', 'AUTORIZADA');

CREATE INDEX IF NOT EXISTS flotaia_inspecciones_empresa_estado_idx
ON public.flotaia_inspecciones_preoperacionales (empresa_id, estado, enviado_at DESC);

CREATE INDEX IF NOT EXISTS flotaia_inspecciones_conductor_idx
ON public.flotaia_inspecciones_preoperacionales (conductor_id, enviado_at DESC);

CREATE INDEX IF NOT EXISTS flotaia_inspecciones_vehiculo_idx
ON public.flotaia_inspecciones_preoperacionales (vehiculo_id, enviado_at DESC);

CREATE INDEX IF NOT EXISTS flotaia_inspecciones_turno_idx
ON public.flotaia_inspecciones_preoperacionales (turno_id)
WHERE turno_id IS NOT NULL;


-- Actualizacion automatica de updated_at para cada modificacion.
CREATE OR REPLACE FUNCTION public.flotaia_actualizar_inspeccion_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $func$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$func$;

REVOKE ALL PRIVILEGES
ON FUNCTION public.flotaia_actualizar_inspeccion_updated_at()
FROM PUBLIC, anon, authenticated, service_role;
DROP TRIGGER IF EXISTS flotaia_inspeccion_updated_at_trg
ON public.flotaia_inspecciones_preoperacionales;

CREATE TRIGGER flotaia_inspeccion_updated_at_trg
BEFORE UPDATE ON public.flotaia_inspecciones_preoperacionales
FOR EACH ROW
EXECUTE FUNCTION public.flotaia_actualizar_inspeccion_updated_at();
COMMIT;

-- PENDIENTE ANTES DE PRODUCCION:
-- 1. Confirmar que el SQL Editor ejecutara como postgres/propietario esperado.
-- 2. API: validar empresa activa, conductor, vehiculo y asignacion coincidentes;
--    asignacion activa y estado='Activo'.
-- 3. Autorizar solo Propietario, Gerente, Supervisor o Asistente; impedir
--    autoaprobacion comparando current.id con el usuario del conductor.
-- 4. El conductor solo registra y consulta sus propias inspecciones.
-- 5. Solo AUTORIZADA puede iniciar. Crear flotaia_turnos y cambiar inspeccion
--    a INICIADA en la misma transaccion. Nunca crear turno al enviar/autorizar.
-- 6. Definir y validar checklist completo y maximo de rayitas en API.
-- 7. Probar concurrencia, doble envio/aprobacion/inicio, rechazo y reintento.
--
-- La tabla queda sin politicas RLS para clientes y sin privilegios para
-- anon/authenticated/service_role. No conceder acceso directo sin diseno RLS.
