import React, { useState } from "react";
import { Plus, Edit2, Shield, MapPin, Building, ToggleLeft, ToggleRight, Check, X, RefreshCw } from "lucide-react";
import { Empresa } from "../types.ts";
import { ZONAS_HORARIAS } from "../data/zonasHorarias.ts";

interface EmpresasProps {
  empresas: Empresa[];
  onCreate: (data: Omit<Empresa, "id" | "fechaRegistro">) => Promise<void>;
  onUpdate: (id: string, data: Partial<Empresa>) => Promise<void>;
  isLoading: boolean;
  userRole: string;
}

export default function Empresas({
  empresas,
  onCreate,
  onUpdate,
  isLoading,
  userRole,
}: EmpresasProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEmpresa, setEditingEmpresa] = useState<Empresa | null>(null);

  // Form states
  const [nombre, setNombre] = useState("");
  const [nit, setNit] = useState("");
  const [ciudad, setCiudad] = useState("");
  const [direccion, setDireccion] = useState("");
  const [pais, setPais] = useState("Bolivia");
  const [zonaHoraria, setZonaHoraria] = useState("America/La_Paz");
  const [errorMsg, setErrorMsg] = useState("");

  const handleOpenCreate = () => {
    setEditingEmpresa(null);
    setNombre("");
    setNit("");
    setCiudad("");
    setDireccion("");
    setPais("Bolivia");
    setZonaHoraria("America/La_Paz");
    setErrorMsg("");
    setIsModalOpen(true);
  };

  const handleOpenEdit = (empresa: Empresa) => {
    setEditingEmpresa(empresa);
    setNombre(empresa.nombre);
    setNit(empresa.nit);
    setCiudad(empresa.ciudad);
    setDireccion(empresa.direccion);
    setPais(empresa.pais || "Bolivia");
    setZonaHoraria(empresa.zonaHoraria || (empresa.pais === "Bolivia" ? "America/La_Paz" : ""));
    setErrorMsg("");
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre || !nit || !ciudad || !direccion || !pais || !zonaHoraria) {
      setErrorMsg("Todos los campos son obligatorios, incluida la zona horaria.");
      return;
    }

    try {
      if (editingEmpresa) {
        await onUpdate(editingEmpresa.id, { nombre, nit, ciudad, direccion, pais, zonaHoraria });
      } else {
        await onCreate({ nombre, nit, ciudad, direccion, pais, zonaHoraria, estado: "Activo" });
      }
      setIsModalOpen(false);
    } catch (err: any) {
      setErrorMsg(err.message || "Error al guardar empresa");
    }
  };

  const handleToggleEstado = async (empresa: Empresa) => {
    const nuevoEstado = empresa.estado === "Activo" ? "Inactivo" : "Activo";
    try {
      await onUpdate(empresa.id, { estado: nuevoEstado });
    } catch (err) {
      console.error("Error al actualizar estado:", err);
    }
  };

  const canWrite = userRole === "Propietario" || userRole === "Gerente";

  return (
    <div className="space-y-6" id="empresas-container">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-black text-[#1A1A1A] uppercase tracking-tight">Módulo de Empresas</h1>
          <p className="text-slate-500 text-xs mt-1">Gestión corporativa de entidades registradas en el ecosistema FLOTAIA.</p>
        </div>
        {canWrite && (
          <button
            onClick={handleOpenCreate}
            className="bg-[#FF6321] hover:bg-[#e05318] text-white font-black uppercase tracking-wider text-xs px-4 py-2.5 flex items-center gap-1.5 transition-colors cursor-pointer"
            id="btn-crear-empresa"
          >
            <Plus className="w-4 h-4" />
            Crear Empresa
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {empresas.length === 0 ? (
          <div className="col-span-full bg-white border-2 border-black p-10 text-center text-slate-500">
            <Building className="w-10 h-10 mx-auto text-slate-300 mb-2" />
            <p className="font-black text-[#1A1A1A] text-sm uppercase">No hay empresas registradas</p>
            <p className="text-xs mt-1">Haga clic en el botón superior para agregar la primera empresa.</p>
          </div>
        ) : (
          empresas.map((empresa) => (
            <div
              key={empresa.id}
              className={`bg-white border-2 ${
                empresa.estado === "Activo" ? "border-black" : "border-red-200 opacity-80"
              } p-5 shadow-sm flex flex-col justify-between`}
            >
              <div>
                <div className="flex justify-between items-start gap-2">
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-slate-100 text-[#1A1A1A]">
                      <Building className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-black text-[#1A1A1A] uppercase tracking-tight text-sm leading-tight">{empresa.nombre}</h3>
                      <span className="text-[10px] text-slate-400 font-mono font-bold">NIT: {empresa.nit}</span>
                    </div>
                  </div>

                  <span
                    className={`text-[10px] uppercase font-black tracking-wider px-2 py-0.5 border ${
                      empresa.estado === "Activo"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-red-50 text-red-700 border-red-200"
                    }`}
                  >
                    {empresa.estado}
                  </span>
                </div>

                <div className="space-y-2 mt-5 text-xs text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-slate-400" />
                    <span className="font-bold">
                      {empresa.ciudad}, {empresa.direccion}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono text-[10px] text-slate-400 font-bold uppercase">
                    <Shield className="w-4 h-4" />
                    <span>ID DE REGISTRO: {empresa.id}</span>
                  </div>
                </div>
              </div>

              {canWrite && (
                <div className="border-t border-slate-100 pt-4 mt-5 flex justify-between gap-2">
                  <button
                    onClick={() => handleToggleEstado(empresa)}
                    className="text-slate-500 hover:text-black text-xs flex items-center gap-1 font-bold uppercase tracking-wider cursor-pointer"
                  >
                    {empresa.estado === "Activo" ? (
                      <>
                        <ToggleRight className="w-5 h-5 text-emerald-600" />
                        Desactivar
                      </>
                    ) : (
                      <>
                        <ToggleLeft className="w-5 h-5 text-slate-300" />
                        Activar
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => handleOpenEdit(empresa)}
                    className="text-[#FF6321] hover:text-[#e05318] text-xs flex items-center gap-1 font-bold uppercase tracking-wider cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    Editar
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Modal Dialog */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white border-4 border-black w-full max-w-md rounded-none shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="border-b-2 border-black px-5 py-4 flex justify-between items-center bg-slate-50">
              <h3 className="font-black text-[#1A1A1A] uppercase tracking-wide text-sm">{editingEmpresa ? "Editar Empresa" : "Crear Nueva Empresa"}</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-500 hover:text-black cursor-pointer font-bold">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {errorMsg && <div className="bg-red-50 text-red-700 border-2 border-red-200 text-xs p-3 font-bold">{errorMsg}</div>}

              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-slate-400">Nombre de la Empresa</label>
                <input
                  type="text"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="ej. FLOTAIA S.A."
                  className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-slate-400">NIT / Identificación Tributaria</label>
                <input
                  type="text"
                  value={nit}
                  onChange={(e) => setNit(e.target.value)}
                  placeholder="ej. 102938475"
                  className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Ciudad</label>
                  <input
                    type="text"
                    value={ciudad}
                    onChange={(e) => setCiudad(e.target.value)}
                    placeholder="ej. La Paz"
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Dirección</label>
                  <input
                    type="text"
                    value={direccion}
                    onChange={(e) => setDireccion(e.target.value)}
                    placeholder="ej. Av. Arce #1234"
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">País</label>
                  <select
                    value={pais}
                    onChange={(e) => {
                      const nuevoPais = e.target.value;
                      setPais(nuevoPais);
                      const configuracionPais = ZONAS_HORARIAS.find((item) => item.pais === nuevoPais);
                      setZonaHoraria(configuracionPais?.zonas[0]?.id || "");
                    }}
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  >
                    {ZONAS_HORARIAS.map((item) => (
                      <option key={item.pais} value={item.pais}>{item.pais}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Zona horaria</label>
                  <select
                    value={zonaHoraria}
                    onChange={(e) => setZonaHoraria(e.target.value)}
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  >
                    {(ZONAS_HORARIAS.find((item) => item.pais === pais)?.zonas || []).map((zona) => (
                      <option key={zona.id} value={zona.id}>{zona.ciudad} — {zona.id}</option>
                    ))}
                  </select>
                </div>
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
                  {isLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  {editingEmpresa ? "Guardar Cambios" : "Crear Empresa"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
