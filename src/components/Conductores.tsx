import React, { useState } from "react";
import { Plus, Edit2, Search, Phone, FileText, Calendar, Building, ShieldAlert, User, CheckCircle, AlertTriangle, X, RefreshCw } from "lucide-react";
import { Conductor, Empresa, Usuario } from "../types.ts";

interface ConductoresProps {
  conductores: Conductor[];
  empresas: Empresa[];
  usuarios: Usuario[];
  onCreate: (data: Omit<Conductor, "id">) => Promise<void>;
  onUpdate: (id: string, data: Partial<Conductor>) => Promise<void>;
  isLoading: boolean;
  userRole: string;
}

export default function Conductores({
  conductores,
  empresas,
  usuarios,
  onCreate,
  onUpdate,
  isLoading,
  userRole,
}: ConductoresProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingConductor, setEditingConductor] = useState<Conductor | null>(null);

  // Search filter state
  const [searchQuery, setSearchQuery] = useState("");

  // Form states
  const [codigo, setCodigo] = useState("");
  const [nombre, setNombre] = useState("");
  const [ci, setCi] = useState("");
  const [telefono, setTelefono] = useState("");
  const [licencia, setLicencia] = useState("");
  const [categoria, setCategoria] = useState("");
  const [vencimientoLicencia, setVencimientoLicencia] = useState("");
  const [empresaId, setEmpresaId] = useState("");
  const [usuarioId, setUsuarioId] = useState("");
  const [tipoConductorForm, setTipoConductorForm] = useState<"Titular" | "Reemplazo">("Titular");
  const [estadoFiltro, setEstadoFiltro] = useState<"Activo" | "Suspendido" | "Retirado" | "Todos">("Activo");
  const [tipoFiltro, setTipoFiltro] = useState<"Todos" | "Titular" | "Reemplazo">("Todos");
  const [errorMsg, setErrorMsg] = useState("");

  const handleOpenCreate = () => {
    setEditingConductor(null);
    setCodigo("COND-" + Math.floor(1000 + Math.random() * 9000));
    setNombre("");
    setCi("");
    setTelefono("");
    setLicencia("");
    setCategoria("Profesional C");
    setVencimientoLicencia("");
    setEmpresaId(empresas[0]?.id.toString() || "");
    setUsuarioId("");
    setTipoConductorForm("Titular");
    setErrorMsg("");
    setIsModalOpen(true);
  };

  const handleOpenEdit = (cond: Conductor) => {
    setEditingConductor(cond);
    setCodigo(cond.codigo);
    setNombre(cond.nombre);
    setCi(cond.ci);
    setTelefono(cond.telefono);
    setLicencia(cond.licencia);
    setCategoria(cond.categoria);
    setVencimientoLicencia(cond.vencimientoLicencia);
    setEmpresaId(cond.empresaId.toString());
    setUsuarioId(cond.usuarioId || "");
    setTipoConductorForm(cond.tipoConductor === "Reemplazo" ? "Reemplazo" : "Titular");
    setErrorMsg("");
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codigo || !nombre || !ci || !licencia || !vencimientoLicencia || !empresaId) {
      setErrorMsg("Todos los campos obligatorios (*) deben ser completados");
      return;
    }

    try {
      if (editingConductor) {
        await onUpdate(editingConductor.id, {
          codigo,
          nombre,
          ci,
          telefono,
          licencia,
          categoria,
          vencimientoLicencia,
          empresaId: empresaId,
          usuarioId: usuarioId || null,
          tipoConductor: tipoConductorForm,
        });
      } else {
        await onCreate({
          codigo,
          nombre,
          ci,
          telefono,
          licencia,
          categoria,
          vencimientoLicencia,
          estado: "Activo",
          empresaId: empresaId,
          usuarioId: usuarioId || null,
          tipoConductor: tipoConductorForm,
        });
      }
      setIsModalOpen(false);
    } catch (err: any) {
      setErrorMsg(err.message || "Error al guardar conductor");
    }
  };

  const handleToggleSuspender = async (cond: Conductor) => {
    // If Active, suspend. If Suspended, activate.
    const nuevoEstado = cond.estado === "Activo" ? "Suspendido" : "Activo";
    try {
      await onUpdate(cond.id, { estado: nuevoEstado });
    } catch (err) {
      console.error("Error al suspender conductor:", err);
    }
  };

  const handleRetirar = async (cond: Conductor) => {
    const confirmar = window.confirm(`¿Confirmar retiro de ${cond.nombre}? Su historial se conservará.`);
    if (!confirmar) return;

    const motivo = window.prompt("Motivo del retiro (obligatorio):");
    if (!motivo || !motivo.trim()) {
      window.alert("El motivo del retiro es obligatorio.");
      return;
    }

    try {
      await onUpdate(cond.id, {
        estado: "Retirado",
        motivoRetiro: motivo.trim(),
      } as Partial<Conductor> & { motivoRetiro: string });
    } catch (err) {
      console.error("Error al retirar conductor:", err);
    }
  };

  const handlePromover = async (cond: Conductor) => {
    const confirmar = window.confirm(`¿Promover a ${cond.nombre} de Reemplazo a Titular?`);
    if (!confirmar) return;

    try {
      await onUpdate(cond.id, { tipoConductor: "Titular" });
    } catch (err) {
      console.error("Error al promover conductor:", err);
    }
  };

  // Search filter calculation
  const filteredConductores = conductores.filter((c) => {
    const q = searchQuery.toLowerCase();
    const estadoActual = String(c.estado || "").toLowerCase();
    const tipoActual = c.tipoConductor || "Titular";

    const coincideEstado =
      estadoFiltro === "Todos" ||
      estadoActual === estadoFiltro.toLowerCase();

    const coincideTipo =
      tipoFiltro === "Todos" ||
      tipoActual === tipoFiltro;

    return (
      coincideEstado &&
      coincideTipo &&
      (
        c.nombre.toLowerCase().includes(q) ||
        c.codigo.toLowerCase().includes(q) ||
        c.ci.toLowerCase().includes(q) ||
        c.licencia.toLowerCase().includes(q) ||
        c.categoria.toLowerCase().includes(q)
      )
    );
  });

  // Filter driver users that are not linked to any conductor
  const availableUsers = usuarios.filter((u) => {
    if (u.rol !== "Conductor") return false;
    const isLinked = conductores.some((c) => c.usuarioId === u.id);
    return !isLinked;
  });
  const canWrite = userRole === "Propietario" || userRole === "Gerente" || userRole === "Asistente";

  return (
    <div className="space-y-6" id="conductores-container">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-black text-[#1A1A1A] uppercase tracking-tight">Módulo de Conductores</h1>
          <p className="text-slate-500 text-xs mt-1">
            Registro, control de licencias de conducir y vinculación de cuentas de conductor.
          </p>
        </div>
        {canWrite && (
          <button
            onClick={handleOpenCreate}
            className="bg-[#FF6321] hover:bg-[#e05318] text-white font-black uppercase tracking-wider text-xs px-4 py-2.5 flex items-center gap-1.5 transition-colors cursor-pointer"
            id="btn-crear-conductor"
          >
            <Plus className="w-4 h-4" />
            Vincular Conductor
          </button>
        )}
      </div>

      {/* Search Bar */}
      <div className="flex bg-white border-2 border-black px-3 py-2 items-center gap-2 max-w-md shadow-sm">
        <Search className="w-4 h-4 text-slate-400 shrink-0" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Buscar por nombre, CI, licencia, código..."
          className="bg-transparent border-none text-sm text-[#1A1A1A] w-full focus:outline-none placeholder-slate-400 font-medium"
          id="input-buscar-conductor"
        />
        {searchQuery && (
          <button onClick={() => setSearchQuery("")} className="text-slate-400 hover:text-[#1A1A1A]">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <select value={estadoFiltro} onChange={(e) => setEstadoFiltro(e.target.value as "Activo" | "Suspendido" | "Retirado" | "Todos")} className="bg-white border-2 border-black px-3 py-2 text-sm font-bold text-[#1A1A1A] focus:outline-none">
          <option value="Activo">Estado: Activos</option>
          <option value="Suspendido">Estado: Suspendidos</option>
          <option value="Retirado">Estado: Retirados</option>
          <option value="Todos">Estado: Todos</option>
        </select>
        <select value={tipoFiltro} onChange={(e) => setTipoFiltro(e.target.value as "Todos" | "Titular" | "Reemplazo")} className="bg-white border-2 border-black px-3 py-2 text-sm font-bold text-[#1A1A1A] focus:outline-none">
          <option value="Todos">Tipo: Todos</option>
          <option value="Titular">Tipo: Titulares</option>
          <option value="Reemplazo">Tipo: Reemplazos</option>
        </select>
      </div>

      {/* List / Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredConductores.length === 0 ? (
          <div className="col-span-full bg-white border-2 border-black p-10 text-center text-slate-500">
            <User className="w-10 h-10 mx-auto text-slate-300 mb-2" />
            <p className="font-black text-[#1A1A1A] text-sm uppercase">No se encontraron conductores</p>
            <p className="text-xs mt-1">Asegúrese de buscar correctamente o registre un nuevo conductor.</p>
          </div>
        ) : (
          filteredConductores.map((cond) => {
            const company = empresas.find((e) => e.id === cond.empresaId);
            const userAcc = usuarios.find((u) => u.id === cond.usuarioId);
            const isLicenseExpired = new Date(cond.vencimientoLicencia) < new Date();

            return (
              <div
                key={cond.id}
                className={`bg-white border-2 ${
                  cond.estado === "Activo"
                    ? "border-black"
                    : cond.estado === "Suspendido"
                    ? "border-[#FF6321] bg-amber-50/20"
                    : "border-red-200 opacity-80"
                } p-5 shadow-sm flex flex-col justify-between`}
              >
                <div>
                  <div className="flex justify-between items-start gap-2">
                    <div className="flex items-center gap-2">
                      <div className="p-2 bg-slate-100 text-[#1A1A1A]">
                        <User className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-black text-[#1A1A1A] uppercase tracking-tight text-sm leading-tight">{cond.nombre}</h3>
                        <span className="text-[10px] text-[#FF6321] font-mono font-black">{cond.codigo}</span>
                      </div>
                    </div>

                    <span
                      className={`text-[10px] uppercase font-black tracking-wider px-2 py-0.5 border ${
                        cond.estado === "Activo"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : cond.estado === "Suspendido"
                          ? "bg-amber-50 text-amber-700 border-amber-200 animate-pulse"
                          : "bg-red-50 text-red-700 border-red-200"
                      }`}
                    >
                      {cond.estado}
                    </span>
                  </div>

                  <div className="space-y-2 mt-5 text-xs text-slate-600">
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-black uppercase text-[10px] tracking-wider">CI / CÉDULA:</span>
                      <span className="text-[#1A1A1A] font-bold">{cond.ci}</span>
                    </div>

                    <div className="flex justify-between">
                      <span className="text-slate-500 font-black uppercase text-[10px] tracking-wider">LICENCIA / CAT:</span>
                      <span className="text-[#1A1A1A] font-bold uppercase">
                        {cond.licencia} ({cond.categoria})
                      </span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-slate-500 font-black uppercase text-[10px] tracking-wider">VENCIMIENTO:</span>
                      <span
                        className={`font-mono font-bold ${
                          isLicenseExpired ? "text-red-600" : "text-[#1A1A1A]"
                        } flex items-center gap-1`}
                      >
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        {cond.vencimientoLicencia}
                        {isLicenseExpired && <AlertTriangle className="w-3.5 h-3.5 text-red-600" />}
                      </span>
                    </div>

                    <div className="flex justify-between">
                      <span className="text-slate-500 font-black uppercase text-[10px] tracking-wider">TELÉFONO:</span>
                      <span className="text-[#1A1A1A] font-bold">{cond.telefono || "Sin teléfono"}</span>
                    </div>

                    <div className="flex justify-between">
                      <span className="text-slate-500 font-black uppercase text-[10px] tracking-wider">EMPRESA:</span>
                      <span className="text-slate-700 font-bold">{company?.nombre || "Sin asignar"}</span>
                    </div>

                    <div className="border-t border-slate-100 pt-2 mt-2 flex justify-between items-center text-[10px]">
                      <span className="text-slate-500 font-black uppercase text-[9px] tracking-wider">ACCESO PORTAL:</span>
                      {userAcc ? (
                        <span className="text-emerald-700 font-black">Vinculado ({userAcc.correo})</span>
                      ) : (
                        <span className="text-slate-400 font-medium">Sin cuenta vinculada</span>
                      )}
                    </div>
                  </div>
                </div>

                {canWrite && (
                  <div className="border-t border-slate-100 pt-4 mt-5 flex justify-between gap-2">
                    <button
                      onClick={() => handleToggleSuspender(cond)}
                      className="text-slate-500 hover:text-black text-xs flex items-center gap-1 font-bold uppercase tracking-wider cursor-pointer"
                    >
                      {cond.estado === "Activo" ? (
                        <>
                          <ShieldAlert className="w-4 h-4 text-[#FF6321]" />
                          Suspender
                        </>
                      ) : (
                        <>
                          <CheckCircle className="w-4 h-4 text-emerald-600" />
                          Reactivar
                        </>
                      )}
                    </button>

                    {cond.tipoConductor === "Reemplazo" && String(cond.estado || "").toLowerCase() === "activo" && (
                      <button
                        onClick={() => handlePromover(cond)}
                        className="text-emerald-700 hover:text-emerald-900 text-xs flex items-center gap-1 font-bold uppercase tracking-wider cursor-pointer"
                      >
                        <CheckCircle className="w-3.5 h-3.5" />
                        Promover
                      </button>
                    )}

                    <button
                      onClick={() => handleOpenEdit(cond)}
                      className="text-[#FF6321] hover:text-[#e05318] text-xs flex items-center gap-1 font-bold uppercase tracking-wider cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      Editar
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Modal Dialog */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white border-4 border-black w-full max-w-md rounded-none shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="border-b-2 border-black px-5 py-4 flex justify-between items-center bg-slate-50">
              <h3 className="font-black text-[#1A1A1A] uppercase tracking-wide text-sm">{editingConductor ? "Editar Conductor" : "Registrar Conductor"}</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-500 hover:text-black cursor-pointer font-bold">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {errorMsg && <div className="bg-red-50 text-red-700 border-2 border-red-200 text-xs p-3 font-bold">{errorMsg}</div>}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Código Conductor *</label>
                  <input
                    type="text"
                    value={codigo}
                    onChange={(e) => setCodigo(e.target.value)}
                    required
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Documento CI *</label>
                  <input
                    type="text"
                    value={ci}
                    onChange={(e) => setCi(e.target.value)}
                    placeholder="ej. 8374839 LP"
                    required
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-slate-400">Nombre Completo *</label>
                <input
                  type="text"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="ej. Juan Carlos Mamani"
                  required
                  className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Número Licencia *</label>
                  <input
                    type="text"
                    value={licencia}
                    onChange={(e) => setLicencia(e.target.value)}
                    placeholder="ej. 8374839"
                    required
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Categoría Licencia *</label>
                  <input
                    type="text"
                    value={categoria}
                    onChange={(e) => setCategoria(e.target.value)}
                    placeholder="ej. Profesional C"
                    required
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Vencimiento Licencia *</label>
                  <input
                    type="date"
                    value={vencimientoLicencia}
                    onChange={(e) => setVencimientoLicencia(e.target.value)}
                    required
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Teléfono</label>
                  <input
                    type="text"
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value)}
                    placeholder="ej. 78888888"
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Empresa Adscrita *</label>
                  <select
                    value={empresaId}
                    onChange={(e) => setEmpresaId(e.target.value)}
                    required
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  >
                    {empresas.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-[#FF6321]">Vincular Cuenta Conductor</label>
                  <select
                    value={usuarioId}
                    onChange={(e) => {
                      const selectedUserId = e.target.value;
                      setUsuarioId(selectedUserId);

                      if (selectedUserId) {
                        const selectedUser = usuarios.find((u) => u.id === selectedUserId);
                        if (selectedUser) {
                          setNombre([selectedUser.nombre, selectedUser.apellido].filter(Boolean).join(" ").trim());
                        }
                      }

                    }}
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  >
                    <option value="">No vincular</option>
                    {editingConductor?.usuarioId && (
                      <option value={editingConductor.usuarioId}>
                        {usuarios.find((u) => u.id === editingConductor.usuarioId)?.correo || "Mantener actual"}
                      </option>
                    )}
                    {availableUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.nombre} {u.apellido} ({u.correo})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-slate-400">Tipo de conductor *</label>
                <select
                  value={tipoConductorForm}
                  onChange={(e) => setTipoConductorForm(e.target.value as "Titular" | "Reemplazo")}
                  required
                  className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                >
                  <option value="Titular">Titular</option>
                  <option value="Reemplazo">Reemplazo</option>
                </select>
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
                  disabled={isLoading}
                  className="px-4 py-2 bg-[#FF6321] hover:bg-[#e05318] text-white font-black uppercase text-[10px] tracking-wider transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : "invisible"}`} />
                  {editingConductor ? "Guardar Cambios" : usuarioId ? "Vincular Conductor" : "Registrar Conductor"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}












