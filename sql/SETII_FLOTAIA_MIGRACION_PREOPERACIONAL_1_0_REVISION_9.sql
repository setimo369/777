-- SETII / FLOTAIA
-- MIGRACION PREOPERACIONAL 1.0 - REVISION 9
-- Entrega administrativa -> turno pendiente -> activacion por conductor.
-- Inspeccion informativa vinculada al expediente del turno.
-- BORRADOR: revisar y probar en entorno controlado antes de produccion.

BEGIN;

-- 1) Turnos: la entrega no inicia el reloj.
ALTER TABLE public.flotaia_turnos
    ALTER COLUMN hora_inicio DROP NOT NULL,
    ALTER COLUMN hora_inicio DROP DEFAULT,
    ALTER COLUMN estado SET DEFAULT 'PENDIENTE';

ALTER TABLE public.flotaia_turnos
    DROP CONSTRAINT IF EXISTS flotaia_turnos_estado_ck;

ALTER TABLE public.flotaia_turnos
    ADD CONSTRAINT flotaia_turnos_estado_ck
    CHECK (estado IN ('PENDIENTE', 'ABIERTO', 'CERRADO', 'CANCELADO'));

-- Clave de idempotencia opcional: el backend debe enviar el mismo UUID
-- al reintentar una misma entrega, y generar uno nuevo para otra entrega.
ALTER TABLE public.flotaia_turnos
    ADD COLUMN IF NOT EXISTS entrega_token uuid;

CREATE UNIQUE INDEX IF NOT EXISTS flotaia_turnos_entrega_token_uq
    ON public.flotaia_turnos (entrega_token)
    WHERE entrega_token IS NOT NULL;

-- Mantener los índices existentes de turnos abiertos. No se agrega
-- unicidad por asignacion/fecha: se permiten varios turnos el mismo día.
CREATE INDEX IF NOT EXISTS flotaia_turnos_pendientes_empresa_idx
    ON public.flotaia_turnos (empresa_id, fecha DESC, created_at DESC)
    WHERE estado = 'PENDIENTE';

-- 2) Inspeccion: una inspeccion por expediente/turno, no por asignacion.
-- Si la tabla de una revision anterior ya existe, detener para no asumir
-- que su estructura es compatible ni borrar datos.
DO $$
BEGIN
    IF to_regclass('public.flotaia_inspecciones_preoperacionales') IS NOT NULL THEN
        RAISE EXCEPTION
          'Ya existe flotaia_inspecciones_preoperacionales. Revisar su estructura antes de aplicar Revision 9.';
    END IF;
END
$$;

CREATE TABLE public.flotaia_inspecciones_preoperacionales (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
    conductor_id uuid NOT NULL REFERENCES public.conductores(id) ON DELETE RESTRICT,
    vehiculo_id uuid NOT NULL REFERENCES public.vehiculos(id) ON DELETE RESTRICT,
    asignacion_id uuid NOT NULL REFERENCES public.asignaciones(id) ON DELETE RESTRICT,
    turno_id uuid NOT NULL UNIQUE
        REFERENCES public.flotaia_turnos(id) ON DELETE RESTRICT,

    checklist_json jsonb NOT NULL DEFAULT '{}'::jsonb
        CHECK (jsonb_typeof(checklist_json) = 'object'),
    kilometraje numeric(12,2) NULL
        CHECK (kilometraje IS NULL OR kilometraje >= 0),

    combustible_tipo varchar(30) NULL
        CHECK (combustible_tipo IS NULL OR combustible_tipo IN (
            'Gasolina', 'Diésel', 'Gas Natural', 'Eléctrico', 'Gasolina & GNV'
        )),

    gasolina_barras smallint NULL CHECK (gasolina_barras BETWEEN 0 AND 5),
    gnv_barras smallint NULL CHECK (gnv_barras BETWEEN 0 AND 5),
    diesel_barras smallint NULL CHECK (diesel_barras BETWEEN 0 AND 5),
    bateria_porcentaje smallint NULL CHECK (bateria_porcentaje BETWEEN 0 AND 100),

    CONSTRAINT flotaia_inspeccion_combustible_coherente_chk CHECK (
        combustible_tipo IS NULL
        OR (
            combustible_tipo = 'Gasolina'
            AND gasolina_barras IS NOT NULL AND gnv_barras IS NULL
            AND diesel_barras IS NULL AND bateria_porcentaje IS NULL
        )
        OR (
            combustible_tipo = 'Diésel'
            AND gasolina_barras IS NULL AND gnv_barras IS NULL
            AND diesel_barras IS NOT NULL AND bateria_porcentaje IS NULL
        )
        OR (
            combustible_tipo = 'Gas Natural'
            AND gasolina_barras IS NULL AND gnv_barras IS NOT NULL
            AND diesel_barras IS NULL AND bateria_porcentaje IS NULL
        )
        OR (
            combustible_tipo = 'Eléctrico'
            AND gasolina_barras IS NULL AND gnv_barras IS NULL
            AND diesel_barras IS NULL AND bateria_porcentaje IS NOT NULL
        )
        OR (
            combustible_tipo = 'Gasolina & GNV'
            AND gasolina_barras IS NOT NULL AND gnv_barras IS NOT NULL
            AND diesel_barras IS NULL AND bateria_porcentaje IS NULL
        )
    ),

    observaciones text NULL,
    defecto_critico boolean NOT NULL DEFAULT false,
    detalle_defecto_critico text NULL,
    fotos_json jsonb NOT NULL DEFAULT '[]'::jsonb
        CHECK (jsonb_typeof(fotos_json) = 'array'),

    -- La inspeccion es evidencia informativa. Su estado nunca autoriza
    -- ni bloquea la activacion del turno.
    estado varchar(20) NOT NULL DEFAULT 'REGISTRADA'
        CHECK (estado IN ('REGISTRADA', 'OBSERVADA', 'REVISADA')),
    enviado_at timestamptz NOT NULL DEFAULT now(),
    revisado_por uuid NULL REFERENCES public.usuarios(id) ON DELETE RESTRICT,
    revisado_at timestamptz NULL,
    comentario_revision text NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT flotaia_inspeccion_defecto_critico_chk CHECK (
        defecto_critico = false
        OR (detalle_defecto_critico IS NOT NULL
            AND length(trim(detalle_defecto_critico)) > 0)
    )
);

-- Bloqueo de acceso directo a clientes. El backend PostgreSQL valida
-- pertenencia, empresa, rol y conductor en cada operacion.
REVOKE ALL PRIVILEGES
ON TABLE public.flotaia_inspecciones_preoperacionales
FROM PUBLIC, anon, authenticated, service_role;

ALTER TABLE public.flotaia_inspecciones_preoperacionales
    ENABLE ROW LEVEL SECURITY;

CREATE INDEX flotaia_inspecciones_empresa_estado_idx
    ON public.flotaia_inspecciones_preoperacionales
       (empresa_id, estado, enviado_at DESC);

CREATE INDEX flotaia_inspecciones_conductor_idx
    ON public.flotaia_inspecciones_preoperacionales
       (conductor_id, enviado_at DESC);

CREATE INDEX flotaia_inspecciones_vehiculo_idx
    ON public.flotaia_inspecciones_preoperacionales
       (vehiculo_id, enviado_at DESC);

CREATE INDEX flotaia_inspecciones_turno_idx
    ON public.flotaia_inspecciones_preoperacionales
       (turno_id);

CREATE INDEX flotaia_inspecciones_criticas_idx
    ON public.flotaia_inspecciones_preoperacionales
       (empresa_id, enviado_at DESC)
    WHERE defecto_critico = true;

-- 3) Actualizacion automatica de updated_at.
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

CREATE TRIGGER flotaia_inspeccion_updated_at_trg
BEFORE UPDATE ON public.flotaia_inspecciones_preoperacionales
FOR EACH ROW
EXECUTE FUNCTION public.flotaia_actualizar_inspeccion_updated_at();

COMMIT;

-- CONTROLES OBLIGATORIOS ANTES DE APLICAR:
-- A) Confirmar que la tabla de inspecciones no existe o revisar su estructura.
-- B) Backend: entregar solo a miembros activos EMPRESA con rol 3,4,5,6.
-- C) Backend: activar solo el turno PENDIENTE del conductor autenticado,
--    con membresia activa rol 7 y asignacion/empresa/vehiculo coincidentes.
-- D) Activar en una transaccion: estado ABIERTO + hora_inicio=now() +
--    kilometraje/combustible inicial + insercion de inspeccion vinculada.
-- E) La inspeccion no tiene estado AUTORIZADA/RECHAZADA y no es un gate.
-- F) Preservar indices unicos existentes de turno ABIERTO por conductor/vehiculo.
-- G) El backend debe enviar entrega_token estable al reintentar la misma entrega.
-- H) No crear unicidad general por asignacion y fecha: hay turnos multiples validos.
-- I) Revisar procedimiento de seguridad para defectos criticos: el indicador
--    debe mostrarse prominentemente y escalarse sin ocultarlo como observacion.
-- J) Probar en staging: entrega, activacion, cierre, reintentos, concurrencia,
--    multiples turnos por asignacion/dia, aislamiento por empresa y auditoria.
