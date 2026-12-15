import React from "react";
import { motion } from "motion/react";
import {
  Users,
  Car,
  FileText,
  AlertTriangle,
  CheckCircle,
  Clock,
  ArrowRight,
  TrendingUp,
} from "lucide-react";
import { Conductor, Vehiculo, Usuario, Documento } from "../types.ts";

interface DashboardProps {
  conductores: Conductor[];
  vehiculos: Vehiculo[];
  usuarios: Usuario[];
  documentos: Documento[];
  onNavigate: (tab: string) => void;
}

export default function Dashboard({
  conductores,
  vehiculos,
  usuarios,
  documentos,
  onNavigate,
}: DashboardProps) {
  // Calculations based on real database data
  const totalConductores = conductores.length;
  const conductoresActivos = conductores.filter((c) => c.estado === "Activo").length;
  const conductoresSuspendidos = conductores.filter((c) => c.estado === "Suspendido").length;

  const totalVehiculos = vehiculos.length;
  const vehiculosActivos = vehiculos.filter((v) => v.estado === "Activo").length;

  const totalUsuarios = usuarios.length;
  const usuariosActivos = usuarios.filter((u) => u.estado === "Activo").length;

  const totalDocs = documentos.length;

  // Alerts calculations (expiration checking)
  const today = new Date();
  const alertThresholdDays = 30;

  const alerts: {
    id: string;
    tipo: "licencia" | "documento";
    nombre: string;
    vencimiento: string;
    diasRestantes: number;
    estado: "vencido" | "por_vencer";
  }[] = [];

  // Check driver licenses
  conductores.forEach((c) => {
    if (c.vencimientoLicencia) {
      const vDate = new Date(c.vencimientoLicencia);
      const diffTime = vDate.getTime() - today.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays <= alertThresholdDays) {
        alerts.push({
          id: `lic-${c.id}`,
          tipo: "licencia",
          nombre: `Licencia de Conductor: ${c.nombre}`,
          vencimiento: c.vencimientoLicencia,
          diasRestantes: diffDays,
          estado: diffDays < 0 ? "vencido" : "por_vencer",
        });
      }
    }
  });

  // Check documents
  documentos.forEach((d) => {
    if (d.fechaVencimiento) {
      const vDate = new Date(d.fechaVencimiento);
      const diffTime = vDate.getTime() - today.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays <= alertThresholdDays) {
        alerts.push({
          id: `doc-${d.id}`,
          tipo: "documento",
          nombre: `${d.tipo}: ${d.nombre}`,
          vencimiento: d.fechaVencimiento,
          diasRestantes: diffDays,
          estado: diffDays < 0 ? "vencido" : "por_vencer",
        });
      }
    }
  });

  // Sort alerts: expired first, then closest to expire
  alerts.sort((a, b) => a.diasRestantes - b.diasRestantes);

  return (
    <div className="space-y-8" id="dashboard-container">
      {/* Upper Brand Welcome Banner */}
      <div className="bg-[#1A1A1A] text-white border-b-4 border-[#FF6321] p-6 md:p-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 shadow-md">
        <div>
          <span className="text-[#FF6321] font-mono text-xs font-black tracking-widest uppercase">NÚCLEO OPERATIVO ACTIVADO</span>
          <h1 className="text-3xl font-black tracking-tight mt-1 uppercase">FLOTAIA Enterprise™</h1>
          <p className="text-white/70 text-sm mt-1 max-w-xl font-medium">
            Control integrado de flotas bajo la metodología SETII™. Gestión en tiempo real de conductores, vehículos, asignaciones y documentación de auditoría inalterable.
          </p>
        </div>
        <div className="flex gap-3">
          <div className="bg-white/5 border border-white/10 px-4 py-3 text-center min-w-[100px]">
            <div className="text-2xl font-mono font-bold text-[#FF6321]">{totalConductores}</div>
            <div className="text-[10px] text-white/40 uppercase tracking-widest mt-1 font-bold">Conductores</div>
          </div>
          <div className="bg-white/5 border border-white/10 px-4 py-3 text-center min-w-[100px]">
            <div className="text-2xl font-mono font-bold text-white">{totalVehiculos}</div>
            <div className="text-[10px] text-white/40 uppercase tracking-widest mt-1 font-bold">Vehículos</div>
          </div>
        </div>
      </div>

      {/* KPI Bento Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Card 1: Conductores */}
        <motion.div
          whileHover={{ y: -2 }}
          className="bg-white p-6 border-b-4 border-[#FF6321] shadow-sm cursor-pointer flex flex-col justify-between h-[160px] transition-transform duration-200"
          onClick={() => onNavigate("conductores")}
          id="kpi-conductores"
        >
          <div className="flex justify-between items-start">
            <div className="text-[10px] font-black uppercase text-slate-400 mb-1">Conductores</div>
            <div className="p-2 bg-slate-100 text-[#1A1A1A]">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="text-4xl font-black tracking-tighter text-[#1A1A1A]">{totalConductores}</div>
          <div className="text-[10px] text-slate-500 font-bold mt-2 flex justify-between">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
              {conductoresActivos} Activos
            </span>
            <span className="flex items-center gap-1 text-[#FF6321]">
              <span className="w-2 h-2 rounded-full bg-[#FF6321] inline-block"></span>
              {conductoresSuspendidos} Suspendidos
            </span>
          </div>
        </motion.div>

        {/* Card 2: Vehículos */}
        <motion.div
          whileHover={{ y: -2 }}
          className="bg-white p-6 border-b-4 border-[#1A1A1A] shadow-sm cursor-pointer flex flex-col justify-between h-[160px] transition-transform duration-200"
          onClick={() => onNavigate("vehiculos")}
          id="kpi-vehiculos"
        >
          <div className="flex justify-between items-start">
            <div className="text-[10px] font-black uppercase text-slate-400 mb-1">Flota Operativa</div>
            <div className="p-2 bg-slate-100 text-[#1A1A1A]">
              <Car className="w-5 h-5" />
            </div>
          </div>
          <div className="text-4xl font-black tracking-tighter text-[#1A1A1A]">{totalVehiculos}</div>
          <div className="text-[10px] text-slate-500 font-bold mt-2 flex justify-between">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
              {vehiculosActivos} Operativos
            </span>
            <span>{totalVehiculos - vehiculosActivos} Fuera de Serv.</span>
          </div>
        </motion.div>

        {/* Card 3: Usuarios Activos */}
        <motion.div
          whileHover={{ y: -2 }}
          className="bg-white p-6 border-b-4 border-[#1A1A1A] shadow-sm cursor-pointer flex flex-col justify-between h-[160px] transition-transform duration-200"
          onClick={() => onNavigate("usuarios")}
          id="kpi-usuarios"
        >
          <div className="flex justify-between items-start">
            <div className="text-[10px] font-black uppercase text-slate-400 mb-1">Auditoría (24h)</div>
            <div className="p-2 bg-slate-100 text-[#1A1A1A]">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="text-4xl font-black tracking-tighter text-[#1A1A1A]">{usuariosActivos}</div>
          <div className="text-[10px] text-emerald-600 font-bold mt-2 flex justify-between items-center">
            <span>Total: {totalUsuarios}</span>
            <span className="text-emerald-600 flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5" /> Normal
            </span>
          </div>
        </motion.div>

        {/* Card 4: Documentos Cargados */}
        <motion.div
          whileHover={{ y: -2 }}
          className="bg-white p-6 border-b-4 border-slate-200 shadow-sm cursor-pointer flex flex-col justify-between h-[160px] transition-transform duration-200"
          onClick={() => onNavigate("documentos")}
          id="kpi-documentos"
        >
          <div className="flex justify-between items-start">
            <div className="text-[10px] font-black uppercase text-slate-400 mb-1">Documentos Cloud</div>
            <div className="p-2 bg-slate-100 text-[#1A1A1A]">
              <FileText className="w-5 h-5" />
            </div>
          </div>
          <div className="text-4xl font-black tracking-tighter text-[#1A1A1A]">{totalDocs}</div>
          <div className="text-[10px] text-slate-500 font-bold mt-2 flex justify-between">
            <span>Almacenamiento Real</span>
            <span className="text-[#FF6321] font-mono font-bold">DB SECURE</span>
          </div>
        </motion.div>
      </div>

      {/* Main Grid: Left column Alerts, Right column shortcuts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Alerts Center (Real Database Expiration Alerts) */}
        <div className="lg:col-span-2 bg-white border border-slate-200 p-6 shadow-sm flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-[#FF6321]" />
              <h2 className="font-black text-sm uppercase tracking-widest text-[#1A1A1A]">Alertas Próximas y Vencimientos</h2>
            </div>
            <span className="bg-[#FF6321]/10 text-[#FF6321] border border-[#FF6321]/20 text-[10px] px-2.5 py-0.5 font-mono font-black uppercase">
              {alerts.length} Alertas Activas
            </span>
          </div>

          {alerts.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
              <div className="p-4 bg-slate-50 border border-slate-100 rounded-full text-emerald-500 mb-3">
                <CheckCircle className="w-8 h-8" />
              </div>
              <p className="text-[#1A1A1A] font-black uppercase tracking-tight text-sm">No hay alertas activas</p>
              <p className="text-slate-500 text-xs mt-1">Todos los documentos y licencias están vigentes por más de 30 días.</p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[350px] overflow-y-auto pr-1">
              {alerts.map((alert) => (
                <div
                  key={alert.id}
                  className={`border-2 p-4 flex items-center justify-between gap-4 transition-all ${
                    alert.estado === "vencido"
                      ? "bg-red-50/50 border-red-200 text-red-900"
                      : "bg-amber-50/50 border-amber-200 text-amber-900"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`p-2 rounded ${
                        alert.estado === "vencido" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-[#1A1A1A] leading-snug uppercase tracking-tight">{alert.nombre}</h4>
                      <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5 font-mono">
                        <Clock className="w-3.5 h-3.5" /> Vence: {alert.vencimiento}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    {alert.estado === "vencido" ? (
                      <span className="inline-block bg-red-100 border-2 border-red-300 text-red-800 text-[10px] uppercase font-black tracking-wider px-2 py-1">
                        Vencido ({Math.abs(alert.diasRestantes)}d)
                      </span>
                    ) : (
                      <span className="inline-block bg-amber-100 border-2 border-amber-300 text-amber-800 text-[10px] uppercase font-black tracking-wider px-2 py-1">
                        Faltan {alert.diasRestantes} días
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Operations Sidebar */}
        <div className="bg-[#1A1A1A] text-white border border-black p-6 shadow-md flex flex-col justify-between">
          <div>
            <h2 className="font-black text-sm uppercase tracking-widest text-[#FF6321] border-b border-white/10 pb-4 mb-4">
              Ecosistema SETII CLOUD™
            </h2>
            <p className="text-xs text-white/70 leading-relaxed font-medium">
              La arquitectura de FLOTAIA Enterprise está acoplada al núcleo SETII™. Todo el flujo de datos se valida mediante firmas internas.
            </p>

            <div className="space-y-3 mt-5">
              {[
                { name: "SETII ID™", desc: "Núcleo de identidad federada" },
                { name: "SETII Passport™", desc: "Licencias y credenciales globales" },
                { name: "SETII Data Core™", desc: "Almacenamiento PostgreSQL cifrado" },
                { name: "SETII Drive™", desc: "Custodia documental inalterable" },
              ].map((m, idx) => (
                <div key={idx} className="flex items-start gap-2.5 p-2.5 bg-white/5 border border-white/10">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FF6321] mt-1.5 shrink-0"></span>
                  <div>
                    <h4 className="text-xs font-mono font-bold text-white">{m.name}</h4>
                    <p className="text-[10px] text-white/50 mt-0.5">{m.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
