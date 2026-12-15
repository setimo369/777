// FLOTAIA ENTERPRISE — OPERATION ROUTES 1.2
// Turnos + combustible + rendiciones + GPS.
// 1.2: contexto unico de acceso (rol + empresa + perfil de conductor), auditoria con empresa,
//      movimientos de caja transaccionales, validaciones numericas y de identificadores.

type RouteDeps = {
  db: any;
  sql: any;
  requireAuth: any;
  getCurrentUser: (req: any) => Promise<any>;
  logAudit: (...args: any[]) => Promise<any>;
  rowsOf: (result: any) => any[];
  firstOf: (result: any) => any;
  nullable: (value: any) => any;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: any): boolean {
  return typeof value === "string" && UUID_RE.test(value.trim());
}

export function registerOperationalRoutes(app: any, d: RouteDeps) {
  const { db, sql, requireAuth, getCurrentUser, logAudit, rowsOf, firstOf, nullable } = d;

  // IDs de rol en public.roles (ambito EMPRESA).
  const STAFF_ROLE_IDS = [3, 4, 5, 6]; // personal administrativo
  const DRIVER_ROLE_ID = 7; // conductor
  const ALL_ROLE_IDS = [...STAFF_ROLE_IDS, DRIVER_ROLE_ID];
  // Roles que pueden aprobar, rechazar y cerrar rendiciones.
  // Para restringirlo (por ejemplo solo Propietario y Gerente), deja aqui solo sus IDs.
  const APPROVER_ROLE_IDS = STAFF_ROLE_IDS;

  const clientIp = (req: any) =>
    String(req.ip || req.socket?.remoteAddress || "127.0.0.1").replace(/^::ffff:/, "");

  const localDateTimeParts = () => {
    const now = new Date();
    const localTime = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString();
    return {
      dateStr: localTime.split("T")[0],
      timeStr: localTime.split("T")[1].slice(0, 8),
    };
  };

  const readNonNegative = (value: any, label: string) => {
    if (value === undefined || value === null || value === "") return { value: null as number | null };
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) {
      return { value: null as number | null, error: `${label} debe ser un número válido no negativo.` };
    }
    return { value: n };
  };

  const authUser = async (req: any, res: any) => {
    const current = await getCurrentUser(req);
    if (!current) {
      res.status(403).json({ error: "Access denied" });
      return null;
    }
    return current;
  };

  // Valida empresa seleccionada, vínculo empresarial activo y rol autorizado.
  const resolveOperationalAccess = async (
    current: any,
    req: any,
    res: any,
    allowedRoleIds: number[]
  ) => {
    const requestedEmpresaId = String(
      req.headers["x-setii-empresa-id"] || ""
    ).trim();

    const empresaId = requestedEmpresaId ||
      (current?.empresa_id ? String(current.empresa_id) : "");

    if (!empresaId) {
      res.status(403).json({
        error: "No hay una empresa activa seleccionada."
      });
      return null;
    }

    if (!isUuid(empresaId)) {
      res.status(400).json({
        error: "El identificador de empresa no es válido."
      });
      return null;
    }

    const membership = firstOf(await db.execute(sql`
      SELECT
        ue.empresa_id,
        ue.rol_id
      FROM public.usuario_empresa ue
      JOIN public.roles r ON r.id = ue.rol_id
      WHERE ue.usuario_id = ${current.id}::uuid
        AND ue.empresa_id = ${empresaId}::uuid
        AND ue.estado = true
        AND UPPER(r.ambito) = 'EMPRESA'
        AND ue.rol_id IN (3, 4, 5, 6, 7)
      ORDER BY r.nivel DESC NULLS LAST, r.id
      LIMIT 1
    `));

    if (
      !membership ||
      !allowedRoleIds.includes(Number(membership.rol_id))
    ) {
      res.status(403).json({
        error: "No tienes un vínculo empresarial activo con permisos para esta operación."
      });
      return null;
    }

    return {
      empresaId: String(membership.empresa_id),
      roleId: Number(membership.rol_id)
    };
  };

  // Contexto unico de operacion: usuario, empresa activa autorizada, rol y perfil de conductor.
  // Un conductor sin perfil vinculado queda bloqueado (no puede saltarse los filtros).
  const opContext = async (
    req: any,
    res: any,
    opts: { staffOnly?: boolean; driverOnly?: boolean } = {}
  ) => {
    const current = await authUser(req, res);
    if (!current) return null;

    const allowed = opts.driverOnly
      ? [DRIVER_ROLE_ID]
      : opts.staffOnly
        ? STAFF_ROLE_IDS
        : ALL_ROLE_IDS;

    const access = await resolveOperationalAccess(current, req, res, allowed);
    if (!access) return null;

    const esConductor = access.roleId === DRIVER_ROLE_ID;
    let driverId: string | null = null;

    if (esConductor) {
      const driver = firstOf(await db.execute(sql`
        SELECT id
        FROM public.conductores
        WHERE usuario_id = ${current.id}::uuid
          AND empresa_id = ${access.empresaId}::uuid
        LIMIT 1
      `));

      if (!driver) {
        res.status(403).json({
          error: "Tu usuario no tiene un perfil de conductor vinculado a esta empresa. Contacta al administrador."
        });
        return null;
      }

      driverId = String(driver.id);
    }

    return {
      current,
      empresaId: access.empresaId,
      roleId: access.roleId,
      esConductor,
      driverId,
    };
  };

  // Auditoria con usuario, empresa y detalles (visible en la auditoria de la empresa).
  const audit = (
    req: any,
    ctx: any,
    accion: string,
    modulo: string,
    detalles: any
  ) =>
    logAudit(ctx.current.correo || "System", accion, modulo, req, {
      usuarioId: ctx.current.id,
      empresaId: ctx.empresaId,
      authUserId: ctx.current.auth_user_id ?? req.user?.uid ?? null,
      detalles,
    });

  // Auditoria dentro de una transaccion: se confirma o se revierte junto con la operacion.
  const writeAuditTx = async (
    tx: any,
    req: any,
    ctx: any,
    modulo: string,
    accion: string,
    descripcion: string,
    detalles: any
  ) => {
    const { dateStr, timeStr } = localDateTimeParts();

    await tx.execute(sql`
      INSERT INTO public.auditoria
        (modulo, accion, descripcion, usuario_id, empresa_id,
         auth_user_id, detalles, usuario, fecha, hora, ip)
      VALUES (
        ${modulo},
        ${accion},
        ${descripcion},
        ${nullable(ctx.current.id)}::uuid,
        ${ctx.empresaId}::uuid,
        ${nullable(ctx.current.auth_user_id)}::uuid,
        ${JSON.stringify(detalles)}::jsonb,
        ${ctx.current.correo || "System"},
        ${dateStr},
        ${timeStr},
        ${clientIp(req)}
      )
    `);
  };

  // Recalcula ingresos y egresos de una rendicion abierta a partir de movimientos y combustible.
  const recalcRendicion = async (exec: any, rendicionId: string, empresaId: string) => {
    return firstOf(await exec.execute(sql`
      UPDATE public.flotaia_rendiciones r
      SET ingresos_bs = COALESCE((
            SELECT SUM(m.monto_bs)
            FROM public.flotaia_movimientos_caja m
            WHERE m.rendicion_id = r.id AND m.tipo = 'INGRESO'
          ), 0),
          egresos_bs = COALESCE((
            SELECT SUM(m.monto_bs)
            FROM public.flotaia_movimientos_caja m
            WHERE m.rendicion_id = r.id AND m.tipo = 'EGRESO'
          ), 0) + COALESCE((
            SELECT SUM(f.monto_bs)
            FROM public.flotaia_combustible f
            WHERE f.rendicion_id = r.id
          ), 0),
          updated_at = now()
      WHERE r.id = ${rendicionId}::uuid
        AND r.empresa_id = ${empresaId}::uuid
        AND r.estado IN ('ABIERTA', 'PENDIENTE')
      RETURNING r.*
    `));
  };

  // ---------- TURNOS ----------
  app.get("/api/turnos", requireAuth, async (req: any, res: any) => {
    try {
      const ctx = await opContext(req, res);
      if (!ctx) return;

      const result = await db.execute(sql`
        SELECT
          t.*,
          concat_ws(' ', c.nombres, c.apellidos) AS conductor_nombre,
          v.numero_interno AS vehiculo_interno,
          v.placa AS vehiculo_placa
        FROM public.flotaia_turnos t
        LEFT JOIN public.conductores c ON c.id = t.conductor_id
        LEFT JOIN public.vehiculos v ON v.id = t.vehiculo_id
        WHERE t.empresa_id = ${ctx.empresaId}::uuid
          ${ctx.driverId ? sql`AND t.conductor_id = ${ctx.driverId}::uuid` : sql``}
        ORDER BY t.fecha DESC, t.hora_inicio DESC NULLS LAST, t.created_at DESC
      `);

      res.json(rowsOf(result));
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Entrega administrativa: crea un turno pendiente sin iniciar el reloj ni registrar
  // kilometraje/combustible inicial. La clave entregaToken hace idempotentes los reintentos.
  app.post("/api/turnos/entregar", requireAuth, async (req: any, res: any) => {
    try {
      const ctx = await opContext(req, res, { staffOnly: true });
      if (!ctx) return;
      const { empresaId } = ctx;

      const {
        conductorId,
        vehiculoId,
        asignacionId,
        turnoOperativo,
        esCobertura,
        motivoCobertura,
        dineroInicial,
        observaciones
      } = req.body || {};

      if (!conductorId || !vehiculoId || !asignacionId) {
        return res.status(400).json({
          error: "conductorId, vehiculoId y asignacionId son obligatorios."
        });
      }

      if (!isUuid(String(conductorId)) || !isUuid(String(vehiculoId)) || !isUuid(String(asignacionId))) {
        return res.status(400).json({
          error: "Los identificadores de conductor, vehículo o asignación no son válidos."
        });
      }

      const turnoOperativoValidado = Number(turnoOperativo);
      if (!Number.isInteger(turnoOperativoValidado) || ![1, 2].includes(turnoOperativoValidado)) {
        return res.status(400).json({ error: "El número de turno debe ser 1 o 2." });
      }

      const entregaToken = String(req.body?.entregaToken || "").trim();
      if (!isUuid(entregaToken)) {
        return res.status(400).json({
          error: "Debe enviar entregaToken como UUID estable para proteger los reintentos de entrega."
        });
      }

      const dineroInicialValidado = Number(dineroInicial ?? 0);
      if (!Number.isFinite(dineroInicialValidado) || dineroInicialValidado < 0) {
        return res.status(400).json({ error: "El dinero inicial debe ser un número válido no negativo." });
      }
      if (Boolean(esCobertura) && !String(motivoCobertura || "").trim()) {
        return res.status(400).json({ error: "Debe indicar el motivo de la cobertura." });
      }

      const resultado = await db.transaction(async (tx: any) => {
        const existente = firstOf(await tx.execute(sql`
          SELECT *
          FROM public.flotaia_turnos
          WHERE empresa_id = ${empresaId}::uuid
            AND entrega_token = ${entregaToken}::uuid
          FOR UPDATE
        `));

        if (existente) {
          const mismaEntrega =
            String(existente.conductor_id) === String(conductorId) &&
            String(existente.vehiculo_id) === String(vehiculoId) &&
            String(existente.asignacion_id) === String(asignacionId) && Number(existente.turno_operativo) === turnoOperativoValidado;
          if (!mismaEntrega) {
            return { status: 409, error: "La clave de entrega ya fue utilizada para otra asignación." };
          }
          return { status: 200, row: existente, repetida: true };
        }

        const integridad = firstOf(await tx.execute(sql`
          SELECT
            c.id AS conductor_id,
            c.empresa_id AS conductor_empresa_id,
            v.id AS vehiculo_id,
            v.empresa_id AS vehiculo_empresa_id,
            a.id AS asignacion_id,
            a.empresa_id AS asignacion_empresa_id,
            a.conductor_id AS asignacion_conductor_id,
            a.vehiculo_id AS asignacion_vehiculo_id,
            a.activo AS asignacion_activa,
            a.estado AS asignacion_estado
          FROM public.conductores c
          JOIN public.vehiculos v
            ON v.id = ${vehiculoId}::uuid
           AND v.empresa_id = ${empresaId}::uuid
          JOIN public.asignaciones a
            ON a.id = ${asignacionId}::uuid
           AND a.empresa_id = ${empresaId}::uuid
           AND a.activo = true
           AND a.estado = 'Activo'
           AND a.fecha_inicio <= CURRENT_DATE
           AND (a.fecha_fin IS NULL OR a.fecha_fin >= CURRENT_DATE)
          WHERE c.id = ${conductorId}::uuid
            AND c.empresa_id = ${empresaId}::uuid
          LIMIT 1
        `));

        if (!integridad ||
            String(integridad.conductor_empresa_id) !== empresaId ||
            String(integridad.vehiculo_empresa_id) !== empresaId ||
            String(integridad.asignacion_empresa_id) !== empresaId ||
            String(integridad.asignacion_conductor_id) !== String(conductorId) ||
            String(integridad.asignacion_vehiculo_id) !== String(vehiculoId) ||
            integridad.asignacion_activa !== true ||
            String(integridad.asignacion_estado) !== "Activo") {
          return {
            status: 403,
            error: "La asignación no está vigente o no corresponde al conductor, vehículo y empresa activa."
          };
        }

        const turnoAbierto = firstOf(await tx.execute(sql`
          SELECT id
          FROM public.flotaia_turnos
          WHERE empresa_id = ${empresaId}::uuid
            AND estado = 'ABIERTO'
            AND (conductor_id = ${conductorId}::uuid OR vehiculo_id = ${vehiculoId}::uuid)
          LIMIT 1
          FOR UPDATE
        `));
        if (turnoAbierto) {
          return {
            status: 409,
            error: "El conductor o vehículo ya tiene un turno abierto."
          };
        }

        const row = firstOf(await tx.execute(sql`
          INSERT INTO public.flotaia_turnos
            (empresa_id, conductor_id, vehiculo_id, asignacion_id,
             turno_operativo, es_cobertura, motivo_cobertura, dinero_inicial,
             observaciones, creado_por, entrega_token, estado)
          VALUES
            (${empresaId}::uuid,
             ${conductorId}::uuid,
             ${vehiculoId}::uuid,
             ${asignacionId}::uuid,
             ${turnoOperativoValidado},
             ${Boolean(esCobertura || false)},
             ${nullable(motivoCobertura)},
             ${dineroInicialValidado},
             ${nullable(observaciones)},
             ${ctx.current.id}::uuid,
             ${entregaToken}::uuid,
             'PENDIENTE')
          ON CONFLICT (entrega_token) WHERE entrega_token IS NOT NULL
          DO NOTHING
          RETURNING *
        `));

        if (!row) {
          const conflicto = firstOf(await tx.execute(sql`
            SELECT *
            FROM public.flotaia_turnos
            WHERE entrega_token = ${entregaToken}::uuid
            FOR UPDATE
          `));
          if (!conflicto) throw new Error("No se pudo confirmar la entrega del turno.");
          const mismaEntrega =
            String(conflicto.empresa_id) === empresaId &&
            String(conflicto.conductor_id) === String(conductorId) &&
            String(conflicto.vehiculo_id) === String(vehiculoId) &&
            String(conflicto.asignacion_id) === String(asignacionId) && Number(conflicto.turno_operativo) === turnoOperativoValidado;
          if (!mismaEntrega) {
            return { status: 409, error: "La clave de entrega ya fue utilizada para otra asignación." };
          }
          return { status: 200, row: conflicto, repetida: true };
        }

        await writeAuditTx(
          tx,
          req,
          ctx,
          "Turnos",
          "Entrega administrativa de turno",
          "Turno entregado al conductor en estado pendiente",
          {
            turnoId: row.id,
            entregaToken,
            conductorId,
            vehiculoId,
            asignacionId,
            turnoOperativo: turnoOperativoValidado,
            estadoInicial: "PENDIENTE"
          }
        );

        return { status: 201, row, repetida: false };
      });

      if (resultado.status !== 200 && resultado.status !== 201) {
        return res.status(resultado.status).json({ error: resultado.error });
      }
      return res.status(resultado.status).json({
        ...resultado.row,
        entrega_repetida: Boolean(resultado.repetida)
      });
    } catch (e: any) {
      const code = e?.code || e?.cause?.code;
      if (code === "23505") {
        return res.status(409).json({ error: "Ya existe una entrega o turno abierto que entra en conflicto." });
      }
      console.error("[TURNOS][ENTREGA][DB_ERROR]", e);
      return res.status(500).json({ error: e.message || "No se pudo entregar el turno." });
    }
  });

  // Activación exclusiva del conductor asignado. Inspección y cambio de estado
  // se confirman en una sola transacción; la inspección no bloquea por defecto.
  app.post("/api/turnos/:id/activar", requireAuth, async (req: any, res: any) => {
    try {
      if (!isUuid(req.params.id)) {
        return res.status(400).json({ error: "Identificador de turno no válido." });
      }

      const ctx = await opContext(req, res, { driverOnly: true });
      if (!ctx) return;
      const { empresaId, driverId } = ctx;

      const kmRaw = req.body?.kmInicial ?? req.body?.kilometraje;
      const kmInicial = Number(kmRaw);
      if (kmRaw === undefined || kmRaw === null || kmRaw === "" ||
          !Number.isFinite(kmInicial) || kmInicial < 0) {
        return res.status(400).json({ error: "Debe registrar un kilometraje inicial válido." });
      }

      const combustibleTipo = String(
        req.body?.combustibleTipo ?? req.body?.combustibleInicialTipo ?? ""
      ).trim();
      const tiposCombustible = ["Gasolina", "Diésel", "Gas Natural", "Eléctrico", "Gasolina & GNV"];
      if (!tiposCombustible.includes(combustibleTipo)) {
        return res.status(400).json({ error: "Debe seleccionar un tipo de combustible o energía válido." });
      }

      const readLevel = (value: any, max?: number) => {
        if (value === undefined || value === null || value === "") return null;
        const n = Number(value);
        return Number.isInteger(n) && n >= 0 && (max === undefined || n <= max) ? n : Number.NaN;
      };
      const gasolinaBarras = readLevel(req.body?.gasolinaBarras ?? req.body?.gasolinaInicialBarras);
      const gnvBarras = readLevel(req.body?.gnvBarras ?? req.body?.gnvInicialBarras, 5);
      const dieselBarras = readLevel(req.body?.dieselBarras);
      const bateriaPorcentaje = readLevel(req.body?.bateriaPorcentaje, 100);

      if ([gasolinaBarras, gnvBarras, dieselBarras, bateriaPorcentaje].some(Number.isNaN)) {
        return res.status(400).json({ error: "Los niveles de combustible deben estar dentro de sus rangos permitidos." });
      }

      const coherent =
        (combustibleTipo === "Gasolina" && gasolinaBarras !== null && gnvBarras === null && dieselBarras === null && bateriaPorcentaje === null) ||
        (combustibleTipo === "Diésel" && gasolinaBarras === null && gnvBarras === null && dieselBarras !== null && bateriaPorcentaje === null) ||
        (combustibleTipo === "Gas Natural" && gasolinaBarras === null && gnvBarras !== null && dieselBarras === null && bateriaPorcentaje === null) ||
        (combustibleTipo === "Eléctrico" && gasolinaBarras === null && gnvBarras === null && dieselBarras === null && bateriaPorcentaje !== null) ||
        (combustibleTipo === "Gasolina & GNV" && gasolinaBarras !== null && gnvBarras !== null && dieselBarras === null && bateriaPorcentaje === null);
      if (!coherent) {
        return res.status(400).json({ error: "Los niveles registrados no coinciden con el tipo de combustible del vehículo." });
      }

      const checklistJson = req.body?.checklistJson ?? req.body?.checklist ?? {};
      const fotosJson = req.body?.fotosJson ?? req.body?.fotos ?? [];
      if (!checklistJson || typeof checklistJson !== "object" || Array.isArray(checklistJson)) {
        return res.status(400).json({ error: "El checklist debe ser un objeto." });
      }
      if (!Array.isArray(fotosJson)) {
        return res.status(400).json({ error: "Las fotografías deben enviarse como una lista." });
      }

      const defectoCritico = Boolean(req.body?.defectoCritico);
      const detalleDefectoCritico = String(req.body?.detalleDefectoCritico || "").trim();
      if (defectoCritico && !detalleDefectoCritico) {
        return res.status(400).json({ error: "Debe describir el defecto crítico detectado." });
      }

      const observaciones = nullable(req.body?.observaciones);
      const combustibleInicial = nullable(req.body?.combustibleInicial);
      const gasolinaInicialPct = nullable(req.body?.gasolinaInicialPct);
      const gnvInicialPct = nullable(req.body?.gnvInicialPct);
      const combustibleInicialFotoUrl = nullable(req.body?.combustibleInicialFotoUrl);

      const resultado = await db.transaction(async (tx: any) => {
        const turno = firstOf(await tx.execute(sql`
          SELECT *
          FROM public.flotaia_turnos
          WHERE id = ${req.params.id}::uuid
            AND empresa_id = ${empresaId}::uuid
            AND conductor_id = ${driverId}::uuid
          FOR UPDATE
        `));
        if (!turno) return { status: 404, error: "Turno asignado no encontrado." };
        if (String(turno.estado).toUpperCase() !== "PENDIENTE") {
          return { status: 409, error: "El turno ya fue activado, cerrado o cancelado." };
        }
        if (!turno.asignacion_id) {
          return { status: 409, error: "El turno no tiene una asignación vinculada." };
        }

        const asignacion = firstOf(await tx.execute(sql`
          SELECT id
          FROM public.asignaciones
          WHERE id = ${turno.asignacion_id}::uuid
            AND empresa_id = ${empresaId}::uuid
            AND conductor_id = ${driverId}::uuid
            AND vehiculo_id = ${turno.vehiculo_id}::uuid
            AND activo = true
            AND estado = 'Activo'
            AND fecha_inicio <= CURRENT_DATE
            AND (fecha_fin IS NULL OR fecha_fin >= CURRENT_DATE)
          LIMIT 1
          FOR UPDATE
        `));
        if (!asignacion) {
          return { status: 409, error: "La asignación del turno ya no está vigente. Solicite una nueva entrega." };
        }

        const otroAbierto = firstOf(await tx.execute(sql`
          SELECT id
          FROM public.flotaia_turnos
          WHERE empresa_id = ${empresaId}::uuid
            AND estado = 'ABIERTO'
            AND id <> ${turno.id}::uuid
            AND (conductor_id = ${driverId}::uuid OR vehiculo_id = ${turno.vehiculo_id}::uuid)
          LIMIT 1
          FOR UPDATE
        `));
        if (otroAbierto) {
          return { status: 409, error: "El conductor o vehículo ya tiene otro turno abierto." };
        }

        const inspeccion = firstOf(await tx.execute(sql`
          INSERT INTO public.flotaia_inspecciones_preoperacionales
            (empresa_id, conductor_id, vehiculo_id, asignacion_id, turno_id,
             checklist_json, kilometraje, combustible_tipo, gasolina_barras,
             gnv_barras, diesel_barras, bateria_porcentaje, observaciones,
             defecto_critico, detalle_defecto_critico, fotos_json, estado)
          VALUES (
            ${empresaId}::uuid,
            ${driverId}::uuid,
            ${turno.vehiculo_id}::uuid,
            ${turno.asignacion_id}::uuid,
            ${turno.id}::uuid,
            ${JSON.stringify(checklistJson)}::jsonb,
            ${kmInicial},
            ${combustibleTipo},
            ${gasolinaBarras},
            ${gnvBarras},
            ${dieselBarras},
            ${bateriaPorcentaje},
            ${observaciones},
            ${defectoCritico},
            ${nullable(detalleDefectoCritico)},
            ${JSON.stringify(fotosJson)}::jsonb,
            ${defectoCritico ? "OBSERVADA" : "REGISTRADA"}
          )
          RETURNING *
        `));
        if (!inspeccion) throw new Error("No se pudo guardar la inspección preoperacional.");

        const actualizado = firstOf(await tx.execute(sql`
          UPDATE public.flotaia_turnos
          SET hora_inicio = now(),
              km_inicial = ${kmInicial},
              combustible_inicial = ${combustibleInicial},
              gasolina_inicial_barras = ${gasolinaBarras},
              gasolina_inicial_pct = ${gasolinaInicialPct},
              gnv_inicial_barras = ${gnvBarras},
              gnv_inicial_pct = ${gnvInicialPct},
              combustible_inicial_foto_url = ${combustibleInicialFotoUrl},
              observaciones = COALESCE(${observaciones}, observaciones),
              estado = 'ABIERTO',
              updated_at = now()
          WHERE id = ${turno.id}::uuid
            AND empresa_id = ${empresaId}::uuid
            AND conductor_id = ${driverId}::uuid
            AND estado = 'PENDIENTE'
          RETURNING *
        `));
        if (!actualizado) throw new Error("El turno dejó de estar pendiente durante la activación.");

        await writeAuditTx(
          tx,
          req,
          ctx,
          "Turnos",
          "Activación de turno por conductor",
          "El conductor activó el turno y registró la inspección preoperacional",
          {
            turnoId: actualizado.id,
            inspeccionId: inspeccion.id,
            kilometrajeInicial: kmInicial,
            combustibleTipo,
            defectoCritico,
            activacion: "CONDUCTOR"
          }
        );

        return { status: 200, turno: actualizado, inspeccion };
      });

      if (resultado.status !== 200) {
        return res.status(resultado.status).json({ error: resultado.error });
      }
      return res.json({ turno: resultado.turno, inspeccion: resultado.inspeccion });
    } catch (e: any) {
      console.error("[TURNOS][ACTIVACION][DB_ERROR]", e);
      return res.status(500).json({ error: e.message || "No se pudo activar el turno." });
    }
  });

  // Ruta antigua de apertura directa: bloqueada para impedir saltarse la entrega
  // administrativa y la inspección de activación del conductor.
  app.post("/api/turnos", requireAuth, async (_req: any, res: any) => {
    return res.status(410).json({
      error: "La apertura directa fue retirada. Use la entrega administrativa y la activación del conductor."
    });
  });

  app.put("/api/turnos/:id/cerrar", requireAuth, async (req: any, res: any) => {
    try {
      if (!isUuid(req.params.id)) {
        return res.status(400).json({ error: "Identificador de turno no válido." });
      }

      const ctx = await opContext(req, res);
      if (!ctx) return;
      const { current, empresaId, esConductor, driverId } = ctx;

      const { kmFinal, dineroFinal, observaciones,
        gasolinaFinalBarras, gasolinaFinalPct, gnvFinalBarras, gnvFinalPct,
        combustibleFinalFotoUrl, combustibleFinal, vueltasRealizadas } = req.body || {};

      const vueltasValue = vueltasRealizadas === undefined || vueltasRealizadas === null
        ? null
        : Number(vueltasRealizadas);

      if (vueltasValue !== null &&
          (!Number.isSafeInteger(vueltasValue) || vueltasValue < 0)) {
        return res.status(400).json({
          error: "Las vueltas realizadas deben ser un entero igual o mayor que cero"
        });
      }

      const kmParsed = readNonNegative(kmFinal, "El kilometraje final");
      if (kmParsed.error) return res.status(400).json({ error: kmParsed.error });

      const dineroParsed = readNonNegative(dineroFinal, "El dinero final");
      if (dineroParsed.error) return res.status(400).json({ error: dineroParsed.error });

      const turno = firstOf(await db.execute(sql`
        SELECT id, conductor_id, km_inicial
        FROM public.flotaia_turnos
        WHERE id = ${req.params.id}::uuid
          AND empresa_id = ${empresaId}::uuid
          AND estado = 'ABIERTO'
        LIMIT 1
      `));

      if (!turno) return res.status(404).json({ error: "Turno abierto no encontrado" });

      if (esConductor && String(turno.conductor_id) !== String(driverId)) {
        return res.status(403).json({ error: "El conductor solo puede cerrar su propio turno" });
      }

      if (
        kmParsed.value !== null &&
        turno.km_inicial !== null &&
        turno.km_inicial !== undefined &&
        kmParsed.value < Number(turno.km_inicial)
      ) {
        return res.status(400).json({
          error: "El kilometraje final no puede ser menor que el kilometraje inicial."
        });
      }

      const row = firstOf(await db.execute(sql`
        update public.flotaia_turnos set
          hora_fin=now(), km_final=${kmParsed.value},
          vueltas_realizadas=coalesce(${nullable(vueltasValue)},vueltas_realizadas),
          combustible_final=${nullable(combustibleFinal)}, dinero_final=${dineroParsed.value},
          gasolina_final_barras=${nullable(gasolinaFinalBarras)}, gasolina_final_pct=${nullable(gasolinaFinalPct)},
          gnv_final_barras=${nullable(gnvFinalBarras)}, gnv_final_pct=${nullable(gnvFinalPct)},
          combustible_final_foto_url=${nullable(combustibleFinalFotoUrl)},
          observaciones=coalesce(${nullable(observaciones)},observaciones), estado='CERRADO',
          cerrado_por=${current.id}::uuid, updated_at=now()
        where id=${req.params.id}::uuid and empresa_id=${empresaId}::uuid and estado='ABIERTO'
        returning *
      `));
      if (!row) return res.status(404).json({ error: "Turno abierto no encontrado" });

      await audit(req, ctx, "Cierre de turno operativo", "Turnos", {
        turnoId: req.params.id,
        vueltasRealizadas: vueltasValue,
        kmFinal: kmParsed.value,
        gasolinaFinalBarras,
        gasolinaFinalPct,
        gnvFinalBarras,
        gnvFinalPct,
        dineroFinal: dineroParsed.value,
        combustibleFinal,
        combustibleFinalFotoUrl
      });

      res.json(row);
    } catch (e: any) { res.status(500).json({ error: e.message }); }
  });

  // ---------- COMBUSTIBLE ----------
  app.get("/api/combustible", requireAuth, async (req: any, res: any) => {
    try {
      const ctx = await opContext(req, res);
      if (!ctx) return;

      const turnoFiltro = nullable(req.query.turnoId);
      if (turnoFiltro && !isUuid(String(turnoFiltro))) {
        return res.status(400).json({ error: "Identificador de turno no válido." });
      }

      const result = await db.execute(sql`
        select c.*, v.numero_interno as vehiculo_interno, v.placa as vehiculo_placa,
               concat_ws(' ', d.nombres, d.apellidos) as conductor_nombre
        from public.flotaia_combustible c
        left join public.vehiculos v on v.id=c.vehiculo_id
        left join public.conductores d on d.id=c.conductor_id
        where c.empresa_id=${ctx.empresaId}::uuid
          ${ctx.driverId ? sql`and c.conductor_id=${ctx.driverId}::uuid` : sql``}
          and (${turnoFiltro}::uuid is null or c.turno_id=${turnoFiltro}::uuid)
        order by c.created_at desc
      `);
      res.json(rowsOf(result));
    } catch (e: any) { res.status(500).json({ error: e.message }); }
  });

  // Regla 1.1: una carga normal se registra directamente. No requiere solicitud previa.
  app.post("/api/combustible", requireAuth, async (req: any, res: any) => {
    try {
      const ctx = await opContext(req, res);
      if (!ctx) return;
      const { current, empresaId, esConductor, driverId } = ctx;

      const {
        turnoId, conductorId, vehiculoId, tipoCombustible, litros, montoBs, km,
        numeroComprobante, comprobanteUrl, fotoTableroUrl, fotoComprobanteUrl,
        nivelAntesBarras, nivelAntesPct, nivelDespuesBarras, nivelDespuesPct, observaciones
      } = req.body || {};
      const valid = ["Gasolina","Diésel","GNV","Eléctrico","Gasolina & GNV"];

      if (turnoId && !isUuid(String(turnoId))) return res.status(400).json({ error: "Identificador de turno no válido." });
      if (conductorId && !isUuid(String(conductorId))) return res.status(400).json({ error: "Identificador de conductor no válido." });
      if (vehiculoId && !isUuid(String(vehiculoId))) return res.status(400).json({ error: "Identificador de vehículo no válido." });

      if (esConductor && String(driverId) !== String(conductorId)) return res.status(403).json({ error: "No puede registrar combustible para otro conductor" });
      if (esConductor && !turnoId) return res.status(400).json({ error: "El combustible del conductor requiere un turno" });
      if (!vehiculoId || !valid.includes(tipoCombustible))
        return res.status(400).json({ error: "vehiculoId y tipoCombustible válido son obligatorios" });
      const montoValidado = Number(montoBs ?? 0);
      if (!Number.isFinite(montoValidado) || montoValidado < 0)
        return res.status(400).json({ error: "El monto debe ser un número válido no negativo." });

      if (litros !== undefined && litros !== null && litros !== "") {
        const litrosValidados = Number(litros);
        if (!Number.isFinite(litrosValidados) || litrosValidados <= 0)
          return res.status(400).json({ error: "Los litros deben ser un número válido mayor que cero." });
      }

      if (km !== undefined && km !== null && km !== "") {
        const kmValidado = Number(km);
        if (!Number.isFinite(kmValidado) || kmValidado < 0)
          return res.status(400).json({ error: "El kilometraje debe ser un número válido no negativo." });
      }

      const vehiculoEmpresa = firstOf(await db.execute(sql`
        select id from public.vehiculos
        where id=${vehiculoId}::uuid
          and empresa_id=${empresaId}::uuid
        limit 1
      `));
      if (!vehiculoEmpresa)
        return res.status(403).json({ error: "El vehículo no pertenece a la empresa activa." });

      if (conductorId) {
        const conductorEmpresa = firstOf(await db.execute(sql`
          select id from public.conductores
          where id=${conductorId}::uuid
            and empresa_id=${empresaId}::uuid
          limit 1
        `));
        if (!conductorEmpresa)
          return res.status(403).json({ error: "El conductor no pertenece a la empresa activa." });
      }

      if (turnoId) {
        if (!conductorId)
          return res.status(400).json({ error: "Se requiere conductorId cuando se proporciona turnoId." });

        const turnoValidado = firstOf(await db.execute(sql`
          select id from public.flotaia_turnos
          where id=${turnoId}::uuid
            and empresa_id=${empresaId}::uuid
            and vehiculo_id=${vehiculoId}::uuid
            and conductor_id=${conductorId}::uuid
            and estado='ABIERTO'
          limit 1
        `));
        if (!turnoValidado)
          return res.status(403).json({ error: "El turno no corresponde a la empresa, vehículo y conductor indicados." });
      }

      const row = firstOf(await db.execute(sql`
        insert into public.flotaia_combustible
          (empresa_id,turno_id,conductor_id,vehiculo_id,tipo_combustible,litros,monto_bs,km,
           numero_comprobante,comprobante_url,foto_tablero_url,foto_comprobante_url,
           nivel_antes_barras,nivel_antes_pct,nivel_despues_barras,nivel_despues_pct,
           estado,registrado_por,fecha_carga,observaciones,rendicion_id)
        values
          (${empresaId}::uuid,${nullable(turnoId)}::uuid,${nullable(conductorId)}::uuid,
           ${vehiculoId}::uuid,${tipoCombustible},${nullable(litros)},${montoValidado},${nullable(km)},
           ${nullable(numeroComprobante)},${nullable(comprobanteUrl)},${nullable(fotoTableroUrl)},${nullable(fotoComprobanteUrl)},
           ${nullable(nivelAntesBarras)},${nullable(nivelAntesPct)},${nullable(nivelDespuesBarras)},${nullable(nivelDespuesPct)},
           'CARGADO',${current.id}::uuid,now(),${nullable(observaciones)},
           (select r.id from public.flotaia_rendiciones r where r.turno_id=${nullable(turnoId)}::uuid and r.empresa_id=${empresaId}::uuid and r.estado in ('ABIERTA','PENDIENTE') order by r.created_at desc limit 1))
        returning *
      `));

      if (row?.rendicion_id) {
        await recalcRendicion(db, String(row.rendicion_id), empresaId);
      }

      await audit(req, ctx, "Carga de combustible registrada", "Combustible", {
        combustibleId: row?.id, turnoId, vehiculoId, montoBs: montoValidado, tipoCombustible
      });
      res.status(201).json(row);
    } catch (e: any) { res.status(500).json({ error: e.message }); }
  });

  // Ruta heredada: se conserva para compatibilidad con registros antiguos.
  app.put("/api/combustible/:id/autorizar", requireAuth, async (req: any, res: any) => {
    try {
      if (!isUuid(req.params.id)) return res.status(400).json({ error: "Identificador no válido." });

      const ctx = await opContext(req, res, { staffOnly: true });
      if (!ctx) return;
      const { current, empresaId } = ctx;

      const estado = req.body?.aprobar ? "AUTORIZADO" : "RECHAZADO";
      const row = firstOf(await db.execute(sql`
        update public.flotaia_combustible set estado=${estado}, autorizado_por=${current.id}::uuid,
          fecha_autorizacion=now(), observaciones=coalesce(${nullable(req.body?.observaciones)},observaciones), updated_at=now()
        where id=${req.params.id}::uuid and empresa_id=${empresaId}::uuid and estado='PENDIENTE'
        returning *
      `));
      if (!row) return res.status(404).json({ error: "Solicitud no encontrada o ya procesada" });

      await audit(req, ctx, `Solicitud de combustible ${estado.toLowerCase()}`, "Combustible", {
        combustibleId: req.params.id
      });
      res.json(row);
    } catch (e: any) { res.status(500).json({ error: e.message }); }
  });

  app.put("/api/combustible/:id/cargar", requireAuth, async (req: any, res: any) => {
    try {
      if (!isUuid(req.params.id)) return res.status(400).json({ error: "Identificador no válido." });

      const ctx = await opContext(req, res, { staffOnly: true });
      if (!ctx) return;
      const { current, empresaId } = ctx;

      const litrosParsed = readNonNegative(req.body?.litros, "Los litros");
      if (litrosParsed.error) return res.status(400).json({ error: litrosParsed.error });
      const montoParsed = readNonNegative(req.body?.montoBs, "El monto");
      if (montoParsed.error) return res.status(400).json({ error: montoParsed.error });
      const kmParsed = readNonNegative(req.body?.km, "El kilometraje");
      if (kmParsed.error) return res.status(400).json({ error: kmParsed.error });

      const row = firstOf(await db.execute(sql`
        update public.flotaia_combustible set estado='CARGADO', fecha_carga=now(), registrado_por=${current.id}::uuid,
          litros=coalesce(${litrosParsed.value},litros), monto_bs=coalesce(${montoParsed.value},monto_bs),
          km=coalesce(${kmParsed.value},km), numero_comprobante=coalesce(${nullable(req.body?.numeroComprobante)},numero_comprobante),
          comprobante_url=coalesce(${nullable(req.body?.comprobanteUrl)},comprobante_url), updated_at=now()
        where id=${req.params.id}::uuid and empresa_id=${empresaId}::uuid and estado='AUTORIZADO'
        returning *
      `));
      if (!row) return res.status(404).json({ error: "Solicitud autorizada no encontrada" });

      if (row.rendicion_id) {
        await recalcRendicion(db, String(row.rendicion_id), empresaId);
      }

      await audit(req, ctx, "Carga de combustible procesada", "Combustible", {
        combustibleId: req.params.id
      });
      res.json(row);
    } catch (e: any) { res.status(500).json({ error: e.message }); }
  });

  // ---------- RENDICIONES / CAJA ----------
  const renditionSelect = sql`r.*,
    concat_ws(' ', c.nombres, c.apellidos) as conductor_nombre,
    coalesce((select sum(f.monto_bs) from public.flotaia_combustible f where f.rendicion_id=r.id),0) as combustible_total_bs,
    coalesce((select count(*) from public.flotaia_combustible f where f.rendicion_id=r.id),0) as cargas_combustible,
    coalesce((select sum(m.monto_bs) from public.flotaia_movimientos_caja m where m.rendicion_id=r.id and m.tipo='INGRESO'),0) as movimientos_ingreso_bs,
    coalesce((select sum(m.monto_bs) from public.flotaia_movimientos_caja m where m.rendicion_id=r.id and m.tipo='EGRESO'),0) as movimientos_egreso_bs`;

  app.get("/api/rendiciones", requireAuth, async (req: any, res: any) => {
    try {
      const ctx = await opContext(req, res);
      if (!ctx) return;

      const result = await db.execute(sql`
        select ${renditionSelect}
        from public.flotaia_rendiciones r
        left join public.conductores c on c.id=r.conductor_id
        where r.empresa_id=${ctx.empresaId}::uuid
          ${ctx.driverId ? sql`and r.conductor_id=${ctx.driverId}::uuid` : sql``}
        order by r.created_at desc
      `);
      res.json(rowsOf(result));
    } catch (e: any) { res.status(500).json({ error: e.message }); }
  });

  app.post("/api/rendiciones", requireAuth, async (req: any, res: any) => {
    try {
      const ctx = await opContext(req, res);
      if (!ctx) return;
      const { empresaId, esConductor, driverId } = ctx;

      const { turnoId, conductorId, aperturaBs, observaciones } = req.body || {};

      if (turnoId && !isUuid(String(turnoId))) return res.status(400).json({ error: "Identificador de turno no válido." });
      if (conductorId && !isUuid(String(conductorId))) return res.status(400).json({ error: "Identificador de conductor no válido." });

      const apertura = Number(aperturaBs || 0);
      if (!Number.isFinite(apertura) || apertura < 0) {
        return res.status(400).json({ error: "La apertura debe ser un número válido no negativo." });
      }

      const resultado = await db.transaction(async (tx: any) => {
        let conductorIdValidado: string | null = conductorId || null;

        if (turnoId) {
          // El bloqueo del turno serializa aperturas simultaneas de la misma rendicion.
          const turnoValidado = firstOf(await tx.execute(sql`
            select id, conductor_id
            from public.flotaia_turnos
            where id = ${turnoId}::uuid
              and empresa_id = ${empresaId}::uuid
            limit 1
            for update
          `));
          if (!turnoValidado) {
            return { status: 404, error: "No se encontró el turno en la empresa activa." };
          }
          if (esConductor && String(turnoValidado.conductor_id) !== String(driverId)) {
            return { status: 403, error: "No puede abrir una rendición de un turno de otro conductor." };
          }
          if (!esConductor && conductorId && String(turnoValidado.conductor_id) !== String(conductorId)) {
            return { status: 403, error: "El conductor indicado no corresponde al turno." };
          }
          conductorIdValidado = turnoValidado.conductor_id;
        }

        if (esConductor && String(driverId) !== String(conductorId)) {
          return { status: 403, error: "No puede abrir una rendición de otro conductor" };
        }

        if (conductorIdValidado) {
          const conductorEmpresa = firstOf(await tx.execute(sql`
            select id from public.conductores
            where id = ${conductorIdValidado}::uuid
              and empresa_id = ${empresaId}::uuid
            limit 1
          `));
          if (!conductorEmpresa) {
            return { status: 403, error: "El conductor no pertenece a la empresa activa." };
          }
        }

        if (turnoId) {
          const existing = firstOf(await tx.execute(sql`
            select id
            from public.flotaia_rendiciones
            where empresa_id = ${empresaId}::uuid
              and turno_id = ${turnoId}::uuid
              and estado in ('ABIERTA', 'PENDIENTE')
            limit 1
          `));

          if (existing) {
            return {
              status: 409,
              error: "Este turno ya tiene una rendición activa. No se puede crear otra."
            };
          }
        }

        const row = firstOf(await tx.execute(sql`
          insert into public.flotaia_rendiciones
            (empresa_id,turno_id,conductor_id,responsable_id,apertura_bs,observaciones)
          values (${empresaId}::uuid,${nullable(turnoId)}::uuid,${nullable(conductorIdValidado)}::uuid,
                  ${ctx.current.id}::uuid,${apertura},${nullable(observaciones)})
          returning *
        `));
        if (!row) throw new Error("No se pudo crear la rendición.");

        if (turnoId) {
          await tx.execute(sql`
            update public.flotaia_combustible
            set rendicion_id=${row.id}::uuid, updated_at=now()
            where turno_id=${turnoId}::uuid
              and empresa_id=${empresaId}::uuid
              and rendicion_id is null
          `);
        }

        // Recalcula egresos para incluir el combustible ya cargado en el turno.
        await recalcRendicion(tx, String(row.id), empresaId);

        const refreshed = firstOf(await tx.execute(sql`
          select r.*,
            coalesce((select sum(f.monto_bs) from public.flotaia_combustible f where f.rendicion_id=r.id),0) as combustible_total_bs
          from public.flotaia_rendiciones r where r.id=${row.id}::uuid
        `));

        await writeAuditTx(
          tx,
          req,
          ctx,
          "Rendiciones",
          "Apertura de caja/rendición",
          "Apertura de caja/rendición",
          { rendicionId: row.id, turnoId: turnoId || null, aperturaBs: apertura }
        );

        return { status: 201, row: refreshed || row };
      });

      if (resultado.status !== 201) {
        return res.status(resultado.status).json({ error: resultado.error });
      }
      res.status(201).json(resultado.row);
    } catch (e: any) { res.status(500).json({ error: e.message }); }
  });

  app.get("/api/rendiciones/:id/movimientos", requireAuth, async (req: any, res: any) => {
    try {
      if (!isUuid(req.params.id)) return res.status(400).json({ error: "Identificador de rendición no válido." });

      const ctx = await opContext(req, res);
      if (!ctx) return;

      const result = await db.execute(sql`
        select m.*
        from public.flotaia_movimientos_caja m
        inner join public.flotaia_rendiciones r
          on r.id = m.rendicion_id
         and r.empresa_id = m.empresa_id
        where m.rendicion_id = ${req.params.id}::uuid
          and m.empresa_id = ${ctx.empresaId}::uuid
          ${ctx.driverId ? sql`and r.conductor_id = ${ctx.driverId}::uuid` : sql``}
        order by m.created_at desc
      `);

      res.json(rowsOf(result));
    } catch(e:any){ res.status(500).json({error:e.message}); }
  });

  app.post("/api/rendiciones/:id/movimiento", requireAuth, async (req: any, res: any) => {
    try {
      if (!isUuid(req.params.id)) return res.status(400).json({ error: "Identificador de rendición no válido." });

      const ctx = await opContext(req, res);
      if (!ctx) return;
      const { current, empresaId, esConductor, driverId } = ctx;

      const { tipo, concepto, montoBs, categoria, comprobanteUrl } = req.body || {};
      const monto = Number(montoBs);
      if (!["INGRESO","EGRESO"].includes(tipo) || !String(concepto || "").trim() || !Number.isFinite(monto) || monto < 0)
        return res.status(400).json({ error: "Movimiento inválido" });

      const resultado = await db.transaction(async (tx: any) => {
        const rendicion = firstOf(await tx.execute(sql`
          select *
          from public.flotaia_rendiciones r
          where r.id=${req.params.id}::uuid and r.empresa_id=${empresaId}::uuid
            and r.estado in ('ABIERTA','PENDIENTE')
            ${esConductor ? sql`and r.conductor_id=${driverId}::uuid` : sql``}
          for update
        `));
        if (!rendicion) return { status: 404, error: "Rendición no encontrada" };

        const movimiento = firstOf(await tx.execute(sql`
          insert into public.flotaia_movimientos_caja
            (empresa_id,rendicion_id,turno_id,tipo,concepto,monto_bs,categoria,comprobante_url,registrado_por)
          values
            (${rendicion.empresa_id}::uuid,${rendicion.id}::uuid,${nullable(rendicion.turno_id)}::uuid,
             ${tipo},${String(concepto).trim()},${monto},${nullable(categoria)},${nullable(comprobanteUrl)},${current.id}::uuid)
          returning *
        `));
        if (!movimiento) throw new Error("No se pudo registrar el movimiento.");

        const updated = await recalcRendicion(tx, String(rendicion.id), empresaId);
        if (!updated) {
          throw new Error("Esta rendición ya fue procesada o cambió de estado. Actualice la información.");
        }

        await writeAuditTx(
          tx,
          req,
          ctx,
          "Rendiciones",
          `Movimiento de caja: ${tipo}`,
          `Movimiento de caja: ${tipo}`,
          { rendicionId: rendicion.id, movimientoId: movimiento.id, montoBs: monto }
        );

        return { status: 201, movimiento, rendicion: updated };
      });

      if (resultado.status !== 201) {
        return res.status(resultado.status).json({ error: resultado.error });
      }
      res.status(201).json({ movimiento: resultado.movimiento, rendicion: resultado.rendicion });
    } catch(e:any){ res.status(500).json({error:e.message}); }
  });

  // Corrección controlada de movimientos de caja.
  app.put("/api/rendiciones/:id/movimientos/:movimientoId", requireAuth, async (req: any, res: any) => {
    try {
      if (!isUuid(req.params.id) || !isUuid(req.params.movimientoId)) {
        return res.status(400).json({ error: "Identificador no válido." });
      }

      const ctx = await opContext(req, res);
      if (!ctx) return;
      const { empresaId, esConductor, driverId, current } = ctx;

      const tipo = String(req.body?.tipo || "").trim().toUpperCase();
      const concepto = String(req.body?.concepto || "").trim();
      const montoBs = Number(req.body?.montoBs);

      if (!["INGRESO", "EGRESO"].includes(tipo) ||
          !concepto ||
          !Number.isFinite(montoBs) ||
          montoBs < 0) {
        return res.status(400).json({ error: "Datos del movimiento inválidos" });
      }

      const resultado = await db.transaction(async (tx: any) => {
        const rendicion = firstOf(await tx.execute(sql`
          SELECT *
          FROM public.flotaia_rendiciones
          WHERE id = ${req.params.id}::uuid
            AND empresa_id = ${empresaId}::uuid
          FOR UPDATE
        `));

        if (!rendicion) return { status: 404, error: "Rendición no encontrada" };

        if (!["ABIERTA", "PENDIENTE"].includes(String(rendicion.estado).toUpperCase())) {
          return { status: 409, error: "La rendición ya fue procesada y sus movimientos están bloqueados" };
        }

        if (esConductor && String(rendicion.conductor_id) !== String(driverId)) {
          return { status: 403, error: "No puedes modificar movimientos de otro conductor" };
        }

        const anterior = firstOf(await tx.execute(sql`
          SELECT *
          FROM public.flotaia_movimientos_caja
          WHERE id = ${req.params.movimientoId}::uuid
            AND rendicion_id = ${req.params.id}::uuid
            AND empresa_id = ${empresaId}::uuid
          FOR UPDATE
        `));

        if (!anterior) return { status: 404, error: "Movimiento no encontrado" };

        if (esConductor && String(anterior.registrado_por) !== String(current.id)) {
          return { status: 403, error: "Solo puedes modificar los movimientos que tú registraste" };
        }

        const categoria = req.body.categoria === undefined
          ? anterior.categoria
          : nullable(req.body.categoria);

        const comprobanteUrl = req.body.comprobanteUrl === undefined
          ? anterior.comprobante_url
          : nullable(req.body.comprobanteUrl);

        const movimiento = firstOf(await tx.execute(sql`
          UPDATE public.flotaia_movimientos_caja
          SET tipo = ${tipo},
              concepto = ${concepto},
              monto_bs = ${montoBs},
              categoria = ${categoria},
              comprobante_url = ${comprobanteUrl}
          WHERE id = ${anterior.id}::uuid
            AND rendicion_id = ${rendicion.id}::uuid
            AND empresa_id = ${empresaId}::uuid
          RETURNING *
        `));

        if (!movimiento) throw new Error("No se pudo actualizar el movimiento");

        const updatedRendicion = await recalcRendicion(tx, String(rendicion.id), empresaId);

        if (!updatedRendicion) {
          throw new Error("La rendición cambió de estado. No se confirmó la modificación.");
        }

        await writeAuditTx(
          tx,
          req,
          ctx,
          "Rendiciones",
          "Edición de movimiento de caja",
          "Edición de movimiento de caja",
          {
            rendicionId: rendicion.id,
            movimientoId: movimiento.id,
            operacion: "EDICION",
            anterior: {
              tipo: anterior.tipo,
              concepto: anterior.concepto,
              montoBs: Number(anterior.monto_bs)
            },
            nuevo: {
              tipo: movimiento.tipo,
              concepto: movimiento.concepto,
              montoBs: Number(movimiento.monto_bs)
            },
            totales: {
              ingresosBs: Number(updatedRendicion.ingresos_bs),
              egresosBs: Number(updatedRendicion.egresos_bs)
            }
          }
        );

        return {
          status: 200,
          movimiento,
          rendicion: updatedRendicion
        };
      });

      if (resultado.status !== 200) {
        return res.status(resultado.status).json({ error: resultado.error });
      }

      res.json({
        movimiento: resultado.movimiento,
        rendicion: resultado.rendicion
      });

    } catch (e: any) {
      res.status(500).json({ error: e.message || "No se pudo modificar el movimiento" });
    }
  });

  // Entrega declarada por el conductor. No aprueba ni cierra la rendición.
  app.put("/api/rendiciones/:id/entrega", requireAuth, async (req:any,res:any)=>{
    try{
      if (!isUuid(req.params.id)) return res.status(400).json({ error: "Identificador de rendición no válido." });

      const ctx = await opContext(req, res, { driverOnly: true });
      if (!ctx) return;
      const { empresaId, driverId } = ctx;

      const qr = Number(req.body?.qrDepositoBs || 0);
      const efectivo = Number(req.body?.efectivoEntregadoBs || 0);
      if (!Number.isFinite(qr) || !Number.isFinite(efectivo) || qr < 0 || efectivo < 0)
        return res.status(400).json({ error: "Los valores de entrega deben ser números válidos no negativos" });

      const row=firstOf(await db.execute(sql`
        update public.flotaia_rendiciones
        set dinero_entregado_bs=${qr+efectivo},qr_deposito_bs=${qr},efectivo_entregado_bs=${efectivo},updated_at=now()
        where id=${req.params.id}::uuid and empresa_id=${empresaId}::uuid and conductor_id=${driverId}::uuid and estado in ('ABIERTA','PENDIENTE')
        returning *
      `));
      if(!row)return res.status(404).json({error:"Rendición del conductor no encontrada o ya procesada"});

      await audit(req, ctx, "Entrega de rendición registrada", "Rendiciones", {
        rendicionId: req.params.id, qrDepositoBs: qr, efectivoEntregadoBs: efectivo
      });
      res.json(row);
    }catch(e:any){res.status(500).json({error:e.message});}
  });

  app.put("/api/rendiciones/:id/aprobar", requireAuth, async (req:any,res:any)=>{
    try{
      if (!isUuid(req.params.id)) return res.status(400).json({ error: "Identificador de rendición no válido." });

      const ctx = await opContext(req, res, { staffOnly: true });
      if (!ctx) return;
      const { current, empresaId } = ctx;

      if (!APPROVER_ROLE_IDS.includes(ctx.roleId)) {
        return res.status(403).json({ error: "No tienes permisos para aprobar o rechazar rendiciones" });
      }

      const aprobar=!!req.body?.aprobar;
      const qr = Number(req.body?.qrDepositoBs || 0);
      const efectivo = Number(req.body?.efectivoEntregadoBs || 0);
      if (!Number.isFinite(qr) || !Number.isFinite(efectivo) || qr < 0 || efectivo < 0)
        return res.status(400).json({ error: "Los valores de entrega deben ser números válidos no negativos" });

      const totalEntregado=qr+efectivo;
      const base=firstOf(await db.execute(sql`
        select r.*, (r.apertura_bs+r.ingresos_bs-r.egresos_bs) as esperado
        from public.flotaia_rendiciones r
        where r.id=${req.params.id}::uuid and r.empresa_id=${empresaId}::uuid
          and r.estado in ('ABIERTA','PENDIENTE')
      `));
      if(!base)return res.status(404).json({error:"Rendición no encontrada o ya procesada"});
      const diff=totalEntregado-Number(base.esperado||0);
      if(aprobar && Math.abs(diff)>0.009 && !String(req.body?.motivoDiferencia||"").trim())
        return res.status(400).json({error:"La diferencia debe tener un motivo antes de aprobar"});
      const row=firstOf(await db.execute(sql`
        update public.flotaia_rendiciones set
          estado=${aprobar?"APROBADA":"RECHAZADA"},
          dinero_entregado_bs=${totalEntregado},qr_deposito_bs=${qr},efectivo_entregado_bs=${efectivo},
          diferencia_bs=${diff},motivo_diferencia=${nullable(req.body?.motivoDiferencia)},
          motivo_rechazo=${nullable(req.body?.motivoRechazo)},aprobado_por=${current.id}::uuid,
          fecha_aprobacion=now(),updated_at=now()
        where id=${req.params.id}::uuid
          and empresa_id=${empresaId}::uuid
          and estado in ('ABIERTA','PENDIENTE')
        returning *
      `));
      if (!row) {
        return res.status(409).json({
          error: "Esta rendición ya fue procesada o cambió de estado. Actualice la información."
        });
      }

      await audit(req, ctx, aprobar ? "Rendición aprobada" : "Rendición rechazada", "Rendiciones", {
        rendicionId: req.params.id, diferenciaBs: diff, totalEntregadoBs: totalEntregado
      });
      res.json(row);
    }catch(e:any){res.status(500).json({error:e.message});}
  });

  app.put("/api/rendiciones/:id/cerrar", requireAuth, async (req:any,res:any)=>{
    try{
      if (!isUuid(req.params.id)) return res.status(400).json({ error: "Identificador de rendición no válido." });

      const ctx = await opContext(req, res, { staffOnly: true });
      if (!ctx) return;

      if (!APPROVER_ROLE_IDS.includes(ctx.roleId)) {
        return res.status(403).json({ error: "No tienes permisos para cerrar rendiciones" });
      }

      const row=firstOf(await db.execute(sql`
        update public.flotaia_rendiciones set estado='CERRADA',fecha_cierre=now(),updated_at=now()
        where id=${req.params.id}::uuid and empresa_id=${ctx.empresaId}::uuid and estado='APROBADA' returning *
      `));
      if(!row)return res.status(404).json({error:"La rendición debe estar aprobada antes del cierre"});

      await audit(req, ctx, "Cierre de caja/rendición", "Rendiciones", { rendicionId: req.params.id });
      res.json(row);
    }catch(e:any){res.status(500).json({error:e.message});}
  });

  // ---------- GPS ----------
  app.get("/api/gps/posiciones", requireAuth, async (req:any,res:any)=>{
    try{
      const ctx = await opContext(req, res);
      if (!ctx) return;

      // Un conductor solo ve su propia posicion.
      const result=await db.execute(sql`
        select distinct on(g.vehiculo_id) g.*,v.numero_interno as vehiculo_interno,v.placa as vehiculo_placa,
          concat_ws(' ',c.nombres,c.apellidos) as conductor_nombre
        from public.flotaia_gps_posiciones g
        left join public.vehiculos v on v.id=g.vehiculo_id
        left join public.conductores c on c.id=g.conductor_id
        where g.empresa_id=${ctx.empresaId}::uuid
          ${ctx.driverId ? sql`and g.conductor_id=${ctx.driverId}::uuid` : sql``}
        order by g.vehiculo_id,g.registrado_en desc
      `);
      res.json(rowsOf(result));
    }catch(e:any){res.status(500).json({error:e.message});}
  });

  app.post("/api/gps/posiciones", requireAuth, async(req:any,res:any)=>{
    try{
      const ctx = await opContext(req, res);
      if (!ctx) return;
      const { empresaId, esConductor, driverId } = ctx;

      const {turnoId,vehiculoId,conductorId,latitud,longitud,precisionM,velocidadKmh,rumbo,kilometraje,bateriaPct,estado}=req.body || {};

      const lat = Number(latitud);
      const lon = Number(longitud);
      if (!vehiculoId || !isUuid(String(vehiculoId)) || latitud == null || longitud == null ||
          !Number.isFinite(lat) || !Number.isFinite(lon) ||
          lat < -90 || lat > 90 || lon < -180 || lon > 180)
        return res.status(400).json({error:"vehiculoId, latitud y longitud válidos son obligatorios"});

      if (turnoId && !isUuid(String(turnoId))) return res.status(400).json({ error: "Identificador de turno no válido." });
      if (conductorId && !isUuid(String(conductorId))) return res.status(400).json({ error: "Identificador de conductor no válido." });

      const optional = (value: any) => (value === undefined || value === null || value === "" ? null : Number(value));
      const precision = optional(precisionM);
      const velocidad = optional(velocidadKmh);
      const rumboValue = optional(rumbo);
      const km = optional(kilometraje);
      const bateria = optional(bateriaPct);
      if ([precision, velocidad, rumboValue, km, bateria].some((n) => n !== null && !Number.isFinite(n))) {
        return res.status(400).json({ error: "Los datos numéricos de la posición no son válidos." });
      }

      // Un conductor solo reporta su propia posicion.
      const conductorFinal = esConductor ? driverId : nullable(conductorId);

      const vehiculo = firstOf(await db.execute(sql`
        select id from public.vehiculos
        where id=${vehiculoId}::uuid and empresa_id=${empresaId}::uuid
        limit 1
      `));
      if (!vehiculo) return res.status(403).json({ error: "El vehículo no pertenece a la empresa activa." });

      if (conductorFinal) {
        const conductor = firstOf(await db.execute(sql`
          select id from public.conductores
          where id=${conductorFinal}::uuid and empresa_id=${empresaId}::uuid
          limit 1
        `));
        if (!conductor) return res.status(403).json({ error: "El conductor no pertenece a la empresa activa." });
      }

      if (turnoId) {
        const turno = firstOf(await db.execute(sql`
          select id from public.flotaia_turnos
          where id=${turnoId}::uuid and empresa_id=${empresaId}::uuid
            ${esConductor ? sql`and conductor_id=${driverId}::uuid` : sql``}
          limit 1
        `));
        if (!turno) return res.status(403).json({ error: "El turno no pertenece a la empresa activa." });
      }

      const row=firstOf(await db.execute(sql`
        insert into public.flotaia_gps_posiciones
          (empresa_id,turno_id,vehiculo_id,conductor_id,latitud,longitud,precision_m,velocidad_kmh,rumbo,kilometraje,bateria_pct,estado)
        values(${empresaId}::uuid,${nullable(turnoId)}::uuid,${vehiculoId}::uuid,${nullable(conductorFinal)}::uuid,
          ${lat},${lon},${precision},${velocidad},${rumboValue},${km},${bateria},${typeof estado === "string" && estado.trim() ? estado.trim() : "EN_MOVIMIENTO"})
        returning *
      `));

      // Las posiciones GPS no se registran en auditoria: cada ping generaria una fila y
      // saturaria la tabla. La propia tabla de posiciones es el historial.
      res.status(201).json(row);
    }catch(e:any){res.status(500).json({error:e.message});}
  });
}