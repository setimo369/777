import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// 1. empresas
export const empresas = pgTable("empresas", {
  id: serial("id").primaryKey(),
  nombre: text("nombre").notNull(),
  nit: text("nit").notNull(),
  ciudad: text("ciudad").notNull(),
  direccion: text("direccion").notNull(),
  estado: text("estado").notNull().default("Activo"), // 'Activo' | 'Inactivo'
  fechaRegistro: timestamp("fecha_registro").defaultNow().notNull(),
});

// 2. usuarios
export const usuarios = pgTable("usuarios", {
  id: text("id").primaryKey(), // Firebase Auth uid
  setiiId: text("setii_id").notNull(),
  nombre: text("nombre").notNull(),
  apellido: text("apellido").notNull(),
  correo: text("correo").notNull(),
  telefono: text("telefono").notNull(),
  rol: text("rol").notNull(), // 'Propietario' | 'Gerente' | 'Asistente' | 'Supervisor' | 'Conductor'
  empresaId: integer("empresa_id").references(() => empresas.id),
  estado: text("estado").notNull().default("Activo"), // 'Activo' | 'Inactivo'
  fechaCreacion: timestamp("fecha_creacion").defaultNow().notNull(),
});

// 3. conductores
export const conductores = pgTable("conductores", {
  id: serial("id").primaryKey(),
  codigo: text("codigo").notNull(),
  nombre: text("nombre").notNull(),
  ci: text("ci").notNull(),
  telefono: text("telefono").notNull(),
  licencia: text("licencia").notNull(),
  categoria: text("categoria").notNull(),
  vencimientoLicencia: text("vencimiento_licencia").notNull(), // text as YYYY-MM-DD
  estado: text("estado").notNull().default("Activo"), // 'Activo' | 'Suspendido' | 'Inactivo'
  empresaId: integer("empresa_id").references(() => empresas.id).notNull(),
  usuarioId: text("usuario_id").references(() => usuarios.id), // Link to user account
});

// 4. vehiculos
export const vehiculos = pgTable("vehiculos", {
  id: serial("id").primaryKey(),
  codigo: text("codigo").notNull(),
  placa: text("placa").notNull(),
  marca: text("marca").notNull(),
  modelo: text("modelo").notNull(),
  anio: integer("anio").notNull(),
  combustible: text("combustible").notNull(), // 'Gasolina' | 'Diésel' | 'Gas' | 'Eléctrico'
  kilometraje: integer("kilometraje").notNull(),
  estado: text("estado").notNull().default("Activo"), // 'Activo' | 'Inactivo'
  empresaId: integer("empresa_id").references(() => empresas.id).notNull(),
});

// 5. asignaciones
export const asignaciones = pgTable("asignaciones", {
  id: serial("id").primaryKey(),
  conductorId: integer("conductor_id").references(() => conductores.id).notNull(),
  vehiculoId: integer("vehiculo_id").references(() => vehiculos.id).notNull(),
  fechaInicio: timestamp("fecha_inicio").defaultNow().notNull(),
  fechaFin: timestamp("fecha_fin"),
  estado: text("estado").notNull().default("Activo"), // 'Activo' | 'Finalizado'
});

// 6. documentos
export const documentos = pgTable("documentos", {
  id: serial("id").primaryKey(),
  tipo: text("tipo").notNull(), // 'SOAT' | 'Licencia' | 'Contrato' | 'Inspección'
  nombre: text("nombre").notNull(),
  archivo: text("archivo").notNull(), // URL or file path or base64
  fechaEmision: text("fecha_emision").notNull(),
  fechaVencimiento: text("fecha_vencimiento").notNull(),
  empresaId: integer("empresa_id").references(() => empresas.id).notNull(),
  usuarioId: text("usuario_id").references(() => usuarios.id).notNull(),
});

// 7. auditoria
export const auditoria = pgTable("auditoria", {
  id: serial("id").primaryKey(),
  usuario: text("usuario").notNull(), // correo or uid
  accion: text("accion").notNull(),
  modulo: text("modulo").notNull(),
  fecha: text("fecha").notNull(), // YYYY-MM-DD
  hora: text("hora").notNull(), // HH:MM:SS
  ip: text("ip").notNull(),
});

// Relations
export const empresasRelations = relations(empresas, ({ many }) => ({
  usuarios: many(usuarios),
  conductores: many(conductores),
  vehiculos: many(vehiculos),
  documentos: many(documentos),
}));

export const usuariosRelations = relations(usuarios, ({ one, many }) => ({
  empresa: one(empresas, {
    fields: [usuarios.empresaId],
    references: [empresas.id],
  }),
  conductores: many(conductores),
  documentos: many(documentos),
}));

export const conductoresRelations = relations(conductores, ({ one, many }) => ({
  empresa: one(empresas, {
    fields: [conductores.empresaId],
    references: [empresas.id],
  }),
  usuario: one(usuarios, {
    fields: [conductores.usuarioId],
    references: [usuarios.id],
  }),
  asignaciones: many(asignaciones),
}));

export const vehiculosRelations = relations(vehiculos, ({ one, many }) => ({
  empresa: one(empresas, {
    fields: [vehiculos.empresaId],
    references: [empresas.id],
  }),
  asignaciones: many(asignaciones),
}));

export const asignacionesRelations = relations(asignaciones, ({ one }) => ({
  conductor: one(conductores, {
    fields: [asignaciones.conductorId],
    references: [conductores.id],
  }),
  vehiculo: one(vehiculos, {
    fields: [asignaciones.vehiculoId],
    references: [vehiculos.id],
  }),
}));

export const documentosRelations = relations(documentos, ({ one }) => ({
  empresa: one(empresas, {
    fields: [documentos.empresaId],
    references: [empresas.id],
  }),
  usuario: one(usuarios, {
    fields: [documentos.usuarioId],
    references: [usuarios.id],
  }),
}));
