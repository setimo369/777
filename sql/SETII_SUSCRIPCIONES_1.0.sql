-- SETII / FLOTAIA
-- Migración: Suscripciones Empresa ↔ Aplicación 1.0
-- Fecha: 2026-10-08
-- Objetivo:
--   Crear el puente comercial entre public.empresas y
--   public.setii_aplicaciones sin modificar el núcleo operativo.

CREATE TABLE IF NOT EXISTS public.setii_empresa_aplicaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  empresa_id uuid NOT NULL
    REFERENCES public.empresas(id)
    ON DELETE CASCADE,

  aplicacion_id bigint NOT NULL
    REFERENCES public.setii_aplicaciones(id)
    ON DELETE RESTRICT,

  estado varchar(20) NOT NULL DEFAULT 'PENDIENTE',

  fecha_inicio date,
  fecha_vencimiento date,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT setii_empresa_aplicaciones_estado_chk
    CHECK (estado IN (
      'PENDIENTE',
      'ACTIVA',
      'SUSPENDIDA',
      'VENCIDA',
      'CANCELADA'
    )),

  CONSTRAINT setii_empresa_aplicaciones_fechas_chk
    CHECK (
      fecha_vencimiento IS NULL
      OR fecha_inicio IS NULL
      OR fecha_vencimiento >= fecha_inicio
    ),

  CONSTRAINT setii_empresa_aplicaciones_empresa_app_key
    UNIQUE (empresa_id, aplicacion_id)
);

CREATE INDEX IF NOT EXISTS idx_setii_empresa_aplicaciones_empresa
  ON public.setii_empresa_aplicaciones (empresa_id);

CREATE INDEX IF NOT EXISTS idx_setii_empresa_aplicaciones_aplicacion
  ON public.setii_empresa_aplicaciones (aplicacion_id);

CREATE INDEX IF NOT EXISTS idx_setii_empresa_aplicaciones_estado
  ON public.setii_empresa_aplicaciones (estado);
