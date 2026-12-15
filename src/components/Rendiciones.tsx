import React, { useMemo, useState } from "react";
import { Banknote, Camera, CheckCircle2, CircleDollarSign, Fuel, Plus, RefreshCw, TriangleAlert } from "lucide-react";
import { supabase } from "../lib/supabase.ts";
import { apiFetch } from "../lib/api.ts";

interface Props { rendiciones:any[]; turnos:any[]; conductores:any[]; token:string; empresaId:string; isLoading:boolean; onRefresh:()=>Promise<void>; }
const v=(x:any)=>x==null?"":String(x); const money=(x:any)=>`Bs ${Number(x||0).toFixed(2)}`;

async function signed(path:string|null){ if(!path) return null; if(path.startsWith("http")) return path; const {data,error}=await supabase.storage.from("flotaia-evidencias").createSignedUrl(path,3600); if(error) return null; return data?.signedUrl||null; }

export default function Rendiciones({rendiciones,turnos,conductores,token,empresaId,isLoading,onRefresh}:Props){
  const [fechaOperativa,setFechaOperativa]=useState(""); const [turnoId,setTurnoId]=useState(""); const [apertura,setApertura]=useState("0"); const [selected,setSelected]=useState<any|null>(null);
  const [tipo,setTipo]=useState("INGRESO"); const [concepto,setConcepto]=useState("Carreras"); const [monto,setMonto]=useState("");
  const [qr,setQr]=useState(""); const [efectivo,setEfectivo]=useState(""); const [motivo,setMotivo]=useState(""); const [error,setError]=useState(""); const [busy,setBusy]=useState(false); const [photos,setPhotos]=useState<Record<string,string>>({});
const [movimientos,setMovimientos]=useState<any[]>([]);
const [loadingMovimientos,setLoadingMovimientos]=useState(false);
  const [editingMovementId,setEditingMovementId]=useState<string|null>(null);
  const [editTipo,setEditTipo]=useState("INGRESO");
  const [editConcepto,setEditConcepto]=useState("");
  const [editMonto,setEditMonto]=useState("");
  const canEditMovements = !!selected && ["ABIERTA","PENDIENTE"].includes(String(selected.estado||"").toUpperCase());
  const abiertos=useMemo(()=>turnos.filter(t=>t.estado==="ABIERTO"),[turnos]);

  const create=async(e:React.FormEvent)=>{e.preventDefault();setError("");try{setBusy(true);await apiFetch("/api/rendiciones",token,{method:"POST",body:JSON.stringify({turnoId,conductorId:turnos.find(t=>v(t.id)===turnoId)?.conductor_id||null,aperturaBs:Number(apertura||0)})});setTurnoId("");setApertura("0");await onRefresh();}catch(err:any){setError(err?.message||"No se pudo abrir la rendicion");}finally{setBusy(false);}};
const addMovement = async (e: React.FormEvent) => {
  e.preventDefault();
  if (!selected) return;

  setError("");

  try {
    setBusy(true);

    const result = await apiFetch(`/api/rendiciones/${selected.id}/movimiento`, token, {
      method: "POST",
      body: JSON.stringify({
        tipo,
        concepto,
        montoBs: Number(monto || 0),
      }),
    });

    if (result?.rendicion) {
      setSelected((current: any) => current
        ? { ...current, ...result.rendicion }
        : current
      );
    }

    setMonto("");
    await onRefresh();

const data = await apiFetch(
  `/api/rendiciones/${selected.id}/movimientos`,
  token
);
setMovimientos(Array.isArray(data) ? data : []);
  } catch (err: any) {
    setError(err?.message || "No se pudo registrar el movimiento");
  } finally {
    setBusy(false);
  }
};
  const startEditMovement = (m: any) => {
    setEditingMovementId(m.id);
    setEditTipo(m.tipo);
    setEditConcepto(m.concepto || "");
    setEditMonto(String(m.monto_bs ?? ""));
    setError("");
  };

  const cancelEditMovement = () => {
    setEditingMovementId(null);
    setEditConcepto("");
    setEditMonto("");
  };

  const saveMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !editingMovementId || !canEditMovements) return;

    const amount = Number(editMonto);
    if (!editConcepto.trim() || !Number.isFinite(amount) || amount < 0) {
      setError("Verifique el concepto y el importe del movimiento.");
      return;
    }

    try {
      setBusy(true);
      setError("");

      const result = await apiFetch(
        `/api/rendiciones/${selected.id}/movimientos/${editingMovementId}`,
        token,
        {
          method: "PUT",
          body: JSON.stringify({
            tipo: editTipo,
            concepto: editConcepto.trim(),
            montoBs: amount
          })
        }
      );

      if (result?.rendicion) {
        setSelected((current: any) => current
          ? { ...current, ...result.rendicion }
          : current
        );
      }

      setEditingMovementId(null);
      await onRefresh();

      const data = await apiFetch(
        `/api/rendiciones/${selected.id}/movimientos`,
        token
      );

      setMovimientos(Array.isArray(data) ? data : []);
      setError("");
    } catch (err: any) {
      setError(err?.message || "No se pudo modificar el movimiento");
    } finally {
      setBusy(false);
    }
  };
  const approve=async()=>{
  if(!selected)return;

  const expected=Number(selected.apertura_bs||0)+Number(selected.ingresos_bs||0)-Number(selected.egresos_bs||0);
  const delivered=Number(qr||0)+Number(efectivo||0);
  const diff=delivered-expected;

  if(Math.abs(diff)>0.009&&!motivo.trim()){
    return setError("La diferencia debe tener un motivo antes de aprobar.");
  }

  try{
    setBusy(true);
    setError("");

    await apiFetch(`/api/rendiciones/${selected.id}/aprobar`,token,{
      method:"PUT",
      body:JSON.stringify({
        aprobar:true,
        qrDepositoBs:Number(qr||0),
        efectivoEntregadoBs:Number(efectivo||0),
        motivoDiferencia:motivo||null
      })
    });

    setSelected(null);
    setTurnoId("");
    setApertura("");
    setTipo("INGRESO");
    setConcepto("");
    setMonto("");
    setQr("");
    setEfectivo("");
    setMotivo("");
    setPhotos({});
    setMovimientos([]);
    setError("");

    await onRefresh();

  }catch(err:any){
    setError(err?.message||"No se pudo aprobar");
  }finally{
    setBusy(false);
  }
};
  const close=async()=>{if(!selected)return;try{setBusy(true);await apiFetch(`/api/rendiciones/${selected.id}/cerrar`,token,{method:"PUT"});await onRefresh();}catch(err:any){setError(err?.message||"No se pudo cerrar");}finally{setBusy(false);}};
  const loadPhotos=async()=>{
  if(!selected)return;
  try{
    const fuels=await apiFetch(`/api/combustible?turnoId=${encodeURIComponent(selected.turno_id)}`,token);
    // Show only evidence assigned to this rendition.
    const scopedFuels=(Array.isArray(fuels)?fuels:[]).filter((f:any)=>v(f.rendicion_id)===v(selected.id));
    const map:any={};
    for(const f of scopedFuels){
      if(f.foto_tablero_url)map[f.id]=await signed(f.foto_tablero_url);
      if(f.foto_comprobante_url)map[`${f.id}-c`]=await signed(f.foto_comprobante_url);
    }
    setPhotos(map);
  }catch{
    setPhotos({});
  }
};
const loadMovimientos = async () => {
  if (!selected) return;
  setLoadingMovimientos(true);
  try {
    const data = await apiFetch(
      `/api/rendiciones/${selected.id}/movimientos`,
      token
    );
    setMovimientos(Array.isArray(data) ? data : []);
  } catch (err: any) {
    setError(err?.message || "No se pudieron cargar los movimientos");
    setMovimientos([]);
  } finally {
    setLoadingMovimientos(false);
  }
};
  React.useEffect(() => {
  if (selected) {
    loadPhotos();
    loadMovimientos();
  } else {
    setMovimientos([]);
  }
}, [selected?.id]);
  const expected=selected?Number(selected.apertura_bs||0)+Number(selected.ingresos_bs||0)-Number(selected.egresos_bs||0):0;
  const isProcessed=!!selected&&["APROBADA","CERRADA"].includes(String(selected.estado||"").toUpperCase());
  const delivered=isProcessed?Number(selected.dinero_entregado_bs??(Number(selected.qr_deposito_bs||0)+Number(selected.efectivo_entregado_bs||0))):Number(qr||0)+Number(efectivo||0);
  const diff=isProcessed?Number(selected.diferencia_bs??(delivered-expected)):delivered-expected;
  const selectedTurno = selected
    ? turnos.find(t => v(t.id) === v(selected.turno_id))
    : null;

  // La fecha operativa procede exclusivamente de flotaia_turnos.fecha.
  const operationalDate = (turno:any) => {
    const raw = turno?.fecha;
    if (!raw) return "SIN_FECHA";
    if (typeof raw === "string") return raw.slice(0, 10);
    if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw.toISOString().slice(0, 10);
    return String(raw).slice(0, 10);
  };
  const fechasOperativas = useMemo(() => {
    return Array.from(new Set(turnos.map((t:any) => operationalDate(t)).filter((f:string) => f !== "SIN_FECHA")))
      .sort((a:string, b:string) => b.localeCompare(a));
  }, [turnos]);
  const fechaOperativaActiva = fechaOperativa || fechasOperativas[0] || "";
  const turnosFechaSeleccionada = useMemo(
    () => abiertos.filter((t:any) => operationalDate(t) === fechaOperativaActiva),
    [abiertos, fechaOperativaActiva]
  );
  const rendicionesFechaSeleccionada = useMemo(
    () => rendiciones.filter((r:any) => {
      const turno = turnos.find((t:any) => v(t.id) === v(r.turno_id));
      return operationalDate(turno) === fechaOperativaActiva;
    }),
    [rendiciones, turnos, fechaOperativaActiva]
  );
  const rendicionesPorFecha = useMemo(() => {
    if (!fechaOperativaActiva) return [];
    const groups:Record<string, any[]> = {};
    for (const r of rendicionesFechaSeleccionada) {
      const turno = turnos.find(t => v(t.id) === v(r.turno_id));
      const fecha = operationalDate(turno);
      if (!groups[fecha]) groups[fecha] = [];
      groups[fecha].push(r);
    }
    return Object.entries(groups);
  }, [rendicionesFechaSeleccionada, turnos, fechaOperativaActiva]);

  const formatOperationalDate = (fecha:string) => {
    if (fecha === "SIN_FECHA") return "Fecha operativa no disponible";
    const parts = fecha.split("-").map(Number);
    if (parts.length !== 3 || parts.some(n => !Number.isFinite(n))) return fecha;
    return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString();
  };

  return <section className="space-y-6 [&_button:not(:disabled)]:cursor-pointer [&_button:disabled]:cursor-not-allowed">
    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4"><div><div className="flex items-center gap-2 text-[#FF6321] text-[10px] font-black font-mono uppercase"><CircleDollarSign className="w-4 h-4"/> Operacion 1.1</div><h2 className="text-2xl md:text-3xl font-black uppercase text-[#1A1A1A] mt-1">Rendiciones y Caja</h2><p className="text-sm text-slate-500">La caja consolida ingresos, combustible y egresos del turno.</p></div><button onClick={onRefresh} className="px-4 py-2 border rounded-lg text-xs font-black uppercase"><RefreshCw className="inline w-4 h-4 mr-1"/> Actualizar</button></div>
    {error&&<div className="bg-red-50 text-red-700 border-2 border-red-300 p-3 rounded-lg font-bold">{error}</div>}
    <form onSubmit={create} className="bg-white border rounded-xl p-5 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-4">
      <label className="text-xs font-bold">Fecha operativa
        <input type="date" value={fechaOperativaActiva} onChange={e=>{setFechaOperativa(e.target.value);setTurnoId("");setSelected(null);}} className="mt-1 w-full border rounded-lg p-3"/>
      </label>
      <label className="text-xs font-bold">Turno
        <select required value={turnoId} onChange={e=>setTurnoId(e.target.value)} className="mt-1 w-full border rounded-lg p-3">
          <option value="">Seleccionar...</option>
          {turnosFechaSeleccionada.map(t=><option key={v(t.id)} value={v(t.id)}>{t.conductor_nombre||t.conductor_id} - {t.vehiculo_interno||t.vehiculo_placa}</option>)}
        </select>
      </label>

      <button disabled={busy||isLoading||!turnoId} className="self-end py-3 bg-[#FF6321] text-white rounded-lg text-xs font-black uppercase">Abrir rendición</button>
    </form>
    <div className="space-y-6">
      {rendicionesPorFecha.length === 0 ? (
        <div className="bg-white border rounded-xl p-6 text-sm text-slate-500">{fechaOperativaActiva ? `No hay rendiciones registradas para ${formatOperationalDate(fechaOperativaActiva)}.` : "No hay fechas operativas disponibles."}</div>
      ) : rendicionesPorFecha.map(([fecha, items]) => {
        const turnosRepetidos = items.reduce((acc:Record<string, number>, r:any) => {
          const key = v(r.turno_id);
          if (key) acc[key] = (acc[key] || 0) + 1;
          return acc;
        }, {});
        const hayTurnosRepetidos = Object.values(turnosRepetidos).some((count:any) => count > 1);
        return (
          <div key={fecha} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
              <div>
                <h3 className="text-sm font-black uppercase text-[#1A1A1A]">{formatOperationalDate(fecha)}</h3>
                <p className="text-xs text-slate-500">Fecha operativa del turno · {items.length} {items.length === 1 ? "rendición" : "rendiciones"}</p>
              </div>
              {hayTurnosRepetidos && (
                <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  Hay más de una rendición asociada al mismo turno. Importes mostrados por separado.
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {items.map((r:any) => {
                const ex=Number(r.apertura_bs||0)+Number(r.ingresos_bs||0)-Number(r.egresos_bs||0);
                const turno=turnos.find(t => v(t.id) === v(r.turno_id));
                return <button key={v(r.id)} onClick={()=>{
  setSelected(r);
  setQr(r.qr_deposito_bs != null ? String(r.qr_deposito_bs) : "");
  setEfectivo(r.efectivo_entregado_bs != null ? String(r.efectivo_entregado_bs) : "");
  setMotivo("");
  setError("");
}} className={`text-left bg-white border rounded-xl p-5 shadow-sm ${selected?.id===r.id?"border-[#FF6321] ring-2 ring-[#FF6321]/20":"border-slate-200"}`}>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-xs font-black uppercase">{r.conductor_nombre||r.conductor_id}</span>
                    <span className="text-[10px] font-black px-2 py-1 rounded-full bg-slate-100">{r.estado}</span>
                  </div>
                  <p className="mt-2 text-[10px] text-slate-500">Horario {turno?.hora_inicio || "No disponible"}{turno?.hora_fin ? ` - ${turno.hora_fin}` : ""}</p>
                  <div className="grid grid-cols-2 gap-2 mt-4 text-xs">
                    <span>Apertura <b>{money(r.apertura_bs)}</b></span>
                    <span>Ingresos <b>{money(r.ingresos_bs)}</b></span>
                    <span>Egresos <b>{money(r.egresos_bs)}</b></span>
                    <span>Esperado <b>{money(ex)}</b></span>
                  </div>
                  <div className="mt-3 text-xs text-slate-500"><Fuel className="inline w-4 h-4 mr-1"/>{r.cargas_combustible||0} cargas · {money(r.combustible_total_bs)}</div>
                </button>;
              })}
            </div>
          </div>
        );
      })}
    </div>
    {selected&&<div className="bg-white border-2 border-[#1A1A1A] rounded-xl p-5 space-y-5">
      <div className="flex justify-between items-start"><div><h3 className="font-black uppercase">Detalle de rendicion</h3><p className="text-xs text-slate-500 mt-1">Horario {selectedTurno?.hora_inicio || "No disponible"}</p></div>{isProcessed?<div className="text-sm font-black text-emerald-700">{selected.estado==="CERRADA"?"CAJA CERRADA":"RENDICIÓN APROBADA"}</div>:<div className={`text-lg font-black ${Math.abs(diff)>0.009?"text-red-600":"text-emerald-600"}`}>{money(diff)} diferencia</div>}</div>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-sm">
        <div className="bg-slate-50 p-4 rounded-lg">Apertura<br/><b>{money(selected.apertura_bs)}</b></div>
        <div className="bg-slate-50 p-4 rounded-lg">Ingresos<br/><b>{money(selected.ingresos_bs)}</b></div>
        <div className="bg-slate-50 p-4 rounded-lg">Combustible<br/><b>{money(selected.combustible_total_bs)}</b></div>
        <div className="bg-slate-50 p-4 rounded-lg">Saldo esperado<br/><b>{money(expected)}</b></div>
        <div className="bg-orange-50 p-4 rounded-lg">Vueltas realizadas<br/><b>{selectedTurno?.vueltas_realizadas ?? "Sin dato"}</b></div>
      </div>
<div className="border rounded-xl p-4 space-y-3">
  <div className="flex items-center justify-between">
    <h4 className="font-black uppercase text-xs">
      Movimientos de caja
    </h4>
    <button
      type="button"
      onClick={loadMovimientos}
      disabled={loadingMovimientos}
      className="text-xs font-bold text-[#FF6321]"
    >
      {loadingMovimientos ? "Cargando..." : "Actualizar"}
    </button>
  </div>

  {loadingMovimientos ? (
    <p className="text-sm text-slate-500">Cargando movimientos...</p>
  ) : movimientos.length === 0 ? (
    <p className="text-sm text-slate-500">
      No hay movimientos registrados en esta rendicion.
    </p>
  ) : (
    <div className="divide-y">
      {movimientos.map((m: any) => (
        <div
          key={m.id}
          className="py-3 border-b last:border-b-0"
        >
          {editingMovementId === m.id ? (
            <form onSubmit={saveMovement} className="grid grid-cols-1 md:grid-cols-4 gap-2">
              <select
                value={editTipo}
                onChange={e => setEditTipo(e.target.value)}
                disabled={busy}
                className="border rounded-lg p-2 text-sm"
              >
                <option value="INGRESO">INGRESO</option>
                <option value="EGRESO">EGRESO</option>
              </select>

              <input
                value={editConcepto}
                onChange={e => setEditConcepto(e.target.value)}
                disabled={busy}
                required
                className="border rounded-lg p-2 text-sm"
                placeholder="Concepto"
              />

              <input
                type="number"
                min="0"
                step="0.01"
                value={editMonto}
                onChange={e => setEditMonto(e.target.value)}
                disabled={busy}
                required
                className="border rounded-lg p-2 text-sm"
                placeholder="Importe Bs"
              />

              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="px-3 py-2 bg-[#FF6321] text-white rounded-lg text-xs font-bold"
                >
                  Guardar
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={cancelEditMovement}
                  className="px-3 py-2 border rounded-lg text-xs font-bold"
                >
                  Cancelar
                </button>
              </div>
            </form>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-bold text-sm">{m.concepto || "Sin concepto"}</p>
                <p className="text-xs text-slate-500">
                  {m.tipo} · {m.created_at
                    ? new Date(m.created_at).toLocaleString()
                    : ""}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <span
                  className={`font-black text-sm whitespace-nowrap ${
                    m.tipo === "INGRESO" ? "text-emerald-600" : "text-red-600"
                  }`}
                >
                  {m.tipo === "INGRESO" ? "+" : "-"}
                  {money(m.monto_bs)}
                </span>

                {canEditMovements && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => startEditMovement(m)}
                    className="px-3 py-2 border border-[#FF6321] text-[#FF6321] rounded-lg text-xs font-bold cursor-pointer"
                  >
                    Editar
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  )}
</div>      
       {canEditMovements && (
         <form onSubmit={addMovement} className="border rounded-lg p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
           <select value={tipo} onChange={e=>setTipo(e.target.value)} disabled={busy} className="border rounded-lg p-3">
             <option>INGRESO</option>
             <option>EGRESO</option>
           </select>
           <input value={concepto} onChange={e=>setConcepto(e.target.value)} disabled={busy} className="border rounded-lg p-3" placeholder="Concepto: Carreras, otro gasto..."/>
           <input type="number" min="0" step="0.01" value={monto} onChange={e=>setMonto(e.target.value)} disabled={busy} className="border rounded-lg p-3" placeholder="Bs"/>
           <button disabled={busy} className="bg-[#1A1A1A] text-white rounded-lg text-xs font-black uppercase">
             <Plus className="inline w-4 h-4 mr-1"/> Movimiento
           </button>
         </form>
       )}
      <div className="border rounded-lg p-4">
  <h4 className="font-black uppercase text-xs mb-3">Entrega de caja</h4>
  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
    <label className="text-xs font-bold">
      Depósito QR (Bs)
      {isProcessed ? (
        <div className="mt-1 border rounded-lg p-3 bg-slate-50">
          {money(Number(selected.qr_deposito_bs || 0))}
        </div>
      ) : (
        <input type="number" min="0" step="0.01" value={qr}
          onChange={e=>setQr(e.target.value)}
          className="mt-1 w-full border rounded-lg p-3"/>
      )}
    </label>
    <label className="text-xs font-bold">
      Efectivo (Bs)
      {isProcessed ? (
        <div className="mt-1 border rounded-lg p-3 bg-slate-50">
          {money(Number(selected.efectivo_entregado_bs || 0))}
        </div>
      ) : (
        <input type="number" min="0" step="0.01" value={efectivo}
          onChange={e=>setEfectivo(e.target.value)}
          className="mt-1 w-full border rounded-lg p-3"/>
      )}
    </label>
    <div className={`p-3 rounded-lg ${Math.abs(diff)>0.009?"bg-red-50 text-red-700":"bg-emerald-50 text-emerald-700"}`}>
      Entrega total <b>{money(delivered)}</b>
      <br/>Diferencia <b>{money(diff)}</b>
    </div>
  </div>
  {!isProcessed && (
    <label className="block text-xs font-bold mt-3">
      Motivo si existe diferencia
      <textarea value={motivo} onChange={e=>setMotivo(e.target.value)}
        className="mt-1 w-full border rounded-lg p-3"/>
    </label>
  )}
</div>
      <div className="flex flex-wrap gap-3"><button disabled={busy||selected.estado!=="PENDIENTE"&&selected.estado!=="ABIERTA"} onClick={approve} className="px-5 py-3 bg-[#FF6321] text-white rounded-lg text-xs font-black uppercase"><CheckCircle2 className="inline w-4 h-4 mr-1"/> Aprobar rendicion</button><button disabled={busy||selected.estado!=="APROBADA"} onClick={close} className="px-5 py-3 bg-[#1A1A1A] text-white rounded-lg text-xs font-black uppercase">Cerrar caja</button></div>
      {!isProcessed&&Math.abs(diff)>0.009&&<div className="text-xs text-red-700 bg-red-50 p-3 rounded-lg"><TriangleAlert className="inline w-4 h-4 mr-1"/> La diferencia queda marcada para revision y requiere explicacion.</div>}
      <div className="border-t pt-4"><h4 className="font-black uppercase text-xs mb-3">Evidencias de combustible</h4><div className="grid grid-cols-1 md:grid-cols-2 gap-4"><div className="text-xs text-slate-500"><Camera className="inline w-4 h-4 mr-1"/> Las fotografias del tablero y comprobantes vinculados a esta rendición.</div>{Object.entries(photos).filter(([k])=>!k.endsWith("-c")).map(([id,url])=>url?<img key={id} src={url} alt="Tablero de combustible" className="max-h-48 rounded-lg border object-contain"/>:null)}</div></div>
    </div>}
  </section>;
}
