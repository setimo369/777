-- SETII / FLOTAIA
-- Migracion propuesta: Inspeccion preoperacional 1.0
-- BORRADOR CORREGIDO PARA REVISION. NO EJECUTAR EN PRODUCCION SIN APROBACION.
--
-- Se verificaron en PostgreSQL los tipos UUID de:
-- empresas.id, conductores.id, vehiculos.id, asignaciones.id,
-- flotaia_turnos.id y usuarios.id.
-- getCurrentUser() devuelve usuarios.id como current.id; revisado_por
-- debe guardar current.id, NO req.user.uid ni usuarios.auth_user_id.
--
-- No modifica tablas operativas existentes ni crea turnos.
-- Las validaciones de empresa/asignacion/roles y transiciones se imponen
-- tambien en la API. Fotos: rutas del bucket existente flotaia-evidencias.
-- No se crean politicas RLS/GRANT hasta confirmar el rol SQL del backend.

BEGIN;

CREATE TABLE IF NOT EXISTS public.flotaia_inspecciones_preoperacionales (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    empresa_id uuid NOT NULL
        REFERENCES public.empresas(id) ON DELETE RESTRICT,
    conductor_id uuid NOT NULL
        REFERENCES public.conductores(id) ON DELETE RESTRICT,
    vehiculo_id uuid NOT NULL
        REFERENCES public.vehiculos(id) ON DELETE RESTRICT,
    asignacion_id uuid NOT NULL
        REFERENCES public.asignaciones(id) ON DELETE RESTRICT,

    -- Se vincula solo al crear el turno real tras la autorizacion.
    -- RESTRICT evita borrar un turno dejando una inspeccion INICIADA invalida.
    turno_id uuid NULL
        REFERENCES public.flotaia_turnos(id) ON DELETE RESTRICT,

    checklist_json jsonb NOT NULL,
    kilometraje bigint NOT NULL CHECK (kilometraje >= 0),

    -- Nivel de combustible en rayitas/barras. Sin porcentaje.
    -- El maximo de barras se validara en API al cerrar el diseño visual.
    combustible_barras smallint NOT NULL
        CHECK (combustible_barras >= 0),

    observaciones text NULL,
    fotos_json jsonb NOT NULL DEFAULT '[]'::jsonb
        CHECK (jsonb_typeof(fotos_json) = 'array'),

    estado varchar(20) NOT NULL DEFAULT 'PENDIENTE'
        CHECK (estado IN ('PENDIENTE', 'AUTORIZADA', 'RECHAZADA', 'INICIADA')),

    enviado_at timestamptz NOT NULL DEFAULT now(),

    -- FK a public.usuarios(id), valor que entrega current.id.
    revisado_por uuid NULL
        REFERENCES public.usuarios(id) ON DELETE RESTRICT,
    revisado_at timestamptz NULL,
    comentario_revision text NULL,

    iniciada_at timestamptz NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT flotaia_inspeccion_estado_consistencia_chk CHECK (
        (
            estado = 'PENDIENTE'
            AND revisado_por IS NULL
            AND revisado_at IS NULL
            AND turno_id IS NULL
            AND iniciada_at IS NULL
        )
        OR
        (
            estado IN ('AUTORIZADA', 'RECHAZADA')
            AND revisado_por IS NOT NULL
            AND revisado_at IS NOT NULL
            AND turno_id IS NULL
            AND iniciada_at IS NULL
        )
        OR
        (
            estado = 'INICIADA'
            AND revisado_por IS NOT NULL
            AND revisado_at IS NOT NULL
            AND turno_id IS NOT NULL
            AND iniciada_at IS NOT NULL
        )
    )
);

-- Una sola inspeccion pendiente/autorizada por asignacion.
-- Las rechazadas e iniciadas no bloquean futuras inspecciones.
CREATE UNIQUE INDEX IF NOT EXISTS flotaia_inspeccion_asignacion_activa_uq
ON public.flotaia_inspecciones_preoperacionales (asignacion_id)
WHERE estado IN ('PENDIENTE', 'AUTORIZADA');

CREATE INDEX IF NOT EXISTS flotaia_inspecciones_empresa_estado_idx
ON public.flotaia_inspecciones_preoperacionales
    (empresa_id, estado, enviado_at DESC);

CREATE INDEX IF NOT EXISTS flotaia_inspecciones_conductor_idx
ON public.flotaia_inspecciones_preoperacionales
    (conductor_id, enviado_at DESC);

CREATE INDEX IF NOT EXISTS flotaia_inspecciones_vehiculo_idx
ON public.flotaia_inspecciones_preoperacionales
    (vehiculo_id, enviado_at DESC);

CREATE INDEX IF NOT EXISTS flotaia_inspecciones_turno_idx
ON public.flotaia_inspecciones_preoperacionales (turno_id)
WHERE turno_id IS NOT NULL;

COMMIT;

-- CONTROLES PENDIENTES ANTES DE EJECUTAR:
-- 1. Verificar que las columnas referenciadas y sus FK siguen vigentes.
-- 2. Definir RLS/GRANT luego de confirmar el rol SQL usado por el backend.
-- 3. API: validar que empresa, conductor, vehiculo y asignacion coinciden;
--    asignacion activa y estado='Activo'; usuario pertenece a empresa activa.
-- 4. API: autorizar solo Propietario, Gerente, Supervisor o Asistente;
--    impedir autoaprobacion comparando current.id con el usuario conductor.
-- 5. API: aceptar inicio solo desde estado AUTORIZADA y comprobar de nuevo
--    asignacion/empresa/vehiculo/conductor y ausencia de turno abierto.
-- 6. Insertar flotaia_turnos y cambiar inspeccion a INICIADA en una misma
--    transaccion. No crear turno al enviar ni al autorizar la inspeccion.
-- 7. Definir todos los items obligatorios del checklist completo y validarlos.
-- 8. Definir maximo de rayitas/barras en UI/API; no se presupone aqui.
-- 9. Probar rechazo, nueva inspeccion, doble envio, doble autorizacion,
--    doble inicio y concurrencia antes de produccion.
