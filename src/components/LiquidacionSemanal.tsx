import React,{useEffect,useState} from "react";
import {Banknote,RefreshCw,CheckCircle2} from "lucide-react";
import {apiFetch} from "../lib/api.ts";

export default function LiquidacionSemanal({token,currentUser}:{token:string;currentUser:any}){
  const [items,setItems]=useState<any[]>([]);
  const [rendiciones,setRendiciones]=useState<any[]>([]);
  const [loading,setLoading]=useState(false);
  const [inicio,setInicio]=useState("");
  const [error,setError]=useState("");

  const load=async()=>{
    if(!token)return;
    setLoading(true);
    setError("");
    try{
      const q=inicio?`?semanaInicio=${encodeURIComponent(inicio)}`:"";
      const [liquidacionesData,rendicionesData]=await Promise.all([
        apiFetch(`/api/liquidaciones-semanales${q}`,token),
        apiFetch(`/api/liquidaciones-semanales/rendiciones${q}`,token)
      ]);
      setItems(Array.isArray(liquidacionesData)?liquidacionesData:[]);
      setRendiciones(Array.isArray(rendicionesData)?rendicionesData:[]);
    }catch(e:any){
      setError(e.message||"No se pudo cargar la información semanal");
    }finally{
      setLoading(false);
    }
  };

  useEffect(()=>{load();},[token,inicio]);

  const generar=async()=>{
    setLoading(true);
    setError("");
    try{
      await apiFetch("/api/liquidaciones-semanales/generar",token,{
        method:"POST",
        body:JSON.stringify(inicio?{semanaInicio:inicio}:{})
      });
      await load();
    }catch(e:any){
      setError(e.message||"No se pudo generar");
    }finally{
      setLoading(false);
    }
  };

  const aprobar=async(id:string)=>{
    setLoading(true);
    try{
      await apiFetch(`/api/liquidaciones-semanales/${id}/aprobar`,token,{
        method:"PUT",body:"{}"
      });
      await load();
    }catch(e:any){
      setError(e.message||"No se pudo aprobar");
    }finally{
      setLoading(false);
    }
  };

  const pagar=async(id:string)=>{
    const metodoPago=window.prompt("Método de pago","Depósito bancario");
    if(!metodoPago)return;
    setLoading(true);
    try{
      await apiFetch(`/api/liquidaciones-semanales/${id}/pagar`,token,{
        method:"PUT",body:JSON.stringify({metodoPago})
      });
      await load();
    }catch(e:any){
      setError(e.message||"No se pudo registrar el pago");
    }finally{
      setLoading(false);
    }
  };

  const bs=(value:any)=>`Bs ${Number(value||0).toFixed(2)}`;
  const fecha=(value:any)=>String(value||"").slice(0,10);

  return <div className="space-y-5 [&_button:not(:disabled)]:cursor-pointer [&_button:disabled]:cursor-not-allowed">
    <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div>
        <p className="text-xs uppercase tracking-widest text-orange-500 font-bold">Liquidación semanal</p>
        <h2 className="text-2xl font-black">Conductores · Lunes → Domingo</h2>
        <p className="text-sm text-slate-500">Selecciona cualquier día para consultar su semana operativa.</p>
      </div>
      <div className="flex gap-2">
        <input type="date" value={inicio} onChange={e=>setInicio(e.target.value)}
          className="border rounded-lg px-3 py-2 text-sm" title="Selecciona cualquier día de la semana"/>
        <button onClick={load} disabled={loading} className="border rounded-lg px-3 py-2 flex gap-2 items-center">
          <RefreshCw className="w-4 h-4"/> Actualizar
        </button>
        {["Gerente","Propietario","Supervisor","Asistente"].includes(currentUser?.rol)&&
          <button onClick={generar} disabled={loading} className="bg-orange-500 text-white rounded-lg px-4 py-2 flex gap-2 items-center">
            <Banknote className="w-4 h-4"/> Generar
          </button>}
      </div>
    </div>

    {error&&<div className="border border-red-200 bg-red-50 text-red-700 rounded-lg p-3">{error}</div>}

    <section className="border rounded-xl bg-white overflow-hidden">
      <div className="p-4 border-b bg-slate-50">
        <h3 className="font-bold text-base">Control de rendiciones</h3>
        <p className="text-xs text-slate-500">Información operativa y de caja. No modifica el cálculo salarial.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className="text-left p-3">Conductor</th>
              <th className="text-left p-3">Fecha operativa</th>
              <th className="text-right p-3">Ingresos</th>
              <th className="text-right p-3">Egresos</th>
              <th className="text-right p-3">Entregado</th>
              <th className="text-right p-3">Diferencia</th>
              <th className="text-left p-3">Estado</th>
            </tr>
          </thead>
          <tbody>
            {rendiciones.map(r=><tr key={r.id} className="border-t">
              <td className="p-3 font-semibold">{r.conductor_nombre||"—"}</td>
              <td className="p-3">{fecha(r.fecha_operativa)}</td>
              <td className="p-3 text-right">{bs(r.ingresos_bs)}</td>
              <td className="p-3 text-right">{bs(r.egresos_bs)}</td>
              <td className="p-3 text-right font-semibold">{bs(r.dinero_entregado_bs)}</td>
              <td className="p-3 text-right">{bs(r.diferencia_bs)}</td>
              <td className="p-3">{r.estado}</td>
            </tr>)}
            {!rendiciones.length&&!loading&&
              <tr><td colSpan={7} className="p-6 text-center text-slate-400">No hay rendiciones para esta semana.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="px-4 py-2 border-t text-xs text-slate-500">
        Rendiciones encontradas: {rendiciones.length}. Importes informativos, independientes de la liquidación salarial.
      </div>
    </section>

    <section className="overflow-x-auto border rounded-xl bg-white">
      <div className="p-4 border-b bg-slate-50">
        <h3 className="font-bold text-base">Liquidación salarial</h3>
        <p className="text-xs text-slate-500">Cálculo por vueltas/carreras realizadas y ajustes salariales autorizados.</p>
      </div>
      <table className="w-full text-sm">
        <thead className="bg-slate-50"><tr>
          <th className="text-left p-3">Conductor</th>
          <th className="text-right p-3">Carreras</th>
          <th className="text-right p-3">Tarifa</th>
          <th className="text-right p-3">Bruto</th>
          <th className="text-right p-3">Anticipos</th>
          <th className="text-right p-3">Descuentos</th>
          <th className="text-right p-3">Total</th>
          <th className="text-left p-3">Estado</th>
          <th className="p-3"/>
        </tr></thead>
        <tbody>
          {items.map(x=><tr key={x.id} className="border-t">
            <td className="p-3 font-semibold">{x.conductor_nombre||"—"}</td>
            <td className="p-3 text-right">{Number(x.carreras||0).toLocaleString()}</td>
            <td className="p-3 text-right">{bs(x.tarifa_carrera_bs)}</td>
            <td className="p-3 text-right">{bs(x.bruto_bs)}</td>
            <td className="p-3 text-right">{bs(x.anticipos_bs)}</td>
            <td className="p-3 text-right">{bs(x.descuentos_bs)}</td>
            <td className="p-3 text-right font-black">{bs(x.total_pagar_bs)}</td>
            <td className="p-3">{x.estado}</td>
            <td className="p-3 text-right">
              {["Gerente","Propietario"].includes(currentUser?.rol)&&x.estado!=="PAGADA"&&
                (["GENERADA","REVISADA","OBSERVADA"].includes(x.estado)
                  ? <button onClick={()=>aprobar(x.id)} disabled={loading} className="text-emerald-700 flex gap-1 items-center ml-auto">
                      <CheckCircle2 className="w-4 h-4"/> Aprobar
                    </button>
                  : x.estado==="APROBADA"
                  ? <button onClick={()=>pagar(x.id)} disabled={loading} className="text-orange-700 flex gap-1 items-center ml-auto">
                      <Banknote className="w-4 h-4"/> Pagar
                    </button>:null)}
            </td>
          </tr>)}
          {!items.length&&!loading&&
            <tr><td colSpan={9} className="p-8 text-center text-slate-400">No hay liquidaciones.</td></tr>}
        </tbody>
      </table>
    </section>
  </div>;
}