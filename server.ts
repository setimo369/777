import { randomBytes } from "node:crypto";
import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { db } from "./src/db/index.ts";
import { supabaseAdmin } from "./src/lib/supabaseAdmin.ts";
import { requireAuth, AuthRequest } from "./src/middleware/auth.ts";
import { sql } from "drizzle-orm";
import { registerOperationalRoutes } from "./server.operation-routes.ts";
import { registerWeeklyLiquidationRoutes } from "./server.liquidacion-routes.ts";

type Row = Record<string, any>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: any): boolean {
  return typeof value === "string" && UUID_RE.test(value.trim());
}

// Roles del personal administrativo (todo lo que no es Conductor).
const STAFF_ROLES = ["Propietario", "Gerente", "Supervisor", "Asistente"];
// Roles que pueden consultar la auditoria.
const AUDIT_VIEW_ROLES = ["Propietario", "Gerente", "Supervisor"];

function rowsOf(result: any): Row[] {
  if (Array.isArray(result)) return result as Row[];
  if (Array.isArray(result?.rows)) return result.rows as Row[];
  return [];
}

function firstOf(result: any): Row | null {
  return rowsOf(result)[0] ?? null;
}

function asBool(value: any, fallback = true) {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "boolean") return value;
  return ["true", "1", "activo", "active", "si", "si"].includes(
    String(value).trim().toLowerCase()
  );
}

function nullable(value: any) {
  return value === undefined || value === null || value === "" ? null : value;
}

function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function splitName(name: string | undefined) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  return {
    nombres: parts[0] || "Usuario",
    apellidos: parts.slice(1).join(" ") || "Nuevo",
  };
}

function mapRoleForUi(roleName: string | null | undefined) {
  const role = String(roleName || "").toLowerCase();
  if (["founder", "owner", "propietario", "administrador", "admin"].includes(role)) {
    return "Propietario";
  }
  if (["manager", "gerente"].includes(role)) return "Gerente";
  if (["supervisor"].includes(role)) return "Supervisor";
  if (["asistente", "assistant"].includes(role)) return "Asistente";
  if (["driver", "conductor"].includes(role)) return "Conductor";
  return roleName || "Usuario";
}

function mapEmpresa(row: Row | null) {
  if (!row) return null;
  return {
    id: row.id,
    nombre: row.nombre,
    nombreComercial: row.nombre_comercial ?? null,
    nit: row.nit ?? "",
    telefono: row.telefono ?? "",
    correo: row.correo ?? "",
    direccion: row.direccion ?? "",
    ciudad: row.ciudad ?? "",
    pais: row.pais ?? "Bolivia",
    zonaHoraria: row.zona_horaria ?? "America/La_Paz",
    estado: row.estado ?? true,
    fechaRegistro: row.created_at ?? null,
    createdAt: row.created_at ?? null,
    updatedAt: row.updated_at ?? null,
  };
}

function mapUsuario(row: Row | null) {
  if (!row) return null;
  return {
    id: row.id,
    authUserId: row.auth_user_id ?? null,
    setiiId: row.setii_id ?? row.setiiId ?? "",
    nombre: row.nombre ?? "",
    apellido: row.apellido ?? "",
    correo: row.correo ?? "",
    telefono: row.telefono ?? "",
    rol: mapRoleForUi(row.rol_nombre ?? row.rol),
    rolNombre: row.rol_nombre ?? row.rol ?? null,
    rolId: row.rol_id ?? null,
    empresaId: row.empresa_id ?? null,
    empresaNombre: row.empresa_nombre ?? null,
    estado: row.estado ?? true,
    fechaCreacion: row.created_at ?? null,
    createdAt: row.created_at ?? null,
    updatedAt: row.updated_at ?? null,
  };
}

function mapConductor(row: Row | null) {
  if (!row) return null;
  return {
    id: row.id,
    empresaId: row.empresa_id ?? null,
    codigo: row.codigo ?? "",
    nombre:
      row.nombre ??
      [row.nombres, row.apellidos].filter(Boolean).join(" ").trim(),
    nombres: row.nombres ?? "",
    apellidos: row.apellidos ?? "",
    ci: row.ci ?? "",
    telefono: row.telefono ?? "",
    direccion: row.direccion ?? "",
    fechaNacimiento: row.fecha_nacimiento ?? null,
    estado: row.estado ?? "",
    activo: row.activo ?? true,
    fechaIngreso: row.fecha_ingreso ?? null,
    frecuenciaPago: row.frecuencia_pago ?? null,
    estadoLaboral: row.estado_laboral ?? null,
    licencia: row.licencia ?? "",
    categoria: row.categoria ?? "",
    vencimientoLicencia: row.vencimiento_licencia ?? null,
    usuarioId: row.usuario_id ?? null,
    tipoConductor: row.tipo_conductor ?? "Titular",
    username: row.username ?? null,
    correo: row.correo ?? null,
    fechaRegistro: row.created_at ?? null,
    createdAt: row.created_at ?? null,
    updatedAt: row.updated_at ?? null,
  };
}

function mapVehiculo(row: Row | null) {
  if (!row) return null;
  return {
    id: row.id,
    empresaId: row.empresa_id ?? null,
    codigo: row.codigo ?? row.numero_interno ?? "",
    numeroInterno: row.numero_interno ?? "",
    placa: row.placa ?? "",
    marca: row.marca ?? "",
    modelo: row.modelo ?? "",
    anio: row.anio ?? row["año"] ?? null,
    combustible: row.combustible ?? "",
    kilometraje: row.kilometraje ?? 0,
    estado: row.estado_operativo ?? row.estado ?? "",
    estadoOperativo: row.estado_operativo ?? "",
    activo: row.activo ?? true,
    fechaRegistro: row.created_at ?? null,
    createdAt: row.created_at ?? null,
    updatedAt: row.updated_at ?? null,
  };
}

function mapAsignacion(row: Row | null) {
  if (!row) return null;
  return {
    id: row.id,
    conductorId: row.conductor_id ?? null,
    vehiculoId: row.vehiculo_id ?? null,
    fechaInicio: row.fecha_inicio ?? null,
    fechaFin: row.fecha_fin ?? null,
    activo: row.activo ?? row.estado === "Activo",
    estado: row.estado ?? (row.activo ? "Activo" : "Finalizado"),
    empresaId: row.empresa_id ?? null,
    createdAt: row.created_at ?? null,
    updatedAt: row.updated_at ?? null,
    conductorNombre: row.conductor_nombre ?? null,
    vehiculoPlaca: row.vehiculo_placa ?? null,
  };
}

function mapDocumento(row: Row | null) {
  if (!row) return null;
  return {
    id: row.id,
    empresaId: row.empresa_id ?? null,
    conductorId: row.conductor_id ?? null,
    vehiculoId: row.vehiculo_id ?? null,
    tipoDocumento: row.tipo_documento ?? row.tipo ?? "",
    numeroDocumento: row.numero_documento ?? null,
    tipo: row.tipo_documento ?? row.tipo ?? "",
    nombre: row.nombre ?? "",
    archivo: row.archivo ?? row.archivo_url ?? "",
    archivoUrl: row.archivo_url ?? null,
    fechaEmision: row.fecha_emision ?? null,
    fechaVencimiento: row.fecha_vencimiento ?? null,
    activo: row.activo ?? true,
    usuarioId: row.usuario_id ?? null,
    tipoConductor: row.tipo_conductor ?? "Titular",
    fechaRegistro: row.created_at ?? null,
    createdAt: row.created_at ?? null,
    updatedAt: row.updated_at ?? null,
  };
}

function mapAuditoria(row: Row | null) {
  if (!row) return null;
  return {
    id: row.id,
    modulo: row.modulo ?? "",
    accion: row.accion ?? "",
    descripcion: row.descripcion ?? row.accion ?? "",
    usuarioId: row.usuario_id ?? null,
    tipoConductor: row.tipo_conductor ?? "Titular",
    empresaId: row.empresa_id ?? null,
    authUserId: row.auth_user_id ?? null,
    usuario: row.usuario ?? null,
    fecha: row.fecha ?? row.created_at?.slice?.(0, 10) ?? null,
    hora: row.hora ?? row.created_at?.slice?.(11, 19) ?? null,
    ip: row.ip ?? null,
    detalles: row.detalles ?? null,
    createdAt: row.created_at ?? null,
  };
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.disable("x-powered-by");

  // Si la app corre detras de un proxy (Cloudflare, Nginx, etc.), define TRUST_PROXY
  // en el .env (por ejemplo 1) para que la IP registrada en auditoria sea la real
  // y no se pueda falsificar con la cabecera X-Forwarded-For.
  if (process.env.TRUST_PROXY) {
    const hops = Number(process.env.TRUST_PROXY);
    app.set("trust proxy", Number.isNaN(hops) ? process.env.TRUST_PROXY : hops);
  }

  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  const getLocalTimeParts = () => {
    const d = new Date();
    const tzOffset = d.getTimezoneOffset() * 60000;
    const localISOTime = new Date(d.getTime() - tzOffset).toISOString();
    return {
      dateStr: localISOTime.split("T")[0],
      timeStr: localISOTime.split("T")[1].slice(0, 8),
    };
  };

  const getClientIp = (req: express.Request) => {
    const raw = req.ip || req.socket.remoteAddress || "127.0.0.1";
    return String(raw).replace(/^::ffff:/, "");
  };

  const getCurrentUser = async (req: AuthRequest) => {
    const authUserId = req.user?.uid;
    if (!authUserId) return null;

    const result = await db.execute(sql`
      SELECT
        u.id,
        u.auth_user_id,
        u.setii_id,
        u.nombre,
        u.apellido,
        u.correo,
        u.telefono,
        u.estado,
        u.created_at,
        u.updated_at,
        ue.empresa_id,
        ue.rol_id,
        r.nombre AS rol_nombre,
        e.nombre AS empresa_nombre
      FROM public.usuarios u
      LEFT JOIN public.usuario_empresa ue
        ON ue.usuario_id = u.id
       AND ue.estado = true
      LEFT JOIN public.roles r
        ON r.id = ue.rol_id
      LEFT JOIN public.empresas e
        ON e.id = ue.empresa_id
      WHERE u.auth_user_id = ${authUserId}::uuid
      ORDER BY ue.estado DESC NULLS LAST
      LIMIT 1
    `);

    const row = firstOf(result);

    // Un usuario desactivado no puede operar aunque su sesion de Supabase siga vigente.
    if (row && (row.estado === false || row.estado === "Inactivo")) return null;

    return row;
  };

  const getGlobalRole = async (usuarioId: string) => {
    return firstOf(await db.execute(sql`
      SELECT
        r.id,
        r.nombre,
        r.nivel,
        r.ambito
      FROM public.setii_usuario_roles sur
      JOIN public.roles r
        ON r.id = sur.rol_id
      WHERE sur.usuario_id = ${usuarioId}::uuid
        AND sur.estado = true
        AND UPPER(r.ambito) = 'GLOBAL'
      ORDER BY r.nivel DESC NULLS LAST, r.id
      LIMIT 1
    `));
  };

  const getActiveEmpresaId = async (req: AuthRequest, current: any) => {
    if (!current?.id) {
      throw new Error("No existe un perfil valido para determinar la empresa activa.");
    }

    const requestedEmpresaId = String(req.headers["x-setii-empresa-id"] || "").trim();
    const currentEmpresaId = current?.empresa_id ? String(current.empresa_id) : null;

    if (!requestedEmpresaId || requestedEmpresaId === currentEmpresaId) {
      return currentEmpresaId;
    }

    if (!isUuid(requestedEmpresaId)) {
      throw new Error("La empresa activa solicitada no es valida.");
    }

    const globalRole = await getGlobalRole(current.id);

    if (!globalRole) {
      throw new Error("No autorizado para cambiar la empresa activa.");
    }

    const empresa = firstOf(await db.execute(sql`
      SELECT id
      FROM public.empresas
      WHERE id = ${requestedEmpresaId}::uuid
      LIMIT 1
    `));

    if (!empresa) {
      throw new Error("La empresa activa solicitada no existe.");
    }

    return String(empresa.id);
  };

  // Perfil valido + empresa activa autorizada. Responde con el error y devuelve null si falla.
  const requireEmpresaContext = async (req: AuthRequest, res: express.Response) => {
    const current = await getCurrentUser(req);
    if (!current) {
      res.status(403).json({ error: "No existe un perfil valido para el usuario autenticado." });
      return null;
    }

    let empresaActivaId: string | null;
    try {
      empresaActivaId = await getActiveEmpresaId(req, current);
    } catch (accessError: any) {
      res.status(403).json({
        error: accessError.message || "No autorizado para operar en esta empresa.",
      });
      return null;
    }

    if (!empresaActivaId) {
      res.status(403).json({ error: "Empresa activa requerida." });
      return null;
    }

    return { current, empresaActivaId };
  };

  // Solo personal administrativo (o usuario global SETII). Bloquea a los Conductores.
  const requireStaffAccess = async (req: AuthRequest, res: express.Response) => {
    const current = await getCurrentUser(req);
    if (!current) {
      res.status(403).json({ error: "No existe un perfil valido para el usuario autenticado." });
      return null;
    }

    const role = mapRoleForUi(current.rol_nombre);
    if (!STAFF_ROLES.includes(role)) {
      const globalRole = await getGlobalRole(current.id);
      if (!globalRole) {
        res.status(403).json({ error: "No tienes permisos para realizar esta accion." });
        return null;
      }
    }

    return current;
  };

  const requireGlobalSetii = async (req: AuthRequest, res: express.Response) => {
    const current = await getCurrentUser(req);
    if (!current) {
      res.status(403).json({ error: "Access denied" });
      return null;
    }

    const globalRole = await getGlobalRole(current.id);

    if (!globalRole) {
      res.status(403).json({
        error: "Solo un usuario global SETII puede administrar aplicaciones.",
      });
      return null;
    }

    return { current, globalRole };
  };

  const logAudit = async (
    usuario: string,
    accion: string,
    modulo: string,
    req: express.Request,
    extra: {
      usuarioId?: string | null;
      empresaId?: string | null;
      authUserId?: string | null;
      detalles?: any;
      actorUsuarioId?: string | null;
      usuarioIdAuditoria?: string | null;
      rol?: string | null;
      tipoConductor?: string | null;
      motivoRetiro?: string | null;
    } = {}
  ) => {
    try {
      const { dateStr, timeStr } = getLocalTimeParts();
      const ip = getClientIp(req);

      await db.execute(sql`
        INSERT INTO public.auditoria
          (modulo, accion, descripcion, usuario_id, empresa_id, auth_user_id,
           detalles, usuario, fecha, hora, ip)
        VALUES
          (
            ${modulo},
            ${accion},
            ${accion},
            ${nullable(extra.usuarioId ?? extra.usuarioIdAuditoria)}::uuid,
            ${nullable(extra.empresaId)}::uuid,
            ${nullable(extra.authUserId)}::uuid,
            ${extra.detalles ? JSON.stringify(extra.detalles) : null}::jsonb,
            ${usuario},
            ${dateStr},
            ${timeStr},
            ${ip}
          )
      `);
    } catch (err) {
      console.error("Failed to write audit log:", err);
    }
  };

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.post("/api/auditoria/log", requireAuth, async (req: AuthRequest, res) => {
    try {
      // El usuario, la empresa y la IP salen del token y del servidor, nunca del cuerpo de la peticion.
      const accion = typeof req.body?.accion === "string" ? req.body.accion.trim() : "";
      const modulo = typeof req.body?.modulo === "string" ? req.body.modulo.trim() : "";

      if (!accion || !modulo) {
        return res.status(400).json({ error: "Missing required fields" });
      }

      if (accion.length > 200 || modulo.length > 100) {
        return res.status(400).json({ error: "Texto de auditoria demasiado largo." });
      }

      const current = await getCurrentUser(req);
      if (!current) {
        return res.status(403).json({ error: "No existe un perfil valido para el usuario autenticado." });
      }

      await logAudit(
        current.correo || req.user?.email || "System",
        accion,
        modulo,
        req,
        {
          usuarioId: current.id,
          empresaId: current.empresa_id ?? null,
          authUserId: req.user?.uid ?? null,
        }
      );

      res.json({ success: true });
    } catch (error: any) {
      console.error("ERROR POST /api/auditoria/log:", error);
      res.status(500).json({ error: error.message || "Error al registrar auditoria." });
    }
  });
  app.use("/api/*", requireAuth as express.RequestHandler);

  app.get("/api/me", async (req: AuthRequest, res) => {
    try {
      const authUser = req.user;
      if (!authUser) return res.status(401).json({ error: "Unauthorized" });

      const record = await getCurrentUser(req);
      if (!record) {
        return res.status(404).json({
          error:
            "El usuario autenticado no tiene un perfil SETII activo asociado en public.usuarios.",
        });
      }

      const globalRole = await getGlobalRole(record.id);

      const user = {
        ...mapUsuario(record),
        esGlobal: Boolean(globalRole),
        rolGlobal: globalRole?.nombre ?? null,
        rolGlobalId: globalRole?.id ?? null,
      };
      const company = record.empresa_id
        ? mapEmpresa(
            firstOf(
              await db.execute(sql`
                SELECT * FROM public.empresas
                WHERE id = ${record.empresa_id}::uuid
                LIMIT 1
              `)
            )
          )
        : null;

      res.json({ user, company });
    } catch (error: any) {
      console.error("Error in /api/me:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/empresas", async (req: AuthRequest, res) => {
    try {
      const current = await getCurrentUser(req);
      if (!current) return res.status(403).json({ error: "Access denied" });

      const globalRole = await getGlobalRole(current.id);

      const result = globalRole
        ? await db.execute(sql`
            SELECT * FROM public.empresas
            ORDER BY created_at DESC
          `)
        : current.empresa_id
          ? await db.execute(sql`
              SELECT * FROM public.empresas
              WHERE id = ${current.empresa_id}::uuid
            `)
          : [];

      res.json(rowsOf(result).map(mapEmpresa));
    } catch (error: any) {
      console.error("ERROR GET /api/empresas:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/empresas", async (req: AuthRequest, res) => {
    try {
      const access = await requireGlobalSetii(req, res);
      if (!access) return;
      const {
        nombre,
        nit,
        ciudad,
        direccion,
        telefono,
        correo,
        nombreComercial,
        pais,
        zonaHoraria,
      } = req.body;

      if (!nombre || !nit || !ciudad || !direccion) {
        return res.status(400).json({ error: "Faltan campos obligatorios" });
      }

      const paisEmpresa = String(pais || "Bolivia").trim();
      const zonaHorariaEmpresa = String(zonaHoraria || (paisEmpresa.toLowerCase() === "bolivia" ? "America/La_Paz" : "")).trim();
      if (!zonaHorariaEmpresa || !isValidTimeZone(zonaHorariaEmpresa)) {
        return res.status(400).json({ error: "Selecciona una zona horaria IANA válida para la empresa." });
      }

      const row = firstOf(
        await db.execute(sql`
          INSERT INTO public.empresas
            (nombre, nombre_comercial, nit, telefono, correo, direccion, ciudad, pais, zona_horaria, estado)
          VALUES
            (${nombre}, ${nullable(nombreComercial)}, ${nit}, ${nullable(telefono)},
             ${nullable(correo)}, ${direccion}, ${ciudad}, ${paisEmpresa}, ${zonaHorariaEmpresa}, true)
          RETURNING *
        `)
      );

      const current = access.current;
      await logAudit(
        req.user?.email || "System",
        `Creacion de empresa: ${nombre}`,
        "Empresas",
        req,
        {
          usuarioId: current?.id,
          empresaId: row?.id,
          authUserId: req.user?.uid,
        }
      );

      res.status(201).json(mapEmpresa(row));
    } catch (error: any) {
      console.error("ERROR POST /api/empresas:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.put("/api/empresas/:id", async (req: AuthRequest, res) => {
    try {
      const access = await requireGlobalSetii(req, res);
      if (!access) return;
      const { id } = req.params;
      if (!isUuid(id)) {
        return res.status(400).json({ error: "Identificador de empresa no valido." });
      }
      const {
        nombre,
        nit,
        ciudad,
        direccion,
        estado,
        telefono,
        correo,
        nombreComercial,
        pais,
        zonaHoraria,
      } = req.body;

      if (zonaHoraria !== undefined && (typeof zonaHoraria !== "string" || !isValidTimeZone(zonaHoraria.trim()))) {
        return res.status(400).json({ error: "La zona horaria IANA indicada no es válida." });
      }

      const row = firstOf(
        await db.execute(sql`
          UPDATE public.empresas
          SET
            nombre = COALESCE(${nullable(nombre)}, nombre),
            nombre_comercial = COALESCE(${nullable(nombreComercial)}, nombre_comercial),
            nit = COALESCE(${nullable(nit)}, nit),
            telefono = COALESCE(${nullable(telefono)}, telefono),
            correo = COALESCE(${nullable(correo)}, correo),
            direccion = COALESCE(${nullable(direccion)}, direccion),
            ciudad = COALESCE(${nullable(ciudad)}, ciudad),
            pais = COALESCE(${nullable(pais)}, pais),
            zona_horaria = COALESCE(${nullable(zonaHoraria)}, zona_horaria),
            estado = COALESCE(${estado === undefined ? null : asBool(estado)}, estado),
            updated_at = now()
          WHERE id = ${id}::uuid
          RETURNING *
        `)
      );

      if (!row) return res.status(404).json({ error: "Empresa no encontrada" });

      await logAudit(
        req.user?.email || "System",
        `Edicion de empresa ID ${id}: ${nombre || ""}`,
        "Empresas",
        req,
        { empresaId: id, authUserId: req.user?.uid }
      );

      res.json(mapEmpresa(row));
    } catch (error: any) {
      console.error("ERROR PUT /api/empresas/:id:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // --- SETII SUSCRIPCIONES / APLICACIONES ---

  app.get("/api/setii-aplicaciones", async (req: AuthRequest, res) => {
    try {
      const access = await requireGlobalSetii(req, res);
      if (!access) return;

      const result = await db.execute(sql`
        SELECT
          id,
          codigo,
          nombre,
          descripcion,
          icono,
          color,
          estado,
          orden,
          ruta,
          created_at,
          updated_at
        FROM public.setii_aplicaciones
        ORDER BY orden ASC, id ASC
      `);

      res.json(rowsOf(result));
    } catch (error: any) {
      console.error("ERROR GET /api/setii-aplicaciones:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/setii-empresa-aplicaciones/:empresaId", async (req: AuthRequest, res) => {
    try {
      const access = await requireGlobalSetii(req, res);
      if (!access) return;

      const { empresaId } = req.params;
      if (!isUuid(empresaId)) {
        return res.status(400).json({ error: "Identificador de empresa no valido." });
      }

      const result = await db.execute(sql`
        SELECT
          sea.id,
          sea.empresa_id,
          sea.aplicacion_id,
          sea.estado,
          sea.fecha_inicio,
          sea.fecha_vencimiento,
          sea.created_at,
          sea.updated_at,
          a.codigo AS aplicacion_codigo,
          a.nombre AS aplicacion_nombre,
          a.descripcion AS aplicacion_descripcion,
          a.icono AS aplicacion_icono,
          a.color AS aplicacion_color,
          a.estado AS aplicacion_estado,
          a.orden AS aplicacion_orden,
          a.ruta AS aplicacion_ruta
        FROM public.setii_empresa_aplicaciones sea
        JOIN public.setii_aplicaciones a
          ON a.id = sea.aplicacion_id
        WHERE sea.empresa_id = ${empresaId}::uuid
        ORDER BY a.orden ASC, a.id ASC
      `);

      res.json(rowsOf(result));
    } catch (error: any) {
      console.error("ERROR GET /api/setii-empresa-aplicaciones/:empresaId:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/setii-empresa-aplicaciones", async (req: AuthRequest, res) => {
    try {
      const access = await requireGlobalSetii(req, res);
      if (!access) return;

      const {
        empresaId,
        aplicacionId,
        estado = "ACTIVA",
        fechaInicio = null,
        fechaVencimiento = null,
      } = req.body;

      if (!empresaId || !aplicacionId) {
        return res.status(400).json({
          error: "empresaId y aplicacionId son obligatorios.",
        });
      }

      if (!isUuid(String(empresaId))) {
        return res.status(400).json({ error: "Identificador de empresa no valido." });
      }

      const validStates = [
        "PENDIENTE",
        "ACTIVA",
        "SUSPENDIDA",
        "VENCIDA",
        "CANCELADA",
      ];

      if (!validStates.includes(String(estado).toUpperCase())) {
        return res.status(400).json({
          error: "Estado de suscripcion no valido.",
        });
      }

      const empresa = firstOf(
        await db.execute(sql`
          SELECT id, nombre
          FROM public.empresas
          WHERE id = ${empresaId}::uuid
          LIMIT 1
        `)
      );

      if (!empresa) {
        return res.status(404).json({ error: "Empresa no encontrada." });
      }

      const aplicacion = firstOf(
        await db.execute(sql`
          SELECT id, codigo, nombre
          FROM public.setii_aplicaciones
          WHERE id = ${aplicacionId}::bigint
          LIMIT 1
        `)
      );

      if (!aplicacion) {
        return res.status(404).json({ error: "Aplicacion SETII no encontrada." });
      }

      const row = firstOf(
        await db.execute(sql`
          INSERT INTO public.setii_empresa_aplicaciones
            (empresa_id, aplicacion_id, estado, fecha_inicio, fecha_vencimiento)
          VALUES
            (
              ${empresaId}::uuid,
              ${aplicacionId}::bigint,
              ${String(estado).toUpperCase()},
              ${fechaInicio || null}::date,
              ${fechaVencimiento || null}::date
            )
          RETURNING *
        `)
      );

      await logAudit(
        req.user?.email || "System",
        `Suscripcion SETII: ${aplicacion.codigo} → ${empresa.nombre}`,
        "Suscripciones SETII",
        req,
        {
          usuarioId: access.current.id,
          empresaId: empresaId,
          authUserId: req.user?.uid,
          detalles: {
            aplicacionId: aplicacion.id,
            aplicacionCodigo: aplicacion.codigo,
            estado: String(estado).toUpperCase(),
          },
        }
      );

      res.status(201).json(row);
    } catch (error: any) {
      console.error("ERROR POST /api/setii-empresa-aplicaciones:", error);

      if (error?.code === "23505") {
        return res.status(409).json({
          error: "La empresa ya tiene registrada esta aplicacion SETII.",
        });
      }

      res.status(500).json({ error: error.message });
    }
  });
  // --- SETII ONBOARDING EMPRESA / ACCESO INICIAL ---
  app.post("/api/setii/onboarding-empresa", async (req: AuthRequest, res) => {
    let createdAuthUserId: string | null = null;
    let createdDbUserId: string | null = null;

    try {
      const access = await requireGlobalSetii(req, res);
      if (!access) return;

      const {
        empresaId,
        nombre,
        apellido,
        correo,
        telefono = "",
      } = req.body;

      const email = String(correo || "").trim().toLowerCase();
      const nombreValue = String(nombre || "").trim();
      const apellidoValue = String(apellido || "").trim();
      const telefonoValue = String(telefono || "").trim();

      if (!empresaId || !nombreValue || !apellidoValue || !email) {
        return res.status(400).json({
          error: "empresaId, nombre, apellido y correo son obligatorios.",
        });
      }

      if (!isUuid(String(empresaId))) {
        return res.status(400).json({ error: "Identificador de empresa no valido." });
      }

      const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

      if (!emailValido) {
        return res.status(400).json({
          error: "El correo electronico no es valido.",
        });
      }

      const empresa = firstOf(
        await db.execute(sql`
          SELECT id, nombre
          FROM public.empresas
          WHERE id = ${empresaId}::uuid
          LIMIT 1
        `)
      );

      if (!empresa) {
        return res.status(404).json({
          error: "Empresa no encontrada.",
        });
      }

      const aplicacion = firstOf(
        await db.execute(sql`
          SELECT id, codigo, nombre
          FROM public.setii_aplicaciones
          WHERE upper(codigo) = 'FLOTAIA'
             OR upper(nombre) = 'FLOTAIA'
          ORDER BY
            CASE WHEN upper(codigo) = 'FLOTAIA' THEN 0 ELSE 1 END,
            id
          LIMIT 1
        `)
      );

      if (!aplicacion) {
        return res.status(500).json({
          error: "La aplicacion FLOTAIA no existe en el catalogo SETII.",
        });
      }

      const suscripcion = firstOf(
        await db.execute(sql`
          SELECT
            id,
            estado,
            fecha_inicio,
            fecha_vencimiento
          FROM public.setii_empresa_aplicaciones
          WHERE empresa_id = ${empresaId}::uuid
            AND aplicacion_id = ${aplicacion.id}::bigint
          LIMIT 1
        `)
      );

      if (!suscripcion) {
        return res.status(409).json({
          error:
            "La empresa no tiene FLOTAIA registrada como aplicacion SETII.",
        });
      }

      if (String(suscripcion.estado).toUpperCase() !== "ACTIVA") {
        return res.status(409).json({
          error:
            `FLOTAIA no está activa para esta empresa. Estado actual: ${suscripcion.estado}.`,
        });
      }

      const usuarioExistente = firstOf(
        await db.execute(sql`
          SELECT
            id,
            auth_user_id,
            nombre,
            apellido,
            correo,
            estado
          FROM public.usuarios
          WHERE lower(correo) = lower(${email})
          LIMIT 1
        `)
      );

      if (usuarioExistente) {
        return res.status(409).json({
          error:
            "Ya existe un usuario SETII con ese correo. No se crea un acceso duplicado.",
          usuarioId: usuarioExistente.id,
          authUserId: usuarioExistente.auth_user_id ?? null,
        });
      }

      const propietarioRole = firstOf(
        await db.execute(sql`
          SELECT
            id,
            nombre,
            ambito
          FROM public.roles
          WHERE lower(nombre) = 'propietario'
            AND upper(ambito) = 'EMPRESA'
          ORDER BY nivel DESC NULLS LAST, id
          LIMIT 1
        `)
      );

      if (!propietarioRole) {
        return res.status(500).json({
          error:
            "No existe el rol empresarial Propietario en public.roles.",
        });
      }

      const propietarioExistente = firstOf(
        await db.execute(sql`
          SELECT
            u.id,
            u.auth_user_id,
            u.correo,
            u.nombre,
            u.apellido
          FROM public.usuarios u
          JOIN public.usuario_empresa ue
            ON ue.usuario_id = u.id
           AND ue.estado = true
          WHERE ue.empresa_id = ${empresaId}::uuid
            AND ue.rol_id = ${propietarioRole.id}::bigint
          LIMIT 1
        `)
      );

      if (propietarioExistente) {
        return res.status(409).json({
          error:
            "La empresa ya tiene un Propietario activo. No se crea otro acceso inicial.",
          usuarioId: propietarioExistente.id,
          authUserId: propietarioExistente.auth_user_id ?? null,
          correo: propietarioExistente.correo,
        });
      }


      const authResult =
        await supabaseAdmin.auth.admin.createUser({
          email,
          email_confirm: true,
          user_metadata: {
            nombre: nombreValue,
            apellido: apellidoValue,
            telefono: telefonoValue,
            empresa_id: String(empresaId),
            rol: "Propietario",
            origen: "SETII_ONBOARDING",
          },
        });

      if (authResult.error || !authResult.data.user) {
        return res.status(409).json({
          error:
            authResult.error?.message ||
            "No se pudo crear la identidad de acceso en Supabase Auth.",
        });
      }

      createdAuthUserId = authResult.data.user.id;

      const linkResult =
        await supabaseAdmin.auth.admin.generateLink({
          type: "recovery",
          email,
          options: {
            redirectTo: process.env.APP_BASE_URL || "http://localhost:3000",
          },
        });

      if (
        linkResult.error ||
        !linkResult.data.properties?.action_link
      ) {
        throw new Error(
          linkResult.error?.message ||
          "No se pudo generar el enlace seguro de acceso."
        );
      }

      const accessLink =
        linkResult.data.properties.action_link;


      const row = firstOf(
        await db.execute(sql`
          INSERT INTO public.usuarios
            (
              auth_user_id,
              setii_id,
              nombre,
              apellido,
              correo,
              telefono,
              estado
            )
          VALUES
            (
              ${createdAuthUserId}::uuid,
              ${`SETII-${Date.now()}`},
              ${nombreValue},
              ${apellidoValue},
              ${email},
              ${telefonoValue},
              true
            )
          RETURNING *
        `)
      );

      if (!row) {
        throw new Error(
          "No se pudo crear el perfil empresarial en public.usuarios."
        );
      }

      createdDbUserId = row.id;

      await db.execute(sql`
        INSERT INTO public.usuario_empresa
          (
            usuario_id,
            empresa_id,
            rol_id,
            estado
          )
        VALUES
          (
            ${row.id}::uuid,
            ${empresaId}::uuid,
            ${propietarioRole.id}::bigint,
            true
          )
      `);

      await logAudit(
        req.user?.email || "System",
        `Onboarding SETII: acceso FLOTAIA creado → ${empresa.nombre}`,
        "Onboarding SETII",
        req,
        {
          usuarioId: row.id,
          empresaId: empresaId,
          authUserId: createdAuthUserId,
          detalles: {
            aplicacionId: aplicacion.id,
            aplicacionCodigo: aplicacion.codigo,
            rol: "Propietario",
            correo: email,
          },
        }
      );

      return res.status(201).json({
        success: true,
        empresa: {
          id: empresa.id,
          nombre: empresa.nombre,
        },
        aplicacion: {
          id: aplicacion.id,
          codigo: aplicacion.codigo,
          nombre: aplicacion.nombre,
          estado: suscripcion.estado,
        },
        usuario: {
          id: row.id,
          authUserId: createdAuthUserId,
          nombre: nombreValue,
          apellido: apellidoValue,
          correo: email,
          rol: "Propietario",
        },

        acceso: {
          email,
          accessLink,
          tipo: "invite",
        },
      });
    } catch (error: any) {
      if (createdDbUserId) {
        try {
          await db.execute(sql`
            DELETE FROM public.usuario_empresa
            WHERE usuario_id = ${createdDbUserId}::uuid
          `);

          await db.execute(sql`
            DELETE FROM public.usuarios
            WHERE id = ${createdDbUserId}::uuid
          `);
        } catch (rollbackDbError: any) {
          console.error(
            "ERROR ROLLBACK DB /api/setii/onboarding-empresa:",
            rollbackDbError?.message || rollbackDbError
          );
        }
      }

      if (createdAuthUserId) {
        try {
          await supabaseAdmin.auth.admin.deleteUser(
            createdAuthUserId
          );
        } catch (rollbackAuthError: any) {
          console.error(
            "ERROR ROLLBACK SUPABASE AUTH /api/setii/onboarding-empresa:",
            rollbackAuthError?.message || rollbackAuthError
          );
        }
      }

      console.error(
        "ERROR POST /api/setii/onboarding-empresa:",
        error
      );

      if (error?.code === "23505") {
        return res.status(409).json({
          error:
            "Ya existe un registro que impide crear el acceso inicial.",
        });
      }

      return res.status(500).json({
        error:
          error?.message ||
          "No se pudo completar el onboarding de la empresa.",
      });
    }
  });
  // --- SETII: ENLACE MANUAL DE ACTIVACION PARA PROPIETARIO EXISTENTE ---
  app.post("/api/setii/propietario/enlace-whatsapp", async (req: AuthRequest, res) => {
    try {
      const access = await requireGlobalSetii(req, res);
      if (!access) return;

      const empresaId = String(req.body?.empresaId || "").trim();
      if (!empresaId) {
        return res.status(400).json({ error: "empresaId es obligatorio." });
      }
      if (!isUuid(empresaId)) {
        return res.status(400).json({ error: "Identificador de empresa no valido." });
      }

      const owner = firstOf(await db.execute(sql`
        SELECT
          u.id AS usuario_id,
          u.auth_user_id,
          u.nombre,
          u.apellido,
          u.correo,
          u.telefono,
          e.id AS empresa_id,
          e.nombre AS empresa_nombre
        FROM public.usuarios u
        JOIN public.usuario_empresa ue
          ON ue.usuario_id = u.id
         AND ue.estado = true
        JOIN public.roles r
          ON r.id = ue.rol_id
         AND lower(r.nombre) = 'propietario'
         AND upper(r.ambito) = 'EMPRESA'
        JOIN public.empresas e
          ON e.id = ue.empresa_id
        JOIN public.setii_empresa_aplicaciones sea
          ON sea.empresa_id = e.id
         AND upper(sea.estado) = 'ACTIVA'
        JOIN public.setii_aplicaciones sa
          ON sa.id = sea.aplicacion_id
         AND (upper(sa.codigo) = 'FLOTAIA' OR upper(sa.nombre) = 'FLOTAIA')
        WHERE ue.empresa_id = ${empresaId}::uuid
          AND u.estado = true
        ORDER BY u.id
        LIMIT 1
      `));

      if (!owner) {
        return res.status(404).json({
          error: "No se encontró un Propietario activo para esta empresa con FLOTAIA activa."
        });
      }
      if (!owner.auth_user_id) {
        return res.status(409).json({
          error: "El propietario no tiene una identidad de acceso vinculada en Supabase Auth."
        });
      }
      if (!owner.correo) {
        return res.status(409).json({
          error: "El propietario no tiene correo registrado; no se puede generar el enlace."
        });
      }

      console.log("[DIAGNOSTICO LLAVE] redirectTo =", process.env.APP_BASE_URL || "http://localhost:3000");
      const linkResult = await supabaseAdmin.auth.admin.generateLink({
        type: "recovery",
        email: String(owner.correo).trim().toLowerCase(),
        options: {
          redirectTo: process.env.APP_BASE_URL || "http://localhost:3000"
        }
      });

      const accessLink = linkResult.data?.properties?.action_link;
      if (accessLink) console.log("[DIAGNOSTICO LLAVE] destino devuelto =", new URL(accessLink).searchParams.get("redirect_to") || "(sin redirect_to)");
      if (linkResult.error || !accessLink) {
        console.error(
          "ERROR GENERANDO ENLACE MANUAL DE PROPIETARIO:",
          linkResult.error?.message || "No se recibia action_link"
        );
        return res.status(500).json({
          error: "No se pudo generar el enlace. Verifica la configuracion de Supabase Auth."
        });
      }

      await logAudit(
        req.user?.email || "System",
        `Generacion de enlace de activacion para el Propietario de ${owner.empresa_nombre}`,
        "Onboarding SETII",
        req,
        {
          usuarioId: owner.usuario_id,
          empresaId: owner.empresa_id,
          authUserId: req.user?.uid,
          detalles: { actorUsuarioId: access.current.id, tipo: "recovery-whatsapp-manual" },
        }
      );

      return res.status(200).json({
        success: true,
        empresa: { id: owner.empresa_id, nombre: owner.empresa_nombre },
        usuario: {
          id: owner.usuario_id,
          nombre: owner.nombre,
          apellido: owner.apellido,
          correo: owner.correo,
          telefono: owner.telefono,
          rol: "Propietario"
        },
        acceso: { accessLink, tipo: "recovery-whatsapp-manual" }
      });
    } catch (error: any) {
      console.error(
        "ERROR POST /api/setii/propietario/enlace-whatsapp:",
        error?.message || error
      );
      return res.status(500).json({
        error: error?.message || "No se pudo generar el enlace de activacion."
      });
    }
  });
  // Enlace de acceso para un usuario empresarial existente.
  app.post("/api/usuarios/:id/enlace-acceso", async (req: AuthRequest, res) => {
    try {
      const current = await getCurrentUser(req);
      if (!current) {
        return res.status(403).json({ error: "Acceso denegado." });
      }

      const role = mapRoleForUi(current.rol_nombre);
      if (!["Propietario", "Gerente"].includes(role)) {
        return res.status(403).json({
          error: "No tienes permisos para generar enlaces de acceso."
        });
      }

      const globalRole = await getGlobalRole(current.id);
      const esPropietarioGlobal = role === "Propietario" && Boolean(globalRole);

      const id = String(req.params.id || "").trim();
      if (!isUuid(id)) {
        return res.status(400).json({ error: "Identificador de usuario no valido." });
      }

      const target = firstOf(await db.execute(sql`
        SELECT
          u.id, u.auth_user_id, u.correo, u.estado,
          ue.empresa_id, r.nombre AS rol_nombre
        FROM public.usuarios u
        LEFT JOIN public.usuario_empresa ue
          ON ue.usuario_id = u.id AND ue.estado = true
        LEFT JOIN public.roles r ON r.id = ue.rol_id
        WHERE u.id = ${id}::uuid
        LIMIT 1
      `));

      if (!target?.id) {
        return res.status(404).json({ error: "Usuario no encontrado." });
      }

      // Solo SETII global puede generar enlaces fuera de su empresa o para roles superiores.
      // Un enlace de recuperacion permite entrar como ese usuario, por eso se restringe.
      if (!esPropietarioGlobal) {
        if (
          !current.empresa_id ||
          !target.empresa_id ||
          String(target.empresa_id) !== String(current.empresa_id)
        ) {
          return res.status(403).json({
            error: "Solo puedes generar enlaces para usuarios de tu empresa."
          });
        }

        const targetRole = mapRoleForUi(target.rol_nombre);
        const rolesPermitidos =
          role === "Propietario"
            ? ["Gerente", "Supervisor", "Asistente", "Conductor"]
            : ["Supervisor", "Asistente", "Conductor"];

        if (!rolesPermitidos.includes(targetRole)) {
          return res.status(403).json({
            error: "No tienes permisos para generar el enlace de acceso de este usuario."
          });
        }

        const targetGlobal = await getGlobalRole(id);
        if (targetGlobal) {
          return res.status(403).json({
            error: "No puedes generar el enlace de un usuario global SETII."
          });
        }
      }

      if (target.estado === false || target.estado === "Inactivo") {
        return res.status(409).json({
          error: "El usuario esta inactivo. Activalo antes de generar su enlace."
        });
      }

      if (!target.auth_user_id) {
        return res.status(409).json({
          error: "El usuario no tiene una identidad vinculada en Supabase Auth."
        });
      }

      const email = String(target.correo || "").trim().toLowerCase();
      if (!email) {
        return res.status(409).json({ error: "El usuario no tiene correo registrado." });
      }

      const baseUrl = String(
        process.env.APP_BASE_URL || process.env.APP_URL || ""
      ).trim().replace(/\/+$/, "");

      if (process.env.NODE_ENV === "production" && !baseUrl) {
        return res.status(500).json({
          error: "Falta configurar APP_BASE_URL en el servidor."
        });
      }

      console.log("[DIAGNOSTICO LLAVE] redirectTo =", process.env.APP_BASE_URL || "http://localhost:3000");
      const linkResult = await supabaseAdmin.auth.admin.generateLink({
        type: "recovery",
        email,
        options: { redirectTo: baseUrl || "http://localhost:3000" }
      });

      const hashedToken = linkResult.data?.properties?.hashed_token;

      if (linkResult.error || !hashedToken) {
        console.error(
          "Error generando enlace de acceso:",
          linkResult.error?.message || "No se recibió hashed_token"
        );

        return res.status(500).json({
          error: "No se pudo generar el enlace. Verifica Supabase Auth."
        });
      }

      const recoveryUrl = new URL(baseUrl || "http://localhost:3000");

      recoveryUrl.hash = new URLSearchParams({
        recovery_token_hash: hashedToken,
        recovery_type: "recovery"
      }).toString();

      const accessLink = recoveryUrl.toString();

      await logAudit(
        req.user?.email || "System",
        `Generacion de enlace de acceso para usuario ID ${id}`,
        "Usuarios",
        req,
        {
          usuarioId: id,
          empresaId: target.empresa_id ?? null,
          authUserId: req.user?.uid,
          detalles: { actorUsuarioId: current.id, tipo: "recovery" },
        }
      );

      return res.status(200).json({
        success: true,
        acceso: { email, accessLink, tipo: "recovery" }
      });

    } catch (error: any) {
      console.error(
        "Error POST /api/usuarios/:id/enlace-acceso:",
        error?.message || error
      );
      return res.status(500).json({
        error: error?.message || "No se pudo generar el enlace de acceso."
      });
    }
  });
  app.get("/api/usuarios", async (req: AuthRequest, res) => {
    try {
      const current = await getCurrentUser(req);
      if (!current) return res.status(403).json({ error: "Access denied" });

      const role = mapRoleForUi(current.rol_nombre);
      const globalRole = await getGlobalRole(current.id);
      const esPropietarioGlobal = role === "Propietario" && Boolean(globalRole);

      let result: any;

      if (esPropietarioGlobal) {
        // Solo el Propietario global SETII ve los usuarios de todas las empresas.
        result = await db.execute(sql`
          SELECT
            u.*,
            ue.empresa_id,
            ue.rol_id,
            r.nombre AS rol_nombre,
            e.nombre AS empresa_nombre
          FROM public.usuarios u
          LEFT JOIN public.usuario_empresa ue
            ON ue.usuario_id = u.id AND ue.estado = true
          LEFT JOIN public.roles r ON r.id = ue.rol_id
          LEFT JOIN public.empresas e ON e.id = ue.empresa_id
          ORDER BY u.created_at DESC
        `);
      } else if (role === "Conductor") {
        // Un conductor solo puede consultar su propio usuario.
        result = await db.execute(sql`
          SELECT
            u.*,
            ue.empresa_id,
            ue.rol_id,
            r.nombre AS rol_nombre,
            e.nombre AS empresa_nombre
          FROM public.usuarios u
          LEFT JOIN public.usuario_empresa ue
            ON ue.usuario_id = u.id AND ue.estado = true
          LEFT JOIN public.roles r ON r.id = ue.rol_id
          LEFT JOIN public.empresas e ON e.id = ue.empresa_id
          WHERE u.id = ${current.id}::uuid
          LIMIT 1
        `);
      } else if (current.empresa_id) {
        result = await db.execute(sql`
          SELECT
            u.*,
            ue.empresa_id,
            ue.rol_id,
            r.nombre AS rol_nombre,
            e.nombre AS empresa_nombre
          FROM public.usuarios u
          INNER JOIN public.usuario_empresa ue
            ON ue.usuario_id = u.id
           AND ue.estado = true
          LEFT JOIN public.roles r ON r.id = ue.rol_id
          LEFT JOIN public.empresas e ON e.id = ue.empresa_id
          WHERE ue.empresa_id = ${current.empresa_id}::uuid
          ORDER BY u.created_at DESC
        `);
      } else {
        result = [];
      }

      res.json(rowsOf(result).map(mapUsuario));
    } catch (error: any) {
      console.error("ERROR GET /api/usuarios:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/usuarios", async (req: AuthRequest, res) => {
    let createdAuthUserId: string | null = null;
    let createdDbUserId: string | null = null;
    try {
      const current = await getCurrentUser(req);

      if (!current) {
        return res.status(403).json({ error: "Access denied" });
      }

      const {
        id,
        authUserId,
        setiiId,
        nombre,
        apellido,
        correo,
        telefono,
        rol,
        empresaId,
        estado,
      } = req.body;

      if (!nombre || !apellido || !correo || !rol) {
        return res.status(400).json({ error: "Faltan campos obligatorios" });
      }

      const role = mapRoleForUi(current.rol_nombre);

      const globalRole = await getGlobalRole(current.id);
      const esPropietarioGlobal = role === "Propietario" && Boolean(globalRole);

      const rolesPermitidosGerente = [
        "Gerente",
        "Supervisor",
        "Asistente",
        "Conductor",
      ];

      const rolesPermitidosPropietario = [
        "Propietario",
        "Gerente",
        "Supervisor",
        "Asistente",
        "Conductor",
      ];

      if (role === "Gerente") {
        if (!rolesPermitidosGerente.includes(rol)) {
          return res.status(403).json({
            error: `El rol "${rol}" no puede ser habilitado por un Gerente.`,
          });
        }
      } else if (role === "Propietario") {
        if (!rolesPermitidosPropietario.includes(rol)) {
          return res.status(403).json({
            error: `El rol "${rol}" no puede ser creado desde este panel.`,
          });
        }
      } else {
        return res.status(403).json({
          error: "No tienes permisos para crear usuarios.",
        });
      }

      // Solo el Propietario global SETII puede crear usuarios en otras empresas.
      const targetEmpresaId = esPropietarioGlobal
        ? empresaId || current.empresa_id
        : current.empresa_id;

      if (!targetEmpresaId) {
        return res.status(400).json({
          error: "La empresa es obligatoria para crear un usuario empresarial.",
        });
      }

      if (
        !esPropietarioGlobal &&
        empresaId &&
        String(empresaId) !== String(current.empresa_id)
      ) {
        return res.status(403).json({
          error: "Solo puedes crear usuarios dentro de tu propia empresa.",
        });
      }

      if (!isUuid(String(targetEmpresaId))) {
        return res.status(400).json({ error: "Identificador de empresa no valido." });
      }

      const empresaExiste = firstOf(
        await db.execute(sql`
          SELECT id
          FROM public.empresas
          WHERE id = ${targetEmpresaId}::uuid
          LIMIT 1
        `)
      );

      if (!empresaExiste?.id) {
        return res.status(404).json({
          error: "La empresa indicada no existe.",
        });
      }

      const roleIdRow = firstOf(
        await db.execute(sql`
          SELECT id
          FROM public.roles
          WHERE lower(nombre) = lower(${rol})
          LIMIT 1
        `)
      );

      if (!roleIdRow?.id) {
        return res.status(400).json({
          error: `No existe el rol "${rol}" en public.roles.`,
        });
      }


      const rolCupo = ["gerente", "supervisor", "asistente"].includes(
        String(rol || "").trim().toLowerCase()
      );

      if (rolCupo && !esPropietarioGlobal) {
        const cupo = firstOf(
          await db.execute(sql`
            SELECT
              ecr.cupos_incluidos,
              ecr.cupos_adicionales,
              (
                ecr.cupos_incluidos + ecr.cupos_adicionales
              )::int AS cupos_totales,
              COUNT(ue.id)::int AS usuarios_activos,
              (
                ecr.cupos_incluidos
                + ecr.cupos_adicionales
                - COUNT(ue.id)
              )::int AS cupos_disponibles
            FROM public.empresa_cupos_roles ecr
            LEFT JOIN public.usuario_empresa ue
              ON ue.empresa_id = ecr.empresa_id
             AND ue.rol_id = ecr.rol_id
             AND ue.estado = true
            WHERE ecr.empresa_id = ${targetEmpresaId}::uuid
              AND ecr.rol_id = ${roleIdRow.id}::bigint
              AND ecr.estado = true
            GROUP BY
              ecr.cupos_incluidos,
              ecr.cupos_adicionales
            LIMIT 1
          `)
        );

        if (!cupo) {
          return res.status(409).json({
            error: `No existe una configuracion de cupo activa para ${rol} en la empresa seleccionada.`,
          });
        }

        if (Number(cupo.cupos_disponibles || 0) <= 0) {
          return res.status(409).json({
            error: `No hay cupos disponibles para ${rol}. La empresa tiene ${Number(cupo.cupos_totales || 0)} puestos permitidos y ${Number(cupo.usuarios_activos || 0)} activos.`,
          });
        }
      }

      const email = String(correo || "").trim().toLowerCase();
      const nombreValue = String(nombre || "").trim();
      const apellidoValue = String(apellido || "").trim();
      const telefonoValue = String(telefono || "").trim();

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ error: "El correo electronico no es valido." });
      }

      if (String(rol).trim().toLowerCase() === "propietario") {
        return res.status(403).json({
          error: "El acceso inicial de Propietario debe crearse desde el onboarding de SETII.",
        });
      }

      const usuarioDuplicado = firstOf(await db.execute(sql`
        SELECT id FROM public.usuarios WHERE lower(correo) = ${email} LIMIT 1
      `));
      if (usuarioDuplicado) {
        return res.status(409).json({ error: "Ya existe un usuario con ese correo." });
      }

      const temporaryPassword = randomBytes(24).toString("base64url");

      const authResult = await supabaseAdmin.auth.admin.createUser({
        email,
        password: temporaryPassword,
        email_confirm: true,
        user_metadata: {
          nombre: nombreValue,
          apellido: apellidoValue,
          telefono: telefonoValue,
          empresa_id: String(targetEmpresaId),
          rol: String(rol),
          origen: "FLOTAIA_USUARIOS",
        },
      });

      if (authResult.error || !authResult.data.user) {
        throw new Error(authResult.error?.message || "No se pudo crear la identidad en Supabase Auth.");
      }
      createdAuthUserId = authResult.data.user.id;


      const row = firstOf(await db.execute(sql`
        INSERT INTO public.usuarios
          (auth_user_id, setii_id, nombre, apellido, correo, telefono, estado)
        VALUES
          (${createdAuthUserId}::uuid, ${`SETII-${Date.now()}`},
           ${nombreValue}, ${apellidoValue}, ${email}, ${telefonoValue}, true)
        RETURNING *
      `));

      if (!row) throw new Error("No se pudo crear el perfil en public.usuarios.");
      createdDbUserId = row.id;

      await db.execute(sql`
        INSERT INTO public.usuario_empresa
          (usuario_id, empresa_id, rol_id, estado)
        VALUES
          (
            ${row.id}::uuid,
            ${targetEmpresaId}::uuid,
            ${roleIdRow.id},
            true
          )
        ON CONFLICT DO NOTHING
      `);

      await logAudit(
        req.user?.email || "System",
        `Creacion de usuario: ${nombre} ${apellido} (${correo})`,
        "Usuarios",
        req,
        {
          usuarioId: row.id,
          actorUsuarioId: current.id,
          empresaId: targetEmpresaId,
          rol: rol,
          authUserId: req.user?.uid,
        }
      );
      const created = firstOf(
        await db.execute(sql`
          SELECT
            u.*,
            ue.empresa_id,
            ue.rol_id,
            r.nombre AS rol_nombre,
            e.nombre AS empresa_nombre
          FROM public.usuarios u
          LEFT JOIN public.usuario_empresa ue
            ON ue.usuario_id = u.id AND ue.estado = true
          LEFT JOIN public.roles r ON r.id = ue.rol_id
          LEFT JOIN public.empresas e ON e.id = ue.empresa_id
          WHERE u.id = ${row.id}::uuid
          LIMIT 1
        `)
      );

      res.status(201).json({
        usuario: mapUsuario(created || row),
        acceso: { email: String(correo).trim().toLowerCase(), password: temporaryPassword, tipo: "password" },
      });
    } catch (error: any) {
      if (createdDbUserId) {
        try {
          await db.execute(sql`DELETE FROM public.usuario_empresa WHERE usuario_id = ${createdDbUserId}::uuid`);
          await db.execute(sql`DELETE FROM public.usuarios WHERE id = ${createdDbUserId}::uuid`);
        } catch (rollbackDbError: any) {
          console.error("ERROR ROLLBACK DB /api/usuarios:", rollbackDbError?.message || rollbackDbError);
        }
      }
      if (createdAuthUserId) {
        try {
          await supabaseAdmin.auth.admin.deleteUser(createdAuthUserId);
        } catch (rollbackAuthError: any) {
          console.error("ERROR ROLLBACK AUTH /api/usuarios:", rollbackAuthError?.message || rollbackAuthError);
        }
      }
      console.error("ERROR POST /api/usuarios:", error);
      res.status(500).json({ error: error.message || "No se pudo crear el usuario y preparar sus credenciales." });
    }
  });

  app.put("/api/usuarios/:id", async (req: AuthRequest, res) => {
    try {
      const current = await getCurrentUser(req);

      if (!current) {
        return res.status(403).json({ error: "Access denied" });
      }

      const { id } = req.params;
      if (!isUuid(id)) {
        return res.status(400).json({ error: "Identificador de usuario no valido." });
      }

      const {
        nombre,
        apellido,
        correo,
        telefono,
        rol,
        empresaId,
        estado,
      } = req.body;

      const role = mapRoleForUi(current.rol_nombre);

      const globalRole = await getGlobalRole(current.id);
      const esPropietarioGlobal = role === "Propietario" && Boolean(globalRole);

      const rolesPermitidosGerente = [
        "Gerente",
        "Supervisor",
        "Asistente",
        "Conductor",
      ];

      const rolesPermitidosPropietario = [
        "Propietario",
        "Gerente",
        "Supervisor",
        "Asistente",
        "Conductor",
      ];

      const targetUser = firstOf(
        await db.execute(sql`
          SELECT
            u.id,
            ue.empresa_id,
            ue.rol_id,
            r.nombre AS rol_nombre
          FROM public.usuarios u
          LEFT JOIN public.usuario_empresa ue
            ON ue.usuario_id = u.id
           AND ue.estado = true
          LEFT JOIN public.roles r
            ON r.id = ue.rol_id
          WHERE u.id = ${id}::uuid
          LIMIT 1
        `)
      );

      if (!targetUser?.id) {
        return res.status(404).json({
          error: "Usuario no encontrado",
        });
      }

      if (role !== "Gerente" && role !== "Propietario") {
        return res.status(403).json({
          error: "No tienes permisos para modificar usuarios.",
        });
      }

      if (role === "Gerente" && rol && !rolesPermitidosGerente.includes(rol)) {
        return res.status(403).json({
          error: `El rol "${rol}" no puede ser asignado por un Gerente.`,
        });
      }

      if (role === "Propietario" && rol && !rolesPermitidosPropietario.includes(rol)) {
        return res.status(403).json({
          error: `El rol "${rol}" no puede ser asignado desde este panel.`,
        });
      }

      if (empresaId && !isUuid(String(empresaId))) {
        return res.status(400).json({ error: "Identificador de empresa no valido." });
      }

      const esMismoUsuario = String(id) === String(current.id);

      if (!esPropietarioGlobal) {
        // Gerente y Propietario de empresa: solo dentro de su propia empresa.
        if (!current.empresa_id) {
          return res.status(403).json({
            error: "No tienes una empresa activa.",
          });
        }

        if (
          !targetUser.empresa_id ||
          String(targetUser.empresa_id) !== String(current.empresa_id)
        ) {
          return res.status(403).json({
            error: "Solo puedes modificar usuarios de tu propia empresa.",
          });
        }

        if (empresaId && String(empresaId) !== String(current.empresa_id)) {
          return res.status(403).json({
            error: "No puedes mover usuarios a otra empresa.",
          });
        }

        if (rol && String(rol).trim().toLowerCase() === "propietario") {
          return res.status(403).json({
            error: "Solo SETII puede asignar el rol Propietario.",
          });
        }

        if (
          !esMismoUsuario &&
          mapRoleForUi(targetUser.rol_nombre) === "Propietario"
        ) {
          return res.status(403).json({
            error: "Solo SETII puede modificar al Propietario de la empresa.",
          });
        }

        const targetGlobal = await getGlobalRole(id);
        if (targetGlobal) {
          return res.status(403).json({
            error: "No puedes modificar un usuario global SETII.",
          });
        }
      }

      if (esMismoUsuario) {
        if (estado !== undefined && !asBool(estado)) {
          return res.status(400).json({
            error: "No puedes desactivar tu propio usuario.",
          });
        }

        if (rol && mapRoleForUi(rol) !== mapRoleForUi(targetUser.rol_nombre)) {
          return res.status(403).json({
            error: "No puedes cambiar tu propio rol.",
          });
        }

        if (empresaId && String(empresaId) !== String(targetUser.empresa_id || "")) {
          return res.status(403).json({
            error: "No puedes cambiar tu propia empresa.",
          });
        }
      }

      const targetEmpresaId = esPropietarioGlobal
        ? empresaId || targetUser.empresa_id || current.empresa_id
        : current.empresa_id;

      if (!targetEmpresaId) {
        return res.status(400).json({
          error: "No se pudo determinar la empresa del usuario.",
        });
      }

      let roleIdRow: any = null;

      if (rol) {
        roleIdRow = firstOf(
          await db.execute(sql`
            SELECT id
            FROM public.roles
            WHERE lower(nombre) = lower(${rol})
            LIMIT 1
          `)
        );

        if (!roleIdRow?.id) {
          return res.status(400).json({
            error: `No existe el rol "${rol}" en public.roles.`,
          });
        }
      }

      const rolDestino = String(
        rol || targetUser.rol_nombre || ""
      ).trim().toLowerCase();

      const empresaDestinoCambio =
        Boolean(empresaId) &&
        String(targetEmpresaId) !== String(targetUser.empresa_id || "");

      const rolDestinoCambio =
        Boolean(rol) &&
        Number(roleIdRow?.id || 0) !== Number(targetUser.rol_id || 0);

      if (empresaDestinoCambio || rolDestinoCambio) {
        const rolCupo = [
          "gerente",
          "supervisor",
          "asistente",
        ].includes(rolDestino);

        if (rolCupo && !esPropietarioGlobal) {
          const cupo = firstOf(
            await db.execute(sql`
              SELECT
                ecr.cupos_incluidos,
                ecr.cupos_adicionales,
                (
                  ecr.cupos_incluidos + ecr.cupos_adicionales
                )::int AS cupos_totales,
                COUNT(ue.id)::int AS usuarios_activos,
                (
                  ecr.cupos_incluidos
                  + ecr.cupos_adicionales
                  - COUNT(ue.id)
                )::int AS cupos_disponibles
              FROM public.empresa_cupos_roles ecr
              LEFT JOIN public.usuario_empresa ue
                ON ue.empresa_id = ecr.empresa_id
               AND ue.rol_id = ecr.rol_id
               AND ue.estado = true
               AND ue.usuario_id <> ${id}::uuid
              WHERE ecr.empresa_id = ${targetEmpresaId}::uuid
                AND ecr.rol_id = ${
                  roleIdRow?.id ??
                  targetUser.rol_id
                }::bigint
                AND ecr.estado = true
              GROUP BY
                ecr.cupos_incluidos,
                ecr.cupos_adicionales
              LIMIT 1
            `)
          );

          if (!cupo) {
            return res.status(409).json({
              error: `No existe una configuracion de cupo activa para ${rol || targetUser.rol_nombre} en la empresa seleccionada.`,
            });
          }

          if (Number(cupo.cupos_disponibles || 0) <= 0) {
            return res.status(409).json({
              error: `No hay cupos disponibles para ${rol || targetUser.rol_nombre}. La empresa tiene ${Number(cupo.cupos_totales || 0)} puestos permitidos y ${Number(cupo.usuarios_activos || 0)} activos.`,
            });
          }
        }
      }

      const row = firstOf(
        await db.execute(sql`
          UPDATE public.usuarios
          SET
            nombre = COALESCE(${nullable(nombre)}, nombre),
            apellido = COALESCE(${nullable(apellido)}, apellido),
            correo = COALESCE(${nullable(correo)}, correo),
            telefono = COALESCE(${nullable(telefono)}, telefono),
            estado = COALESCE(
              ${estado === undefined ? null : asBool(estado)},
              estado
            ),
            updated_at = now()
          WHERE id = ${id}::uuid
          RETURNING *
        `)
      );

      if (!row) {
        return res.status(404).json({
          error: "Usuario no encontrado",
        });
      }

      if (rol || empresaId) {
        await db.execute(sql`
          UPDATE public.usuario_empresa
          SET
            empresa_id = ${targetEmpresaId}::uuid,
            rol_id = COALESCE(${roleIdRow?.id ?? null}::bigint, rol_id),
            estado = true
          WHERE usuario_id = ${id}::uuid
            AND estado = true
        `);


      }

      await logAudit(
        req.user?.email || "System",
        `Edicion de usuario ID ${id}: ${nombre || ""} ${apellido || ""}`,
        "Usuarios",
        req,
        {
          usuarioId: id,
          actorUsuarioId: current.id,
          empresaId: targetEmpresaId,
          rol: rol || targetUser.rol_nombre || null,
          authUserId: req.user?.uid,
        }
      );

      const updated = firstOf(
        await db.execute(sql`
          SELECT
            u.*,
            ue.empresa_id,
            ue.rol_id,
            r.nombre AS rol_nombre,
            e.nombre AS empresa_nombre
          FROM public.usuarios u
          LEFT JOIN public.usuario_empresa ue
            ON ue.usuario_id = u.id
           AND ue.estado = true
          LEFT JOIN public.roles r
            ON r.id = ue.rol_id
          LEFT JOIN public.empresas e
            ON e.id = ue.empresa_id
          WHERE u.id = ${id}::uuid
          LIMIT 1
        `)
      );

      const payload: any = mapUsuario(updated || row);

      // Si el usuario edita su propio perfil, el frontend reemplaza currentUser con esta
      // respuesta: se conservan los datos de rol global para no perder el Centro de Control.
      if (esMismoUsuario) {
        payload.esGlobal = Boolean(globalRole);
        payload.rolGlobal = globalRole?.nombre ?? null;
        payload.rolGlobalId = globalRole?.id ?? null;
      }

      res.json(payload);
    } catch (error: any) {
      console.error("ERROR PUT /api/usuarios/:id", error);
      res.status(500).json({ error: error.message });
    }
  });
  app.get("/api/conductores", async (req: AuthRequest, res) => {
    try {
      const current = await getCurrentUser(req);
      if (!current) return res.status(403).json({ error: "Access denied" });

      let empresaActivaId: string | null;
      try {
        empresaActivaId = await getActiveEmpresaId(req, current);
      } catch (accessError: any) {
        return res.status(403).json({
          error: accessError.message || "No autorizado para consultar esta empresa."
        });
      }

      if (!empresaActivaId) {
        return res.status(403).json({ error: "Empresa activa requerida." });
      }

      // Un conductor solo ve su propio registro.
      const result =
        mapRoleForUi(current.rol_nombre) === "Conductor"
          ? await db.execute(sql`
              SELECT * FROM public.conductores
              WHERE empresa_id = ${empresaActivaId}::uuid
                AND usuario_id = ${current.id}::uuid
              ORDER BY created_at DESC
            `)
          : await db.execute(sql`
              SELECT * FROM public.conductores
              WHERE empresa_id = ${empresaActivaId}::uuid
              ORDER BY created_at DESC
            `);

      res.json(rowsOf(result).map(mapConductor));
    } catch (error: any) {
      console.error("ERROR GET /api/conductores:", error);
      res.status(500).json({ error: error.message });
    }
  });


  app.post("/api/conductores", async (req: AuthRequest, res) => {
    try {
      const current = await requireStaffAccess(req, res);
      if (!current) return;

      let empresaActivaId: string | null;
      try {
        empresaActivaId = await getActiveEmpresaId(req, current);
      } catch (accessError: any) {
        return res.status(403).json({
          error: accessError.message || "No autorizado para crear conductores en esta empresa."
        });
      }

      const {
        codigo,
        nombre,
        nombres,
        apellidos,
        ci,
        telefono,
        licencia,
        categoria,
        vencimientoLicencia,
        empresaId,
        usuarioId,
        direccion,
        fechaNacimiento,
      } = req.body;

      if (
        !codigo ||
        (!nombre && !nombres) ||
        !ci ||
        !licencia ||
        !vencimientoLicencia ||
        !empresaId
      ) {
        return res.status(400).json({ error: "Faltan campos obligatorios" });
      }

      if (!empresaActivaId) {
        return res.status(403).json({ error: "Empresa activa requerida." });
      }

      if (String(empresaId) !== String(empresaActivaId)) {
        return res.status(403).json({
          error: "La empresa solicitada no coincide con la empresa activa autorizada."
        });
      }

      if (usuarioId) {
        if (!isUuid(String(usuarioId))) {
          return res.status(400).json({ error: "Identificador de usuario no valido." });
        }

        const linkedUser = firstOf(await db.execute(sql`
          SELECT usuario_id
          FROM public.usuario_empresa
          WHERE usuario_id = ${usuarioId}::uuid
            AND empresa_id = ${empresaActivaId}::uuid
            AND estado = true
          LIMIT 1
        `));

        if (!linkedUser) {
          return res.status(400).json({
            error: "El usuario no pertenece a la empresa activa."
          });
        }

        const existingDriver = firstOf(await db.execute(sql`
          SELECT id
          FROM public.conductores
          WHERE usuario_id = ${usuarioId}::uuid
          LIMIT 1
        `));

        if (existingDriver) {
          return res.status(409).json({
            error: "Esta cuenta ya está vinculada a otro conductor."
          });
        }
      }
      const parsed = nombre
        ? splitName(nombre)
        : { nombres, apellidos: apellidos || "" };

      const row = firstOf(
        await db.execute(sql`
          INSERT INTO public.conductores
            (empresa_id, codigo, nombres, apellidos, ci, telefono, direccion,
             fecha_nacimiento, estado, activo, licencia, categoria,
             vencimiento_licencia, usuario_id)
          VALUES
            (${empresaActivaId}::uuid, ${codigo}, ${parsed.nombres}, ${parsed.apellidos},
             ${ci}, ${telefono || ""}, ${nullable(direccion)},
             ${nullable(fechaNacimiento)}::date, 'Activo', true,
             ${licencia}, ${nullable(categoria)}, ${vencimientoLicencia}::date,
             ${nullable(usuarioId)}::uuid)
          RETURNING *
        `)
      );

      if (!row) return res.status(500).json({ error: "No se pudo crear el conductor" });

      await logAudit(
        current.correo || req.user?.email || "System",
        `Creacion de conductor: ${nombre || `${parsed.nombres} ${parsed.apellidos}`} (${codigo})`,
        "Conductores",
        req,
        {
          empresaId: empresaActivaId,
          usuarioId,
          usuarioIdAuditoria: current.id,
          authUserId: req.user?.uid
        }
      );

      res.status(201).json(mapConductor(row));
    } catch (error: any) {
      console.error("ERROR POST /api/conductores:", error);
      res.status(500).json({ error: error.message });
    }
  });
  app.put("/api/conductores/:id", async (req: AuthRequest, res) => {
    try {
      const { id } = req.params;
      if (!isUuid(id)) {
        return res.status(400).json({ error: "Identificador de conductor no valido." });
      }

      const current = await requireStaffAccess(req, res);
      if (!current) return;

      let empresaActivaId: string | null;
      try {
        empresaActivaId = await getActiveEmpresaId(req, current);
      } catch (accessError: any) {
        return res.status(403).json({
          error: accessError.message || "No autorizado para modificar conductores en esta empresa."
        });
      }

      if (!empresaActivaId) {
        return res.status(403).json({ error: "No hay empresa activa autorizada." });
      }
      const {
        codigo,
        nombre,
        nombres,
        apellidos,
        ci,
        telefono,
        licencia,
        categoria,
        vencimientoLicencia,
        estado,
        empresaId,
        usuarioId,
        tipoConductor,
        motivoRetiro,
        direccion,
        fechaNacimiento,
      } = req.body;

      if (empresaId && String(empresaId) !== String(empresaActivaId)) {
        return res.status(403).json({ error: "No puede cambiar la empresa del conductor." });
      }

      if (usuarioId) {
        if (!isUuid(String(usuarioId))) {
          return res.status(400).json({ error: "Identificador de usuario no valido." });
        }

        const linkedUser = firstOf(await db.execute(sql`
          SELECT usuario_id
          FROM public.usuario_empresa
          WHERE usuario_id = ${usuarioId}::uuid
            AND empresa_id = ${empresaActivaId}::uuid
            AND estado = true
          LIMIT 1
        `));
        if (!linkedUser) {
          return res.status(400).json({ error: "El usuario no pertenece a la empresa activa." });
        }
      }

      const parsed =
        nombre !== undefined
          ? splitName(nombre)
          : { nombres: nombres ?? null, apellidos: apellidos ?? null };

      const row = firstOf(
        await db.execute(sql`
          UPDATE public.conductores
          SET
            codigo = COALESCE(${nullable(codigo)}, codigo),
            nombres = COALESCE(${nullable(parsed.nombres)}, nombres),
            apellidos = COALESCE(${nullable(parsed.apellidos)}, apellidos),
            ci = COALESCE(${nullable(ci)}, ci),
            telefono = COALESCE(${nullable(telefono)}, telefono),
            direccion = COALESCE(${nullable(direccion)}, direccion),
            fecha_nacimiento = COALESCE(${nullable(fechaNacimiento)}::date, fecha_nacimiento),
            licencia = COALESCE(${nullable(licencia)}, licencia),
            categoria = COALESCE(${nullable(categoria)}, categoria),
            vencimiento_licencia =
              COALESCE(${nullable(vencimientoLicencia)}::date, vencimiento_licencia),
            estado = COALESCE(${nullable(estado)}, estado),
            activo = CASE
              WHEN ${estado === undefined ? false : true} = true
                THEN ${asBool(estado)}
              ELSE activo
            END,
            tipo_conductor = COALESCE(${nullable(tipoConductor)}, tipo_conductor),
            usuario_id = CASE WHEN ${usuarioId === undefined} THEN usuario_id ELSE ${nullable(usuarioId)}::uuid END,
            updated_at = now()
          WHERE id = ${id}::uuid AND empresa_id = ${empresaActivaId}::uuid
          RETURNING *
        `)
      );

      if (!row) return res.status(404).json({ error: "Conductor no encontrado" });

      await logAudit(
        req.user?.email || "System",
        `Edicion de conductor ID ${id}: ${nombre || ""}`,
        "Conductores",
        req,
        { usuarioId: current.id, empresaId: empresaActivaId, tipoConductor: tipoConductor || null, motivoRetiro: motivoRetiro || null, authUserId: req.user?.uid }
      );

      res.json(mapConductor(row));
    } catch (error: any) {
      console.error("ERROR PUT /api/conductores/:id", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/vehiculos", async (req: AuthRequest, res) => {
    try {
      const current = await getCurrentUser(req);
      if (!current) return res.status(403).json({ error: "Access denied" });

      let empresaActivaId: string | null;
      try {
        empresaActivaId = await getActiveEmpresaId(req, current);
      } catch (accessError: any) {
        return res.status(403).json({
          error: accessError.message || "No autorizado para consultar esta empresa."
        });
      }

      if (!empresaActivaId) {
        return res.status(403).json({ error: "Empresa activa requerida." });
      }

      // Un conductor solo ve los vehiculos que le fueron asignados.
      const result =
        mapRoleForUi(current.rol_nombre) === "Conductor"
          ? await db.execute(sql`
              SELECT * FROM public.vehiculos
              WHERE empresa_id = ${empresaActivaId}::uuid
                AND id IN (
                  SELECT a.vehiculo_id
                  FROM public.asignaciones a
                  JOIN public.conductores c
                    ON c.id = a.conductor_id
                   AND c.empresa_id = a.empresa_id
                  WHERE a.empresa_id = ${empresaActivaId}::uuid
                    AND c.usuario_id = ${current.id}::uuid
                )
              ORDER BY codigo ASC
            `)
          : await db.execute(sql`
              SELECT * FROM public.vehiculos
              WHERE empresa_id = ${empresaActivaId}::uuid
              ORDER BY codigo ASC
            `);

      res.json(rowsOf(result).map(mapVehiculo));
    } catch (error: any) {
      console.error("ERROR GET /api/vehiculos:", error);
      res.status(500).json({ error: error.message });
    }
  });


  app.post("/api/vehiculos", async (req: AuthRequest, res) => {
    try {
      const current = await requireStaffAccess(req, res);
      if (!current) return;

      let empresaActivaId: string | null;
      try {
        empresaActivaId = await getActiveEmpresaId(req, current);
      } catch (accessError: any) {
        return res.status(403).json({
          error: accessError.message || "No autorizado para crear vehiculos en esta empresa."
        });
      }

      const {
        codigo,
        numeroInterno,
        placa,
        marca,
        modelo,
        anio,
        combustible,
        kilometraje,
        empresaId,
        propietario,
        estado,
      } = req.body;

      const interno = numeroInterno || codigo;
      if (!interno || !placa || !marca || !modelo || !anio || !combustible || !empresaId) {
        return res.status(400).json({ error: "Faltan campos obligatorios" });
      }

      if (!empresaActivaId) {
        return res.status(403).json({ error: "Empresa activa requerida." });
      }

      if (String(empresaId) !== String(empresaActivaId)) {
        return res.status(403).json({
          error: "La empresa solicitada no coincide con la empresa activa autorizada."
        });
      }

      const row = firstOf(
        await db.execute(sql`
          INSERT INTO public.vehiculos
            (empresa_id, numero_interno, placa, marca, modelo, "año",
             combustible, propietario, estado_operativo, activo, codigo, kilometraje)
          VALUES
            (${empresaActivaId}::uuid, ${interno}, ${placa}, ${marca}, ${modelo},
             ${Number(anio)}, ${combustible}, ${nullable(propietario)},
             ${estado || "Activo"}, true, ${codigo || interno},
             ${kilometraje === undefined ? 0 : Number(kilometraje)})
          RETURNING *
        `)
      );

      if (!row) {
        return res.status(500).json({ error: "No se pudo crear el vehiculo." });
      }

      await logAudit(
        current.correo || req.user?.email || "System",
        `Creacion de vehículo: ${marca} ${modelo} - ${placa}`,
        "Vehiculos",
        req,
        {
          empresaId: empresaActivaId,
          usuarioIdAuditoria: current.id,
          authUserId: req.user?.uid
        }
      );

      res.status(201).json(mapVehiculo(row));
    } catch (error: any) {
      console.error("ERROR POST /api/vehiculos:", error);
      res.status(500).json({ error: error.message });
    }
  });
  app.put("/api/vehiculos/:id", async (req: AuthRequest, res) => {
    try {
      const { id } = req.params;
      if (!isUuid(id)) {
        return res.status(400).json({ error: "Identificador de vehiculo no valido." });
      }

      const current = await requireStaffAccess(req, res);
      if (!current) return;

      let empresaActivaId: string | null;
      try {
        empresaActivaId = await getActiveEmpresaId(req, current);
      } catch (accessError: any) {
        return res.status(403).json({
          error: accessError.message || "No autorizado para modificar vehículo en esta empresa."
        });
      }

      if (!empresaActivaId) {
        return res.status(403).json({ error: "Empresa activa requerida." });
      }

      const {
        codigo,
        numeroInterno,
        placa,
        marca,
        modelo,
        anio,
        combustible,
        kilometraje,
        estado,
        empresaId,
        propietario,
      } = req.body;

      if (empresaId && String(empresaId) !== String(empresaActivaId)) {
        return res.status(403).json({
          error: "La empresa solicitada no coincide con la empresa activa autorizada."
        });
      }

      const row = firstOf(
        await db.execute(sql`
          UPDATE public.vehiculos
          SET
            numero_interno = COALESCE(${nullable(numeroInterno || codigo)}, numero_interno),
            codigo = COALESCE(${nullable(codigo)}, codigo),
            placa = COALESCE(${nullable(placa)}, placa),
            marca = COALESCE(${nullable(marca)}, marca),
            modelo = COALESCE(${nullable(modelo)}, modelo),
            "año" = COALESCE(${anio === undefined ? null : Number(anio)}, "año"),
            combustible = COALESCE(${nullable(combustible)}, combustible),
            propietario = COALESCE(${nullable(propietario)}, propietario),
            estado_operativo = COALESCE(${nullable(estado)}, estado_operativo),
            kilometraje = COALESCE(${kilometraje === undefined ? null : Number(kilometraje)}, kilometraje),
            activo = CASE
              WHEN ${estado === undefined ? false : true} = true
                THEN ${asBool(estado)}
              ELSE activo
            END,
            updated_at = now()
          WHERE id = ${id}::uuid
            AND empresa_id = ${empresaActivaId}::uuid
          RETURNING *
        `)
      );

      if (!row) {
        return res.status(404).json({ error: "Vehículo no encontrado en la empresa activa." });
      }

      await logAudit(
        current.correo || req.user?.email || "System",
        `Edición de Vehículo ID ${id}: ${placa || ""}`,
        "Vehiculos",
        req,
        {
          usuarioId: current.id,
          empresaId: empresaActivaId,
          authUserId: req.user?.uid
        }
      );

      res.json(mapVehiculo(row));
    } catch (error: any) {
      console.error("ERROR PUT /api/vehiculos/:id:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/asignaciones", async (req: AuthRequest, res) => {
    try {
      const current = await getCurrentUser(req);
      if (!current) {
        return res.status(403).json({ error: "No existe un perfil valido para el usuario autenticado." });
      }

      let empresaActivaId: string | null;
      try {
        empresaActivaId = await getActiveEmpresaId(req, current);
      } catch (accessError: any) {
        return res.status(403).json({
          error: accessError.message || "No autorizado para consultar esta empresa."
        });
      }

      if (!empresaActivaId) {
        return res.status(403).json({ error: "Empresa activa requerida." });
      }

      // Un conductor solo ve sus propias asignaciones.
      const result =
        mapRoleForUi(current.rol_nombre) === "Conductor"
          ? await db.execute(sql`
              SELECT
                a.*,
                concat_ws(' ', c.nombres, c.apellidos) AS conductor_nombre,
                v.placa AS vehiculo_placa
              FROM public.asignaciones a
              LEFT JOIN public.conductores c
                ON c.id = a.conductor_id AND c.empresa_id = a.empresa_id
              LEFT JOIN public.vehiculos v
                ON v.id = a.vehiculo_id AND v.empresa_id = a.empresa_id
              WHERE a.empresa_id = ${empresaActivaId}::uuid
                AND c.usuario_id = ${current.id}::uuid
              ORDER BY a.fecha_inicio DESC NULLS LAST, a.created_at DESC
            `)
          : await db.execute(sql`
              SELECT
                a.*,
                concat_ws(' ', c.nombres, c.apellidos) AS conductor_nombre,
                v.placa AS vehiculo_placa
              FROM public.asignaciones a
              LEFT JOIN public.conductores c
                ON c.id = a.conductor_id AND c.empresa_id = a.empresa_id
              LEFT JOIN public.vehiculos v
                ON v.id = a.vehiculo_id AND v.empresa_id = a.empresa_id
              WHERE a.empresa_id = ${empresaActivaId}::uuid
              ORDER BY a.fecha_inicio DESC NULLS LAST, a.created_at DESC
            `);

      res.json(rowsOf(result).map(mapAsignacion));
    } catch (error: any) {
      console.error("ERROR GET /api/asignaciones:", error);
      res.status(500).json({ error: error.message });
    }
  });
  app.post("/api/asignaciones", async (req: AuthRequest, res) => {
    try {
      const { conductorId, vehiculoId, empresaId, fechaInicio } = req.body;

      if (!conductorId || !vehiculoId) {
        return res.status(400).json({ error: "Faltan conductorId y vehiculoId." });
      }

      if (!isUuid(String(conductorId)) || !isUuid(String(vehiculoId))) {
        return res.status(400).json({ error: "Identificadores de conductor o vehiculo no validos." });
      }

      const current = await requireStaffAccess(req, res);
      if (!current) return;

      let empresaActivaId: string | null;
      try {
        empresaActivaId = await getActiveEmpresaId(req, current);
      } catch (accessError: any) {
        return res.status(403).json({
          error: accessError.message || "No autorizado para esta empresa."
        });
      }

      if (!empresaActivaId) {
        return res.status(403).json({ error: "Empresa activa requerida." });
      }

      if (empresaId && String(empresaId) !== String(empresaActivaId)) {
        return res.status(403).json({
          error: "La empresa solicitada no coincide con la empresa activa autorizada."
        });
      }

      const conductor = firstOf(await db.execute(sql`
        SELECT id, empresa_id
        FROM public.conductores
        WHERE id = ${conductorId}::uuid
        LIMIT 1
      `));

      if (!conductor) {
        return res.status(404).json({ error: "Conductor no encontrado." });
      }

      if (String(conductor.empresa_id) !== String(empresaActivaId)) {
        return res.status(403).json({
          error: "El conductor no pertenece a la empresa activa."
        });
      }

      const vehiculo = firstOf(await db.execute(sql`
        SELECT id, empresa_id
        FROM public.vehiculos
        WHERE id = ${vehiculoId}::uuid
        LIMIT 1
      `));

      if (!vehiculo) {
        return res.status(404).json({ error: "Vehículo no encontrado." });
      }

      if (String(vehiculo.empresa_id) !== String(empresaActivaId)) {
        return res.status(403).json({
          error: "El Vehículo no pertenece a la empresa activa."
        });
      }

      await db.execute(sql`
        UPDATE public.asignaciones
        SET activo = false,
            estado = 'Finalizado',
            fecha_fin = CURRENT_DATE,
            updated_at = now()
        WHERE empresa_id = ${empresaActivaId}::uuid
          AND activo = true
          AND (
            conductor_id = ${conductorId}::uuid
            OR vehiculo_id = ${vehiculoId}::uuid
          )
      `);

      const row = firstOf(await db.execute(sql`
        INSERT INTO public.asignaciones
          (conductor_id, vehiculo_id, fecha_inicio, activo, estado, empresa_id)
        VALUES
          (${conductorId}::uuid, ${vehiculoId}::uuid,
           COALESCE(${nullable(fechaInicio)}::date, CURRENT_DATE),
           true, 'Activo', ${empresaActivaId}::uuid)
        RETURNING *
      `));

      await logAudit(
        current.correo || req.user?.email || "System",
        "Asignacion de vehiculo",
        "Asignaciones",
        req,
        {
          empresaId: empresaActivaId,
          usuarioIdAuditoria: current.id,
          authUserId: req.user?.uid,
          detalles: {
            vehiculoId,
            conductorId
          }
        }
      );

      res.status(201).json(mapAsignacion(row));
    } catch (error: any) {
      console.error("ERROR POST /api/asignaciones:", error);
      res.status(500).json({ error: error.message });
    }
  });
  app.put("/api/asignaciones/:id/finalizar", async (req: AuthRequest, res) => {
    try {
      const { id } = req.params;
      if (!isUuid(id)) {
        return res.status(400).json({ error: "Identificador de asignacion no valido." });
      }

      const current = await requireStaffAccess(req, res);
      if (!current) return;

      let empresaActivaId: string | null;
      try {
        empresaActivaId = await getActiveEmpresaId(req, current);
      } catch (accessError: any) {
        return res.status(403).json({
          error: accessError.message || "No autorizado para esta empresa."
        });
      }

      if (!empresaActivaId) {
        return res.status(403).json({ error: "Empresa activa requerida." });
      }

      const row = firstOf(await db.execute(sql`
        UPDATE public.asignaciones
        SET activo = false,
            estado = 'Finalizado',
            fecha_fin = CURRENT_DATE,
            updated_at = now()
        WHERE id = ${id}::uuid
          AND empresa_id = ${empresaActivaId}::uuid
        RETURNING *
      `));

      if (!row) {
        return res.status(404).json({
          error: "Asignacion no encontrada en la empresa activa."
        });
      }

      await logAudit(
        current.correo || req.user?.email || "System",
        `Finalizacion de asignacion ID ${id}`,
        "Asignaciones",
        req,
        {
          empresaId: empresaActivaId,
          usuarioIdAuditoria: current.id,
          authUserId: req.user?.uid
        }
      );

      res.json(mapAsignacion(row));
    } catch (error: any) {
      console.error("ERROR PUT /api/asignaciones/:id/finalizar:", error);
      res.status(500).json({ error: error.message });
    }
  });
  app.get("/api/documentos", async (req: AuthRequest, res) => {
    try {
      const current = await getCurrentUser(req);
      if (!current) return res.status(403).json({ error: "Access denied" });

      let empresaActivaId: string | null;
      try {
        empresaActivaId = await getActiveEmpresaId(req, current);
      } catch (accessError: any) {
        return res.status(403).json({
          error: accessError.message || "No autorizado para consultar documentos de esta empresa."
        });
      }

      let result: any;
      if (empresaActivaId) {
        // El contexto de empresa se aplica a todos los roles; los conductores
        // ademas solo pueden consultar documentos asociados a su propio usuario.
        if (mapRoleForUi(current.rol_nombre) === "Conductor") {
          result = await db.execute(sql`
            SELECT * FROM public.documentos
            WHERE empresa_id = ${empresaActivaId}::uuid
              AND usuario_id = ${current.id}::uuid
            ORDER BY created_at DESC
          `);
        } else {
          result = await db.execute(sql`
            SELECT * FROM public.documentos
            WHERE empresa_id = ${empresaActivaId}::uuid
            ORDER BY created_at DESC
          `);
        }
      } else {
        // Sin empresa activa, solo el rol global SETII puede consultar el conjunto global.
        const access = await requireGlobalSetii(req, res);
        if (!access) return;
        result = await db.execute(sql`
          SELECT * FROM public.documentos
          ORDER BY created_at DESC
        `);
      }

      res.json(rowsOf(result).map(mapDocumento));
    } catch (error: any) {
      console.error("ERROR GET /api/documentos:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/documentos", async (req: AuthRequest, res) => {
    try {
      const {
        tipo,
        tipoDocumento,
        nombre,
        archivo,
        archivoUrl,
        fechaEmision,
        fechaVencimiento,
        empresaId,
        conductorId,
        vehiculoId,
        numeroDocumento,
      } = req.body;

      const documentType = tipoDocumento || tipo;
      if (
        !documentType ||
        !nombre ||
        (!archivo && !archivoUrl) ||
        !fechaEmision ||
        !fechaVencimiento ||
        !empresaId
      ) {
        return res.status(400).json({ error: "Faltan campos obligatorios" });
      }

      if (conductorId && !isUuid(String(conductorId))) {
        return res.status(400).json({ error: "Identificador de conductor no valido." });
      }

      if (vehiculoId && !isUuid(String(vehiculoId))) {
        return res.status(400).json({ error: "Identificador de vehiculo no valido." });
      }

      const current = await getCurrentUser(req);
      if (!current) return res.status(403).json({ error: "Access denied" });

      let empresaActivaId: string | null;
      try {
        empresaActivaId = await getActiveEmpresaId(req, current);
      } catch (accessError: any) {
        return res.status(403).json({
          error: accessError.message || "No autorizado para registrar documentos en esta empresa."
        });
      }

      if (!empresaActivaId) {
        return res.status(403).json({ error: "Empresa activa requerida para registrar documentos." });
      }
      if (String(empresaId) !== String(empresaActivaId)) {
        return res.status(403).json({
          error: "La empresa del documento no coincide con la empresa activa autorizada."
        });
      }

      if (conductorId) {
        const conductor = firstOf(await db.execute(sql`
          SELECT id FROM public.conductores
          WHERE id = ${conductorId}::uuid
            AND empresa_id = ${empresaActivaId}::uuid
          LIMIT 1
        `));
        if (!conductor) {
          return res.status(403).json({ error: "El conductor no pertenece a la empresa activa." });
        }
      }

      if (vehiculoId) {
        const vehiculo = firstOf(await db.execute(sql`
          SELECT id FROM public.vehiculos
          WHERE id = ${vehiculoId}::uuid
            AND empresa_id = ${empresaActivaId}::uuid
          LIMIT 1
        `));
        if (!vehiculo) {
          return res.status(403).json({ error: "El vehiculo no pertenece a la empresa activa." });
        }
      }

      const row = firstOf(
        await db.execute(sql`
          INSERT INTO public.documentos
            (empresa_id, conductor_id, vehiculo_id, tipo_documento,
             numero_documento, fecha_emision, fecha_vencimiento,
             archivo_url, activo, tipo, nombre, archivo, usuario_id)
          VALUES
            (${empresaActivaId}::uuid, ${nullable(conductorId)}::uuid, ${nullable(vehiculoId)}::uuid,
             ${documentType}, ${nullable(numeroDocumento)},
             ${fechaEmision}::date, ${fechaVencimiento}::date,
             ${nullable(archivoUrl)}, true, ${documentType}, ${nombre},
             ${archivo || archivoUrl || ""}, ${current.id}::uuid)
          RETURNING *
        `)
      );

      await logAudit(
        current.correo || req.user?.email || "System",
        `Subida de documento: ${nombre} (${documentType})`,
        "Documentos",
        req,
        { usuarioId: current.id, empresaId: empresaActivaId, authUserId: req.user?.uid }
      );

      res.status(201).json(mapDocumento(row));
    } catch (error: any) {
      console.error("ERROR POST /api/documentos:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/auditoria", async (req: AuthRequest, res) => {
    try {
      const current = await getCurrentUser(req);
      if (!current) return res.status(403).json({ error: "Access denied" });

      const role = mapRoleForUi(current.rol_nombre);

      if (role === "Conductor") {
        return res.status(403).json({ error: "No autorizado para consultar la auditoria." });
      }

      // Los roles sin acceso a auditoria (por ejemplo Asistente) reciben una lista vacia:
      // el frontend consulta este endpoint en la carga general y no debe fallar.
      if (!AUDIT_VIEW_ROLES.includes(role) && !(await getGlobalRole(current.id))) {
        return res.json([]);
      }

      let empresaActivaId: string | null;
      try {
        empresaActivaId = await getActiveEmpresaId(req, current);
      } catch (accessError: any) {
        return res.status(403).json({
          error: accessError.message || "No autorizado para consultar la auditoria de esta empresa."
        });
      }

      const result = empresaActivaId
        ? await db.execute(sql`
            SELECT * FROM public.auditoria
            WHERE empresa_id = ${empresaActivaId}::uuid
            ORDER BY created_at DESC NULLS LAST, fecha DESC NULLS LAST, hora DESC NULLS LAST
            LIMIT 1000
          `)
        : await (async () => {
            const access = await requireGlobalSetii(req, res);
            if (!access) return [];
            return db.execute(sql`
              SELECT * FROM public.auditoria
              ORDER BY created_at DESC NULLS LAST, fecha DESC NULLS LAST, hora DESC NULLS LAST
              LIMIT 1000
            `);
          })();

      if (res.headersSent) return;
      res.json(rowsOf(result).map(mapAuditoria));
    } catch (error: any) {
      console.error("ERROR GET /api/auditoria:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // FLOTAIA CAJA ADMINISTRATIVA 1.0
  const cajaAdminRole = (current: any) => {
    const role = mapRoleForUi(current?.rol_nombre);
    return role === "Propietario" || role === "Gerente" || role === "Supervisor" || role === "Asistente";
  };

  const cajaAdminManager = (current: any) => {
    const role = mapRoleForUi(current?.rol_nombre);
    return role === "Propietario" || role === "Gerente";
  };

  const getCajaAdmin = async (empresaId: string) => {
    return firstOf(await db.execute(sql`
      SELECT *
      FROM public.flotaia_cajas_administrativas
      WHERE empresa_id = ${empresaId}::uuid
        AND estado <> 'CERRADA'
      ORDER BY created_at ASC
      LIMIT 1
    `));
  };

  const getCajaAdminUser = async (usuarioId: string, empresaId: string) => {
    return firstOf(await db.execute(sql`
      SELECT u.id, u.nombre, u.apellido, u.estado, r.nombre AS rol_nombre,
             ue.empresa_id, ue.estado AS membresia_activa
      FROM public.usuarios u
      JOIN public.usuario_empresa ue
        ON ue.usuario_id = u.id
       AND ue.empresa_id = ${empresaId}::uuid
       AND ue.estado = true
      JOIN public.roles r ON r.id = ue.rol_id
      WHERE u.id = ${usuarioId}::uuid
        AND u.estado = true
        AND lower(r.nombre) IN ('gerente','supervisor','asistente')
      LIMIT 1
    `));
  };

  app.get("/api/caja-administrativa", requireAuth, async (req: AuthRequest, res) => {
    try {
      const ctx = await requireEmpresaContext(req, res);
      if (!ctx) return;
      const { current, empresaActivaId } = ctx;

      if (!cajaAdminRole(current)) return res.status(403).json({ error: "No autorizado para operar la caja administrativa." });

      const caja = await getCajaAdmin(empresaActivaId);
      if (!caja) return res.json(null);

      const custodio = caja.custodio_usuario_id
        ? await getCajaAdminUser(caja.custodio_usuario_id, empresaActivaId)
        : null;

      const movimientos = rowsOf(await db.execute(sql`
        SELECT
          m.*,
          u.nombre AS registrado_por_nombre,
          u.apellido AS registrado_por_apellido,
          r.nombre AS registrado_por_rol,
          uc.nombre AS custodio_nombre,
          uc.apellido AS custodio_apellido,
          rc.nombre AS custodio_rol
        FROM public.flotaia_caja_admin_movimientos m
        LEFT JOIN public.usuarios u
          ON u.id = m.registrado_por
        LEFT JOIN public.usuario_empresa ue
          ON ue.usuario_id = u.id
         AND ue.empresa_id = ${empresaActivaId}::uuid
         AND ue.estado = true
        LEFT JOIN public.roles r
          ON r.id = ue.rol_id
        LEFT JOIN public.usuarios uc
          ON uc.id = m.custodio_usuario_id
        LEFT JOIN public.usuario_empresa uec
          ON uec.usuario_id = uc.id
         AND uec.empresa_id = ${empresaActivaId}::uuid
         AND uec.estado = true
        LEFT JOIN public.roles rc
          ON rc.id = uec.rol_id
        WHERE m.caja_id = ${caja.id}::uuid
          AND m.empresa_id = ${empresaActivaId}::uuid
        ORDER BY m.created_at DESC
        LIMIT 100
      `));

      res.json({ caja, custodio, movimientos });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/caja-administrativa/reporte", requireAuth, async (req: AuthRequest, res) => {
    try {
      const ctx = await requireEmpresaContext(req, res);
      if (!ctx) return;
      const { current, empresaActivaId } = ctx;

      if (!cajaAdminRole(current)) {
        return res.status(403).json({ error: "No autorizado para consultar reportes de caja." });
      }

      const caja = await getCajaAdmin(empresaActivaId);
      if (!caja) {
        return res.status(404).json({ error: "No existe una Caja Administrativa activa." });
      }

      const desdeRaw = String(req.query?.desde || "").trim();
      const hastaRaw = String(req.query?.hasta || "").trim();
      const tipo = String(req.query?.tipo || "").trim().toUpperCase();
      const usuarioId = String(req.query?.usuarioId || "").trim();
      const buscar = String(req.query?.buscar || "").trim();
      const fechaRegex = /^\d{4}-\d{2}-\d{2}$/;

      if (desdeRaw && !fechaRegex.test(desdeRaw)) {
        return res.status(400).json({ error: "Fecha desde invalida." });
      }

      if (hastaRaw && !fechaRegex.test(hastaRaw)) {
        return res.status(400).json({ error: "Fecha hasta invalida." });
      }

      if (usuarioId && !isUuid(usuarioId)) {
        return res.status(400).json({ error: "Identificador de usuario no valido." });
      }

      const desde = desdeRaw ? `${desdeRaw}T00:00:00-04:00` : null;
      const hasta = hastaRaw ? `${hastaRaw}T23:59:59.999-04:00` : null;

      if (desdeRaw && hastaRaw && desdeRaw > hastaRaw) {
        return res.status(400).json({
          error: "La fecha desde no puede ser posterior a la fecha hasta."
        });
      }

      if (tipo && !["INGRESO", "EGRESO", "DEVOLUCION", "AJUSTE", "APERTURA"].includes(tipo)) {
        return res.status(400).json({
          error: "Tipo de movimiento no permitido."
        });
      }

      const periodFilters: any[] = [
        sql`m.caja_id = ${caja.id}::uuid`,
        sql`m.empresa_id = ${empresaActivaId}::uuid`
      ];

      if (desde) {
        periodFilters.push(
          sql`m.created_at >= ${desde}::timestamptz`
        );
      }

      if (hasta) {
        periodFilters.push(
          sql`m.created_at <= ${hasta}::timestamptz`
        );
      }

      const filters: any[] = [...periodFilters];

      if (tipo) {
        filters.push(sql`m.tipo = ${tipo}`);
      }

      if (usuarioId) {
        filters.push(sql`m.registrado_por = ${usuarioId}::uuid`);
      }

      if (buscar) {
        const pattern = `%${buscar}%`;

        filters.push(sql`(
          m.concepto ILIKE ${pattern}
          OR COALESCE(m.motivo, '') ILIKE ${pattern}
        )`);
      }

      const where = filters.reduce(
        (acc, item) => acc ? sql`${acc} AND ${item}` : item,
        null as any
      );

      const movimientos = rowsOf(await db.execute(sql`
        SELECT
          m.*,
          u.nombre AS registrado_por_nombre,
          u.apellido AS registrado_por_apellido,
          r.nombre AS registrado_por_rol,
          uc.nombre AS custodio_nombre,
          uc.apellido AS custodio_apellido,
          rc.nombre AS custodio_rol
        FROM public.flotaia_caja_admin_movimientos m
        LEFT JOIN public.usuarios u
          ON u.id = m.registrado_por
        LEFT JOIN public.usuario_empresa ue
          ON ue.usuario_id = u.id
         AND ue.empresa_id = ${empresaActivaId}::uuid
         AND ue.estado = true
        LEFT JOIN public.roles r
          ON r.id = ue.rol_id
        LEFT JOIN public.usuarios uc
          ON uc.id = m.custodio_usuario_id
        LEFT JOIN public.usuario_empresa uec
          ON uec.usuario_id = uc.id
         AND uec.empresa_id = ${empresaActivaId}::uuid
         AND uec.estado = true
        LEFT JOIN public.roles rc
          ON rc.id = uec.rol_id
        WHERE ${where}
        ORDER BY m.created_at ASC
      `));

      const saldoInicialRows = desde
        ? rowsOf(await db.execute(sql`
            SELECT saldo_posterior_bs
            FROM public.flotaia_caja_admin_movimientos
            WHERE caja_id = ${caja.id}::uuid
              AND empresa_id = ${empresaActivaId}::uuid
              AND created_at < ${desde}::timestamptz
            ORDER BY created_at DESC
            LIMIT 1
          `))
        : [];

      const firstCajaMovementRows = rowsOf(await db.execute(sql`
        SELECT saldo_anterior_bs
        FROM public.flotaia_caja_admin_movimientos
        WHERE caja_id = ${caja.id}::uuid
          AND empresa_id = ${empresaActivaId}::uuid
        ORDER BY created_at ASC
        LIMIT 1
      `));

      const saldoInicial = saldoInicialRows.length
        ? Number(saldoInicialRows[0].saldo_posterior_bs)
        : firstCajaMovementRows.length
          ? Number(firstCajaMovementRows[0].saldo_anterior_bs)
          : Number(caja.saldo_actual_bs);

      const saldoFinalRows = hasta
        ? rowsOf(await db.execute(sql`
            SELECT saldo_posterior_bs
            FROM public.flotaia_caja_admin_movimientos
            WHERE caja_id = ${caja.id}::uuid
              AND empresa_id = ${empresaActivaId}::uuid
              AND created_at <= ${hasta}::timestamptz
            ORDER BY created_at DESC
            LIMIT 1
          `))
        : rowsOf(await db.execute(sql`
            SELECT saldo_posterior_bs
            FROM public.flotaia_caja_admin_movimientos
            WHERE caja_id = ${caja.id}::uuid
              AND empresa_id = ${empresaActivaId}::uuid
            ORDER BY created_at DESC
            LIMIT 1
          `));

      const saldoFinal = saldoFinalRows.length
        ? Number(saldoFinalRows[0].saldo_posterior_bs)
        : saldoInicial;

      const resumen = movimientos.reduce((acc: any, m: any) => {
        const monto = Number(m.monto_bs || 0);

        if (m.tipo === "INGRESO") {
          acc.ingresos += monto;
        } else if (m.tipo === "EGRESO") {
          acc.egresos += monto;
        } else if (m.tipo === "DEVOLUCION") {
          acc.devoluciones += monto;
        } else if (m.tipo === "AJUSTE") {
          acc.ajustes += monto;
        } else if (m.tipo === "APERTURA") {
          acc.aperturas += monto;
        }

        return acc;
      }, {
        ingresos: 0,
        egresos: 0,
        devoluciones: 0,
        ajustes: 0,
        aperturas: 0
      });

      res.json({
        reportId: `CA-${new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14)}`,
        generadoEn: new Date().toISOString(),
        empresaId: empresaActivaId,
        caja,
        filtros: {
          desde: desdeRaw || null,
          hasta: hastaRaw || null,
          tipo: tipo || null,
          usuarioId: usuarioId || null,
          buscar: buscar || null
        },
        resumen: {
          saldoInicial,
          ...resumen,
          saldoFinal
        },
        movimientos
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  app.post("/api/caja-administrativa", requireAuth, async (req: AuthRequest, res) => {
    try {
      const ctx = await requireEmpresaContext(req, res);
      if (!ctx) return;
      const { current, empresaActivaId } = ctx;

      if (!cajaAdminManager(current)) return res.status(403).json({ error: "Solo Gerente o Propietario puede activar la caja administrativa." });

      const existing = await getCajaAdmin(empresaActivaId);
      if (existing) return res.json(existing);

      const row = firstOf(await db.execute(sql`
        INSERT INTO public.flotaia_cajas_administrativas
          (empresa_id, nombre, saldo_actual_bs, custodio_usuario_id, estado)
        VALUES
          (${empresaActivaId}::uuid, ${nullable(req.body?.nombre) || "Caja Administrativa"}, 0, NULL, 'ACTIVA')
        RETURNING *
      `));
      await logAudit(
        req.user?.email || "System",
        "Creacion de caja administrativa",
        "Caja Administrativa",
        req,
        { usuarioId: current.id, empresaId: empresaActivaId, authUserId: req.user?.uid }
      );

      res.status(201).json(row);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/caja-administrativa/usuarios", requireAuth, async (req: AuthRequest, res) => {
    try {
      const ctx = await requireEmpresaContext(req, res);
      if (!ctx) return;
      const { current, empresaActivaId } = ctx;

      if (!cajaAdminRole(current)) return res.status(403).json({ error: "No autorizado." });

      const result = await db.execute(sql`
        SELECT u.id, u.nombre, u.apellido, u.correo, u.estado,
               r.id AS rol_id, r.nombre AS rol_nombre
        FROM public.usuarios u
        JOIN public.usuario_empresa ue
          ON ue.usuario_id = u.id
         AND ue.empresa_id = ${empresaActivaId}::uuid
         AND ue.estado = true
        JOIN public.roles r ON r.id = ue.rol_id
        WHERE u.estado = true
          AND lower(r.nombre) IN ('gerente','supervisor','asistente')
        ORDER BY CASE lower(r.nombre)
          WHEN 'gerente' THEN 1
          WHEN 'supervisor' THEN 2
          WHEN 'asistente' THEN 3
          ELSE 4 END,
          u.nombre, u.apellido
      `);

      res.json(rowsOf(result));
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/caja-administrativa/movimiento", requireAuth, async (req: AuthRequest, res) => {
    try {
      const ctx = await requireEmpresaContext(req, res);
      if (!ctx) return;
      const { current, empresaActivaId } = ctx;

      if (!cajaAdminRole(current)) return res.status(403).json({ error: "No autorizado." });

      const caja = await getCajaAdmin(empresaActivaId);
      if (!caja) return res.status(404).json({ error: "Primero debe activarse la caja administrativa." });

      const tipo = String(req.body?.tipo || "").trim().toUpperCase();
      const concepto = String(req.body?.concepto || "").trim();
      const montoRaw = Number(req.body?.montoBs);
      const monto = Math.round(montoRaw * 100) / 100;

      if (!["INGRESO","EGRESO","DEVOLUCION","AJUSTE","APERTURA"].includes(tipo)) {
        return res.status(400).json({ error: "Tipo de movimiento no permitido." });
      }
      if (!concepto || !Number.isFinite(monto) || monto <= 0) {
        return res.status(400).json({ error: "Concepto y monto positivo son obligatorios." });
      }

      const rendicionId = nullable(req.body?.rendicionId);
      const turnoId = nullable(req.body?.turnoId);
      if ((rendicionId && !isUuid(String(rendicionId))) || (turnoId && !isUuid(String(turnoId)))) {
        return res.status(400).json({ error: "Identificador de rendicion o turno no valido." });
      }

      const result = await db.transaction(async (tx: any) => {
        const currentCaja = firstOf(await tx.execute(sql`
          SELECT *
          FROM public.flotaia_cajas_administrativas
          WHERE id = ${caja.id}::uuid
            AND empresa_id = ${empresaActivaId}::uuid
            AND estado = 'ACTIVA'
          FOR UPDATE
        `));
        if (!currentCaja) throw new Error("La caja ya no esta activa.");

        if (!currentCaja.custodio_usuario_id) {
          throw new Error("La caja no tiene custodio asignado.");
        }

        if (String(current.id) !== String(currentCaja.custodio_usuario_id)) {
          throw new Error("Solo el custodio actual puede registrar movimientos operativos.");
        }

        const saldoAnterior = Number(currentCaja.saldo_actual_bs);
        if (tipo === "EGRESO" && saldoAnterior < monto) {
          throw new Error("Saldo insuficiente en la caja administrativa.");
        }

        const saldoPosterior = tipo === "EGRESO"
          ? saldoAnterior - monto
          : saldoAnterior + monto;

        const row = firstOf(await tx.execute(sql`
          UPDATE public.flotaia_cajas_administrativas
          SET saldo_actual_bs = ${saldoPosterior},
              updated_at = now()
          WHERE id = ${currentCaja.id}::uuid
            AND estado = 'ACTIVA'
          RETURNING *
        `));

        const movimiento = firstOf(await tx.execute(sql`
          INSERT INTO public.flotaia_caja_admin_movimientos
            (caja_id, empresa_id, tipo, concepto, monto_bs,
             saldo_anterior_bs, saldo_posterior_bs, registrado_por, custodio_usuario_id,
             rendicion_id, turno_id, comprobante_url, motivo)
          VALUES
            (${currentCaja.id}::uuid, ${empresaActivaId}::uuid, ${tipo}, ${concepto},
             ${monto}, ${saldoAnterior}, ${saldoPosterior},
             ${current.id}::uuid, ${currentCaja.custodio_usuario_id}::uuid,
             ${rendicionId}::uuid,
             ${turnoId}::uuid,
             ${nullable(req.body?.comprobanteUrl)},
             ${nullable(req.body?.motivo)})
          RETURNING *
        `));

        return { caja: row, movimiento };
      });

      await logAudit(
        req.user?.email || "System",
        `Movimiento de caja administrativa: ${tipo}`,
        "Caja Administrativa",
        req,
        { usuarioId: current.id, empresaId: empresaActivaId, authUserId: req.user?.uid, detalles: result.movimiento }
      );

      res.status(201).json(result);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/caja-administrativa/custodio", requireAuth, async (req: AuthRequest, res) => {
    try {
      const ctx = await requireEmpresaContext(req, res);
      if (!ctx) return;
      const { current, empresaActivaId } = ctx;

      if (!cajaAdminManager(current)) return res.status(403).json({ error: "Solo Gerente o Propietario puede asignar el custodio inicial." });

      const caja = await getCajaAdmin(empresaActivaId);
      if (!caja) return res.status(404).json({ error: "No existe caja administrativa activa." });

      const custodioId = String(req.body?.custodioUsuarioId || "").trim();
      const motivo = String(req.body?.motivo || "").trim();
      if (!custodioId || !motivo) return res.status(400).json({ error: "Custodio y motivo son obligatorios." });
      if (!isUuid(custodioId)) return res.status(400).json({ error: "Identificador de custodio no valido." });

      const custodio = await getCajaAdminUser(custodioId, empresaActivaId);
      if (!custodio) return res.status(403).json({ error: "El custodio no es un usuario administrativo activo de esta empresa." });

      const row = firstOf(await db.execute(sql`
        UPDATE public.flotaia_cajas_administrativas
        SET custodio_usuario_id = ${custodioId}::uuid,
            updated_at = now()
        WHERE id = ${caja.id}::uuid
          AND estado = 'ACTIVA'
          AND custodio_usuario_id IS NULL
        RETURNING *
      `));

      if (!row) return res.status(409).json({ error: "La caja ya tiene custodio. Use transferencia o Control Maestro." });

      await logAudit(
        req.user?.email || "System",
        "Asignacion inicial de custodio de caja",
        "Caja Administrativa",
        req,
        { usuarioId: current.id, empresaId: empresaActivaId, authUserId: req.user?.uid, detalles: { cajaId: caja.id, custodioId, motivo } }
      );

      res.status(201).json(row);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/caja-administrativa/transferir", requireAuth, async (req: AuthRequest, res) => {
    try {
      const ctx = await requireEmpresaContext(req, res);
      if (!ctx) return;
      const { current, empresaActivaId } = ctx;

      if (!cajaAdminRole(current)) return res.status(403).json({ error: "No autorizado." });

      const caja = await getCajaAdmin(empresaActivaId);
      if (!caja) return res.status(404).json({ error: "No existe caja administrativa activa." });
      if (!caja.custodio_usuario_id) return res.status(400).json({ error: "La caja todavía no tiene custodio asignado." });

      const destinoId = String(req.body?.custodioDestinoId || "").trim();
      const motivo = String(req.body?.motivo || "").trim();
      if (!destinoId || !motivo) return res.status(400).json({ error: "Custodio destino y motivo son obligatorios." });
      if (!isUuid(destinoId)) return res.status(400).json({ error: "Identificador de custodio destino no valido." });

      const origenId = String(caja.custodio_usuario_id);
      const puedeForzar = cajaAdminManager(current);
      if (String(current.id) !== origenId && !puedeForzar) {
        return res.status(403).json({ error: "Solo el custodio actual o un Gerente/Propietario puede transferir la caja." });
      }
      if (origenId === destinoId) return res.status(400).json({ error: "El custodio destino debe ser diferente." });

      const destino = await getCajaAdminUser(destinoId, empresaActivaId);
      if (!destino) return res.status(403).json({ error: "El custodio destino no es un usuario administrativo activo de esta empresa." });

      const monto = Number(caja.saldo_actual_bs);
      const tipoTransferencia = puedeForzar && String(current.id) !== origenId
        ? "RECUPERACION_MAESTRA"
        : "TRANSFERENCIA";

      const result = await db.transaction(async (tx: any) => {
        const updated = firstOf(await tx.execute(sql`
          UPDATE public.flotaia_cajas_administrativas
          SET custodio_usuario_id = ${destinoId}::uuid,
              updated_at = now()
          WHERE id = ${caja.id}::uuid
            AND estado = 'ACTIVA'
            AND custodio_usuario_id = ${origenId}::uuid
          RETURNING *
        `));
        if (!updated) throw new Error("La caja cambia de custodio durante la operacion. Reintente.");

        const transfer = firstOf(await tx.execute(sql`
          INSERT INTO public.flotaia_caja_admin_transferencias
            (caja_id, empresa_id, custodio_origen_id, custodio_destino_id,
             monto_bs, tipo, motivo, registrado_por)
          VALUES
            (${caja.id}::uuid, ${empresaActivaId}::uuid,
             ${origenId}::uuid, ${destinoId}::uuid,
             ${monto}, ${tipoTransferencia}, ${motivo}, ${current.id}::uuid)
          RETURNING *
        `));

        return { updated, transfer };
      });

      await logAudit(
        req.user?.email || "System",
        tipoTransferencia === "RECUPERACION_MAESTRA" ? "Recuperacion maestra de custodia" : "Transferencia de custodia",
        "Caja Administrativa",
        req,
        { usuarioId: current.id, empresaId: empresaActivaId, authUserId: req.user?.uid, detalles: result.transfer }
      );

      res.json(result);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/caja-administrativa/control-maestro", requireAuth, async (req: AuthRequest, res) => {
    try {
      const ctx = await requireEmpresaContext(req, res);
      if (!ctx) return;
      const { current, empresaActivaId } = ctx;

      if (!cajaAdminManager(current)) return res.status(403).json({ error: "Control Maestro exclusivo para Gerente/Propietario." });

      const caja = await getCajaAdmin(empresaActivaId);
      if (!caja) return res.status(404).json({ error: "No existe caja administrativa activa." });

      const destinoId = String(req.body?.custodioDestinoId || "").trim();
      const motivo = String(req.body?.motivo || "").trim();
      if (!destinoId || !motivo) return res.status(400).json({ error: "Destino y motivo son obligatorios." });
      if (!isUuid(destinoId)) return res.status(400).json({ error: "Identificador de custodio destino no valido." });

      const destino = await getCajaAdminUser(destinoId, empresaActivaId);
      if (!destino) return res.status(403).json({ error: "El destino no es un administrativo activo de esta empresa." });
      if (String(caja.custodio_usuario_id || "") === destinoId) {
        return res.status(400).json({ error: "El usuario ya es custodio actual." });
      }
      if (!caja.custodio_usuario_id) {
        return res.status(400).json({ error: "No existe custodio actual para recuperar." });
      }

      const result = await db.transaction(async (tx: any) => {
        const updated = firstOf(await tx.execute(sql`
          UPDATE public.flotaia_cajas_administrativas
          SET custodio_usuario_id = ${destinoId}::uuid,
              updated_at = now()
          WHERE id = ${caja.id}::uuid
            AND estado = 'ACTIVA'
              AND custodio_usuario_id = ${caja.custodio_usuario_id}::uuid
          RETURNING *
        `));
        if (!updated) {
           throw new Error("La caja cambió de custodio o ya no está activa. Actualice la información e intente nuevamente.");
        }

        const transfer = firstOf(await tx.execute(sql`
          INSERT INTO public.flotaia_caja_admin_transferencias
            (caja_id, empresa_id, custodio_origen_id, custodio_destino_id,
             monto_bs, tipo, motivo, registrado_por)
          VALUES
            (${caja.id}::uuid, ${empresaActivaId}::uuid,
             ${caja.custodio_usuario_id}::uuid, ${destinoId}::uuid,
             ${Number(caja.saldo_actual_bs)}, 'RECUPERACION_MAESTRA',
             ${motivo}, ${current.id}::uuid)
          RETURNING *
        `));

        return { updated, transfer };
      });

      await logAudit(
        req.user?.email || "System",
        "Control Maestro: recuperacion de custodia",
        "Caja Administrativa",
        req,
        { usuarioId: current.id, empresaId: empresaActivaId, authUserId: req.user?.uid, detalles: result.transfer }
      );

      res.json(result);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // FLOTAIA Operacion 1.0: Turnos + Combustible + Rendiciones + GPS
  registerOperationalRoutes(app, {
    db,
    sql,
    requireAuth,
    getCurrentUser,
    logAudit,
    rowsOf,
    firstOf,
    nullable,
  });

  registerWeeklyLiquidationRoutes(app, {
    db,
    sql,
    requireAuth,
    getCurrentUser,
    logAudit,
    rowsOf,
    firstOf,
    nullable,
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();