import React, { useMemo, useState } from "react";
import { Camera, Fuel, Image as ImageIcon, Plus, RefreshCw } from "lucide-react";
import { supabase } from "../lib/supabase.ts";
import { apiFetch } from "../lib/api.ts";

interface Props { turnos:any[]; conductores:any[]; vehiculos:any[]; token:string; empresaId:string; isLoading:boolean; onRefresh:()=>Promise<void>; }
const v=(x:any)=>x==null?"":String(x);

async function uploadEvidence(file:File, empresaId:string, turnoId:string, type:string){
  const ext=(file.name.split(".").pop()||"jpg").toLowerCase();
  const path=`${empresaId}/${turnoId}/${type}/${crypto.randomUUID()}.${ext}`;
  const {error}=await supabase.storage.from("flotaia-evidencias").upload(path,file,{upsert:false,contentType:file.type||"image/jpeg"});
  if(error) throw error;
  return path;
}

export default function Combustible({turnos,conductores,vehiculos,token,empresaId,isLoading,onRefresh}:Props){
  const [turnoId,setTurnoId]=useState(""); const [tipo,setTipo]=useState("Gasolina");
  const [monto,setMonto]=useState(""); const [litros,setLitros]=useState(""); const [km,setKm]=useState("");
  const [antesB,setAntesB]=useState(""); const [antesPct,setAntesPct]=useState("");
  const [despuesB,setDespuesB]=useState(""); const [despuesPct,setDespuesPct]=useState("");
  const [numero,setNumero]=useState(""); const [tablero,setTablero]=useState<File|null>(null); const [comprobante,setComprobante]=useState<File|null>(null);
  const [obs,setObs]=useState(""); const [busy,setBusy]=useState(false); const [error,setError]=useState("");
  const abiertos=useMemo(()=>turnos.filter(t=>t.estado==="ABIERTO"),[turnos]);
  const selected=turnos.find(t=>v(t.id)===turnoId);
  const vehicle=vehiculos.find(x=>v(x.id)===v(selected?.vehiculo_id));
  const conductor=conductores.find(x=>v(x.id)===v(selected?.conductor_id));
  const fuelLabel=String(vehicle?.tipoCombustible||vehicle?.tipo_combustible||vehicle?.combustible||"");
  const isDual=fuelLabel.toLowerCase().includes("gnv") && fuelLabel.toLowerCase().includes("gasolina");

  const submit=async(e:React.FormEvent)=>{e.preventDefault();setError("");if(!turnoId||!monto)return setError("Seleccione un turno abierto e indique el monto.");
    try{setBusy(true);let fotoTableroUrl=null,fotoComprobanteUrl=null;
      if(tablero) fotoTableroUrl=await uploadEvidence(tablero, empresaId, turnoId, "tablero");
      if(comprobante) fotoComprobanteUrl=await uploadEvidence(comprobante, empresaId, turnoId, "comprobante");
      // The backend will validate company ownership. Storage path uses the company prefix;
      // current API does not expose empresa_id in the browser, so evidence upload is finalized by URL.
      const payload={turnoId,conductorId:selected?.conductor_id||null,vehiculoId:selected?.vehiculo_id,tipoCombustible:tipo,montoBs:Number(monto),litros:litros?Number(litros):null,km:km?Number(km):null,numeroComprobante:numero||null,fotoTableroUrl,fotoComprobanteUrl,nivelAntesBarras:antesB?Number(antesB):null,nivelAntesPct:antesPct?Number(antesPct):null,nivelDespuesBarras:despuesB?Number(despuesB):null,nivelDespuesPct:despuesPct?Number(despuesPct):null,observaciones:obs||null};
      await apiFetch("/api/combustible",token,{method:"POST",body:JSON.stringify(payload)});
      setMonto("");setLitros("");setKm("");setNumero("");setAntesB("");setAntesPct("");setDespuesB("");setDespuesPct("");setTablero(null);setComprobante(null);setObs("");await onRefresh();
    }catch(err:any){setError(err?.message||"No se pudo registrar la carga.");}finally{setBusy(false);}
  };
  return <section className="space-y-6 [&_button:not(:disabled)]:cursor-pointer [&_button:disabled]:cursor-not-allowed">
    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4"><div><div className="flex items-center gap-2 text-[#FF6321] text-[10px] font-black font-mono uppercase"><Fuel className="w-4 h-4"/> Operación 1.1</div><h2 className="text-2xl md:text-3xl font-black uppercase text-[#1A1A1A] mt-1">Combustible</h2><p className="text-sm text-slate-500">Carga directa durante el turno. La revisión se realiza en la rendición.</p></div><button onClick={onRefresh} className="px-4 py-2 border rounded-lg text-xs font-black uppercase"><RefreshCw className="inline w-4 h-4 mr-1"/> Actualizar</button></div>
    {error&&<div className="bg-red-50 text-red-700 border-2 border-red-300 p-3 rounded-lg font-bold">{error}</div>}
    <form onSubmit={submit} className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <label className="text-xs font-bold">Turno abierto<select required value={turnoId} onChange={e=>setTurnoId(e.target.value)} className="mt-1 w-full border rounded-lg p-3 bg-white"><option value="">Seleccionar...</option>{abiertos.map(t=><option key={v(t.id)} value={v(t.id)}>{t.conductor_nombre||t.conductor_id} — {t.vehiculo_interno||t.vehiculo_placa}</option>)}</select></label>
        <label className="text-xs font-bold">Tipo<select value={tipo} onChange={e=>setTipo(e.target.value)} className="mt-1 w-full border rounded-lg p-3 bg-white"><option>Gasolina</option><option>GNV</option><option>Diésel</option><option>Eléctrico</option><option>Gasolina & GNV</option></select></label>
        <label className="text-xs font-bold">Monto (Bs)<input required type="number" min="0" step="0.01" value={monto} onChange={e=>setMonto(e.target.value)} className="mt-1 w-full border rounded-lg p-3"/></label>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4"><label className="text-xs font-bold">KM<input type="number" min="0" step="0.01" value={km} onChange={e=>setKm(e.target.value)} className="mt-1 w-full border rounded-lg p-3"/></label><label className="text-xs font-bold">Litros (si consta)<input type="number" min="0" step="0.001" value={litros} onChange={e=>setLitros(e.target.value)} className="mt-1 w-full border rounded-lg p-3"/></label><label className="text-xs font-bold">Nivel antes — barras<input type="number" min="0" step="1" value={antesB} onChange={e=>setAntesB(e.target.value)} className="mt-1 w-full border rounded-lg p-3"/></label><label className="text-xs font-bold">Nivel antes — %<input type="number" min="0" max="100" step="1" value={antesPct} onChange={e=>setAntesPct(e.target.value)} className="mt-1 w-full border rounded-lg p-3"/></label></div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4"><label className="text-xs font-bold">Nivel después — barras<input type="number" min="0" step="1" value={despuesB} onChange={e=>setDespuesB(e.target.value)} className="mt-1 w-full border rounded-lg p-3"/></label><label className="text-xs font-bold">Nivel después — %<input type="number" min="0" max="100" step="1" value={despuesPct} onChange={e=>setDespuesPct(e.target.value)} className="mt-1 w-full border rounded-lg p-3"/></label><label className="text-xs font-bold">N° comprobante<input value={numero} onChange={e=>setNumero(e.target.value)} className="mt-1 w-full border rounded-lg p-3"/></label><div className="text-xs text-slate-500 p-3 bg-slate-50 rounded-lg">{isDual?"Vehículo Gasolina & GNV: los niveles se controlan por separado en Turno.":"No se convierte barras a litros automáticamente."}</div></div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4"><label className="text-xs font-bold flex items-center gap-2 border rounded-lg p-3"><Camera className="w-5 h-5 text-[#FF6321]"/> Foto del tablero<input type="file" accept="image/*" capture="environment" onChange={e=>setTablero(e.target.files?.[0]||null)} className="ml-auto text-xs"/></label><label className="text-xs font-bold flex items-center gap-2 border rounded-lg p-3"><ImageIcon className="w-5 h-5 text-[#FF6321]"/> Foto del comprobante<input type="file" accept="image/*" capture="environment" onChange={e=>setComprobante(e.target.files?.[0]||null)} className="ml-auto text-xs"/></label></div>
      <textarea value={obs} onChange={e=>setObs(e.target.value)} placeholder="Observaciones" className="w-full border rounded-lg p-3 min-h-20"/>
      <button disabled={busy||isLoading} className="px-5 py-3 bg-[#FF6321] text-white rounded-lg text-xs font-black uppercase"><Plus className="inline w-4 h-4 mr-1"/>{busy?"Registrando...":"Registrar carga"}</button>
    </form>
    <div className="bg-white border rounded-xl p-5 text-sm text-slate-500">Las cargas registradas quedan vinculadas al turno y se revisan posteriormente en <b>Rendiciones y Caja</b>.</div>
  </section>;
}
