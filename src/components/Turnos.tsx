import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Clock3, XCircle } from "lucide-react";

interface TurnosProps {
  turnos: any[];
  conductores: any[];
  vehiculos: any[];
  asignaciones: any[];
  onCreate: (data: any) => Promise<void>;
  onClose: (id: string, data: any) => Promise<void>;
  isLoading: boolean;
  userRole: string;
}

const valueOf = (value: unknown) => value == null ? "" : String(value);

function generarUUIDCompatible(): string {
  const cryptoAPI = globalThis.crypto;
  if (cryptoAPI?.randomUUID) return cryptoAPI.randomUUID();

  if (cryptoAPI?.getRandomValues) {
    const bytes = new Uint8Array(16);
    cryptoAPI.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, b => b.toString(16).padStart(2, "0"));
    return [
      hex.slice(0, 4).join(""),
      hex.slice(4, 6).join(""),
      hex.slice(6, 8).join(""),
      hex.slice(8, 10).join(""),
      hex.slice(10, 16).join("")
    ].join("-");
  }

  throw new Error("Este navegador no dispone de un generador seguro de UUID.");
}

export default function Turnos({
  turnos,
  conductores,
  vehiculos,
  asignaciones,
  onCreate,
  onClose,
  isLoading,
  userRole,
}: TurnosProps) {
  const [showForm, setShowForm] = useState(false);
  const [conductorId, setConductorId] = useState("");
  const [vehiculoId, setVehiculoId] = useState("");
  const [asignacionId, setAsignacionId] = useState("");
  const [entregaToken, setEntregaToken] = useState(() => generarUUIDCompatible());
  const [turnoOperativo, setTurnoOperativo] = useState<"1" | "2">("1");
  const [esCobertura, setEsCobertura] = useState(false);
  const [motivoCobertura, setMotivoCobertura] = useState("");




  const [dineroInicial, setDineroInicial] = useState("0");
  const [observaciones, setObservaciones] = useState("");
  const [closingId, setClosingId] = useState<string | null>(null);
  const [closeKm, setCloseKm] = useState("");
  const [closeFuel, setCloseFuel] = useState("");
  const [closeMoney, setCloseMoney] = useState("");
  const [closeObs, setCloseObs] = useState("");
  const [localError, setLocalError] = useState("");
  const [ahora, setAhora] = useState(() => Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setAhora(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const duracionMinutos = (turno: any): number | null => {
    const inicio = Date.parse(String(turno.hora_inicio ?? ""));
    if (!Number.isFinite(inicio)) return null;

    const fin = turno.hora_fin ? Date.parse(String(turno.hora_fin)) : ahora;
    if (!Number.isFinite(fin) || fin < inicio) return null;

    return Math.floor((fin - inicio) / 60000);
  };

  const formatoDuracion = (minutos: number | null): string => {
    if (minutos === null) return "—";
    const horas = Math.floor(minutos / 60);
    const resto = minutos % 60;
    return `${String(horas).padStart(2, "0")} h ${String(resto).padStart(2, "0")} min`;
  };
  const activeAssignments = useMemo(
    () => asignaciones.filter((a) => a.activo !== false && a.estado === "Activo"),
    [asignaciones]
  );

  const resetForm = () => {
    setConductorId("");
    setVehiculoId("");
    setAsignacionId("");
    setEntregaToken(generarUUIDCompatible());
    setTurnoOperativo("1");
    setEsCobertura(false);
    setMotivoCobertura("");
    setDineroInicial("0");
    setObservaciones("");
    setShowForm(false);
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setLocalError("");
    if (!conductorId || !vehiculoId || !asignacionId) {
      setLocalError("Debe seleccionar una asignación activa con conductor y vehículo.");
      return;
    }
    const asignacionValidada = activeAssignments.find(
      a => String(a.id) === String(asignacionId)
        && String(a.conductorId) === String(conductorId)
        && String(a.vehiculoId) === String(vehiculoId)
    );
    if (!asignacionValidada) {
      setLocalError("La asignación seleccionada no corresponde al conductor y vehículo.");
      return;
    }
    try {
      if (esCobertura && !motivoCobertura.trim()) {
        setLocalError("El motivo de cobertura es obligatorio.");
        return;
      }

      await onCreate({
        entregaToken,
        conductorId,
        vehiculoId,
        asignacionId,
        turnoOperativo: Number(turnoOperativo),
        esCobertura,
        motivoCobertura: esCobertura ? motivoCobertura.trim() : null,
        dineroInicial: Number(dineroInicial || 0),
        observaciones: observaciones || null,
      });
      resetForm();
    } catch (error: any) {
      setLocalError(error?.message || "No se pudo entregar el turno.");
    }
  };

  const handleClose = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!closingId) return;
    setLocalError("");
    try {
      await onClose(closingId, {
        kmFinal: closeKm === "" ? null : Number(closeKm),
        combustibleFinal: closeFuel === "" ? null : Number(closeFuel),
        dineroFinal: closeMoney === "" ? null : Number(closeMoney),
        observaciones: closeObs || null,
      });
      setClosingId(null);
      setCloseKm("");
      setCloseFuel("");
      setCloseMoney("");
      setCloseObs("");
    } catch (error: any) {
      setLocalError(error?.message || "No se pudo cerrar el turno.");
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[#FF6321] text-[10px] font-black font-mono uppercase tracking-widest">
            <Clock3 className="w-4 h-4" /> Operación 1.0
          </div>
          <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-[#1A1A1A] mt-1">Turnos Operativos</h2>
          <p className="text-sm text-slate-500 mt-1">Entrega, seguimiento y cierre de turnos conectados a PostgreSQL.</p>
        </div>
        {userRole !== "Conductor" && (
          <button
            onClick={() => setShowForm((v) => !v)}
            className="px-5 py-3 bg-[#FF6321] text-white text-xs font-black uppercase rounded-lg hover:brightness-95 transition cursor-pointer"
          >
            {showForm ? "Cancelar entrega" : "Entregar turno"}
          </button>
        )}
      </div>

      {localError && (
        <div className="bg-red-50 text-red-700 border-2 border-red-300 p-3 rounded-lg flex gap-2 text-sm font-bold">
          <AlertCircle className="w-5 h-5 shrink-0" /> {localError}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 shadow-sm space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="text-xs font-bold text-slate-600">
              Conductor
              <select
                value={conductorId}
                onChange={(e) => {
                  const nuevoConductorId = e.target.value;
                  setConductorId(nuevoConductorId);

                  const asignacionesConductor = activeAssignments.filter(
                    (a) => String(a.conductorId) === String(nuevoConductorId)
                  );

                  if (asignacionesConductor.length === 1) {
                    const asignacion = asignacionesConductor[0];
                    setAsignacionId(String(asignacion.id));
                    setVehiculoId(String(asignacion.vehiculoId));
                  } else {
                    setAsignacionId("");
                    setVehiculoId("");
                  }
                }}
                className="mt-1 w-full border border-slate-300 rounded-lg p-3 bg-white"
                required
              >
                <option value="">Seleccionar...</option>
                {conductores.filter((c) => c.activo !== false).map((c) => (
                  <option key={valueOf(c.id)} value={valueOf(c.id)}>{c.nombre || `${c.nombres || ""} ${c.apellidos || ""}`.trim()}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-bold text-slate-600">
              Vehículo
              <select value={vehiculoId} onChange={(e) => setVehiculoId(e.target.value)} className="mt-1 w-full border border-slate-300 rounded-lg p-3 bg-white" required>
                <option value="">Seleccionar...</option>
                {vehiculos.filter((v) => v.activo !== false).map((v) => (
                  <option key={valueOf(v.id)} value={valueOf(v.id)}>{v.numeroInterno || v.codigo} — {v.placa}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-bold text-slate-600">
              Turno operativo
              <select value={turnoOperativo} onChange={(e) => setTurnoOperativo(e.target.value as "1" | "2")} className="mt-1 w-full border border-slate-300 rounded-lg p-3 bg-white">
                <option value="1">Turno 1 — 07:00 a 15:00</option>
                <option value="2">Turno 2 — 15:00 a 00:00</option>
              </select>
            </label>

            <label className="text-xs font-bold text-slate-600">
              Tipo de operación
              <select
                value={esCobertura ? "Cobertura" : "Normal"}
                onChange={(e) => {
                  const cobertura = e.target.value === "Cobertura";
                  setEsCobertura(cobertura);
                  if (!cobertura) setMotivoCobertura("");
                }}
                className="mt-1 w-full border border-slate-300 rounded-lg p-3 bg-white"
              >
                <option value="Normal">Operación normal</option>
                <option value="Cobertura">Cobertura</option>
              </select>
            </label>

            {esCobertura && (
              <label className="text-xs font-bold text-slate-600">
                Motivo de cobertura *
                <input
                  type="text"
                  value={motivoCobertura}
                  onChange={(e) => setMotivoCobertura(e.target.value)}
                  placeholder="Ej.: Cobertura por ausencia"
                  className="mt-1 w-full border border-slate-300 rounded-lg p-3"
                  required
                />
              </label>
            )}
            <label className="text-xs font-bold text-slate-600">
              <span className="text-red-600">Asignación de turnos</span>
              <select
                value={asignacionId}
                onChange={(e) => {
                  const nuevaAsignacionId = e.target.value;
                  setAsignacionId(nuevaAsignacionId);

                  const asignacion = activeAssignments.find(
                    (a) => String(a.id) === String(nuevaAsignacionId)
                  );

                  if (asignacion) {
                    setConductorId(String(asignacion.conductorId));
                    setVehiculoId(String(asignacion.vehiculoId));
                  } else {
                    setConductorId("");
                    setVehiculoId("");
                  }
                }}
                className="mt-1 w-full border border-slate-300 rounded-lg p-3 bg-white"
                required
              >
                <option value="">Seleccionar asignación activa...</option>
                {activeAssignments.map((a) => (
                  <option key={valueOf(a.id)} value={valueOf(a.id)}>{a.conductorNombre || a.conductorId} — {a.vehiculoPlaca || a.vehiculoId}</option>
                ))}
              </select>
            </label>

            <label className="text-xs font-bold text-slate-600">Dinero inicial (Bs)<input type="number" step="0.01" min="0" value={dineroInicial} onChange={(e) => setDineroInicial(e.target.value)} className="mt-1 w-full border border-slate-300 rounded-lg p-3" /></label>
          </div>
          <label className="block text-xs font-bold text-slate-600">Observaciones<textarea value={observaciones} onChange={(e) => setObservaciones(e.target.value)} className="mt-1 w-full border border-slate-300 rounded-lg p-3 min-h-20" /></label>
          <button disabled={isLoading} className="px-5 py-3 bg-[#1A1A1A] text-white rounded-lg text-xs font-black uppercase disabled:opacity-50">
            {isLoading ? "Entregando..." : "Confirmar entrega"}
          </button>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="font-black uppercase text-sm">Turnos registrados</div>
          <div className="text-[10px] font-mono text-slate-400">{turnos.length} registros</div>
        </div>
        {turnos.length === 0 ? (
          <div className="p-10 text-center text-slate-400 text-sm">No existen turnos registrados para la empresa actual.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-[10px] uppercase font-black text-slate-500">
                <tr><th className="text-left p-3">Fecha</th><th className="text-left p-3">Conductor</th><th className="text-left p-3">Vehículo</th><th className="text-left p-3">Hora inicio</th><th className="text-left p-3">Hora finalización</th><th className="text-left p-3">Duración</th><th className="text-left p-3">KM inicial</th><th className="text-left p-3">Estado</th><th className="text-right p-3">Acción</th></tr>
              </thead>
              <tbody>
                {turnos.map((t) => (
                  <tr key={valueOf(t.id)} className="border-t border-slate-100">
                    <td className="p-3 font-mono text-xs">{t.fecha ? (() => { const [anio, mes, dia] = String(t.fecha).slice(0, 10).split("-"); return `${dia}/${mes}/${anio}`; })() : "—"}</td>
                    <td className="p-3 font-bold">{t.conductor_nombre || t.conductor_id}</td>
                    <td className="p-3">{t.vehiculo_interno || t.vehiculo_placa || t.vehiculo_id}</td>
                    <td className="p-3 font-mono text-xs">{t.hora_inicio ? new Date(t.hora_inicio).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false }) : "—"}</td>
                    <td className="p-3 font-mono text-xs">{t.hora_fin ? new Date(t.hora_fin).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false }) : "—"}</td>
                    <td className="p-3 font-mono text-xs">{formatoDuracion(duracionMinutos(t))}{t.estado === "ABIERTO" ? <span className="block text-emerald-700 text-[10px] font-bold">EN CURSO</span> : null}</td>
                    <td className="p-3">{t.km_inicial ?? "—"}</td>
                    <td className="p-3"><span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-black ${t.estado === "ABIERTO" ? "bg-emerald-100 text-emerald-700" : t.estado === "CERRADO" ? "bg-slate-100 text-slate-600" : t.estado === "PENDIENTE" ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-700"}`}>
                      {t.estado === "ABIERTO" ? <CheckCircle2 className="w-3 h-3" /> : t.estado === "PENDIENTE" ? <AlertCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}{t.estado === "PENDIENTE" ? "Pendiente de inspección" : t.estado}
                    </span></td>
                    <td className="p-3 text-right">
                      {t.estado === "ABIERTO" && userRole !== "Conductor" && (
                        <button onClick={() => setClosingId(valueOf(t.id))} className="text-xs font-black text-[#FF6321] hover:underline">Cerrar turno</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {closingId && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleClose} className="w-full max-w-lg bg-white rounded-xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between"><h3 className="font-black uppercase">Cerrar turno</h3><button type="button" onClick={() => setClosingId(null)}><XCircle className="w-5 h-5" /></button></div>
            <div className="grid grid-cols-2 gap-4">
              <label className="text-xs font-bold">KM final<input type="number" step="0.01" min="0" value={closeKm} onChange={(e) => setCloseKm(e.target.value)} className="mt-1 w-full border rounded-lg p-3" /></label>
              <label className="text-xs font-bold">Combustible final<input type="number" step="0.01" min="0" value={closeFuel} onChange={(e) => setCloseFuel(e.target.value)} className="mt-1 w-full border rounded-lg p-3" /></label>
              <label className="text-xs font-bold">Dinero final (Bs)<input type="number" step="0.01" min="0" value={closeMoney} onChange={(e) => setCloseMoney(e.target.value)} className="mt-1 w-full border rounded-lg p-3" /></label>
            </div>
            <label className="block text-xs font-bold">Observaciones<textarea value={closeObs} onChange={(e) => setCloseObs(e.target.value)} className="mt-1 w-full border rounded-lg p-3 min-h-20" /></label>
            <button disabled={isLoading} className="w-full py-3 bg-[#1A1A1A] text-white rounded-lg text-xs font-black uppercase disabled:opacity-50">{isLoading ? "Cerrando..." : "Confirmar cierre"}</button>
          </form>
        </div>
      )}
    </section>
  );
}
