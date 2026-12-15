-- SETII / FLOTAIA
-- Migracion propuesta: Inspeccion preoperacional 1.0
-- BORRADOR PARA REVISION. NO EJECUTAR EN PRODUCCION SIN VALIDAR.
-- No modifica asignaciones ni flotaia_turnos. No crea turnos.
-- Las validaciones de empresa/asignacion/roles y las transiciones deben
-- imponerse tambien en la API. Se reutiliza el bucket flotaia-evidencias.
-- fotos_json guarda rutas de Storage, no URLs firmadas.
-- RLS/GRANT quedan pendientes de verificar el rol SQL del backend.

BEGIN;

CREATE TABLE IF NOT EXISTS public.flotaia_inspecciones_preoperacionales (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
    conductor_id uuid NOT NULL REFERENCES public.conductores(id) ON DELETE RESTRICT,
    vehiculo_id uuid NOT NULL REFERENCES public.vehiculos(id) ON DELETE RESTRICT,
    asignacion_id uuid NOT NULL REFERENCES public.asignaciones(id) ON DELETE RESTRICT,
    turno_id uuid NULL REFERENCES public.flotaia_turnos(id) ON DELETE SET NULL,

    checklist_json jsonb NOT NULL,
    kilometraje bigint NOT NULL CHECK (kilometraje >= 0),
    combustible_barras smallint NOT NULL CHECK (combustible_barras >= 0),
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

    CONSTRAINT flotaia_inspeccion_turno_estado_chk CHECK (
        (estado = 'INICIADA' AND turno_id IS NOT NULL AND iniciada_at IS NOT NULL)
        OR (estado <> 'INICIADA' AND turno_id IS NULL AND iniciada_at IS NULL)
    ),
    CONSTRAINT flotaia_inspeccion_revision_estado_chk CHECK (
        (estado IN ('PENDIENTE', 'INICIADA') AND revisado_at IS NULL)
        OR (estado IN ('AUTORIZADA', 'RECHAZADA') AND revisado_por IS NOT NULL AND revisado_at IS NOT NULL)
        OR (estado = 'INICIADA' AND revisado_por IS NOT NULL AND revisado_at IS NOT NULL)
    )
);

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

COMMIT;

-- REVISION OBLIGATORIA ANTES DE EJECUTAR:
-- 1. Confirmar tipos UUID de las cinco FK y que usuarios.id identifica
--    correctamente al revisor que devuelve getCurrentUser().
-- 2. Definir RLS/GRANT tras confirmar el rol SQL usado por el backend.
-- 3. La API debe validar empresa, conductor, vehiculo y asignacion activa;
--    permitir aprobar solo a Propietario/Gerente/Supervisor/Asistente;
--    impedir autoaprobacion; y exigir estado AUTORIZADA para iniciar.
-- 4. Crear flotaia_turnos y pasar inspeccion a INICIADA en una transaccion
--    atomica. Nunca crear turno al enviar o autorizar la inspeccion.
-- 5. Definir y validar todos los items obligatorios del checklist completo.
-- 6. Definir el maximo de rayitas en la interfaz/API; aqui no se inventa.
