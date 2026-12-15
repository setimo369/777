import React, { useState } from "react";
import { Plus, User, Car, Calendar, XCircle, Clock, RefreshCw, X, AlertCircle } from "lucide-react";
import { Asignacion, Conductor, Vehiculo } from "../types.ts";

interface AsignacionesProps {
  asignaciones: Asignacion[];
  conductores: Conductor[];
  vehiculos: Vehiculo[];
  onCreate: (conductorId: string, vehiculoId: string) => Promise<void>;
  onFinalizar: (id: string) => Promise<void>;
  isLoading: boolean;
  userRole: string;
}

export default function Asignaciones({
  asignaciones,
  conductores,
  vehiculos,
  onCreate,
  onFinalizar,
  isLoading,
  userRole,
}: AsignacionesProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [conductorId, setConductorId] = useState("");
  const [vehiculoId, setVehiculoId] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // Finalizar asignación: confirmación previa y manejo de errores en pantalla.
  const [confirmAsig, setConfirmAsig] = useState<Asignacion | null>(null);
  const [finalizandoId, setFinalizandoId] = useState<string | null>(null);
  const [pageError, setPageError] = useState("");

  const handleOpenCreate = () => {
    setConductorId("");
    setVehiculoId("");
    setErrorMsg("");
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!conductorId || !vehiculoId) {
      setErrorMsg("Debe seleccionar un conductor y un vehículo");
      return;
    }

    try {
      await onCreate(conductorId, vehiculoId);
      setIsModalOpen(false);
    } catch (err: any) {
      setErrorMsg(err.message || "Error al crear asignación");
    }
  };

  const handleConfirmFinalizar = async () => {
    if (!confirmAsig) return;

    setFinalizandoId(String(confirmAsig.id));
    setPageError("");

    try {
      await onFinalizar(confirmAsig.id);
    } catch (err: any) {
      setPageError(err?.message || "No se pudo finalizar la asignación");
    } finally {
      setFinalizandoId(null);
      setConfirmAsig(null);
    }
  };

  const activeAssignments = asignaciones.filter((a) => String(a.estado || "").toLowerCase() === "activo");
  const completedAssignments = asignaciones.filter((a) => String(a.estado || "").toLowerCase() === "finalizado");

  // Find available conductors and vehicles (not currently active)
  const availableConductores = conductores.filter((c) => {
    if (String(c.estado || "").toLowerCase() !== "activo") return false;
    const isAssigned = activeAssignments.some((a) => a.conductorId === c.id);
    return !isAssigned;
  });

  const availableVehiculos = vehiculos.filter((v) => {
    if (String(v.estado || "").toLowerCase() !== "activo") return false;
    const isAssigned = activeAssignments.some((a) => a.vehiculoId === v.id);
    return !isAssigned;
  });

  const formatDateTime = (dateStr: string | null) => {
    if (!dateStr) return "-";

    // Las fechas sin hora (YYYY-MM-DD) se muestran tal cual, sin convertir de zona horaria,
    // para evitar que aparezcan un día antes.
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      const [year, month, day] = dateStr.split("-");
      return `${day}/${month}/${year}`;
    }

    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return "-";

    return d.toLocaleString("es-BO", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const shortId = (id: string | number) => String(id).slice(0, 8).toUpperCase();

  const canWrite = userRole === "Propietario" || userRole === "Gerente" || userRole === "Asistente";

  const confirmCond = confirmAsig ? conductores.find((c) => c.id === confirmAsig.conductorId) : null;
  const confirmVeh = confirmAsig ? vehiculos.find((v) => v.id === confirmAsig.vehiculoId) : null;

  return (
    <div className="space-y-6" id="asignaciones-container">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-black text-[#1A1A1A] uppercase tracking-tight">Módulo de Asignaciones</h1>
          <p className="text-slate-500 text-xs mt-1">
            Asociación de conductores a vehículos de la flota con auditoría histórica de trayectos.
          </p>
        </div>
        {canWrite && (
          <button
            onClick={handleOpenCreate}
            className="bg-[#FF6321] hover:bg-[#e05318] text-white font-black uppercase tracking-wider text-xs px-4 py-2.5 flex items-center gap-1.5 transition-colors cursor-pointer"
            id="btn-nueva-asignacion"
          >
            <Plus className="w-4 h-4" />
            Asignación de vehículo
          </button>
        )}
      </div>

      {pageError && (
        <div className="bg-red-50 text-red-700 border-2 border-red-500 text-xs p-3.5 flex items-start gap-2 font-bold">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
          <span className="flex-1">{pageError}</span>
          <button
            type="button"
            onClick={() => setPageError("")}
            className="text-red-500 hover:text-red-700 cursor-pointer"
            aria-label="Cerrar mensaje"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Active Assignments */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF6321] animate-pulse inline-block"></span>
            <h2 className="text-lg font-black text-[#1A1A1A] uppercase tracking-tight">Asignaciones Activas</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {activeAssignments.length === 0 ? (
              <div className="col-span-full bg-white border-2 border-black p-8 text-center text-slate-500 text-xs font-black uppercase">
                No hay asignaciones de viaje activas en este momento.
              </div>
            ) : (
              activeAssignments.map((asig) => {
                const cond = conductores.find((c) => c.id === asig.conductorId);
                const veh = vehiculos.find((v) => v.id === asig.vehiculoId);
                const isFinalizando = finalizandoId === String(asig.id);

                return (
                  <div
                    key={asig.id}
                    className="bg-white border-2 border-black p-5 shadow-sm flex flex-col justify-between"
                  >
                    <div>
                      <span className="text-[9px] font-mono font-black bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-none uppercase tracking-wider">
                        EN CURSO
                      </span>

                      <div className="space-y-4 mt-4">
                        <div className="flex items-start gap-2.5">
                          <User className="w-4.5 h-4.5 text-slate-400 mt-0.5" />
                          <div>
                            <span className="text-[9px] text-slate-400 block leading-none font-black uppercase tracking-wider">CONDUCTOR</span>
                            <span className="text-sm font-black text-[#1A1A1A] uppercase mt-1 block leading-tight">
                              {cond ? cond.nombre : `ID Conductor: ${shortId(asig.conductorId)}`}
                            </span>
                            {cond && <span className="text-[10px] text-[#FF6321] font-mono font-black mt-0.5 block">{cond.codigo}</span>}
                          </div>
                        </div>

                        <div className="flex items-start gap-2.5">
                          <Car className="w-4.5 h-4.5 text-slate-400 mt-0.5" />
                          <div>
                            <span className="text-[9px] text-slate-400 block leading-none font-black uppercase tracking-wider">VEHÍCULO</span>
                            <span className="text-sm font-black text-[#1A1A1A] uppercase mt-1 block leading-tight">
                              {veh ? `${veh.marca} ${veh.modelo}` : `ID Vehículo: ${shortId(asig.vehiculoId)}`}
                            </span>
                            {veh && <div className="mt-1 space-y-0.5"><span className="text-[10px] text-slate-500 font-mono font-black block">INTERNO: {veh.codigo}</span><span className="text-xs text-[#FF6321] font-mono tracking-wider font-black block">PLACA: {veh.placa}</span></div>}
                          </div>
                        </div>

                        <div className="flex items-start gap-2.5">
                          <Calendar className="w-4.5 h-4.5 text-slate-400 mt-0.5" />
                          <div>
                            <span className="text-[9px] text-slate-400 block leading-none font-black uppercase tracking-wider">FECHA DE SALIDA</span>
                            <span className="text-xs text-slate-700 font-mono font-bold mt-1 block">{formatDateTime(asig.fechaInicio)}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {canWrite && (
                      <div className="border-t border-slate-100 pt-4 mt-5">
                        <button
                          onClick={() => setConfirmAsig(asig)}
                          disabled={isFinalizando}
                          className="w-full bg-slate-50 hover:bg-slate-100 border-2 border-black text-[#1A1A1A] font-black text-xs py-2 px-3 flex items-center justify-center gap-1.5 transition-colors cursor-pointer uppercase tracking-wider disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                          <XCircle className="w-4 h-4 text-[#FF6321]" />
                          {isFinalizando ? "Finalizando..." : "Finalizar Asignación"}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: History */}
        <div className="bg-white border-2 border-black p-5 shadow-sm flex flex-col h-[500px]">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3 mb-4">
            <Clock className="w-4.5 h-4.5 text-[#FF6321]" />
            <h2 className="text-sm font-black text-[#1A1A1A] uppercase tracking-tight">Historial de Viajes</h2>
          </div>

          <div className="flex-1 overflow-y-auto space-y-3 pr-1">
            {completedAssignments.length === 0 ? (
              <p className="text-slate-400 text-center text-xs py-10 font-mono font-bold uppercase">Sin registros históricos.</p>
            ) : (
              completedAssignments.map((asig) => {
                const cond = conductores.find((c) => c.id === asig.conductorId);
                const veh = vehiculos.find((v) => v.id === asig.vehiculoId);

                return (
                  <div key={asig.id} className="bg-slate-50 border border-slate-200 rounded-none p-3 text-xs space-y-2">
                    <div className="flex justify-between items-center text-[9px] text-slate-400">
                      <span className="font-mono font-bold uppercase">Asignación #{shortId(asig.id)}</span>
                      <span className="bg-slate-200 text-[#1A1A1A] px-1.5 py-0.5 font-black uppercase">FINALIZADO</span>
                    </div>

                    <div>
                      <div className="font-black text-[#1A1A1A] uppercase truncate">{cond ? cond.nombre : `ID: ${shortId(asig.conductorId)}`}</div>
                      <div className="text-slate-600 mt-0.5 truncate font-bold uppercase">
                        {veh ? `${veh.marca} ${veh.modelo} [${veh.placa}]` : `Vehículo ID: ${shortId(asig.vehiculoId)}`}
                      </div>
                    </div>

                    <div className="text-[10px] text-slate-400 space-y-0.5 border-t border-slate-200 pt-1.5 font-mono font-bold uppercase">
                      <div>Inicio: {formatDateTime(asig.fechaInicio)}</div>
                      <div>Fin: {formatDateTime(asig.fechaFin)}</div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Modal: Crear asignación */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white border-4 border-black w-full max-w-sm rounded-none shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="border-b-2 border-black px-5 py-4 flex justify-between items-center bg-slate-50">
              <h3 className="font-black text-[#1A1A1A] uppercase tracking-wide text-sm">Crear Asignación de vehículo</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-500 hover:text-black cursor-pointer font-bold">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {errorMsg && <div className="bg-red-50 text-red-700 border-2 border-red-200 text-xs p-3 font-bold">{errorMsg}</div>}

              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-slate-400">Seleccionar Conductor Disponible *</label>
                <select
                  value={conductorId}
                  onChange={(e) => setConductorId(e.target.value)}
                  required
                  className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                >
                  <option value="">-- Seleccionar Conductor --</option>
                  {availableConductores.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre} ({c.codigo})
                    </option>
                  ))}
                </select>
                <span className="text-[9px] text-slate-400 block font-mono mt-1 font-bold uppercase">Solo conductores en estado Activo y sin asignación vigente.</span>
                {availableConductores.length === 0 && (
                  <span className="text-[10px] text-amber-700 block font-bold mt-1">No hay conductores disponibles.</span>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-slate-400">Seleccionar Vehículo Libre *</label>
                <select
                  value={vehiculoId}
                  onChange={(e) => setVehiculoId(e.target.value)}
                  required
                  className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                >
                  <option value="">-- Seleccionar Vehículo --</option>
                  {availableVehiculos.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.marca} {v.modelo} [{v.placa}]
                    </option>
                  ))}
                </select>
                <span className="text-[9px] text-slate-400 block font-mono mt-1 font-bold uppercase">Solo vehículos en estado Activo y sin asignación vigente.</span>
                {availableVehiculos.length === 0 && (
                  <span className="text-[10px] text-amber-700 block font-bold mt-1">No hay vehículos disponibles.</span>
                )}
              </div>

              <div className="border-t border-slate-100 pt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border-2 border-[#1A1A1A] text-[#1A1A1A] hover:bg-slate-100 font-bold uppercase text-[10px] transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isLoading || availableConductores.length === 0 || availableVehiculos.length === 0}
                  className="px-4 py-2 bg-[#FF6321] hover:bg-[#e05318] text-white font-black uppercase text-[10px] tracking-wider transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : "invisible"}`} />
                  Asignar de inmediato
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirmar finalización */}
      {confirmAsig && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white border-4 border-black w-full max-w-sm rounded-none shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="border-b-2 border-black px-5 py-4 flex justify-between items-center bg-slate-50">
              <h3 className="font-black text-[#1A1A1A] uppercase tracking-wide text-sm">Finalizar asignación</h3>
              <button
                onClick={() => setConfirmAsig(null)}
                disabled={finalizandoId !== null}
                className="text-slate-500 hover:text-black cursor-pointer font-bold disabled:opacity-60"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-700 font-medium leading-relaxed">
                ¿Seguro que deseas finalizar esta asignación? El conductor y el vehículo quedarán libres para una nueva asignación.
              </p>

              <div className="bg-slate-50 border-2 border-black p-3 text-xs space-y-1">
                <div className="font-black text-[#1A1A1A] uppercase">
                  {confirmCond ? confirmCond.nombre : `Conductor ID: ${shortId(confirmAsig.conductorId)}`}
                </div>
                <div className="text-slate-600 font-bold uppercase">
                  {confirmVeh
                    ? `${confirmVeh.marca} ${confirmVeh.modelo} [${confirmVeh.placa}]`
                    : `Vehículo ID: ${shortId(confirmAsig.vehiculoId)}`}
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmAsig(null)}
                  disabled={finalizandoId !== null}
                  className="px-4 py-2 border-2 border-[#1A1A1A] text-[#1A1A1A] hover:bg-slate-100 font-bold uppercase text-[10px] transition-colors cursor-pointer disabled:opacity-60"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmFinalizar()}
                  disabled={finalizandoId !== null}
                  className="px-4 py-2 bg-[#1A1A1A] hover:bg-[#FF6321] text-white font-black uppercase text-[10px] tracking-wider transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${finalizandoId !== null ? "animate-spin" : "invisible"}`} />
                  Sí, finalizar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}