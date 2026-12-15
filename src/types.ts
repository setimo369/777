export interface Empresa {
  id: string;
  nombre: string;
  nit: string;
  ciudad: string;
  direccion: string;
  estado: string; // 'Activo' | 'Inactivo'
  fechaRegistro: string;
  nombreComercial?: string;
  telefono?: string;
  correo?: string;
  pais?: string;
  zonaHoraria?: string;
}

export interface Usuario {
  id: string; // UUID técnico de PostgreSQL
  setiiId: string; // Identificador funcional SETII
  nombre: string;
  apellido: string;
  correo: string;
  telefono: string;
  rol: 'Propietario' | 'Gerente' | 'Asistente' | 'Supervisor' | 'Conductor';
  empresaId: string | null; // UUID de public.empresas
  esGlobal?: boolean; // true = rol global SETII, false/undefined = contexto empresa
  estado: string; // 'Activo' | 'Inactivo'
  fechaCreacion: string;
}

export interface Conductor {  id: string;
  codigo: string;
  nombre: string;
  ci: string;
  telefono: string;
  licencia: string;
  categoria: string;
  vencimientoLicencia: string;
  estado: string; // 'Activo' | 'Suspendido' | 'Inactivo'
  empresaId: string;
  usuarioId: string | null;
  tipoConductor?: "Titular" | "Reemplazo";
}

export interface Vehiculo {
  id: string;
  codigo: string;
  placa: string;
  marca: string;
  modelo: string;
  anio: number;
  combustible: string;
  kilometraje: number;
  estado: string; // 'Activo' | 'Inactivo'
  empresaId: string;
}

export interface Asignacion {
  id: string;
  conductorId: string;
  vehiculoId: string;
  fechaInicio: string;
  fechaFin: string | null;
  activo?: boolean | null;
  estado: string; // 'Activo' | 'Finalizado'
  empresaId: string;
  createdAt?: string | null;
  updatedAt?: string | null;
  conductorNombre?: string | null;
  vehiculoPlaca?: string | null;
}

export interface Documento {
  id: number;
  tipo: string;
  nombre: string;
  archivo: string; // Base64 data url
  fechaEmision: string;
  fechaVencimiento: string;
  empresaId: string;
  usuarioId: string;
}

export interface AuditoriaLog {
  id: number;
  usuario: string;
  accion: string;
  modulo: string;
  fecha: string;
  hora: string;
  ip: string;
}






