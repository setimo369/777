import React from "react";
import {
  Car,
  Gauge,
  Fuel,
  Building,
  ToggleRight,
  ToggleLeft,
  Edit2,
} from "lucide-react";
import type { Empresa, Vehiculo } from "../types";

interface VehicleCardProps {
  vehiculo: Vehiculo;
  empresa: Empresa | undefined;
  canWrite: boolean;
  onToggleEstado: (vehiculo: Vehiculo) => void;
  onEdit: (vehiculo: Vehiculo) => void;
}

export default function VehicleCard({
  vehiculo: v,
  empresa: company,
  canWrite,
  onToggleEstado,
  onEdit,
}: VehicleCardProps) {
  const kilometrajeActual = Number(v.kilometraje ?? 0);

  return (
    <div
      key={`${v.id}-${v.kilometraje}`}
      className={`bg-white border-2 ${
        v.estado === "Activo" ? "border-black" : "border-red-300 opacity-80"
      } p-5 shadow-sm flex flex-col justify-between`}
    >
      <div>
        <div className="flex justify-between items-start gap-2">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-slate-100 text-[#1A1A1A]">
              <Car className="w-5 h-5" />
            </div>

            <div>
              <h3 className="font-black text-[#1A1A1A] uppercase tracking-tight text-sm">
                {v.marca} {v.modelo}
              </h3>

              <span className="text-[10px] text-slate-400 font-mono font-bold">
                AÑO: {v.anio}
              </span>
            </div>
          </div>

          <span
            className={`text-[10px] uppercase font-black tracking-wider px-2 py-0.5 border ${
              v.estado === "Activo"
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-red-50 text-red-700 border-red-200"
            }`}
          >
            {v.estado === "Activo" ? "Activo" : "Inactivo"}
          </span>
        </div>

        <div className="mt-4 bg-slate-50 border-2 border-slate-200 p-3 flex justify-between items-center">
          <div>
            <span className="text-[9px] uppercase font-black text-slate-400 block tracking-wider leading-none">
              PLACA REGISTRADA
            </span>

            <span className="text-lg font-black text-[#FF6321] tracking-wider mt-1 block">
              {v.placa}
            </span>
          </div>

          <div className="text-right">
            <span className="text-[9px] uppercase font-black text-slate-400 block tracking-wider leading-none">
              CODIGO INTERNO
            </span>

            <span className="text-xs font-mono font-bold text-[#1A1A1A] block mt-1">
              {v.codigo}
            </span>
          </div>
        </div>

        <div className="space-y-2.5 mt-5 text-xs text-slate-600">
          <div className="flex justify-between items-center">
            <span className="text-slate-500 font-black uppercase text-[10px] tracking-wider flex items-center gap-1">
              <Gauge className="w-3.5 h-3.5 text-slate-400" />
              KILOMETRAJE:
            </span>

            <span
              className="text-[#1A1A1A] font-bold font-mono"
              data-vehicle-kilometraje={v.id}
            >
              {kilometrajeActual.toLocaleString()} km
            </span>
          </div>

          <div className="flex justify-between items-center">
            <span className="text-slate-500 font-black uppercase text-[10px] tracking-wider flex items-center gap-1">
              <Fuel className="w-3.5 h-3.5 text-slate-400" />
              COMBUSTIBLE:
            </span>

            <span className="text-[#1A1A1A] font-bold uppercase">
              {v.combustible}
            </span>
          </div>

          <div className="flex justify-between items-center">
            <span className="text-slate-500 font-black uppercase text-[10px] tracking-wider flex items-center gap-1">
              <Building className="w-3.5 h-3.5 text-slate-400" />
              EMPRESA:
            </span>

            <span className="text-slate-700 font-bold truncate max-w-[150px]">
              {company?.nombre || "Sin asignar"}
            </span>
          </div>
        </div>
      </div>

      {canWrite && (
        <div className="border-t border-slate-100 pt-4 mt-5 flex justify-between gap-2">
          <button
            onClick={() => onToggleEstado(v)}
            className="text-slate-500 hover:text-black text-xs flex items-center gap-1 font-bold uppercase tracking-wider cursor-pointer"
          >
            {v.estado === "Activo" ? (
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
            onClick={() => onEdit(v)}
            className="text-[#FF6321] hover:text-[#e05318] text-xs flex items-center gap-1 font-bold uppercase tracking-wider cursor-pointer"
          >
            <Edit2 className="w-3.5 h-3.5" />
            Editar
          </button>
        </div>
      )}
    </div>
  );
}

