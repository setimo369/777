import React, { useEffect, useMemo, useState } from "react";
import { apiFetch } from "../lib/api.ts";
import {
  Banknote,
  ArrowDownCircle,
  ArrowUpCircle,
  ArrowRightLeft,
  RefreshCw,
  ShieldCheck,  UserRound,
  AlertCircle,
  CheckCircle2,
  LockKeyhole,
  Printer,
  Share2,
  MessageCircle,
} from "lucide-react";

interface CajaAdministrativaProps {
  token: string;
  currentUser: any;
  currentCompany: any;
}

type Caja = {
  id: string;
  empresa_id: string;
  nombre: string;
  saldo_actual_bs: number | string;
  custodio_usuario_id: string | null;
  custodio_nombre?: string;
  custodio_apellido?: string;
  custodio_rol?: string;
  estado: string;
  updated_at?: string;
};

type Administrativo = {
  id: string;
  nombre: string;
  apellido: string;
  correo?: string;
  estado?: string;
  rol_id?: string | number;
  rol_nombre?: string;
};

type Movimiento = {
  id: string;
  tipo: string;
  concepto: string;
  monto_bs: number | string;
  saldo_anterior_bs: number | string;
  saldo_posterior_bs: number | string;
  registrado_por?: string;
  registrado_por_nombre?: string;
  registrado_por_apellido?: string;
  registrado_por_rol?: string;
  custodio_usuario_id?: string | null;
  custodio_nombre?: string;
  custodio_apellido?: string;
  custodio_rol?: string;
  created_at?: string;
  motivo?: string | null;
};

type ReporteCaja = {
  reportId: string;
  generadoEn: string;
  empresaId: string;
  caja: Caja;
  filtros: {
    desde: string | null;
    hasta: string | null;
    tipo: string | null;
    usuarioId: string | null;
    buscar: string | null;
  };
  resumen: {
    saldoInicial: number | null;
    ingresos: number;
    egresos: number;
    devoluciones: number;
    ajustes: number;
    aperturas: number;
    saldoFinal: number | null;
  };
  movimientos: Movimiento[];
};
const money = (value: unknown) =>
  Number(value || 0).toLocaleString("es-BO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const role = (value: unknown) => String(value || "").trim().toLowerCase();

export default function CajaAdministrativa({ token, currentUser, currentCompany }: CajaAdministrativaProps) {
  const [caja, setCaja] = useState<Caja | null>(null);
  const [custodio, setCustodio] = useState<Administrativo | null>(null);
  const [usuarios, setUsuarios] = useState<Administrativo[]>([]);
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [reportDesde, setReportDesde] = useState(() => new Date().toISOString().slice(0, 10));
  const [reportHasta, setReportHasta] = useState(() => new Date().toISOString().slice(0, 10));
  const [reportTipo, setReportTipo] = useState("");
  const [reportUsuarioId, setReportUsuarioId] = useState("");
  const [reportBuscar, setReportBuscar] = useState("");
  const [reportBusy, setReportBusy] = useState(false);
  const [reportData, setReportData] = useState<ReporteCaja | null>(null);

  const [tipo, setTipo] = useState("INGRESO");
  const [concepto, setConcepto] = useState("");
  const [monto, setMonto] = useState("");

  const [destinoId, setDestinoId] = useState("");
  const [motivo, setMotivo] = useState("");
  const [controlDestinoId, setControlDestinoId] = useState("");
  const [controlMotivo, setControlMotivo] = useState("");
  const [custodioInicialId, setCustodioInicialId] = useState("");
  const [custodioInicialMotivo, setCustodioInicialMotivo] = useState("");

  const canManager = ["propietario", "gerente", "founder", "owner"].includes(role(currentUser?.rol));
  const currentIsCustodian = String(caja?.custodio_usuario_id || "") === String(currentUser?.id || "");
  const canOperate = ["propietario", "gerente", "supervisor", "asistente", "founder", "owner"].includes(role(currentUser?.rol));

  const eligible = useMemo(
    () => usuarios.filter((u) => ["gerente", "supervisor", "asistente"].includes(role(u.rol_nombre))),
    [usuarios]
  );

  const clearMessages = () => {
    setError("");
    setSuccess("");
  };

  const load = async () => {
    if (!token) return;
    setLoading(true);
    clearMessages();
    try {
      const [cajaData, usersData] = await Promise.all([
        apiFetch("/api/caja-administrativa", token),
        apiFetch("/api/caja-administrativa/usuarios", token),
      ]);
      setUsuarios(Array.isArray(usersData) ? usersData : []);
      if (!cajaData) {
        setCaja(null);
        setCustodio(null);
        setMovimientos([]);
        return;
      }
      setCaja(cajaData.caja || null);
      setCustodio(cajaData.custodio || null);
      setMovimientos(Array.isArray(cajaData.movimientos) ? cajaData.movimientos : []);
    } catch (err: any) {
      setError(err?.message || "No se pudo cargar la Caja Administrativa.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [token, currentUser?.id]);

  const activateCaja = async () => {
    if (!canManager) return;
    setBusy(true);
    clearMessages();
    try {
      const created = await apiFetch("/api/caja-administrativa", token, {
        method: "POST",
        body: JSON.stringify({ nombre: "Caja Administrativa" }),
      });
      setCaja(created);
      setCustodio(null);
      setMovimientos([]);
      setSuccess("Caja Administrativa activada correctamente.");
    } catch (err: any) {
      setError(err?.message || "No se pudo activar la caja.");
    } finally {
      setBusy(false);
    }
  };

  const registerMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(monto);
    if (!concepto.trim() || !Number.isFinite(amount) || amount <= 0) {
      setError("Concepto y monto positivo son obligatorios.");
      return;
    }
    setBusy(true);
    clearMessages();
    try {
      const result = await apiFetch("/api/caja-administrativa/movimiento", token, {
        method: "POST",
        body: JSON.stringify({
          tipo,
          concepto: concepto.trim(),
          montoBs: amount,
        }),
      });
      const refreshed = await apiFetch("/api/caja-administrativa", token);
      setCustodio(refreshed?.custodio || null);
      setMovimientos(Array.isArray(refreshed?.movimientos) ? refreshed.movimientos : []);
      setCaja(refreshed?.caja || result.caja);
      setConcepto("");
      setMonto("");
      setSuccess(`Movimiento ${tipo.toLowerCase()} registrado.`);
    } catch (err: any) {
      setError(err?.message || "No se pudo registrar el movimiento.");
    } finally {
      setBusy(false);
    }
  };

  const assignInitialCustodian = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!custodioInicialId || !custodioInicialMotivo.trim()) {
      setError("Seleccione custodio y escriba el motivo.");
      return;
    }
    setBusy(true);
    clearMessages();
    try {
      const updated = await apiFetch("/api/caja-administrativa/custodio", token, {
        method: "POST",
        body: JSON.stringify({
          custodioUsuarioId: custodioInicialId,
          motivo: custodioInicialMotivo.trim(),
        }),
      });
      setCaja(updated);
      const found = usuarios.find((u) => String(u.id) === String(custodioInicialId)) || null;
      setCustodio(found);
      setCustodioInicialMotivo("");
      setSuccess("Custodio inicial asignado.");
    } catch (err: any) {
      setError(err?.message || "No se pudo asignar el custodio.");
    } finally {
      setBusy(false);
    }
  };

  const transfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!destinoId || !motivo.trim()) {
      setError("Seleccione el nuevo custodio y escriba el motivo.");
      return;
    }
    setBusy(true);
    clearMessages();
    try {
      const result = await apiFetch("/api/caja-administrativa/transferir", token, {
        method: "POST",
        body: JSON.stringify({
          custodioDestinoId: destinoId,
          motivo: motivo.trim(),
        }),
      });
      setCaja(result.updated);
      const found = usuarios.find((u) => String(u.id) === String(destinoId)) || null;
      setCustodio(found);
      setDestinoId("");
      setMotivo("");
      setSuccess(result.transfer?.tipo === "RECUPERACION_MAESTRA" ? "Custodia recuperada por Control Maestro." : "Custodia transferida correctamente.");
    } catch (err: any) {
      setError(err?.message || "No se pudo transferir la custodia.");
    } finally {
      setBusy(false);
    }
  };

  const masterRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!controlDestinoId || !controlMotivo.trim()) {
      setError("Seleccione el nuevo custodio y escriba el motivo del Control Maestro.");
      return;
    }
    setBusy(true);
    clearMessages();
    try {
      const result = await apiFetch("/api/caja-administrativa/control-maestro", token, {
        method: "POST",
        body: JSON.stringify({
          custodioDestinoId: controlDestinoId,
          motivo: controlMotivo.trim(),
        }),
      });
      setCaja(result.updated);
      const found = usuarios.find((u) => String(u.id) === String(controlDestinoId)) || null;
      setCustodio(found);
      setControlDestinoId("");
      setControlMotivo("");
      setSuccess("Control Maestro ejecutado y custodia reasignada.");
    } catch (err: any) {
      setError(err?.message || "No se pudo ejecutar Control Maestro.");
    } finally {
      setBusy(false);
    }
  };

  const setReportPeriod = (periodo: "hoy" | "semana" | "mes" | "ño") => {
    const now = new Date();
    const formatDate = (date: Date) => date.toISOString().slice(0, 10);
    const end = formatDate(now);
    let start = end;

    if (periodo === "semana") {
      const day = now.getDay();
      const diff = day === 0 ? 6 : day - 1;
      const monday = new Date(now);
      monday.setDate(now.getDate() - diff);
      start = formatDate(monday);
    }

    if (periodo === "mes") {
      start = formatDate(new Date(now.getFullYear(), now.getMonth(), 1));
    }

    if (periodo === "ño") {
      start = formatDate(new Date(now.getFullYear(), 0, 1));
    }

    setReportDesde(start);
    setReportHasta(end);
  };

  const generateReport = async () => {
    if (!token) return;

    if (reportDesde && reportHasta && reportDesde > reportHasta) {
      setError("La fecha desde no puede ser posterior a la fecha hasta.");
      return;
    }

    setReportBusy(true);
    setError("");
    setSuccess("");

    try {
      const params = new URLSearchParams();

      if (reportDesde) params.set("desde", reportDesde);
      if (reportHasta) params.set("hasta", reportHasta);
      if (reportTipo) params.set("tipo", reportTipo);
      if (reportUsuarioId) params.set("usuarioId", reportUsuarioId);
      if (reportBuscar.trim()) params.set("buscar", reportBuscar.trim());

      const data = await apiFetch(
        `/api/caja-administrativa/reporte?${params.toString()}`,
        token
      );

      setReportData(data);
      setSuccess("Reporte de Caja generado correctamente.");
    } catch (err: any) {
      setReportData(null);
      setError(err?.message || "No se pudo generar el reporte de Caja.");
    } finally {
      setReportBusy(false);
    }
  };
  const buildReportMessage = () => {
    if (!reportData) return "";

    const empresa = currentCompany?.nombre || "Empresa";
    const periodo = `${reportData.filtros.desde || "Inicio"} al ${reportData.filtros.hasta || "Actual"}`;

    return [
      `FLOTAIA Enterprise - Reporte de Caja`,
      `Empresa: ${empresa}`,
      `Reporte: ${reportData.reportId}`,
      `Periodo: ${periodo}`,
      ``,
      `Saldo inicial: Bs ${money(reportData.resumen.saldoInicial)}`,
      `Ingresos: Bs ${money(reportData.resumen.ingresos)}`,
      `Egresos: Bs ${money(reportData.resumen.egresos)}`,
      `Devoluciones: Bs ${money(reportData.resumen.devoluciones)}`,
      `Ajustes: Bs ${money(reportData.resumen.ajustes)}`,
      `Aperturas: Bs ${money(reportData.resumen.aperturas)}`,
      `Saldo final: Bs ${money(reportData.resumen.saldoFinal)}`,
      ``,
      `Movimientos: ${reportData.movimientos.length}`,
      `Generado: ${new Date(reportData.generadoEn).toLocaleString("es-BO")}`,
    ].join("\n");
  };

  const handlePrintReport = () => {
    if (!reportData) return;

    const report = document.querySelector(".print-report") as HTMLElement | null;

    if (!report) {
      setError("No se encontro el contenido del reporte para imprimir.");
      return;
    }

    if (document.querySelector(".flotaia-print-clone")) {
      return;
    }

    const clone = report.cloneNode(true) as HTMLElement;
    clone.classList.add("flotaia-print-clone");

    const printStyles = document.createElement("style");
    printStyles.setAttribute("data-flotaia-print", "true");
    printStyles.textContent = `
      .flotaia-print-clone {
        display: none !important;
      }

      @media print {
        @page {
          size: A4 landscape;
          margin: 8mm;
        }

        html, body {
          margin: 0 !important;
          padding: 0 !important;
          background: white !important;
        }

        body > *:not(.flotaia-print-clone) {
          display: none !important;
        }

        body > .flotaia-print-clone {
          display: block !important;
          position: static !important;
          width: 100% !important;
          max-width: none !important;
          height: auto !important;
          margin: 0 !important;
          padding: 0 !important;
          border: 0 !important;
          box-shadow: none !important;
          overflow: visible !important;
          visibility: visible !important;
        }

        .flotaia-print-clone,
        .flotaia-print-clone * {
          visibility: visible !important;
        }

        .flotaia-print-clone .overflow-x-auto {
          overflow: visible !important;
        }

        .flotaia-print-clone table {
          width: 100% !important;
          border-collapse: collapse !important;
        }

        .flotaia-print-clone thead {
          display: table-header-group;
        }

        .flotaia-print-clone tr {
          break-inside: avoid;
          page-break-inside: avoid;
        }

        .flotaia-print-clone button {
          display: none !important;
        }
      }
    `;

    document.head.appendChild(printStyles);
    document.body.appendChild(clone);

    let cleaned = false;

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      clone.remove();
      printStyles.remove();
    };

    window.addEventListener("afterprint", cleanup, { once: true });

    try {
      window.print();
    } catch (error) {
      cleanup();
      window.removeEventListener("afterprint", cleanup);
      setError("No fue posible abrir la vista de impresion.");
    }
  };
  const handleShareReport = async () => {
    if (!reportData) return;

    const message = buildReportMessage();

    if (navigator.share) {
      try {
        await navigator.share({
          title: "Reporte de Caja - FLOTAIA Enterprise",
          text: message,
        });
        return;
      } catch (err: any) {
        if (err?.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(message);
      setSuccess("Resumen del reporte copiado al portapapeles.");
    } catch {
      setError("No fue posible compartir ni copiar el reporte.");
    }
  };

  const handleWhatsAppReport = () => {
    if (!reportData) return;

    const message = buildReportMessage();
    const url = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };
  if (loading) {
    return (
      <section className="flex items-center justify-center py-20">
        <RefreshCw className="w-6 h-6 text-[#FF6321] animate-spin" />
        <span className="ml-3 text-sm font-bold">CARGANDO CAJA ADMINISTRATIVA...</span>
      </section>
    );
  }

  if (!canOperate) {
    return <section className="bg-white border-2 border-black p-6 font-bold">No tienes permiso para operar la Caja Administrativa.</section>;
  }

  return (
    <section className="space-y-6">
      <style>{`
        @page { size: A4 landscape; margin: 8mm; }
        @media print {
          body * { visibility: hidden !important; }
          .print-report, .print-report * { visibility: visible !important; }
          .print-report {
            position: absolute !important;
            left: 0 !important; top: 0 !important; width: 100% !important;
            border: 0 !important; overflow: visible !important;
            color: #000 !important; background: #fff !important;
            font-size: 9pt !important;
          }
          .print-report .overflow-x-auto { overflow: visible !important; }
          .print-report table { width: 100% !important; border-collapse: collapse !important; }
          .print-report thead { display: table-header-group; }
          .print-report tr { break-inside: avoid; page-break-inside: avoid; }
          .print-report th, .print-report td { padding: 4px !important; font-size: 8pt !important; }
          .print-report button { display: none !important; }
          .print-report .grid { break-inside: avoid; }
        }
      `}</style>
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[#FF6321] text-[10px] font-black font-mono uppercase">
            <Banknote className="w-4 h-4" /> Control financiero operativo
          </div>
          <h2 className="text-2xl md:text-3xl font-black uppercase text-[#1A1A1A] mt-1">Caja Administrativa</h2>
          <p className="text-sm text-slate-500">Una sola caja por empresa · custodia transferible entre personal administrativo.</p>
          <div className="mt-3 inline-flex flex-col border-2 border-[#1A1A1A] px-3 py-2 bg-white">
            <span className="text-[9px] font-black uppercase text-slate-400">Usuario actual</span>
            <span className="text-sm font-black text-[#1A1A1A]">{`${currentUser?.nombre || ""} ${currentUser?.apellido || ""}`.trim()}</span>
            <span className="text-[10px] font-black uppercase text-[#FF6321]">{`${currentUser?.rol || ""} · ${currentCompany?.nombre || "Sin empresa"}`}</span>
          </div>
        </div>
      </div>

      {error && <div className="bg-red-50 text-red-700 border-2 border-red-300 p-3 rounded-lg font-bold flex gap-2"><AlertCircle className="w-4 h-4 shrink-0" />{error}</div>}
      {success && <div className="bg-emerald-50 text-emerald-700 border-2 border-emerald-300 p-3 rounded-lg font-bold flex gap-2"><CheckCircle2 className="w-4 h-4 shrink-0" />{success}</div>}

      {!caja ? (
        <div className="bg-white border-2 border-black p-8 text-center space-y-4">
          <Banknote className="w-12 h-12 mx-auto text-[#FF6321]" />
          <h3 className="text-xl font-black uppercase">Caja no activada</h3>
          <p className="text-sm text-slate-500">La empresa todavía no tiene una Caja Administrativa activa.</p>
          {canManager && <button onClick={activateCaja} disabled={busy} className="px-5 py-3 bg-[#FF6321] text-white font-black uppercase text-xs">Activar Caja Administrativa</button>}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-[#1A1A1A] text-white p-6 border-2 border-black">
              <div className="text-[10px] uppercase font-black text-white/50">Saldo actual</div>
              <div className="text-3xl font-black mt-2">Bs {money(caja.saldo_actual_bs)}</div>
            </div>
            <div className="bg-white border-2 border-black p-6">
              <div className="text-[10px] uppercase font-black text-slate-400">Custodio actual</div>
              <div className="text-lg font-black mt-2">{custodio ? `${custodio.nombre} ${custodio.apellido}` : "SIN CUSTODIO"}</div>
              <div className="text-[10px] text-slate-500 uppercase mt-1">{custodio?.rol_nombre || "Pendiente de asignación"}</div>
            </div>
            <div className="bg-white border-2 border-black p-6">
              <div className="text-[10px] uppercase font-black text-slate-400">Estado</div>
              <div className="flex items-center gap-2 mt-2 font-black"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />{caja.estado}</div>
              <div className="text-[10px] text-slate-400 mt-2">Actualización en tiempo real del estado local</div>
            </div>
          </div>

          {!caja.custodio_usuario_id && canManager && (
            <form onSubmit={assignInitialCustodian} className="bg-white border-2 border-black p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-3 font-black uppercase text-sm flex items-center gap-2"><UserRound className="w-4 h-4 text-[#FF6321]" /> Asignación inicial de custodio</div>
              <label className="text-xs font-bold">Custodio<select value={custodioInicialId} onChange={(e) => setCustodioInicialId(e.target.value)} className="mt-1 w-full border-2 border-slate-300 p-3" required><option value="">Seleccionar...</option>{eligible.map((u) => <option key={u.id} value={u.id}>{u.nombre} {u.apellido} · {u.rol_nombre}</option>)}</select></label>
              <label className="text-xs font-bold md:col-span-2">Motivo<input value={custodioInicialMotivo} onChange={(e) => setCustodioInicialMotivo(e.target.value)} className="mt-1 w-full border-2 border-slate-300 p-3" placeholder="Ej.: Entrega inicial de caja" required /></label>
              <button disabled={busy} className="md:col-span-3 bg-[#FF6321] text-white py-3 font-black uppercase text-xs">Asignar custodio</button>
            </form>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <form onSubmit={registerMovement} className="bg-white border-2 border-black p-5 space-y-4">
              <div className="font-black uppercase text-sm flex items-center gap-2"><ArrowUpCircle className="w-4 h-4 text-emerald-600" /> Registrar movimiento</div>
              <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs font-bold">Tipo<select value={tipo} onChange={(e) => setTipo(e.target.value)} className="mt-1 w-full border-2 border-slate-300 p-3"><option value="INGRESO">Ingreso</option><option value="EGRESO">Egreso</option><option value="DEVOLUCION">Devolución</option><option value="AJUSTE">Ajuste</option><option value="APERTURA">Apertura</option></select></label>
                <label className="text-xs font-bold">Monto Bs<input type="number" min="0.01" step="0.01" value={monto} onChange={(e) => setMonto(e.target.value)} className="mt-1 w-full border-2 border-slate-300 p-3" required /></label>
              </div>
              <label className="text-xs font-bold">Concepto<input value={concepto} onChange={(e) => setConcepto(e.target.value)} className="mt-1 w-full border-2 border-slate-300 p-3" placeholder="Ej.: Fondo operativo" required /></label>
              <button disabled={busy} className="w-full bg-[#1A1A1A] text-white py-3 font-black uppercase text-xs">Registrar movimiento</button>
            </form>

            <form onSubmit={transfer} className="bg-white border-2 border-black p-5 space-y-4">
              <div className="font-black uppercase text-sm flex items-center gap-2"><ArrowRightLeft className="w-4 h-4 text-[#FF6321]" /> Transferir custodia</div>
              <div className="text-xs text-slate-500">{currentIsCustodian ? "Eres el custodio actual." : canManager ? "Control de Gerente disponible." : "Solo el custodio actual puede transferir."}</div>
                  <label className="text-xs font-bold">Nuevo custodio<select value={destinoId} onChange={(e) => setDestinoId(e.target.value)} className="mt-1 w-full border-2 border-slate-300 p-3" required><option value="">Seleccionar...</option>{eligible.filter((u) => String(u.id) !== String(caja.custodio_usuario_id || "")).map((u) => <option key={u.id} value={u.id}>{u.nombre} {u.apellido} · {u.rol_nombre}</option>)}</select></label>
              <label className="text-xs font-bold">Motivo<input value={motivo} onChange={(e) => setMotivo(e.target.value)} className="mt-1 w-full border-2 border-slate-300 p-3" placeholder="Ej.: Cambio de turno" required /></label>
              <button disabled={busy || !caja.custodio_usuario_id || (!currentIsCustodian && !canManager)} className="w-full bg-[#FF6321] text-white py-3 font-black uppercase text-xs">Transferir custodia</button>
            </form>
          </div>

          {canManager && caja.custodio_usuario_id && (
            <form onSubmit={masterRecovery} className="bg-amber-50 border-2 border-amber-400 p-5 space-y-4">
              <div className="font-black uppercase text-sm flex items-center gap-2"><LockKeyhole className="w-4 h-4" /> Control Maestro</div>
              <p className="text-xs text-amber-900">Permite recuperar la custodia cuando el custodio actual no puede entregar el control de la caja.</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <select value={controlDestinoId} onChange={(e) => setControlDestinoId(e.target.value)} className="border-2 border-amber-300 p-3 text-xs" required><option value="">Nuevo custodio...</option>{eligible.filter((u) => String(u.id) !== String(caja.custodio_usuario_id)).map((u) => <option key={u.id} value={u.id}>{u.nombre} {u.apellido} · {u.rol_nombre}</option>)}</select>
                  <input value={controlMotivo} onChange={(e) => setControlMotivo(e.target.value)} className="border-2 border-amber-300 p-3 text-xs md:col-span-2" placeholder="Motivo obligatorio: teléfono perdido, batería agotada, etc." required />
              </div>
              <button disabled={busy} className="bg-amber-500 text-black px-5 py-3 font-black uppercase text-xs">Ejecutar Control Maestro</button>
            </form>
          )}

          <div className="bg-white border-2 border-black">
          <div className="bg-white border-2 border-black">
            <div className="p-5 border-b-2 border-black flex items-center justify-between gap-4">
              <div>
                <div className="font-black uppercase text-sm">Reportes de Caja</div>
                <div className="text-[10px] text-slate-500 mt-1 uppercase">Libro administrativo y respaldo financiero</div>
              </div>
              <button
                type="button"
                onClick={generateReport}
                disabled={reportBusy}
                className="bg-black text-white px-5 py-3 font-black uppercase text-xs disabled:opacity-50"
              >
                {reportBusy ? "Generando..." : "Generar reporte"}
              </button>
            </div>

            <div className="p-5 space-y-5">
              <div>
                <div className="text-[10px] font-black uppercase text-slate-500 mb-2">Periodo rapido</div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setReportPeriod("hoy")} className="border-2 border-black px-4 py-2 text-xs font-black uppercase">Hoy</button>
                  <button type="button" onClick={() => setReportPeriod("semana")} className="border-2 border-black px-4 py-2 text-xs font-black uppercase">Semana</button>
                  <button type="button" onClick={() => setReportPeriod("mes")} className="border-2 border-black px-4 py-2 text-xs font-black uppercase">Mes</button>
                    <button type="button" onClick={() => setReportPeriod("ño")} className="border-2 border-black px-4 py-2 text-xs font-black uppercase">ño</button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
                <label className="text-xs font-black uppercase">
                  Desde
                  <input
                    type="date"
                    value={reportDesde}
                    onChange={(e) => setReportDesde(e.target.value)}
                    className="mt-1 w-full border-2 border-black p-2 font-mono text-xs"
                  />
                </label>

                <label className="text-xs font-black uppercase">
                  Hasta
                  <input
                    type="date"
                    value={reportHasta}
                    onChange={(e) => setReportHasta(e.target.value)}
                    className="mt-1 w-full border-2 border-black p-2 font-mono text-xs"
                  />
                </label>

                <label className="text-xs font-black uppercase">
                  Tipo
                  <select
                    value={reportTipo}
                    onChange={(e) => setReportTipo(e.target.value)}
                    className="mt-1 w-full border-2 border-black p-2 text-xs bg-white"
                  >
                    <option value="">Todos</option>
                    <option value="INGRESO">Ingreso</option>
                    <option value="EGRESO">Egreso</option>
                    <option value="DEVOLUCION">Devolución</option>
                    <option value="AJUSTE">Ajuste</option>
                    <option value="APERTURA">Apertura</option>
                  </select>
                </label>

                <label className="text-xs font-black uppercase">
                  Usuario
                  <select
                    value={reportUsuarioId}
                    onChange={(e) => setReportUsuarioId(e.target.value)}
                    className="mt-1 w-full border-2 border-black p-2 text-xs bg-white"
                  >
                    <option value="">Todos</option>
                    {eligible.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.nombre} {u.apellido} - {u.rol_nombre}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-xs font-black uppercase">
                  Buscar
                  <input
                    type="text"
                    value={reportBuscar}
                    onChange={(e) => setReportBuscar(e.target.value)}
                    placeholder="Concepto o motivo"
                    className="mt-1 w-full border-2 border-black p-2 text-xs"
                  />
                </label>
              </div>

              {reportData && (
                <div className="print-report border-2 border-black">
                  <div className="p-4 border-b-2 border-black flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                    <div>
                      <div className="font-black uppercase text-sm">Reporte generado</div>
                      <div className="text-[10px] font-mono text-slate-500 mt-1">
                        {reportData.reportId}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <div className="text-[10px] text-slate-500 mr-1">
                        Generado: {new Date(reportData.generadoEn).toLocaleString("es-BO")}
                      </div>
                      <button
                        type="button"
                        onClick={handlePrintReport}
                        title="Imprimir reporte"
                        aria-label="Imprimir reporte"
                        className="border-2 border-black p-2 hover:bg-black hover:text-white transition-colors"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleShareReport}
                        title="Compartir reporte"
                        aria-label="Compartir reporte"
                        className="border-2 border-black p-2 hover:bg-black hover:text-white transition-colors"
                      >
                        <Share2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleWhatsAppReport}
                        title="Enviar por WhatsApp"
                        aria-label="Enviar por WhatsApp"
                        className="border-2 border-black p-2 hover:bg-black hover:text-white transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 divide-x divide-y border-b-2 border-black">
                    <div className="p-3">
                      <div className="text-[9px] uppercase text-slate-500">Saldo inicial</div>
                      <div className="font-black text-sm">Bs {money(reportData.resumen.saldoInicial)}</div>
                    </div>
                    <div className="p-3">
                      <div className="text-[9px] uppercase text-slate-500">Ingresos</div>
                      <div className="font-black text-sm">Bs {money(reportData.resumen.ingresos)}</div>
                    </div>
                    <div className="p-3">
                      <div className="text-[9px] uppercase text-slate-500">Egresos</div>
                      <div className="font-black text-sm">Bs {money(reportData.resumen.egresos)}</div>
                    </div>
                    <div className="p-3">
                      <div className="text-[9px] uppercase text-slate-500">Devoluciones</div>
                      <div className="font-black text-sm">Bs {money(reportData.resumen.devoluciones)}</div>
                    </div>
                    <div className="p-3">
                      <div className="text-[9px] uppercase text-slate-500">Ajustes</div>
                      <div className="font-black text-sm">Bs {money(reportData.resumen.ajustes)}</div>
                    </div>
                    <div className="p-3">
                      <div className="text-[9px] uppercase text-slate-500">Aperturas</div>
                      <div className="font-black text-sm">Bs {money(reportData.resumen.aperturas)}</div>
                    </div>
                    <div className="p-3">
                      <div className="text-[9px] uppercase text-slate-500">Saldo final</div>
                      <div className="font-black text-sm">Bs {money(reportData.resumen.saldoFinal)}</div>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-black text-white">
                        <tr className="text-[9px] uppercase">
                          <th className="p-3">Fecha</th>
                          <th className="p-3">Tipo</th>
                          <th className="p-3">Concepto</th>
                          <th className="p-3">Monto</th>
                          <th className="p-3">Saldo posterior</th>
                          <th className="p-3">Registrado por</th>
                          <th className="p-3">Custodio</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {reportData.movimientos.map((m) => (
                          <tr key={m.id} className="text-xs">
                            <td className="p-3 whitespace-nowrap">
                              {m.created_at ? new Date(m.created_at).toLocaleString("es-BO") : ""}
                            </td>
                            <td className="p-3 font-black">{m.tipo}</td>
                            <td className="p-3 font-bold">{m.concepto}</td>
                            <td className="p-3 font-black whitespace-nowrap">Bs {money(m.monto_bs)}</td>
                            <td className="p-3 whitespace-nowrap">Bs {money(m.saldo_posterior_bs)}</td>
                            <td className="p-3">
                              {[m.registrado_por_nombre, m.registrado_por_apellido].filter(Boolean).join(" ") || "Usuario no identificado"}
                              {m.registrado_por_rol ? ` - ${m.registrado_por_rol}` : ""}
                            </td>
                            <td className="p-3">
                              {[m.custodio_nombre, m.custodio_apellido].filter(Boolean).join(" ") || "No determinado"}
                              {m.custodio_rol ? ` - ${m.custodio_rol}` : ""}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {reportData.movimientos.length === 0 && (
                    <div className="p-8 text-center text-sm text-slate-400">
                      No existen movimientos para los filtros seleccionados.
                    </div>
                  )}

                <div className="border-t-2 border-black p-5">
                  <div className="font-black uppercase text-sm mb-4">Cierre financiero del periodo</div>
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                    <div className="border p-3">
                      <div className="text-[9px] uppercase text-slate-500">Ingresos</div>
                      <div className="font-black text-sm">Bs {money(reportData.resumen.ingresos)}</div>
                    </div>
                    <div className="border p-3">
                      <div className="text-[9px] uppercase text-slate-500">Egresos</div>
                      <div className="font-black text-sm">Bs {money(reportData.resumen.egresos)}</div>
                    </div>
                    <div className="border p-3">
                      <div className="text-[9px] uppercase text-slate-500">Devoluciones</div>
                      <div className="font-black text-sm">Bs {money(reportData.resumen.devoluciones)}</div>
                    </div>
                    <div className="border p-3">
                      <div className="text-[9px] uppercase text-slate-500">Ajustes</div>
                      <div className="font-black text-sm">Bs {money(reportData.resumen.ajustes)}</div>
                    </div>
                    <div className="border p-3">
                      <div className="text-[9px] uppercase text-slate-500">Aperturas</div>
                      <div className="font-black text-sm">Bs {money(reportData.resumen.aperturas)}</div>
                    </div>
                    <div className="border-2 border-black p-3">
                      <div className="text-[9px] uppercase">Saldo final</div>
                      <div className="font-black text-base">Bs {money(reportData.resumen.saldoFinal)}</div>
                    </div>
                  </div>
                </div>

                <div className="border-t-2 border-black p-5">
                  <div className="font-black uppercase text-sm mb-5">Responsables y conformidad</div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                    <div>
                      <div className="text-[9px] uppercase text-slate-500">Elaborado por</div>
                      <div className="font-black text-sm mt-1">{[currentUser?.nombre, currentUser?.apellido].filter(Boolean).join(" ") || "Usuario no identificado"}</div>
                      <div className="text-[10px] text-slate-500">{currentUser?.rol || ""}</div>
                      <div className="mt-12 border-t border-black pt-2 text-[10px] uppercase">Firma</div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase text-slate-500">Custodio</div>
                      <div className="font-black text-sm mt-1">{[reportData.caja?.custodio_nombre, reportData.caja?.custodio_apellido].filter(Boolean).join(" ") || "No determinado"}</div>
                      <div className="text-[10px] text-slate-500">{reportData.caja?.custodio_rol || ""}</div>
                      <div className="mt-12 border-t border-black pt-2 text-[10px] uppercase">Firma</div>
                    </div>
                  </div>
                  <div className="mt-6 text-[10px] text-slate-500">Documento generado automaticamente por FLOTAIA Enterprise.</div>
                </div>
                </div>
              )}
            </div>
          </div>

            <div className="p-5 border-b-2 border-black flex items-center justify-between"><div className="font-black uppercase text-sm">Libro de movimientos</div><div className="text-[10px] font-mono text-slate-400">{movimientos.length} registros</div></div>
            {movimientos.length === 0 ? <div className="p-8 text-center text-sm text-slate-400">No existen movimientos administrativos todavía.</div> : <div className="divide-y">{movimientos.map((m) => <div key={m.id} className="p-4 grid grid-cols-1 md:grid-cols-5 gap-2 items-center"><div className="text-xs font-black uppercase">{m.tipo}</div><div className="text-sm font-bold md:col-span-2">{m.concepto}</div><div className="text-sm font-black">Bs {money(m.monto_bs)}</div><div className="text-xs text-slate-500">Saldo: Bs {money(m.saldo_posterior_bs)}<br />{m.created_at ? new Date(m.created_at).toLocaleString("es-BO") : ""}<div className="mt-1 text-[10px] text-slate-500">Realizado por: <span className="font-bold text-slate-700">{[m.registrado_por_nombre, m.registrado_por_apellido].filter(Boolean).join(" ") || "Usuario no identificado"}</span>{m.registrado_por_rol ? ` · ${m.registrado_por_rol}` : ""}</div><div className="text-[10px] text-slate-500">Custodio al momento: <span className="font-bold text-slate-700">{m.custodio_usuario_id ? `${m.custodio_nombre || ""} ${m.custodio_apellido || ""}`.trim() || "No determinado" : "No determinado"}</span>{m.custodio_rol ? ` · ${m.custodio_rol}` : ""}</div></div></div>)}</div>}
          </div>

          <div className="bg-white border-2 border-black p-5">
            <div className="font-black uppercase text-sm mb-4 flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-[#FF6321]" /> Personal administrativo elegible</div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">{eligible.map((u) => <div key={u.id} className="border p-3"><div className="font-black text-sm">{u.nombre} {u.apellido}</div><div className="text-[10px] uppercase text-slate-500">{u.rol_nombre}</div><div className="text-[10px] mt-2">{String(u.id) === String(caja.custodio_usuario_id) ? "CUSTODIO ACTUAL" : "Disponible para custodia"}</div></div>)}</div>
          </div>
        </>
      )}
    </section>
  );
}








