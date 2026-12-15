import React, { useEffect, useMemo, useState } from "react";
import { User, Car, FileText, Bell, Calendar, Gauge, Fuel, AlertTriangle, Download, Upload, RefreshCw, X, Clock, Banknote, Camera, CheckCircle2, Home, Menu, KeyRound, LockKeyhole, LogOut } from "lucide-react";
import { Conductor, Vehiculo, Documento, Usuario, Empresa, Asignacion } from "../types.ts";
import { apiFetch } from "../lib/api.ts";
import { supabase } from "../lib/supabase.ts";

interface PortalConductorProps {
  onNavigateSection?: (section: "inicio" | "perfil" | "vehiculo" | "turno" | "combustible" | "rendicion" | "liquidacion" | "documentos" | "notificaciones") => void;
  currentUser: Usuario;
  currentCompany: Empresa | null;
  conductores: Conductor[];
  vehiculos: Vehiculo[];
  documentos: Documento[];
  asignaciones: Asignacion[];
  turnos: any[];
  combustibles: any[];
  rendiciones: any[];
  token: string;
  empresaId: string;
  onCloseTurno: (id: string, data: any) => Promise<any>;
  onRefreshOperational: () => Promise<void>;
  onUploadDocument: (data: Omit<Documento, "id" | "usuarioId">) => Promise<void>;
  isUploadLoading: boolean;
  onLogout: () => Promise<void>;
}

async function uploadEvidence(file: File, empresaId: string, turnoId: string, type: string) {
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
  const path = `${empresaId}/${turnoId}/${type}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("flotaia-evidencias").upload(path, file, {
    upsert: false,
    contentType: file.type || "image/jpeg",
  });
  if (error) throw error;
  return path;
}

export default function PortalConductor({
  currentUser, currentCompany, conductores, vehiculos, documentos, asignaciones,
  turnos, combustibles, rendiciones, token, empresaId, onCloseTurno, onRefreshOperational,
  onUploadDocument, isUploadLoading, onLogout,
}: PortalConductorProps) {
  type Tab = "inicio" | "perfil" | "vehiculo" | "turno" | "combustible" | "rendicion" | "liquidacion" | "documentos" | "notificaciones";
    const [activeSubTab, setActiveSubTab] = useState<Tab>("inicio");
  const [ahora, setAhora] = useState(() => Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setAhora(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);
  useEffect(() => {
    const handleNavigate = (event: Event) => {
      const customEvent = event as CustomEvent<Tab>;
      if (customEvent.detail) {
        setActiveSubTab(customEvent.detail);
        setIsDriverMenuOpen(false);
      }
    };
    window.addEventListener("flotaia:driver-navigation", handleNavigate);
    return () => window.removeEventListener("flotaia:driver-navigation", handleNavigate);
  }, []);
  const [isDriverMenuOpen, setIsDriverMenuOpen] = useState(false);
  const [isPasswordDialogOpen, setIsPasswordDialogOpen] = useState(false);
  const [driverNewPassword, setDriverNewPassword] = useState("");
  const [driverConfirmPassword, setDriverConfirmPassword] = useState("");
  const [isDriverPasswordSaving, setIsDriverPasswordSaving] = useState(false);
  const [driverPasswordMessage, setDriverPasswordMessage] = useState("");
  const [driverPasswordError, setDriverPasswordError] = useState("");
  const [busy, setBusy] = useState(false);
  const [opError, setOpError] = useState("");
  const [notice, setNotice] = useState("");

  const [kmInicial, setKmInicial] = useState("");
  const [gasInicial, setGasInicial] = useState("");
  const [gnvInicial, setGnvInicial] = useState("");
  const [fotoInicial, setFotoInicial] = useState<File | null>(null);
  const [dieselBarrasInicial, setDieselBarrasInicial] = useState("");
  const [bateriaInicialPct, setBateriaInicialPct] = useState("");
  const [checklistPreoperacional, setChecklistPreoperacional] = useState<Record<string, string>>({});
  const [fotosPreoperacionales, setFotosPreoperacionales] = useState<Record<string, File | null>>({});
  const [defectoCritico, setDefectoCritico] = useState(false);
  const [detalleDefectoCritico, setDetalleDefectoCritico] = useState("");
  const [observacionesPreoperacionales, setObservacionesPreoperacionales] = useState("");

  const [kmFinal, setKmFinal] = useState("");
  const [vueltasRealizadas, setVueltasRealizadas] = useState("");
  const [gasFinal, setGasFinal] = useState("");
  const [gasFinalPct, setGasFinalPct] = useState("");
  const [gnvFinal, setGnvFinal] = useState("");
  const [gnvFinalPct, setGnvFinalPct] = useState("");
  const [fotoFinal, setFotoFinal] = useState<File | null>(null);

  const [fuelType, setFuelType] = useState("Gasolina");
  const [fuelAmount, setFuelAmount] = useState("");
  const [fuelLiters, setFuelLiters] = useState("");
  const [fuelKm, setFuelKm] = useState("");
  const [beforeBars, setBeforeBars] = useState("");
  const [beforePct, setBeforePct] = useState("");
  const [afterBars, setAfterBars] = useState("");
  const [afterPct, setAfterPct] = useState("");
  const [receiptNo, setReceiptNo] = useState("");
  const [dashboardPhoto, setDashboardPhoto] = useState<File | null>(null);
  const [receiptPhoto, setReceiptPhoto] = useState<File | null>(null);
  const [fuelObs, setFuelObs] = useState("");

  const [openingCash, setOpeningCash] = useState("");
  const [turnoCorreccionId, setTurnoCorreccionId] = useState("");
  const [movementType, setMovementType] = useState("INGRESO");
  const [movementConcept, setMovementConcept] = useState("");
  const [movementAmount, setMovementAmount] = useState("");
  const [qrDeposit, setQrDeposit] = useState("");
  const [cashDelivered, setCashDelivered] = useState("");

  // HISTORIAL FINANCIERO DE LA RENDICION
  const [rendicionMovimientos, setRendicionMovimientos] = useState<any[]>([]);
  const [movimientosLoading, setMovimientosLoading] = useState(false);
  const [movimientosError, setMovimientosError] = useState("");
  // MOVIMIENTOS DE RENDICIONES HISTORICAS
  const [movimientosHistoricos, setMovimientosHistoricos] = useState<Record<string, any[]>>({});
  const [movimientosHistoricosLoading, setMovimientosHistoricosLoading] = useState(false);
  const [movimientosHistoricosError, setMovimientosHistoricosError] = useState("");

  // Existing personal/document state
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [docTipo, setDocTipo] = useState("Licencia Conducir");
  const [docNombre, setDocNombre] = useState("");
  const [fechaEmision, setFechaEmision] = useState("");
  const [fechaVencimiento, setFechaVencimiento] = useState("");
  const [fileBase64, setFileBase64] = useState("");
  const [fileName, setFileName] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [liquidaciones, setLiquidaciones] = useState<any[]>([]);
  const [liquidacionLoading, setLiquidacionLoading] = useState(false);
  const [liquidacionError, setLiquidacionError] = useState("");
  // HISTORIAL-DIARIO-SETII-20261027
  const [historialFecha, setHistorialFecha] = useState(() => {
    const fecha = new Date();
    fecha.setMinutes(fecha.getMinutes() - fecha.getTimezoneOffset());
    return fecha.toISOString().slice(0, 10);
  });

  const conductorProfile = conductores.find((c) => c.usuarioId === currentUser.id);
  const activeAssignment = conductorProfile ? asignaciones.find((a) => String(a.conductorId) === String(conductorProfile.id) && a.activo === true && a.estado === "Activo") : null;
  const assignedVehicle = activeAssignment ? vehiculos.find((v) => v.id === activeAssignment.vehiculoId) : null;
  const personalDocs = documentos.filter((d) => d.usuarioId === currentUser.id);
  const myTurnos = turnos.filter((t) => !conductorProfile || String(t.conductor_id ?? t.conductorId) === String(conductorProfile.id));
  const openTurno = myTurnos.find((t) => String(t.estado).toUpperCase() === "ABIERTO");
  const pendingTurno = myTurnos.find((t) => String(t.estado).toUpperCase() === "PENDIENTE");
  const pendingVehicle = pendingTurno
    ? vehiculos.find((v) => String(v.id) === String(pendingTurno.vehiculo_id ?? pendingTurno.vehiculoId))
    : null;
  const inicioTurnoPortal = Date.parse(String(openTurno?.hora_inicio ?? openTurno?.horaInicio ?? ""));
  const minutosTranscurridos = openTurno && Number.isFinite(inicioTurnoPortal)
    ? Math.max(0, Math.floor((ahora - inicioTurnoPortal) / 60000))
    : null;
  const duracionTurnoPortal = minutosTranscurridos === null
    ? "No disponible"
    : `${String(Math.floor(minutosTranscurridos / 60)).padStart(2, "0")} h ${String(minutosTranscurridos % 60).padStart(2, "0")} min`;

  const numeroTurnoPortal = Number(openTurno?.turno_operativo ?? openTurno?.turnoOperativo ?? 0);
  const horarioTurnoPortal =
    numeroTurnoPortal === 1 ? "07:00 a 15:00" :
    numeroTurnoPortal === 2 ? "15:00 a 00:00" : "";
   const ultimasRendicionesPorTurno = new Map<string, any>();

  rendiciones.forEach((r) => {
    const idTurno = String(r.turno_id ?? r.turnoId ?? "");
    if (!idTurno) return;

    const anterior = ultimasRendicionesPorTurno.get(idTurno);
    if (
      !anterior ||
      new Date(r.created_at).getTime() > new Date(anterior.created_at).getTime()
    ) {
      ultimasRendicionesPorTurno.set(idTurno, r);
    }
  });

  const turnosConRendicionRechazada = myTurnos
    .map((turno) => ({
      turno,
      rendicion: ultimasRendicionesPorTurno.get(String(turno.id)),
    }))
    .filter(({ turno, rendicion }) =>
      String(turno.estado).toUpperCase() === "CERRADO" &&
      (!rendicion || String(rendicion.estado).toUpperCase() === "RECHAZADA")
    );
  const turnoRendicionSeleccionado =
    turnosConRendicionRechazada.find(
      ({ turno }) => String(turno.id) === turnoCorreccionId
    )?.turno ?? null;

    const rendicionActivaTurnoAbierto = openTurno
    ? rendiciones.find((r) =>
        String(r.turno_id ?? r.turnoId) === String(openTurno.id) &&
        ["ABIERTA", "PENDIENTE"].includes(String(r.estado).toUpperCase())
      ) || null
    : null;

  const turnoRendicion = rendicionActivaTurnoAbierto
    ? openTurno
    : turnoRendicionSeleccionado || openTurno;

  const myRendicion = turnoRendicion
    ? rendiciones.find((r) =>
        String(r.turno_id ?? r.turnoId) === String(turnoRendicion.id) &&
        ["ABIERTA", "PENDIENTE"].includes(String(r.estado).toUpperCase())
      ) || null
    : null;

  // CARGA AUTOMATICA DEL HISTORIAL DE MOVIMIENTOS DE CAJA
  useEffect(() => {
    let activo = true;

    const cargarMovimientos = async () => {
      if (!myRendicion?.id || !token) {
        setRendicionMovimientos([]);
        setMovimientosError("");
        setMovimientosLoading(false);
        return;
      }

      setMovimientosLoading(true);
      setMovimientosError("");

      try {
        const data = await apiFetch(
          `/api/rendiciones/${myRendicion.id}/movimientos`,
          token
        );

        if (activo) {
          setRendicionMovimientos(Array.isArray(data) ? data : []);
        }
      } catch (error: any) {
        if (activo) {
          setRendicionMovimientos([]);
          setMovimientosError(error?.message || "No se pudieron cargar los movimientos.");
        }
      } finally {
        if (activo) setMovimientosLoading(false);
      }
    };

    void cargarMovimientos();

    return () => {
      activo = false;
    };
  }, [myRendicion?.id, token]);
  const rendicionRechazadaSeleccionada = turnoRendicionSeleccionado
    ? turnosConRendicionRechazada.find(
        ({ turno }) => String(turno.id) === String(turnoRendicionSeleccionado.id)
      )?.rendicion ?? null
    : null;
  const myFuel = combustibles.filter((f) => !openTurno || String(f.turno_id ?? f.turnoId) === String(openTurno.id));
  // HISTORIAL FINANCIERO UNIFICADO: CAJA + COMBUSTIBLE
  const historialFinanciero = [
    ...rendicionMovimientos.map((m: any) => ({
      id: `caja-${m.id}`,
      tipo: String(m.tipo || "").toUpperCase(),
      concepto: m.concepto || m.categoria || "Movimiento de caja",
      monto: Number(m.monto_bs ?? m.montoBs ?? 0),
      fecha: m.created_at ?? m.createdAt,
      origen: "CAJA",
    })),
    ...combustibles
      .filter((f: any) =>
        String(f.rendicion_id ?? f.rendicionId ?? "") === String(myRendicion?.id ?? "")
      )
      .map((f: any) => ({
        id: `combustible-${f.id}`,
        tipo: "EGRESO",
        concepto: `Combustible ${f.tipo_combustible || f.tipoCombustible || ""}`.trim(),
        monto: Number(f.monto_bs ?? f.montoBs ?? 0),
        fecha: f.created_at ?? f.createdAt ?? f.fecha_carga,
        origen: "COMBUSTIBLE",
      })),
  ].sort((a, b) => {
    const fechaA = new Date(a.fecha || 0).getTime();
    const fechaB = new Date(b.fecha || 0).getTime();
    return fechaB - fechaA;
  });

  const historialTurnos = myTurnos.filter((t) =>
    String(t.fecha ?? t.hora_inicio ?? t.horaInicio ?? "").slice(0, 10) === historialFecha
  );
  const idsTurnosHistorial = new Set(historialTurnos.map((t) => String(t.id)));
  const rendicionesHistorial = rendiciones.filter((r) =>
    idsTurnosHistorial.has(String(r.turno_id ?? r.turnoId ?? ""))
  );
  const combustiblesHistorial = combustibles.filter((f) =>
    idsTurnosHistorial.has(String(f.turno_id ?? f.turnoId ?? ""))
  );
  
  // CARGA AUTOMATICA DE MOVIMIENTOS DE RENDICIONES HISTORICAS
  useEffect(() => {
    let activo = true;

    const cargarMovimientosHistoricos = async () => {
      const ids = rendicionesHistorial
        .map((r) => String(r.id ?? ""))
        .filter(Boolean);

      if (!token || ids.length === 0) {
        setMovimientosHistoricos({});
        setMovimientosHistoricosError("");
        setMovimientosHistoricosLoading(false);
        return;
      }

      setMovimientosHistoricosLoading(true);
      setMovimientosHistoricosError("");

      try {
        const resultados: Record<string, any[]> = {};
        const errores: string[] = [];

        await Promise.all(
          ids.map(async (id) => {
            try {
              const data = await apiFetch(
                `/api/rendiciones/${id}/movimientos`,
                token
              );

              resultados[id] = Array.isArray(data) ? data : [];
            } catch (error: any) {
              resultados[id] = [];
              errores.push(error?.message || `Error en rendición ${id}`);
            }
          })
        );

        if (activo) {
          setMovimientosHistoricos(resultados);
          setMovimientosHistoricosError(
            errores.length > 0
              ? `No se pudieron consultar ${errores.length} rendición(es): ${errores.join("; ")}`
              : ""
          );
        }
      } finally {
        if (activo) {
          setMovimientosHistoricosLoading(false);
        }
      }
    };

    void cargarMovimientosHistoricos();

    return () => {
      activo = false;
    };
  }, [historialFecha, token, rendiciones, turnos]);

  const formatoHoraHistorial = (valor: unknown) => {
    if (!valor) return "Pendiente";
    const fecha = new Date(String(valor));
    return Number.isNaN(fecha.getTime())
      ? "No disponible"
      : fecha.toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit" });
  };
  const duracionHistorial = (inicio: unknown, fin: unknown) => {
    if (!inicio || !fin) return "En curso";
    const diferencia = new Date(String(fin)).getTime() - new Date(String(inicio)).getTime();
    if (!Number.isFinite(diferencia) || diferencia < 0) return "No disponible";
    const minutos = Math.floor(diferencia / 60000);
    return `${Math.floor(minutos / 60)} h ${minutos % 60} min`;
  };

  const notifications: { id: string; text: string; date: string; level: "info" | "warning" }[] = [];
  if (conductorProfile) {
    const days = Math.ceil((new Date(conductorProfile.vencimientoLicencia).getTime() - Date.now()) / 86400000);
    notifications.push({
      id: "lic", date: conductorProfile.vencimientoLicencia,
      text: days < 0 ? `CRITICO: Su licencia de conducir vencio hace ${Math.abs(days)} dias.` : days <= 30 ? `ADVERTENCIA: Su licencia vencera pronto en ${days} dias.` : "Su licencia de conducir esta vigente.",
      level: days <= 30 ? "warning" : "info",
    });
  }
  if (activeAssignment) notifications.push({ id: "asig", text: `Tiene un vehiculo asignado: ${assignedVehicle?.placa || ""}`, date: new Date(activeAssignment.fechaInicio).toLocaleDateString(), level: "info" });
  if (openTurno) notifications.push({ id: "turno", text: "Tiene un turno operativo abierto.", date: openTurno.fecha || new Date().toISOString(), level: "info" });

  const vehicleMode = useMemo(() => {
    const label = String((pendingVehicle || assignedVehicle)?.combustible || "").trim().toLowerCase();
    if (label.includes("gnv") && label.includes("gasolina")) return "DUAL";
    if (label.includes("gnv") || label.includes("gas natural")) return "GNV";
    if (label.includes("diésel") || label.includes("diesel")) return "DIESEL";
    if (label.includes("eléctrico") || label.includes("electrico")) return "ELECTRICO";
    return "GASOLINA";
  }, [assignedVehicle, pendingVehicle]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setOpError(""); setNotice("");
    try { await fn(); } catch (e: any) { setOpError(e?.message || "No se pudo completar la operacion"); }
    finally { setBusy(false); }
  };

  const handleActivateTurno = () => run(async () => {
    if (!pendingTurno || !conductorProfile) {
      throw new Error("No tiene un turno pendiente entregado por Gerencia.");
    }

    const km = Number(kmInicial);
    if (!kmInicial.trim() || !Number.isFinite(km) || km < 0) {
      throw new Error("Ingrese un kilometraje inicial válido.");
    }

    const checklistItems = [
      "frenos", "direccion", "luces", "neumaticos", "espejos",
      "cinturones", "bocina", "fugas", "extintor", "documentos"
    ];
    const checklist = Object.fromEntries(
      checklistItems.map((item) => [item, checklistPreoperacional[item] || ""])
    );
    if (checklistItems.some((item) => !["CONFORME", "NO_CONFORME", "NO_APLICA"].includes(checklist[item]))) {
      throw new Error("Complete los diez puntos de la inspección preoperacional.");
    }

    const readLevel = (value: string, label: string, max?: number) => {
      if (!value.trim()) throw new Error("Registre el nivel de " + label + ".");
      const n = Number(value);
      if (!Number.isInteger(n) || n < 0 || (max !== undefined && n > max)) {
        throw new Error("El nivel de " + label + " debe estar entre 0 y " + max + ".");
      }
      return n;
    };

    let combustibleTipo = "Gasolina";
    let gasolinaBarras: number | null = null;
    let gasolinaInicialPct: number | null = null;
    let gnvBarras: number | null = null;
    let gnvInicialPct: number | null = null;
    let dieselBarras: number | null = null;
    let bateriaPorcentaje: number | null = null;

    if (vehicleMode === "DUAL") {
      combustibleTipo = "Gasolina & GNV";
      gasolinaBarras = readLevel(gasInicial, "gasolina");
      gnvBarras = readLevel(gnvInicial, "GNV", 5);
    } else if (vehicleMode === "GNV") {
      combustibleTipo = "Gas Natural";
      gnvBarras = readLevel(gnvInicial, "GNV", 5);
    } else if (vehicleMode === "DIESEL") {
      combustibleTipo = "Diésel";
      dieselBarras = readLevel(dieselBarrasInicial, "diésel");
    } else if (vehicleMode === "ELECTRICO") {
      combustibleTipo = "Eléctrico";
      bateriaPorcentaje = readLevel(bateriaInicialPct, "batería", 100);
    } else {
      gasolinaBarras = readLevel(gasInicial, "gasolina");
    }

    if (defectoCritico && !detalleDefectoCritico.trim()) {
      throw new Error("Describa el defecto crítico detectado.");
    }

    const fotosJson: { tipo: string; url: string }[] = [];
    let initialPhoto = "";
    if (fotoInicial) {
      initialPhoto = await uploadEvidence(fotoInicial, empresaId, String(pendingTurno.id), "tablero-inicial");
      fotosJson.push({ tipo: "TABLERO", url: initialPhoto });
    }

    for (const [tipo, file] of Object.entries(fotosPreoperacionales)) {
      if (file) {
        const url = await uploadEvidence(file, empresaId, String(pendingTurno.id), "inspeccion-" + tipo);
        fotosJson.push({ tipo, url });
      }
    }

    await apiFetch(`/api/turnos/${pendingTurno.id}/activar`, token, {
      method: "POST",
      body: JSON.stringify({
        kmInicial: km,
        combustibleTipo,
        gasolinaBarras,
        gasolinaInicialPct,
        gnvBarras,
        gnvInicialPct,
        dieselBarras,
        bateriaPorcentaje,
        checklistJson: checklist,
        fotosJson,
        defectoCritico,
        detalleDefectoCritico: detalleDefectoCritico.trim(),
        observaciones: observacionesPreoperacionales.trim(),
        combustibleInicial: null,
        combustibleInicialFotoUrl: initialPhoto || null
      })
    });

    await onRefreshOperational();
    setNotice(defectoCritico
      ? "Turno activado. Inspección registrada con observación crítica."
      : "Inspección registrada y turno activado correctamente.");
  });

  const handleClose = () => run(async () => {
    if (!openTurno) throw new Error("No hay un turno abierto.");
    if (!/^\d+$/.test(vueltasRealizadas.trim()) || !Number.isSafeInteger(Number(vueltasRealizadas)) || Number(vueltasRealizadas) < 0) {
      throw new Error("Ingrese una cantidad válida de vueltas realizadas.");
    }
    let finalPhoto = "";
    if (fotoFinal) finalPhoto = await uploadEvidence(fotoFinal, empresaId, String(openTurno.id), "tablero-final");
    await onCloseTurno(String(openTurno.id), {
      kmFinal: kmFinal || null, dineroFinal: 0,
      vueltasRealizadas: Number(vueltasRealizadas),
      gasolinaFinalBarras: gasFinal || null, gasolinaFinalPct: gasFinalPct || null,
      gnvFinalBarras: vehicleMode === "DUAL" || vehicleMode === "GNV" ? (gnvFinal || null) : null,
      gnvFinalPct: vehicleMode === "DUAL" || vehicleMode === "GNV" ? (gnvFinalPct || null) : null,
      combustibleFinalFotoUrl: finalPhoto || null,
    });
    await onRefreshOperational(); setNotice("Turno cerrado correctamente.");
  });

  const handleFuel = () => run(async () => {
    if (!openTurno || !conductorProfile || !assignedVehicle) throw new Error("Debe tener un turno abierto.");
    if (!fuelAmount) throw new Error("El monto de la carga es obligatorio.");
    let tablero = "", comprobante = "";
    if (dashboardPhoto) tablero = await uploadEvidence(dashboardPhoto, empresaId, String(openTurno.id), "tablero-carga");
    if (receiptPhoto) comprobante = await uploadEvidence(receiptPhoto, empresaId, String(openTurno.id), "comprobante");
    await apiFetch("/api/combustible", token, { method: "POST", body: JSON.stringify({
      turnoId: openTurno.id, conductorId: conductorProfile.id, vehiculoId: assignedVehicle.id,
      tipoCombustible: fuelType, litros: fuelLiters || null, montoBs: Number(fuelAmount), km: fuelKm || null,
      numeroComprobante: receiptNo || null, fotoTableroUrl: tablero || null, fotoComprobanteUrl: comprobante || null,
      nivelAntesBarras: beforeBars || null, nivelAntesPct: beforePct || null, nivelDespuesBarras: afterBars || null, nivelDespuesPct: afterPct || null,
      observaciones: fuelObs || null,
    }) });
    await onRefreshOperational(); setFuelAmount(""); setFuelLiters(""); setFuelKm(""); setReceiptNo(""); setDashboardPhoto(null); setReceiptPhoto(null); setNotice("Carga registrada directamente como CARGADO.");
  });

  const handleCreateRendicion = () => run(async () => {
  if (!turnoRendicion || !conductorProfile) {
    throw new Error("Seleccione un turno valido para la rendicion.");
  }

  await apiFetch("/api/rendiciones", token, {
    method: "POST",
    body: JSON.stringify({
      turnoId: turnoRendicion.id,
      conductorId: conductorProfile.id,
      aperturaBs: Number(openingCash || 0),
    }),
  });

  await onRefreshOperational();
  setOpeningCash("");
  setNotice("Nueva rendicion presentada correctamente.");
});

  const handleMovement = () => run(async () => {
    if (!myRendicion) throw new Error("Primero abra una rendicion.");
    await apiFetch(`/api/rendiciones/${myRendicion.id}/movimiento`, token, { method: "POST", body: JSON.stringify({ tipo: movementType, concepto: movementConcept, montoBs: Number(movementAmount || 0) }) });
    await onRefreshOperational();
    const movimientosActualizados = await apiFetch(`/api/rendiciones/${myRendicion.id}/movimientos`, token);
    setRendicionMovimientos(Array.isArray(movimientosActualizados) ? movimientosActualizados : []);
    setMovementConcept(""); setMovementAmount(""); setNotice("Movimiento registrado.");
  });

  const handleDelivery = () => run(async () => {
    if (!myRendicion) throw new Error("No hay rendicion abierta.");
    await apiFetch(`/api/rendiciones/${myRendicion.id}/entrega`, token, { method: "PUT", body: JSON.stringify({ qrDepositoBs: Number(qrDeposit || 0), efectivoEntregadoBs: Number(cashDelivered || 0) }) });
    await onRefreshOperational(); setNotice("Entrega registrada. Queda pendiente de revision.");
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    if (file.size > 8 * 1024 * 1024) { setErrorMsg("El tamaño del archivo no debe exceder los 8MB"); return; }
    setFileName(file.name); setDocNombre(file.name.split(".")[0]);
    const reader = new FileReader(); reader.onload = () => setFileBase64(reader.result as string); reader.readAsDataURL(file);
  };
  const handleUploadSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault(); if (!docNombre || !fileBase64 || !fechaEmision || !fechaVencimiento) { setErrorMsg("Todos los campos y archivos son obligatorios"); return; }
    try { await onUploadDocument({ tipo: docTipo, nombre: docNombre, archivo: fileBase64, fechaEmision, fechaVencimiento, empresaId: empresaId }); setIsUploadOpen(false); }
    catch (err: any) { setErrorMsg(err.message || "Error al subir documento"); }
  };
  const handleDownload = (doc: Documento) => { const link = document.createElement("a"); link.href = doc.archivo; link.download = doc.nombre; document.body.appendChild(link); link.click(); document.body.removeChild(link); };

  const loadLiquidaciones = async () => {
    if (!token) return;
    setLiquidacionLoading(true);
    setLiquidacionError("");
    try {
      const data = await apiFetch("/api/liquidaciones-semanales", token);
      setLiquidaciones(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setLiquidacionError(e?.message || "No se pudo cargar la liquidacion semanal.");
    } finally {
      setLiquidacionLoading(false);
    }
  };

  const tabs = [
    ["inicio", "Inicio", Home],
    ["perfil", "Mi Perfil", User], ["vehiculo", "Mi vehículo", Car], ["turno", "Mi Turno", Clock], ["combustible", "Combustible", Fuel], ["rendicion", "Rendición", Banknote], ["liquidacion", "Mi liquidación", Banknote], ["documentos", "Mis Documentos", FileText], ["notificaciones", "Notificaciones", Bell],
  ] as const;

  // CAMBIO-CONTRASENA-PORTAL-MOVIL-20261022
  const handleDriverPasswordChange = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setDriverPasswordError("");
    setDriverPasswordMessage("");
    if (driverNewPassword.length < 8) {
      setDriverPasswordError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (driverNewPassword !== driverConfirmPassword) {
      setDriverPasswordError("Las contraseñas no coinciden.");
      return;
    }
    setIsDriverPasswordSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: driverNewPassword });
      if (error) throw error;
      setDriverPasswordMessage("Contraseña actualizada correctamente.");
      setDriverNewPassword("");
      setDriverConfirmPassword("");
      window.setTimeout(() => {
        setIsPasswordDialogOpen(false);
        setDriverPasswordMessage("");
      }, 1200);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Error desconocido";
      setDriverPasswordError(`No se pudo actualizar la contraseña: ${message}`);
    } finally {
      setIsDriverPasswordSaving(false);
    }
  };

  useEffect(() => {
    if (activeSubTab === "liquidacion") void loadLiquidaciones();
  }, [activeSubTab, token]);

  return <div className="space-y-6 pb-24 md:pb-0" id="portal-conductor-container">
    <div className="bg-[#1A1A1A] border-4 border-[#FF6321] p-6 text-white">
      <span className="text-[10px] bg-[#FF6321] text-white font-mono font-black px-2 py-0.5 tracking-wider uppercase">PORTAL EXCLUSIVO PARA CONDUCTORES</span>
      <h1 className="text-2xl font-black uppercase tracking-tight mt-2">Bienvenido, {currentUser.nombre}!</h1>
      <p className="text-slate-300 text-xs mt-1 font-bold">{currentCompany ? currentCompany.nombre : "Sin empresa asignada"}  SETII ID: {currentUser.setiiId}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => { setDriverPasswordError(""); setDriverPasswordMessage(""); setIsPasswordDialogOpen(true); }}
          className="inline-flex items-center gap-2 border-2 border-white/40 px-4 py-2 text-xs font-black uppercase hover:bg-white/10"
        >
          <KeyRound className="h-4 w-4" />
          Cambiar contraseña
        </button>
        <button
          type="button"
          onClick={() => { void onLogout(); }}
          className="inline-flex items-center gap-2 border-2 border-[#FF6321] bg-[#FF6321] px-4 py-2 text-xs font-black uppercase text-white hover:bg-orange-700"
        >
          <LogOut className="h-4 w-4" />
          Cerrar sesion
        </button>
      </div>
    </div>
    {(opError || notice) && <div className={`${opError ? "bg-red-50 border-red-500 text-red-700" : "bg-emerald-50 border-emerald-500 text-emerald-700"} border-2 p-3 text-xs font-bold`}>{opError || notice}</div>}
    <div className="hidden md:flex flex-wrap border-2 border-black bg-slate-50 p-1.5 gap-1">
      {tabs.map(([id,label,Icon]) => <button key={id} onClick={() => setActiveSubTab(id)} className={`flex-1 min-w-[120px] flex items-center justify-center gap-1.5 py-2.5 px-3 text-xs font-black uppercase tracking-wider ${activeSubTab===id ? "bg-[#FF6321] text-white" : "text-[#1A1A1A] hover:bg-slate-100"}`}><Icon className="w-4 h-4"/><span>{label}</span></button>)}
    </div>
    <div className="bg-white border-2 border-black p-6 shadow-sm min-h-[300px]">
      {activeSubTab === "inicio" && (<div className="space-y-5 mb-6">
  <div className="bg-[#1A1A1A] border-l-4 border-[#FF6321] p-5 text-white">
    <p className="text-xs font-bold uppercase tracking-wider text-orange-300">Portal del conductor</p>
    <h2 className="text-2xl font-black uppercase mt-1">Mi jornada</h2>
    <p className="text-sm text-slate-300 mt-2">Consulta tu actividad y accede rápidamente a tus operaciones.</p>
  </div>
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
    <button type="button" onClick={() => setActiveSubTab("turno")} className="text-left border-2 border-black p-4 hover:border-[#FF6321]">
      <span className="text-xs font-black uppercase text-slate-500">Mi turno</span>
      <div className="text-lg font-black mt-2">{openTurno ? "Turno abierto" : "Sin turno abierto"}</div>
      <span className="text-xs text-slate-600">Consultar y gestionar</span>
    </button>
    <button type="button" onClick={() => setActiveSubTab("combustible")} className="text-left border-2 border-black p-4 hover:border-[#FF6321]">
      <span className="text-xs font-black uppercase text-slate-500">Combustible</span>
      <div className="text-lg font-black mt-2">Registrar carga</div>
      <span className="text-xs text-slate-600">Nivel y evidencias</span>
    </button>
    <button type="button" onClick={() => setActiveSubTab("rendicion")} className="text-left border-2 border-black p-4 hover:border-[#FF6321]">
      <span className="text-xs font-black uppercase text-slate-500">Mis rendiciones</span>
      <div className="text-lg font-black mt-2">Gastos y movimientos</div>
      <span className="text-xs text-slate-600">Registrar y consultar</span>
    </button>
    <button type="button" onClick={() => setActiveSubTab("liquidacion")} className="text-left border-2 border-black p-4 hover:border-[#FF6321]">
      <span className="text-xs font-black uppercase text-slate-500">Mis liquidaciones</span>
      <div className="text-lg font-black mt-2">Consultar liquidación</div>
      <span className="text-xs text-slate-600">Revisar importes</span>
    </button>
    <button type="button" onClick={() => setActiveSubTab("vehiculo")} className="text-left border-2 border-black p-4 hover:border-[#FF6321]">
      <span className="text-xs font-black uppercase text-slate-500">Mi vehiculo</span>
      <div className="text-lg font-black mt-2">{assignedVehicle ? "Ver asignacion" : "Sin asignacion"}</div>
      <span className="text-xs text-slate-600">Consultar vehiculo asignado</span>
    </button>
    <button type="button" onClick={() => setActiveSubTab("documentos")} className="text-left border-2 border-black p-4 hover:border-[#FF6321]">
      <span className="text-xs font-black uppercase text-slate-500">Mis documentos</span>
      <div className="text-lg font-black mt-2">Documentación</div>
      <span className="text-xs text-slate-600">Consultar y subir archivos</span>
    </button>
  </div>
  <button type="button" onClick={() => setActiveSubTab("notificaciones")} className="w-full text-left border-2 border-slate-200 bg-slate-50 p-4">
    <span className="text-xs font-black uppercase">Notificaciones</span>
    <p className="mt-1 text-sm">{notifications.length} aviso(s) disponible(s). Pulsa para consultar.</p>
  </button>
</div>)}
      {activeSubTab === "perfil" && <div className="space-y-6"><h2 className="text-lg font-black uppercase border-b-2 border-black pb-3">Mi Perfil Profesional</h2>{conductorProfile ? <div className="grid grid-cols-1 md:grid-cols-2 gap-6"><div className="space-y-4"><div className="bg-slate-50 p-4 border border-slate-200 flex justify-between"><b>Nombre:</b><span>{conductorProfile.nombre}</span></div><div className="bg-slate-50 p-4 border border-slate-200 flex justify-between"><b>CI:</b><span>{conductorProfile.ci}</span></div><div className="bg-slate-50 p-4 border border-slate-200 flex justify-between"><b>Código:</b><span className="text-[#FF6321] font-mono">{conductorProfile.codigo}</span></div></div><div className="space-y-4"><div className="bg-slate-50 p-4 border border-slate-200 flex justify-between"><b>Licencia:</b><span>{conductorProfile.licencia} ({conductorProfile.categoria})</span></div><div className="bg-slate-50 p-4 border border-slate-200 flex justify-between"><b>Vencimiento:</b><span>{conductorProfile.vencimientoLicencia}</span></div></div></div> : <p className="text-center py-10 text-slate-500">Perfil no vinculado.</p>}</div>}
      {activeSubTab === "vehiculo" && <div className="space-y-6"><h2 className="text-lg font-black uppercase border-b-2 border-black pb-3">Unidad Asignada Activa</h2>{assignedVehicle ? <div className="grid md:grid-cols-2 gap-6"><div className="bg-slate-50 border-2 border-black p-6"><span className="text-[10px] font-black block">PLACA</span><span className="text-2xl font-black text-[#FF6321] font-mono">{assignedVehicle.placa}</span></div><div className="space-y-4"><div className="bg-slate-50 p-4 border border-slate-200 flex justify-between"><b>Marca / Modelo</b><span>{assignedVehicle.marca} {assignedVehicle.modelo}</span></div><div className="bg-slate-50 p-4 border border-slate-200 flex justify-between"><b>KM</b><span>{assignedVehicle.kilometraje?.toLocaleString?.() || assignedVehicle.kilometraje} km</span></div><div className="bg-slate-50 p-4 border border-slate-200 flex justify-between"><b>Combustible</b><span>{assignedVehicle.combustible}</span></div></div></div> : <p className="text-center py-12">Ningún vehículo asignado.</p>}</div>}
      {activeSubTab === "turno" && <div className="space-y-6"><h2 className="text-lg font-black uppercase border-b-2 border-black pb-3">Mi Turno Operativo</h2>{!openTurno ? (pendingTurno ? <div className="space-y-5 rounded-xl border-2 border-orange-300 bg-orange-50 p-4">
  <div className="space-y-1">
    <h3 className="text-base font-black uppercase text-slate-900">Inspección preoperacional</h3>
    <p className="text-xs font-bold text-slate-600">Complete la revisión del vehículo antes de iniciar su turno.</p>
  </div>
  <div className="rounded-lg border border-slate-300 bg-white p-3 space-y-2">
    <div className="flex justify-between gap-2 text-sm"><b>Vehículo</b><b>{pendingVehicle?.placa || pendingTurno.vehiculo_id || pendingTurno.vehiculoId || "No disponible"}</b></div>
    <div className="flex justify-between gap-2 text-sm"><b>Turno operativo</b><b>{pendingTurno.turno_operativo ?? pendingTurno.turnoOperativo ?? "No especificado"}</b></div>
    <div className="flex justify-between gap-2 text-sm"><b>Dinero inicial</b><b>Bs {Number(pendingTurno.dinero_inicial ?? pendingTurno.dineroInicial ?? 0).toFixed(2)}</b></div>
    {(pendingTurno.es_cobertura ?? pendingTurno.esCobertura) && <div className="text-xs font-bold text-amber-700">Turno de cobertura: {pendingTurno.motivo_cobertura ?? pendingTurno.motivoCobertura ?? "Sin motivo especificado"}</div>}
    <span className="inline-block rounded bg-amber-100 px-2 py-1 text-xs font-black text-amber-800">PENDIENTE DE INSPECCIÓN</span>
  </div>

  <div className="space-y-2">
    <label className="block text-xs font-black uppercase">Kilometraje inicial *</label>
    <input type="number" min="0" step="0.01" className="w-full rounded border-2 border-black bg-white p-3 text-sm" placeholder="Ingrese KM actual" value={kmInicial} onChange={e=>setKmInicial(e.target.value)}/>
  </div>

  {vehicleMode === "GASOLINA" || vehicleMode === "DUAL" ? <div className="rounded-lg border border-amber-300 bg-white p-3 space-y-2">
    <h4 className="text-sm font-black uppercase">Gasolina</h4>
    <label className="text-xs font-bold">Nivel de combustible *</label>
    <input type="number" min="0" step="1" className="w-full border p-2 text-sm" placeholder="Barras de gasolina" value={gasInicial} onChange={e=>setGasInicial(e.target.value)}/>
  </div> : null}

  {vehicleMode === "GNV" || vehicleMode === "DUAL" ? <div className="rounded-lg border border-sky-300 bg-white p-3 space-y-2">
    <h4 className="text-sm font-black uppercase">Gas natural (GNV)</h4>
    <label className="text-xs font-bold">Nivel de barras (0 a 5) *</label>
    <input type="number" min="0" max="5" step="1" className="w-full border p-2 text-sm" placeholder="Barras de GNV" value={gnvInicial} onChange={e=>setGnvInicial(e.target.value)}/>
  </div> : null}

  {vehicleMode === "DIESEL" ? <div className="rounded-lg border border-amber-300 bg-white p-3 space-y-2">
    <h4 className="text-sm font-black uppercase">Diésel</h4>
    <label className="text-xs font-bold">Nivel de combustible *</label>
    <input type="number" min="0" step="1" className="w-full border p-2 text-sm" placeholder="Barras de diésel" value={dieselBarrasInicial} onChange={e=>setDieselBarrasInicial(e.target.value)}/>
  </div> : null}

  {vehicleMode === "ELECTRICO" ? <div className="rounded-lg border border-emerald-300 bg-white p-3 space-y-2">
    <h4 className="text-sm font-black uppercase">Batería</h4>
    <label className="text-xs font-bold">Carga de batería (0 a 100 %) *</label>
    <input type="number" min="0" max="100" className="w-full border p-2 text-sm" placeholder="Porcentaje de batería" value={bateriaInicialPct} onChange={e=>setBateriaInicialPct(e.target.value)}/>
  </div> : null}

  <div className="space-y-3 rounded-lg border-2 border-slate-300 bg-white p-3">
    <h4 className="text-sm font-black uppercase">Checklist de seguridad *</h4>
    <p className="text-xs text-slate-500">Seleccione una respuesta para cada punto.</p>
    {[["frenos","Frenos"],["direccion","Dirección"],["luces","Luces"],["neumaticos","Neumáticos"],["espejos","Espejos"],["cinturones","Cinturones"],["bocina","Bocina"],["fugas","Fugas"],["extintor","Extintor"],["documentos","Documentos"]].map(([key, label]) => <div key={key} className="space-y-1 border-b border-slate-100 pb-2">
      <span className="text-sm font-bold">{label}</span>
      <select className="w-full rounded border p-2 text-sm" value={checklistPreoperacional[key] || ""} onChange={e=>setChecklistPreoperacional(prev=>({...prev,[key]:e.target.value}))}>
        <option value="">Seleccione estado...</option>
        <option value="CONFORME">Conforme</option>
        <option value="NO_CONFORME">No conforme</option>
        <option value="NO_APLICA">No aplica</option>
      </select>
    </div>)}
  </div>

  <div className="space-y-3 rounded-lg border border-slate-300 bg-white p-3">
    <h4 className="text-sm font-black uppercase">Evidencias fotográficas</h4>
    <label className="block text-xs font-bold">Fotografía del tablero inicial
      <input type="file" accept="image/*" capture="environment" className="mt-2 block w-full text-xs" onChange={e=>setFotoInicial(e.target.files?.[0] || null)}/>
    </label>
    {["frente", "laterales", "neumaticos", "interior"].map(tipo => <label key={tipo} className="block border-t pt-2 text-xs font-bold capitalize">{tipo}
      <input type="file" accept="image/*" capture="environment" className="mt-1 block w-full text-xs" onChange={e=>setFotosPreoperacionales(prev=>({...prev,[tipo]:e.target.files?.[0] || null}))}/>
    </label>)}
  </div>

  <div className="space-y-2 rounded-lg border-2 border-red-300 bg-white p-3">
    <label className="flex items-center gap-2 text-sm font-black text-red-700">
      <input type="checkbox" checked={defectoCritico} onChange={e=>setDefectoCritico(e.target.checked)}/>
      ¿Se detectó un defecto crítico?
    </label>
    {defectoCritico && <textarea className="w-full rounded border-2 border-red-300 p-2 text-sm" rows={3} placeholder="Describa el defecto crítico detectado *" value={detalleDefectoCritico} onChange={e=>setDetalleDefectoCritico(e.target.value)}/>}
    <p className="text-xs text-slate-500">El defecto quedará registrado como inspección observada. El sistema no bloquea automáticamente la activación.</p>
  </div>

  <div className="space-y-1">
    <label className="text-xs font-black uppercase">Observaciones</label>
    <textarea className="w-full rounded border p-2 text-sm" rows={3} placeholder="Observaciones adicionales de la inspección" value={observacionesPreoperacionales} onChange={e=>setObservacionesPreoperacionales(e.target.value)}/>
  </div>

  <button disabled={busy} onClick={handleActivateTurno} className="flex w-full items-center justify-center gap-2 rounded bg-[#FF6321] px-4 py-4 text-sm font-black uppercase text-white disabled:cursor-not-allowed disabled:opacity-50">
    {busy ? <RefreshCw className="h-4 w-4 animate-spin"/> : <CheckCircle2 className="h-5 w-5"/>}
    Inspeccionar y activar turno
  </button>
</div> : <div className="rounded-xl border-2 border-slate-300 bg-slate-50 p-6 text-center space-y-2">
  <Clock className="mx-auto h-8 w-8 text-slate-400"/>
  <h3 className="font-black uppercase">Esperando entrega de Gerencia</h3>
  <p className="text-sm text-slate-600">Cuando Gerencia le entregue un turno, aparecerá aquí­ para realizar la inspección preoperacional y activarlo.</p>
</div>) :<div className="space-y-4"><div className="bg-emerald-50 border-2 border-emerald-600 p-4 text-sm font-black">TURNO ABIERTO
<div className="mt-3 rounded-lg border-2 border-emerald-700 bg-white p-3">
  <span className="block text-[10px] font-black uppercase tracking-wide text-emerald-800">Dinero inicial entregado por Gerencia</span>
  <span className="block text-2xl font-black text-emerald-900">Bs {Number(openTurno.dinero_inicial ?? openTurno.dineroInicial ?? 0).toFixed(2)}</span>
</div>
<div className="mt-2 text-sm font-bold">
  {numeroTurnoPortal ? `Turno operativo: ${numeroTurnoPortal}` : `Fecha: ${openTurno.fecha || "No disponible"}`}
</div>
{horarioTurnoPortal && (
  <div className="mt-1 text-sm font-bold">
    Horario programado: {horarioTurnoPortal}
  </div>
)}
<div className="mt-2 text-sm font-bold">
  Inicio real del turno:{" "}
  {Number.isFinite(inicioTurnoPortal)
    ? new Date(inicioTurnoPortal).toLocaleTimeString("es-BO", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      })
    : "No disponible"}
</div>
<div className="mt-2 text-lg">
  Tiempo transcurrido: {duracionTurnoPortal}
</div></div><div className="grid md:grid-cols-2 gap-3"><input type="number" min="0" step="0.01" className="border-2 border-black p-2 text-xs" placeholder="KM final" value={kmFinal} onChange={e=>setKmFinal(e.target.value)}/><input type="number" min="0" step="1" required className="border-2 border-black p-2 text-xs" placeholder="Vueltas realizadas *" value={vueltasRealizadas} onChange={e=>setVueltasRealizadas(e.target.value)}/></div>{(vehicleMode === "DUAL" || vehicleMode === "GASOLINA") && <div className="border-2 border-amber-300 rounded-lg p-3 space-y-2"><h3 className="font-black text-sm uppercase">GASOLINA</h3><div className="grid md:grid-cols-2 gap-3"><input className="border-2 border-black p-2 text-xs" placeholder="Gasolina barras final" value={gasFinal} onChange={e=>setGasFinal(e.target.value)}/></div></div>}{(vehicleMode === "DUAL" || vehicleMode === "GNV") && <div className="border-2 border-sky-300 rounded-lg p-3 space-y-2"><h3 className="font-black text-sm uppercase">GNV</h3><div className="grid md:grid-cols-2 gap-3"><input className="border-2 border-black p-2 text-xs" placeholder="GNV barras final" value={gnvFinal} onChange={e=>setGnvFinal(e.target.value)}/></div></div>}<label className="border-2 border-dashed border-black p-4 flex gap-2 text-xs font-bold"><Camera className="w-4 h-4"/> Foto tablero final<input type="file" accept="image/*" capture="environment" className="hidden" onChange={e=>setFotoFinal(e.target.files?.[0]||null)}/></label><button disabled={busy} onClick={handleClose} className="bg-[#1A1A1A] text-white px-4 py-3 text-xs font-black uppercase disabled:opacity-50">Cerrar turno</button></div>}</div>}
      {activeSubTab === "combustible" && <div className="space-y-6"><h2 className="text-lg font-black uppercase border-b-2 border-black pb-3">Registro Directo de Combustible</h2>{!openTurno ? <p className="text-xs font-bold text-amber-700 bg-amber-50 p-3 border-2 border-amber-300">Debe abrir un turno antes de registrar combustible.</p> : <><div className="grid md:grid-cols-4 gap-3"><select className="border-2 border-black p-2 text-xs" value={fuelType} onChange={e=>setFuelType(e.target.value)}><option>Gasolina</option><option>GNV</option><option>Diesel</option><option>Electrico</option><option>Gasolina & GNV</option></select><input className="border-2 border-black p-2 text-xs" placeholder="Monto Bs *" value={fuelAmount} onChange={e=>setFuelAmount(e.target.value)}/><input className="border-2 border-black p-2 text-xs" placeholder="Litros (opcional)" value={fuelLiters} onChange={e=>setFuelLiters(e.target.value)}/><input className="border-2 border-black p-2 text-xs" placeholder="KM" value={fuelKm} onChange={e=>setFuelKm(e.target.value)}/></div><div className="grid md:grid-cols-4 gap-3"><input className="border-2 border-black p-2 text-xs" placeholder="Barras antes" value={beforeBars} onChange={e=>setBeforeBars(e.target.value)}/><input className="border-2 border-black p-2 text-xs" placeholder="% antes" value={beforePct} onChange={e=>setBeforePct(e.target.value)}/><input className="border-2 border-black p-2 text-xs" placeholder="Barras después" value={afterBars} onChange={e=>setAfterBars(e.target.value)}/><input className="border-2 border-black p-2 text-xs" placeholder="% después" value={afterPct} onChange={e=>setAfterPct(e.target.value)}/></div><div className="grid md:grid-cols-2 gap-3"><input className="border-2 border-black p-2 text-xs" placeholder="N.º comprobante" value={receiptNo} onChange={e=>setReceiptNo(e.target.value)}/><input className="border-2 border-black p-2 text-xs" placeholder="Observaciones" value={fuelObs} onChange={e=>setFuelObs(e.target.value)}/></div><div className="grid md:grid-cols-2 gap-3"><label className="border-2 border-dashed border-black p-4 text-xs font-bold"><Camera className="inline w-4 h-4 mr-2"/>Foto tablero<input type="file" accept="image/*" capture="environment" className="hidden" onChange={e=>setDashboardPhoto(e.target.files?.[0]||null)}/></label><label className="border-2 border-dashed border-black p-4 text-xs font-bold"><Upload className="inline w-4 h-4 mr-2"/>Foto comprobante<input type="file" accept="image/*" capture="environment" className="hidden" onChange={e=>setReceiptPhoto(e.target.files?.[0]||null)}/></label></div><button disabled={busy} onClick={handleFuel} className="bg-[#FF6321] text-white px-4 py-3 text-xs font-black uppercase cursor-pointer">Registrar carga directamente</button><div className="border-t-2 border-black pt-4"><b className="text-xs uppercase">Cargas del turno: {myFuel.length}</b></div></>}</div>}
            {activeSubTab === "rendicion" && (
        <div className="space-y-6">
          <h2 className="text-lg font-black uppercase border-b-2 border-black pb-3">
            Mi Rendicion y Entrega
          </h2>

          {!myRendicion ? (
            <div className="space-y-4">

              {turnosConRendicionRechazada.length > 0 && (
                <div className="border-2 border-amber-400 bg-amber-50 p-4 space-y-3">
                  <h3 className="font-black text-sm uppercase text-amber-900">
                    Rendiciones pendientes y correcciones
                  </h3>

                  <p className="text-xs text-amber-900">
                    Seleccione el turno cerrado cuya rendicion necesita completar o corregir.
                  </p>

                  <select
                    className="w-full border-2 border-black p-3 text-sm bg-white"
                    value={turnoCorreccionId}
                    onChange={(e) => setTurnoCorreccionId(e.target.value)}
                  >
                    <option value="">Seleccione el turno pendiente</option>

                    {turnosConRendicionRechazada.map(({ turno }) => {
                      const fecha = String(
                        turno.fecha ?? turno.hora_inicio ?? turno.horaInicio ?? ""
                      ).slice(0, 10);

                      const numero = turno.turno_operativo ?? turno.turnoOperativo ?? "";

                      return (
                        <option key={turno.id} value={String(turno.id)}>
                          Turno {numero || "s/n"} - {fecha}
                        </option>
                      );
                    })}
                  </select>

                  {rendicionRechazadaSeleccionada && (
                    <div className="border border-red-400 bg-white p-3 space-y-2">
                      <span className="text-xs font-black uppercase text-red-700">
                        Motivo del rechazo
                      </span>
                      <p className="text-sm text-slate-800">
                        {rendicionRechazadaSeleccionada.motivo_rechazo ||
                          "No se registra un motivo especifico."}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        La rendicion rechazada se conservara en el historial.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {turnoRendicion && (
                <div className="border border-slate-300 bg-slate-50 p-3">
                  <p className="text-xs font-bold uppercase text-slate-600">
                    Turno seleccionado para la rendicion
                  </p>
                  <p className="font-black">
                    Turno {turnoRendicion.turno_operativo ??
                      turnoRendicion.turnoOperativo ?? "s/n"}
                    {" - "}
                    {String(
                      turnoRendicion.fecha ??
                      turnoRendicion.hora_inicio ??
                      turnoRendicion.horaInicio ??
                      ""
                    ).slice(0, 10)}
                  </p>
                  <p className="text-xs text-slate-500">
                    Estado operativo: {turnoRendicion.estado}
                  </p>
                </div>
              )}

              {!openTurno && turnosConRendicionRechazada.length === 0 && (
                <p className="text-xs text-slate-500">
                  No hay turnos pendientes de rendicion disponibles para presentar.
                </p>
              )}

              {turnoRendicion && (
                <>
                  <p className="text-xs text-slate-500">
                    Registre el dinero inicial correspondiente a la rendicion de este turno.
                  </p>

                  <input
                    className="border-2 border-black p-2 text-xs"
                    placeholder="Apertura Bs"
                    value={openingCash}
                    onChange={(e) => setOpeningCash(e.target.value)}
                  />

                  <button
                    onClick={handleCreateRendicion}
                    disabled={busy || !turnoRendicion}
                    className="bg-[#FF6321] text-white px-4 py-3 text-xs font-black uppercase disabled:opacity-50"
                  >
                    {turnoRendicionSeleccionado
                      ? rendicionRechazadaSeleccionada
                        ? "Presentar nueva rendicion corregida"
                        : "Abrir rendicion pendiente"
                      : "Abrir rendicion"}
                  </button>
                </>
              )}
            </div>
          ) : (
            <>
              <div className="grid md:grid-cols-4 gap-3">
                <div className="bg-slate-50 border p-4">
                  <b>Apertura</b>
                  <div>Bs {Number(myRendicion.apertura_bs || 0).toFixed(2)}</div>
                </div>
              </div>

              <section className="border-2 border-slate-200 rounded-xl p-3 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-black text-sm uppercase">Detalle cronológico de movimientos</h3>
                  <span className="text-[10px] font-bold text-slate-500">
                    {historialFinanciero.length} registros
                  </span>
                </div>

                {movimientosLoading ? (
                  <p className="text-xs text-slate-500">Cargando movimientos...</p>
                ) : movimientosError ? (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 p-3">
                    {movimientosError}
                  </p>
                ) : historialFinanciero.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-50 p-3">
                    Todavía no hay ingresos ni egresos registrados en esta rendición.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {historialFinanciero.map((movimiento) => (
                      <div
                        key={movimiento.id}
                        className="flex items-start justify-between gap-3 border-b border-slate-200 pb-2 last:border-b-0"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`text-[10px] font-black uppercase ${
                              movimiento.tipo === "INGRESO" ? "text-emerald-700" : "text-red-700"
                            }`}>
                              {movimiento.tipo}
                            </span>
                            <span className="text-[9px] font-bold text-slate-500">
                              {movimiento.origen === "COMBUSTIBLE" ? "COMBUSTIBLE" : "CAJA"}
                            </span>
                          </div>
                          <p className="text-xs font-bold break-words">{movimiento.concepto}</p>
                          <p className="text-[10px] text-slate-500">
                            {movimiento.fecha && !Number.isNaN(new Date(movimiento.fecha).getTime())
                              ? new Date(movimiento.fecha).toLocaleString("es-BO")
                              : "Fecha no disponible"}
                          </p>
                        </div>
                        <strong className={`text-xs whitespace-nowrap ${
                          movimiento.tipo === "INGRESO" ? "text-emerald-700" : "text-red-700"
                        }`}>
                          {movimiento.tipo === "INGRESO" ? "+" : "-"} Bs {movimiento.monto.toFixed(2)}
                        </strong>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <div className="grid md:grid-cols-3 gap-3">
                    <div className="bg-slate-50 border p-4">
                  <b>Ingresos</b>
                  <div>Bs {Number(myRendicion.ingresos_bs || 0).toFixed(2)}</div>
                </div>

                <div className="bg-slate-50 border p-4">
                  <b>Egresos</b>
                  <div>Bs {Number(myRendicion.egresos_bs || 0).toFixed(2)}</div>
                </div>

                <div className="bg-slate-50 border p-4">
                  <b>Esperado</b>
                  <div>
                    Bs {(Number(myRendicion.apertura_bs || 0) +
                      Number(myRendicion.ingresos_bs || 0) -
                      Number(myRendicion.egresos_bs || 0)).toFixed(2)}
                  </div>
                </div>
              </div>

              <div className="grid md:grid-cols-4 gap-3">
                <select
                  className="border-2 border-black p-2 text-xs"
                  value={movementType}
                  onChange={(e) => setMovementType(e.target.value)}
                >
                  <option>INGRESO</option>
                  <option>EGRESO</option>
                </select>

                <input
                  className="border-2 border-black p-2 text-xs"
                  placeholder="Concepto"
                  value={movementConcept}
                  onChange={(e) => setMovementConcept(e.target.value)}
                />

                <input
                  className="border-2 border-black p-2 text-xs"
                  placeholder="Monto Bs"
                  value={movementAmount}
                  onChange={(e) => setMovementAmount(e.target.value)}
                />

                <button
                  onClick={handleMovement}
                  className="bg-[#1A1A1A] text-white text-xs font-black uppercase cursor-pointer"
                >
                  Registrar movimiento
                </button>
              </div>

              <div className="border-t-2 border-black pt-4 space-y-3">
                <h3 className="font-black uppercase text-sm">Entrega</h3>

                <div className="grid md:grid-cols-2 gap-3">
                  <input
                    className="border-2 border-black p-2 text-xs"
                    placeholder="QR depositado Bs"
                    value={qrDeposit}
                    onChange={(e) => setQrDeposit(e.target.value)}
                  />

                  <input
                    className="border-2 border-black p-2 text-xs"
                    placeholder="Efectivo entregado Bs"
                    value={cashDelivered}
                    onChange={(e) => setCashDelivered(e.target.value)}
                  />
                </div>

                <button
                  onClick={handleDelivery}
                  disabled={busy}
                  className="bg-[#FF6321] text-white px-4 py-3 text-xs font-black uppercase cursor-pointer"
                >
                  Registrar entrega para revision
                </button>
              </div>

              <p className="text-[11px] text-slate-500">
                El conductor no aprueba la rendicion. La revision y aprobacion corresponden al personal autorizado.
              </p>
            </>
          )}
        </div>
      )}
      {activeSubTab === "liquidacion" && <div className="space-y-6">
        <div className="flex items-center justify-between border-b-2 border-black pb-3">
          <div><h2 className="text-lg font-black uppercase">Mi Liquidación semanal</h2><p className="text-xs text-slate-500 font-bold mt-1">FlotaIA consolida de lunes a domingo. El conductor consulta; Gerencia revisa y registra el pago.</p></div>
          <button onClick={loadLiquidaciones} disabled={liquidacionLoading} className="border-2 border-black px-3 py-2 text-xs font-black uppercase disabled:opacity-50"><RefreshCw className={`inline w-4 h-4 mr-1 ${liquidacionLoading ? "animate-spin" : ""}`}/>Actualizar</button>
        </div>
        {liquidacionError && <div className="bg-red-50 border-2 border-red-500 text-red-700 p-3 text-xs font-bold">{liquidacionError}</div>}
        {liquidacionLoading && <div className="text-center py-10 text-xs font-black uppercase">Cargando liquidación...</div>}
        {!liquidacionLoading && !liquidacionError && liquidaciones.length === 0 && <div className="border-2 border-black bg-slate-50 p-6 text-center text-sm font-bold">Todavía no hay liquidaciones semanales generadas para su perfil.</div>}
        <div className="space-y-4">
          {liquidaciones.map((l) => <div key={l.id} className="border-2 border-black bg-white p-5">
            <div className="flex flex-wrap justify-between gap-3 mb-4">
              <div><span className="text-[10px] font-black uppercase text-slate-500">Periodo</span><div className="font-black">{l.semana_inicio} — {l.semana_fin}</div></div>
              <div><span className="text-[10px] font-black uppercase text-slate-500">Estado</span><div className="font-black uppercase">{l.estado || "PENDIENTE"}</div></div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <div className="bg-slate-50 border p-3"><span className="text-[10px] font-black uppercase">Carreras</span><div className="text-lg font-black">{Number(l.carreras ?? 0)}</div></div>
              <div className="bg-slate-50 border p-3"><span className="text-[10px] font-black uppercase">Tarifa</span><div className="text-lg font-black">Bs {Number(l.tarifa_bs ?? 0).toFixed(2)}</div></div>
              <div className="bg-slate-50 border p-3"><span className="text-[10px] font-black uppercase">Bruto</span><div className="text-lg font-black">Bs {Number(l.bruto_bs ?? 0).toFixed(2)}</div></div>
              <div className="bg-slate-50 border p-3"><span className="text-[10px] font-black uppercase">Anticipos</span><div className="text-lg font-black">Bs {Number(l.anticipos_bs ?? 0).toFixed(2)}</div></div>
              <div className="bg-slate-50 border p-3"><span className="text-[10px] font-black uppercase">Total</span><div className="text-lg font-black text-[#FF6321]">Bs {Number(l.total_bs ?? 0).toFixed(2)}</div></div>
            </div>
          </div>)}
        </div>
<div className="mb-6 space-y-4 border-2 border-slate-200 p-4" data-section="historial-diario">
  <h3 className="text-sm font-black uppercase">Historial diario de operaciones</h3>
  <label className="block text-xs font-bold">
    Consultar fecha
    <input
      type="date"
      value={historialFecha}
      onChange={(e) => setHistorialFecha(e.target.value)}
      className="mt-2 block w-full max-w-xs border-2 border-black p-2 text-sm"
    />
  </label>

  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
    <div className="border p-3">
      <div className="text-xs font-bold uppercase">Turnos</div>
      <div className="text-2xl font-black">{historialTurnos.length}</div>
    </div>
    <div className="border p-3">
      <div className="text-xs font-bold uppercase">Rendiciones</div>
      <div className="text-2xl font-black">{rendicionesHistorial.length}</div>
    </div>
    <div className="border p-3">
      <div className="text-xs font-bold uppercase">Cargas de combustible</div>
      <div className="text-2xl font-black">{combustiblesHistorial.length}</div>
    </div>
  </div>

  <section className="space-y-2">
    <h4 className="font-black uppercase text-xs">Turnos del dia</h4>
   
{historialTurnos.length === 0
  ? <p className="text-sm text-slate-500">No hay turnos registrados para esta fecha.</p>
  : historialTurnos.map((t) => {
      const inicio = t.hora_inicio ?? t.horaInicio;
      const fin = t.hora_fin ?? t.horaFin;
      const vueltas = t.vueltas_realizadas ?? t.vueltasRealizadas;
      const kmInicial = t.km_inicial ?? t.kmInicial;
      const kmFinal = t.km_final ?? t.kmFinal;
      const dineroInicial = t.dinero_inicial ?? t.dineroInicial;
      const dineroFinal = t.dinero_final ?? t.dineroFinal;
      const numeroTurno = t.turno_operativo ?? t.turnoOperativo;

      const formatoNumero = (valor: unknown) =>
        valor == null || valor === ""
          ? "No registrado"
          : Number(valor).toLocaleString("es-BO");

      const formatoDinero = (valor: unknown) =>
        valor == null || valor === ""
          ? "No registrado"
          : `Bs ${Number(valor).toFixed(2)}`;

      return (
        <div key={t.id} className="border p-3 text-sm space-y-3">
          <div className="flex flex-wrap justify-between gap-2 border-b pb-2">
            <div className="font-bold">
              Turno operativo N.º {numeroTurno ?? "No disponible"}
            </div>
            <div className="font-bold">
              Estado: {t.estado ?? "No disponible"}
            </div>
          </div>

          <div className="font-bold">
            Vehículo: {t.vehiculo_placa ?? t.vehiculoPlaca ?? t.vehiculo_interno ?? t.vehiculoInterno ?? t.vehiculoId ?? "No disponible"}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-xs font-bold uppercase text-slate-500">Inicio</div>
              <div>{formatoHoraHistorial(inicio)}</div>
            </div>
            <div>
              <div className="text-xs font-bold uppercase text-slate-500">Finalización</div>
              <div>{formatoHoraHistorial(fin)}</div>
            </div>
            <div className="col-span-2">
              <div className="text-xs font-bold uppercase text-slate-500">Duración</div>
              <div className="font-bold">{duracionHistorial(inicio, fin)}</div>
            </div>
          </div>

          <div className="border-t pt-2">
            <div className="text-xs font-black uppercase mb-2">Operación del turno</div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-xs text-slate-500">Vueltas realizadas</div>
                <div className="font-bold">{formatoNumero(vueltas)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Kilómetros iniciales</div>
                <div className="font-bold">{formatoNumero(kmInicial)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Kilómetros finales</div>
                <div className="font-bold">{formatoNumero(kmFinal)}</div>
              </div>
            </div>
          </div>

          <div className="border-t pt-2">
            <div className="text-xs font-black uppercase mb-2">Control de dinero</div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-xs text-slate-500">Dinero inicial</div>
                <div className="font-bold">{formatoDinero(dineroInicial)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Dinero final</div>
                <div className="font-bold">{formatoDinero(dineroFinal)}</div>
              </div>
            </div>
          </div>
        </div>
      );
    })}

  </section>

  <section className="space-y-2">
    <h4 className="font-black uppercase text-xs">Rendiciones del día</h4>
    {rendicionesHistorial.length === 0
      ? <p className="text-sm text-slate-500">No hay rendiciones vinculadas a los turnos de esta fecha.</p>
     
: rendicionesHistorial.map((r) => {
    const movimientos = movimientosHistoricos[String(r.id)] ?? [];

    return (
      <div key={r.id} className="border p-3 text-sm space-y-3">
        <div className="font-bold">
          Estado: {r.estado ?? "No disponible"}
        </div>

        <div>Apertura: Bs {Number(r.apertura_bs ?? 0).toFixed(2)}</div>
        <div>Ingresos: Bs {Number(r.ingresos_bs ?? 0).toFixed(2)}</div>
        <div>Egresos: Bs {Number(r.egresos_bs ?? 0).toFixed(2)}</div>
        <div>Efectivo entregado: Bs {Number(r.efectivo_entregado_bs ?? 0).toFixed(2)}</div>
        <div>Depósito QR: Bs {Number(r.qr_deposito_bs ?? 0).toFixed(2)}</div>
        <div>
          Saldo registrado: {r.saldo_esperado_bs == null
            ? "No disponible"
            : `Bs ${Number(r.saldo_esperado_bs).toFixed(2)}`}
        </div>

        <div className="border-t pt-3 space-y-2">
          <div className="flex justify-between items-center gap-2">
            <h5 className="font-black text-xs uppercase">
              Detalle cronológico de movimientos
            </h5>
            <span className="text-[10px] font-bold text-slate-500">
              {movimientos.length} registros
            </span>
          </div>

          {movimientosHistoricosLoading && !movimientosHistoricos[String(r.id)] ? (
            <p className="text-xs text-slate-500">Cargando movimientos...</p>
          ) : movimientosHistoricosError && !movimientosHistoricos[String(r.id)] ? (
            <p className="text-xs text-red-700">
              {movimientosHistoricosError}
            </p>
          ) : movimientos.length === 0 ? (
            <p className="text-xs text-slate-500 bg-slate-50 p-3">
              No hay movimientos de caja registrados en esta rendición.
            </p>
          ) : (
            <div className="space-y-2">
              {movimientos.map((m: any) => {
                const tipo = String(m.tipo ?? "").toUpperCase();
                const monto = Number(m.monto_bs ?? m.montoBs ?? 0);

                return (
                  <div
                    key={m.id}
                    className="flex items-start justify-between gap-3 border-b border-slate-200 pb-2 last:border-b-0"
                  >
                    <div className="min-w-0">
                      <span className={`text-[10px] font-black ${
                        tipo === "INGRESO" ? "text-emerald-700" : "text-red-700"
                      }`}>
                        {tipo}
                      </span>
                      <p className="text-xs font-bold break-words">
                        {m.concepto ?? m.categoria ?? "Movimiento de caja"}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {m.created_at && !Number.isNaN(new Date(m.created_at).getTime())
                          ? new Date(m.created_at).toLocaleString("es-BO")
                          : "Fecha no disponible"}
                      </p>
                    </div>

                    <strong className={`text-xs whitespace-nowrap ${
                      tipo === "INGRESO" ? "text-emerald-700" : "text-red-700"
                    }`}>
                      {tipo === "INGRESO" ? "+" : "-"} Bs {monto.toFixed(2)}
                    </strong>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  })}

  </section>

  <section className="space-y-2">
    <h4 className="font-black uppercase text-xs">Combustible del dia</h4>
    {combustiblesHistorial.length === 0
      ? <p className="text-sm text-slate-500">No hay cargas vinculadas a los turnos de esta fecha.</p>
      : combustiblesHistorial.map((f) => (
        <div key={f.id} className="border p-3 text-sm">
          <div className="font-bold">{f.tipo_combustible ?? f.tipoCombustible ?? "Combustible"}</div>
          <div>Importe: Bs {Number(f.monto_bs ?? f.montoBs ?? 0).toFixed(2)}</div>
          <div>Litros: {f.litros ?? "No registrados"}</div>
          <div>Comprobante: {f.numero_comprobante ?? f.numeroComprobante ?? "No registrado"}</div>
        </div>
      ))}
  </section>
</div>

      </div>}
      {activeSubTab === "documentos" && <div className="space-y-6"><div className="flex justify-between border-b-2 border-black pb-3"><h2 className="text-lg font-black uppercase">Mis Documentos Digitales</h2><button onClick={()=>setIsUploadOpen(true)} className="bg-[#FF6321] text-white text-[11px] font-black uppercase px-3 py-2"><Upload className="inline w-3 h-3"/> Subir</button></div><div className="grid md:grid-cols-2 gap-4">{personalDocs.map(doc=><div key={doc.id} className="bg-slate-50 border p-4 flex justify-between"><span>{doc.nombre}</span><button onClick={()=>handleDownload(doc)}><Download className="w-4 h-4"/></button></div>)}</div>{isUploadOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><form onSubmit={handleUploadSubmit} className="bg-white border-4 border-black p-5 w-full max-w-sm space-y-3"><button type="button" onClick={()=>setIsUploadOpen(false)} className="float-right"><X/></button><h3 className="font-black uppercase">Subir documento</h3>{errorMsg&&<div className="text-red-700 text-xs">{errorMsg}</div>}<input type="file" onChange={handleFileChange} required/><select value={docTipo} onChange={e=>setDocTipo(e.target.value)} className="w-full border-2 border-black p-2 text-xs"><option>Licencia Conducir</option><option>Certificado Medico</option><option>Cédula de identidad</option><option>Otro</option></select><input value={docNombre} onChange={e=>setDocNombre(e.target.value)} placeholder="Nombre" required className="w-full border-2 border-black p-2 text-xs"/><div className="grid grid-cols-2 gap-2"><input type="date" value={fechaEmision} onChange={e=>setFechaEmision(e.target.value)} required/><input type="date" value={fechaVencimiento} onChange={e=>setFechaVencimiento(e.target.value)} required/></div><button disabled={isUploadLoading} className="bg-[#FF6321] text-white px-3 py-2 text-xs font-black uppercase">Subir archivo</button></form></div>}</div>}
      {activeSubTab === "notificaciones" && <div className="space-y-4"><h2 className="text-lg font-black uppercase border-b-2 border-black pb-3">Central de Notificaciones</h2>{notifications.map(n=><div key={n.id} className={`border-2 p-4 ${n.level==="warning"?"border-red-600 bg-red-50":"border-black bg-slate-50"}`}><b>{n.text}</b><div className="text-[10px] mt-1">{n.date}</div></div>)}</div>}
    </div>
        {isDriverMenuOpen && (
      <div className="md:hidden fixed inset-0 z-[60] bg-black/50" onClick={() => setIsDriverMenuOpen(false)}>
        <section role="dialog" aria-modal="true" aria-label="Menú del conductor" className="absolute inset-x-0 bottom-0 max-h-[82dvh] overflow-y-auto rounded-t-2xl border-t-4 border-[#FF6321] bg-white p-4 pb-24 shadow-2xl" onClick={(event) => event.stopPropagation()}>
          <div className="mb-4 flex items-center justify-between border-b-2 border-black pb-3">
            <div><p className="text-[10px] font-black uppercase tracking-widest text-[#FF6321]">FLOTAIA</p><h2 className="text-lg font-black uppercase">Menú del conductor</h2></div>
            <button type="button" aria-label="Cerrar menú" onClick={() => setIsDriverMenuOpen(false)} className="rounded border-2 border-black p-2"><X className="h-5 w-5" /></button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {tabs.map(([id, label, Icon]) => (
              <button key={id} type="button" onClick={() => { setActiveSubTab(id); setIsDriverMenuOpen(false); }} className={`flex min-h-14 items-center gap-3 border-2 p-3 text-left text-xs font-black uppercase ${activeSubTab === id ? "border-[#FF6321] bg-orange-50 text-[#1A1A1A]" : "border-slate-200 text-slate-700"}`}>
                <Icon className="h-5 w-5 shrink-0 text-[#FF6321]" /><span>{label}</span>
              </button>
            ))}
            <button type="button" onClick={() => { setIsDriverMenuOpen(false); setDriverPasswordError(""); setDriverPasswordMessage(""); setIsPasswordDialogOpen(true); }} className="col-span-2 flex min-h-14 items-center gap-3 border-2 border-slate-200 p-3 text-left text-xs font-black uppercase text-slate-700">
              <KeyRound className="h-5 w-5 text-[#FF6321]" /><span>Cambiar contraseña</span>
            </button>
          </div>
        </section>
      </div>
    )}

    {isPasswordDialogOpen && (
      <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4">
        <form onSubmit={handleDriverPasswordChange} className="w-full max-w-md space-y-4 border-4 border-black bg-white p-5 shadow-2xl">
          <div className="flex items-center justify-between border-b-2 border-black pb-3">
            <div className="flex items-center gap-2"><LockKeyhole className="h-6 w-6 text-[#FF6321]" /><h2 className="text-lg font-black uppercase">Cambiar contraseña</h2></div>
            <button type="button" aria-label="Cerrar" onClick={() => setIsPasswordDialogOpen(false)} className="p-1"><X className="h-5 w-5" /></button>
          </div>
          <p className="text-sm text-slate-600">Usa una contraseña nueva de al menos 8 caracteres.</p>
          {driverPasswordError && <div role="alert" className="border-2 border-red-500 bg-red-50 p-3 text-sm font-bold text-red-700">{driverPasswordError}</div>}
          {driverPasswordMessage && <div role="status" className="border-2 border-emerald-600 bg-emerald-50 p-3 text-sm font-bold text-emerald-700">{driverPasswordMessage}</div>}
          <label className="block text-sm font-bold">Nueva contraseña<input type="password" autoComplete="new-password" minLength={8} required value={driverNewPassword} onChange={(event) => setDriverNewPassword(event.target.value)} className="mt-1 w-full border-2 border-slate-300 p-3 focus:border-[#FF6321] focus:outline-none" /></label>
          <label className="block text-sm font-bold">Confirmar contraseña<input type="password" autoComplete="new-password" minLength={8} required value={driverConfirmPassword} onChange={(event) => setDriverConfirmPassword(event.target.value)} className="mt-1 w-full border-2 border-slate-300 p-3 focus:border-[#FF6321] focus:outline-none" /></label>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setIsPasswordDialogOpen(false)} className="border-2 border-black px-3 py-3 text-xs font-black uppercase">Cancelar</button>
            <button type="submit" disabled={isDriverPasswordSaving} className="bg-[#FF6321] px-3 py-3 text-xs font-black uppercase text-white disabled:opacity-50">{isDriverPasswordSaving ? "Guardando..." : "Guardar contraseña"}</button>
          </div>
        </form>
      </div>
    )}

    <nav aria-label="Navegacion movil del conductor" className="md:hidden fixed bottom-0 inset-x-0 z-50 grid grid-cols-4 bg-white border-t-4 border-[#FF6321] shadow-[0_-4px_12px_rgba(0,0,0,0.12)]">
      <button type="button" onClick={() => { setActiveSubTab("inicio"); setIsDriverMenuOpen(false); }} className={`min-h-16 flex flex-col items-center justify-center gap-1 text-[10px] font-black uppercase ${activeSubTab === "inicio" ? "bg-[#1A1A1A] text-white" : "text-slate-600"}`}><Home className="w-5 h-5" />Inicio</button>
      <button type="button" onClick={() => { setActiveSubTab("turno"); setIsDriverMenuOpen(false); }} className={`min-h-16 flex flex-col items-center justify-center gap-1 text-[10px] font-black uppercase ${activeSubTab === "turno" ? "bg-[#1A1A1A] text-white" : "text-slate-600"}`}><Clock className="w-5 h-5" />Mi turno</button>
      <button type="button" onClick={() => { setActiveSubTab("rendicion"); setIsDriverMenuOpen(false); }} className={`min-h-16 flex flex-col items-center justify-center gap-1 text-[10px] font-black uppercase ${activeSubTab === "rendicion" ? "bg-[#1A1A1A] text-white" : "text-slate-600"}`}><Banknote className="w-5 h-5" />Rendiciones</button>
      <button type="button" aria-expanded={isDriverMenuOpen} aria-label="Abrir menú del conductor" onClick={() => setIsDriverMenuOpen((open) => !open)} className={`min-h-16 flex flex-col items-center justify-center gap-1 text-[10px] font-black uppercase ${isDriverMenuOpen ? "bg-[#1A1A1A] text-white" : "text-slate-600"}`}><Menu className="w-5 h-5" />Menú</button>
    </nav>
  </div>;
}








