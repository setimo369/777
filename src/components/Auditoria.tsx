import React, { useState } from "react";
import { Search, ShieldAlert, ShieldCheck, Terminal, Calendar, Clock, Monitor, RefreshCw, X } from "lucide-react";
import { AuditoriaLog } from "../types.ts";

interface AuditoriaProps {
  logs: AuditoriaLog[];
  isLoading: boolean;
  onRefresh: () => Promise<void>;
}

export default function Auditoria({ logs, isLoading, onRefresh }: AuditoriaProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedModulo, setSelectedModulo] = useState("Todos");

  const modulosDisponibles = ["Todos", "Autenticación", "Empresas", "Usuarios", "Conductores", "Vehículos", "Asignaciones", "Documentos"];

  const filteredLogs = logs.filter((log) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      String(log.usuario ?? "").toLowerCase().includes(q) ||
      String(log.accion ?? "").toLowerCase().includes(q) ||
      String(log.ip ?? "").toLowerCase().includes(q);

    const matchesModulo = selectedModulo === "Todos" || log.modulo === selectedModulo;

    return matchesSearch && matchesModulo;
  });

  return (
    <div className="space-y-6" id="auditoria-container">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-black text-[#1A1A1A] uppercase tracking-tight flex items-center gap-2">
            <Terminal className="w-6 h-6 text-[#FF6321]" />
            Auditoría de Acciones Real
          </h1>
          <p className="text-slate-500 text-xs mt-1">
            Registro inalterable y automático de todas las operaciones realizadas en la plataforma FLOTAIA.
          </p>
        </div>
        <button
          onClick={onRefresh}
          disabled={isLoading}
          className="bg-slate-50 hover:bg-slate-100 border-2 border-black text-[#1A1A1A] font-black uppercase tracking-wider text-xs px-4 py-2.5 flex items-center gap-1.5 transition-colors cursor-pointer"
          id="btn-refrescar-auditoria"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          Actualizar Bitácora
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between">
        <div className="flex bg-white border-2 border-black px-3 py-2 items-center gap-2 max-w-md flex-1 shadow-sm">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por usuario, acción o IP..."
            className="bg-transparent border-none text-sm text-[#1A1A1A] w-full focus:outline-none placeholder-slate-400 font-medium"
            id="input-buscar-auditoria"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery("")} className="text-slate-400 hover:text-[#1A1A1A]">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Modules Pill Filters */}
        <div className="flex flex-wrap gap-2">
          {modulosDisponibles.map((mod) => (
            <button
              key={mod}
              onClick={() => setSelectedModulo(mod)}
              className={`px-3 py-1.5 text-xs font-black font-mono border-2 transition-all cursor-pointer uppercase tracking-wider ${
                selectedModulo === mod
                  ? "bg-[#FF6321] text-white border-[#FF6321]"
                  : "bg-white border-black text-[#1A1A1A] hover:bg-slate-100"
              }`}
            >
              {mod}
            </button>
          ))}
        </div>
      </div>

      {/* Bitacora Table */}
      <div className="bg-white border-2 border-black overflow-hidden shadow-sm">
        <div className="overflow-x-auto max-h-[600px]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-black bg-slate-50 text-xs text-[#1A1A1A] uppercase tracking-wider font-mono font-black">
                <th className="px-5 py-4">ID</th>
                <th className="px-5 py-4">Usuario</th>
                <th className="px-5 py-4">Acción Realizada</th>
                <th className="px-5 py-4">Módulo</th>
                <th className="px-5 py-4">Fecha y Hora</th>
                <th className="px-5 py-4">Dirección IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-500 font-bold uppercase">
                    No se registran eventos en la bitácora con los criterios de búsqueda.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-4 font-mono text-xs text-slate-400 font-bold">#{log.id}</td>
                    <td className="px-5 py-4 font-black text-[#1A1A1A] max-w-[150px] truncate uppercase">{log.usuario}</td>
                    <td className="px-5 py-4 text-slate-700">
                      <div className="flex items-center gap-1.5 font-medium">
                        <ShieldCheck className="w-4.5 h-4.5 text-emerald-600 shrink-0" />
                        <span>{log.accion}</span>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <span className="text-[10px] bg-slate-100 border border-slate-200 text-slate-700 font-mono font-bold uppercase tracking-wider px-2 py-0.5">
                        {log.modulo}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-xs">
                      <div className="flex flex-col text-slate-500 font-mono font-bold uppercase">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          {log.fecha}
                        </span>
                        <span className="flex items-center gap-1 mt-0.5 text-slate-400">
                          <Clock className="w-3 h-3 text-slate-400" />
                          {log.hora}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-xs font-mono text-slate-400 font-bold">
                      <div className="flex items-center gap-1">
                        <Monitor className="w-3.5 h-3.5 text-slate-400" />
                        <span>{log.ip}</span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

