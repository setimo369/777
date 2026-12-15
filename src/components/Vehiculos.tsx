import React, { useState } from "react";
import { Plus, Edit2, Search, Car, Key, Settings, Gauge, Fuel, Building, ToggleLeft, ToggleRight, X, RefreshCw } from "lucide-react";
import { Vehiculo, Empresa } from "../types.ts";
import VehicleCard from "./VehicleCard";

interface VehiculosProps {
  vehiculos: Vehiculo[];
  empresas: Empresa[];
  onCreate: (data: Omit<Vehiculo, "id">) => Promise<void>;
  onUpdate: (id: string, data: Partial<Vehiculo>) => Promise<void>;
  isLoading: boolean;
  userRole: string;
}

export default function Vehiculos({
  vehiculos,
  empresas,
  onCreate,
  onUpdate,
  isLoading,
  userRole,
}: VehiculosProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVehiculo, setEditingVehiculo] = useState<Vehiculo | null>(null);

  // Search filter state
  const [searchQuery, setSearchQuery] = useState("");

  // Form states
  const [codigo, setCodigo] = useState("");
  const [placa, setPlaca] = useState("");
  const [marca, setMarca] = useState("");
  const [modelo, setModelo] = useState("");
  const [anio, setAnio] = useState("");
  const [combustible, setCombustible] = useState("Gasolina");
  const [kilometraje, setKilometraje] = useState("");
  const [empresaId, setEmpresaId] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const handleOpenCreate = () => {
    setEditingVehiculo(null);
    setCodigo("VEH-" + Math.floor(100 + Math.random() * 900));
    setPlaca("");
    setMarca("");
    setModelo("");
    setAnio(new Date().getFullYear().toString());
    setCombustible("Gasolina");
    setKilometraje("0");
    setEmpresaId(empresas[0]?.id.toString() || "");
    setErrorMsg("");
    setIsModalOpen(true);
  };

  const handleOpenEdit = (v: Vehiculo) => {
    setEditingVehiculo(v);
    setCodigo(v.codigo);
    setPlaca(v.placa);
    setMarca(v.marca);
    setModelo(v.modelo);
    setAnio(v.anio == null ? "" : String(v.anio));
    setCombustible(v.combustible);
    setKilometraje(String(v.kilometraje ?? 0));
    setEmpresaId(v.empresaId == null ? "" : String(v.empresaId));
    setErrorMsg("");
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codigo || !placa || !marca || !modelo || !anio || !combustible || !kilometraje || !empresaId) {
      setErrorMsg("Todos los campos obligatorios (*) son requeridos");
      return;
    }

    try {
      if (editingVehiculo) {
        await onUpdate(editingVehiculo.id, {
          codigo,
          placa,
          marca,
          modelo,
          anio: parseInt(anio),
          combustible,
          kilometraje: parseInt(kilometraje),
          empresaId,
        });
      } else {
        await onCreate({
          codigo,
          placa,
          marca,
          modelo,
          anio: parseInt(anio),
          combustible,
          kilometraje: parseInt(kilometraje),
          estado: "Activo",
          empresaId,
        });
      }
      setIsModalOpen(false);
    } catch (err: any) {
      setErrorMsg(err.message || "Error al guardar vehículo");
    }
  };

  const handleToggleEstado = async (v: Vehiculo) => {
    const nuevoEstado = v.estado === "Activo" ? "Inactivo" : "Activo";
    try {
      await onUpdate(v.id, { estado: nuevoEstado });
    } catch (err) {
      console.error("Error al actualizar estado del vehículo:", err);
    }
  };

  // Filter vehicles based on search criteria
  const filteredVehiculos = vehiculos.filter((v) => {
    if (!v) return false
    const q = searchQuery.toLowerCase()
    return (
      String(v.placa ?? "").toLowerCase().includes(q) ||
      String(v.codigo ?? "").toLowerCase().includes(q) ||
      String(v.marca ?? "").toLowerCase().includes(q) ||
      String(v.modelo ?? "").toLowerCase().includes(q) ||
      String(v.combustible ?? "").toLowerCase().includes(q)
    )
  })
  const canWrite = userRole === "Propietario" || userRole === "Gerente" || userRole === "Asistente";

  return (
    <div className="space-y-6" id="vehiculos-container">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-black text-[#1A1A1A] uppercase tracking-tight">Módulo de Vehículos</h1>
          <p className="text-slate-500 text-xs mt-1">
            Gestión del parque automotor, control de kilometraje y estado operativo de la flota.
          </p>
        </div>
        {canWrite && (
          <button
            onClick={handleOpenCreate}
            className="bg-[#FF6321] hover:bg-[#e05318] text-white font-black uppercase tracking-wider text-xs px-4 py-2.5 flex items-center gap-1.5 transition-colors cursor-pointer"
            id="btn-crear-vehiculo"
          >
            <Plus className="w-4 h-4" />
            Registrar Vehículo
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
          placeholder="Buscar por placa, marca, modelo, código..."
          className="bg-transparent border-none text-sm text-[#1A1A1A] w-full focus:outline-none placeholder-slate-400 font-medium"
          id="input-buscar-vehiculo"
        />
        {searchQuery && (
          <button onClick={() => setSearchQuery("")} className="text-slate-400 hover:text-[#1A1A1A]">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredVehiculos.length === 0 ? (
          <div className="col-span-full bg-white border-2 border-black p-10 text-center text-slate-500">
            <Car className="w-10 h-10 mx-auto text-slate-300 mb-2" />
            <p className="font-black text-[#1A1A1A] text-sm uppercase">No se encontraron vehículos</p>
            <p className="text-xs mt-1">Asegúrese de buscar correctamente o registre un nuevo vehículo.</p>
          </div>
        ) : (
          filteredVehiculos.map((v) => {
            const company = empresas.find((e) => e.id === v.empresaId);

            return (
              <VehicleCard
                key={v.id}
                vehiculo={v}
                empresa={company}
                canWrite={canWrite}
                onToggleEstado={handleToggleEstado}
                onEdit={handleOpenEdit}
              />
            );
          })
        )}
      </div>
      {/* Modal Dialog */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white border-4 border-black w-full max-w-md rounded-none shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="border-b-2 border-black px-5 py-4 flex justify-between items-center bg-slate-50">
              <h3 className="font-black text-[#1A1A1A] uppercase tracking-wide text-sm">{editingVehiculo ? "Editar Vehículo" : "Registrar Vehículo"}</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-500 hover:text-black cursor-pointer font-bold">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {errorMsg && <div className="bg-red-50 text-red-700 border-2 border-red-200 text-xs p-3 font-bold">{errorMsg}</div>}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Código Interno *</label>
                  <input
                    type="text"
                    value={codigo}
                    onChange={(e) => setCodigo(e.target.value)}
                    required
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Placa de Control *</label>
                  <input
                    type="text"
                    value={placa}
                    onChange={(e) => setPlaca(e.target.value.toUpperCase())}
                    placeholder="ej. 4839-LPC"
                    required
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Marca *</label>
                  <input
                    type="text"
                    value={marca}
                    onChange={(e) => setMarca(e.target.value)}
                    placeholder="ej. Toyota"
                    required
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Modelo *</label>
                  <input
                    type="text"
                    value={modelo}
                    onChange={(e) => setModelo(e.target.value)}
                    placeholder="ej. Hilux"
                    required
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Año Fabricación *</label>
                  <input
                    type="number"
                    value={anio}
                    onChange={(e) => setAnio(e.target.value)}
                    required
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Combustible *</label>
                  <select
                    value={combustible}
                    onChange={(e) => setCombustible(e.target.value)}
                    required
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  >
                    <option value="Gasolina">Gasolina</option>
                    <option value="Diésel">Diésel</option>
                    <option value="Gas Natural">Gas Natural (GNV)</option>
                    <option value="Eléctrico">Eléctrico</option>
                    <option value="Gasolina &amp; GNV">Gasolina &amp; GNV</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Kilometraje Inicial *</label>
                  <input
                    type="number"
                    value={kilometraje}
                    onChange={(e) => setKilometraje(e.target.value)}
                    min="0"
                    required
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  />
                </div>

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
                  {editingVehiculo ? "Guardar Cambios" : "Registrar Vehículo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}


