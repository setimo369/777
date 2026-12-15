import React, { useEffect, useMemo, useState } from "react";
import { apiFetch } from "../lib/api.ts";
import { Empresa } from "../types.ts";
import { ZONAS_HORARIAS } from "../data/zonasHorarias.ts";
import {
  Activity,
  AlertCircle,
  Building,
  CheckCircle2,
  ExternalLink,
  Gauge,
  Loader2,
  Package,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

interface CentroControlProps {
  token: string;
  empresas: Empresa[];
  onCreateEmpresa: (data: Omit<Empresa, "id" | "fechaRegistro">) => Promise<Empresa>;
  onEnterEmpresa?: (empresaId: string) => void | Promise<void>;
}

interface Aplicacion {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  icono: string | null;
  color: string | null;
  estado: string;
  orden: number;
  ruta: string | null;
}

interface Suscripcion {
  id: string;
  empresa_id: string;
  aplicacion_id: number;
  estado: string;
  fecha_inicio: string | null;
  fecha_vencimiento: string | null;
  created_at: string;
  updated_at: string;
  aplicacion?: {
    codigo: string;
    nombre: string;
    descripcion: string | null;
    icono: string | null;
    color: string | null;
    estado: string;
    orden: number;
    ruta: string | null;
  };
}

export default function CentroControl({
  token,
  empresas,
  onCreateEmpresa,
  onEnterEmpresa,
}: CentroControlProps) {
  const [selectedEmpresaId, setSelectedEmpresaId] = useState<string>(
    empresas[0]?.id || ""
  );
  const [aplicaciones, setAplicaciones] = useState<Aplicacion[]>([]);
  const [suscripciones, setSuscripciones] = useState<Suscripcion[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingSuscripciones, setLoadingSuscripciones] = useState(false);
  const [activating, setActivating] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [generatingOwnerLink, setGeneratingOwnerLink] = useState(false);
  const [whatsappActivationLink, setWhatsappActivationLink] = useState<{ email: string; nombre: string; link: string } | null>(null);
  const [isCreateEmpresaOpen, setIsCreateEmpresaOpen] = useState(false);
  const [creatingEmpresa, setCreatingEmpresa] = useState(false);
  const [empresaForm, setEmpresaForm] = useState({
    nombre: "",
    nombreComercial: "",
    nit: "",
    ciudad: "",
    direccion: "",
    telefono: "",
    correo: "",
    pais: "Bolivia",
    zonaHoraria: "America/La_Paz",
  });

  const generarEnlaceWhatsAppPropietario = async () => {
    if (!selectedEmpresa) return;
    setGeneratingOwnerLink(true);
    setError("");
    setMessage("");
    setWhatsappActivationLink(null);

    try {
      const result = await apiFetch("/api/setii/propietario/enlace-whatsapp", token, {
        method: "POST",
        body: JSON.stringify({ empresaId: selectedEmpresa.id })
      });
      const usuario = result?.usuario;
      const link = result?.acceso?.accessLink;
      if (!link || !usuario?.correo) {
        throw new Error("El servidor no devolvió un enlace válido.");
      }
      const nombre = [usuario.nombre, usuario.apellido].filter(Boolean).join(" ");
      setWhatsappActivationLink({ email: usuario.correo, nombre, link });
      setMessage(`Enlace generado para ${nombre || usuario.correo}. No se envió ningún correo.`);
    } catch (err: any) {
      setError(err?.message || "No se pudo generar el enlace para WhatsApp.");
    } finally {
      setGeneratingOwnerLink(false);
    }
  };

  const abrirWhatsAppPropietario = () => {
    if (!whatsappActivationLink) return;
    const mensaje = `Hola ${whatsappActivationLink.nombre || ""}. Te compartimos el enlace seguro para activar tu acceso a FLOTAIA y establecer tu contraseña: ${whatsappActivationLink.link}\n\nSi no solicitaste este acceso, ignora este mensaje.`;
    window.open(`https://wa.me/?text=${encodeURIComponent(mensaje)}`, "_blank", "noopener,noreferrer");
  };
  const registrarEmpresa = async () => {
    const nombre = empresaForm.nombre.trim();
    const nit = empresaForm.nit.trim();
    const ciudad = empresaForm.ciudad.trim();
    const direccion = empresaForm.direccion.trim();

    if (!nombre || !nit || !ciudad || !direccion || !empresaForm.pais.trim() || !empresaForm.zonaHoraria.trim()) {
      setError("Completa los campos obligatorios: nombre, NIT, ciudad y dirección.");
      return;
    }

    setCreatingEmpresa(true);
    setError("");
    setMessage("");

    try {
      const nuevaEmpresa = await onCreateEmpresa({
        nombre,
        nombreComercial: empresaForm.nombreComercial.trim(),
        nit,
        ciudad,
        direccion,
        telefono: empresaForm.telefono.trim(),
        correo: empresaForm.correo.trim(),
        pais: empresaForm.pais.trim() || "Bolivia",
        zonaHoraria: empresaForm.zonaHoraria.trim(),
        estado: "Activo",
      });

      setSelectedEmpresaId(nuevaEmpresa.id);
      setEmpresaForm({
        nombre: "",
        nombreComercial: "",
        nit: "",
        ciudad: "",
        direccion: "",
        telefono: "",
        correo: "",
        pais: "Bolivia",
    zonaHoraria: "America/La_Paz",
      });
      setIsCreateEmpresaOpen(false);
      setMessage(`Empresa ${nuevaEmpresa.nombre} creada correctamente.`);
      await cargarSuscripciones(nuevaEmpresa.id);
    } catch (err: any) {
      setError(err?.message || "No fue posible registrar la empresa.");
    } finally {
      setCreatingEmpresa(false);
    }
  };

  const selectedEmpresa = useMemo(
    () => empresas.find((empresa) => empresa.id === selectedEmpresaId) || null,
    [empresas, selectedEmpresaId]
  );

  const cargarAplicaciones = async () => {
    setLoading(true);
    setError("");

    try {
      const data = await apiFetch("/api/setii-aplicaciones", token);
      setAplicaciones(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(
        err?.message || "No fue posible cargar las aplicaciones SETII."
      );
    } finally {
      setLoading(false);
    }
  };

  const cargarSuscripciones = async (empresaId: string) => {
    if (!empresaId) {
      setSuscripciones([]);
      return;
    }

    setLoadingSuscripciones(true);
    setError("");

    try {
      const data = await apiFetch(
        `/api/setii-empresa-aplicaciones/${empresaId}`,
        token
      );
      setSuscripciones(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(
        err?.message ||
          "No fue posible consultar las aplicaciones de la empresa."
      );
      setSuscripciones([]);
    } finally {
      setLoadingSuscripciones(false);
    }
  };

  useEffect(() => {
    cargarAplicaciones();
  }, [token]);

  useEffect(() => {
    if (selectedEmpresaId) {
      cargarSuscripciones(selectedEmpresaId);
    }
  }, [selectedEmpresaId, token]);

  useEffect(() => {
    if (
      empresas.length > 0 &&
      !empresas.some((empresa) => empresa.id === selectedEmpresaId)
    ) {
      setSelectedEmpresaId(empresas[0].id);
    }
  }, [empresas, selectedEmpresaId]);

  const getSuscripcion = (aplicacionId: number) =>
    suscripciones.find(
      (suscripcion) =>
        Number(suscripcion.aplicacion_id) === Number(aplicacionId)
    );

  const activarAplicacion = async (aplicacion: Aplicacion) => {
    if (!selectedEmpresa) return;

    setActivating(aplicacion.id);
    setError("");
    setMessage("");

    try {
      await apiFetch("/api/setii-empresa-aplicaciones", token, {
        method: "POST",
        body: JSON.stringify({
          empresaId: selectedEmpresa.id,
          aplicacionId: aplicacion.id,
          estado: "ACTIVA",
          fechaInicio: null,
          fechaVencimiento: null,
        }),
      });

      setMessage(
        `${aplicacion.nombre} quedó habilitada para ${selectedEmpresa.nombre}.`
      );

      await cargarSuscripciones(selectedEmpresa.id);
    } catch (err: any) {
      setError(
        err?.message || "No fue posible habilitar la aplicación."
      );
    } finally {
      setActivating(null);
    }
  };

  const entrarAFloTAIA = () => {
    if (selectedEmpresa && onEnterEmpresa) {
      onEnterEmpresa(selectedEmpresa.id);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center">
              <Gauge size={23} />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">
                Centro de Control SETII
              </h1>
              <p className="text-sm text-slate-500">
                Administración central de empresas y aplicaciones SETII
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 shadow-sm">
          <ShieldCheck size={18} className="text-emerald-600" />
          <span className="text-sm font-semibold text-slate-700">
            Acceso Global SETII
          </span>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-3 p-4 rounded-xl border border-red-200 bg-red-50 text-red-700">
          <AlertCircle size={19} className="mt-0.5 shrink-0" />
          <span className="text-sm">{error}</span>
        </div>
      )}

      {message && (
        <div className="flex items-start gap-3 p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
          <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
          <span className="text-sm">{message}</span>
        </div>
      )}

      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Building size={19} className="text-slate-700" />
              <h2 className="font-bold text-slate-900">Empresa</h2>
            </div>
            <p className="text-sm text-slate-500 mt-1">
              Selecciona la empresa que deseas administrar desde SETII.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setError("");
              setMessage("");
              setIsCreateEmpresaOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition"
          >
            <Building size={16} />
            Nueva empresa
          </button>

          {isCreateEmpresaOpen && (
            <div className="w-full p-5 rounded-2xl border border-slate-200 bg-slate-50">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-bold text-slate-900">Registrar nueva empresa</h3>
                  <p className="text-sm text-slate-500 mt-1">Completa los datos de la empresa para incorporarla a SETII.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreateEmpresaOpen(false)}
                  className="text-sm font-semibold text-slate-500 hover:text-slate-900"
                >
                  Cancelar
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                <input
                  value={empresaForm.nombre}
                  onChange={(e) => setEmpresaForm((prev) => ({ ...prev, nombre: e.target.value }))}
                  placeholder="Nombre legal *"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white outline-none focus:ring-2 focus:ring-slate-200"
                />
                <input
                  value={empresaForm.nombreComercial}
                  onChange={(e) => setEmpresaForm((prev) => ({ ...prev, nombreComercial: e.target.value }))}
                  placeholder="Nombre comercial"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white outline-none focus:ring-2 focus:ring-slate-200"
                />
                <input
                  value={empresaForm.nit}
                  onChange={(e) => setEmpresaForm((prev) => ({ ...prev, nit: e.target.value }))}
                  placeholder="NIT *"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white outline-none focus:ring-2 focus:ring-slate-200"
                />
                <input
                  value={empresaForm.ciudad}
                  onChange={(e) => setEmpresaForm((prev) => ({ ...prev, ciudad: e.target.value }))}
                  placeholder="Ciudad *"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white outline-none focus:ring-2 focus:ring-slate-200"
                />
                <input
                  value={empresaForm.direccion}
                  onChange={(e) => setEmpresaForm((prev) => ({ ...prev, direccion: e.target.value }))}
                  placeholder="Dirección *"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white outline-none focus:ring-2 focus:ring-slate-200 xl:col-span-4"
                />
                <input
                  value={empresaForm.telefono}
                  onChange={(e) => setEmpresaForm((prev) => ({ ...prev, telefono: e.target.value }))}
                  placeholder="Teléfono"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white outline-none focus:ring-2 focus:ring-slate-200"
                />
                <input
                  type="email"
                  value={empresaForm.correo}
                  onChange={(e) => setEmpresaForm((prev) => ({ ...prev, correo: e.target.value }))}
                  placeholder="Correo electrónico"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white outline-none focus:ring-2 focus:ring-slate-200"
                />
                <select
                  value={empresaForm.pais}
                  onChange={(e) => {
                    const nuevoPais = e.target.value;
                    const configuracionPais = ZONAS_HORARIAS.find((item) => item.pais === nuevoPais);
                    setEmpresaForm((prev) => ({
                      ...prev,
                      pais: nuevoPais,
                      zonaHoraria: configuracionPais?.zonas[0]?.id || "",
                    }));
                  }}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white outline-none focus:ring-2 focus:ring-slate-200"
                >
                  {ZONAS_HORARIAS.map((item) => (
                    <option key={item.pais} value={item.pais}>{item.pais}</option>
                  ))}
                </select>
                <select
                  value={empresaForm.zonaHoraria}
                  onChange={(e) => setEmpresaForm((prev) => ({ ...prev, zonaHoraria: e.target.value }))}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white outline-none focus:ring-2 focus:ring-slate-200"
                >
                  {(ZONAS_HORARIAS.find((item) => item.pais === empresaForm.pais)?.zonas || []).map((zona) => (
                    <option key={zona.id} value={zona.id}>{zona.ciudad} - {zona.id}</option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end mt-5">
                <button
                  type="button"
                  onClick={registrarEmpresa}
                  disabled={creatingEmpresa}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  {creatingEmpresa ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Creando empresa...
                    </>
                  ) : (
                    <>
                      <Building size={16} />
                      Crear empresa
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          <select
            value={selectedEmpresaId}
            onChange={(event) => {
              setMessage("");
              setError("");
              setSelectedEmpresaId(event.target.value);
            }}
            className="w-full md:w-80 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 outline-none focus:ring-2 focus:ring-slate-200"
          >
            {empresas.length === 0 ? (
              <option value="">No hay empresas disponibles</option>
            ) : (
              empresas.map((empresa) => (
                <option key={empresa.id} value={empresa.id}>
                  {empresa.nombre} — {empresa.nit}
                </option>
              ))
            )}
          </select>
        </div>

        {selectedEmpresa && (
          <div className="mx-5 mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-bold text-slate-900">Activación del propietario</h3>
                <p className="mt-1 text-sm text-slate-600">
                  Genera un enlace seguro para el propietario existente de {selectedEmpresa.nombre} y compártelo manualmente por WhatsApp.
                </p>
              </div>
              <button
                type="button"
                onClick={generarEnlaceWhatsAppPropietario}
                disabled={generatingOwnerLink}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {generatingOwnerLink ? <Loader2 size={16} className="animate-spin" /> : <ExternalLink size={16} />}
                {generatingOwnerLink ? "Generando enlace..." : "Generar enlace para WhatsApp"}
              </button>
            </div>
            {whatsappActivationLink && (
              <div className="mt-4 space-y-3 rounded-lg border border-emerald-200 bg-white p-3">
                <p className="text-sm text-slate-700">
                  Propietario: <strong>{whatsappActivationLink.nombre || whatsappActivationLink.email}</strong>
                  {" · "}{whatsappActivationLink.email}
                </p>
                <textarea
                  readOnly
                  value={whatsappActivationLink.link}
                  rows={3}
                  className="w-full rounded-lg border border-slate-300 p-3 text-xs text-slate-700"
                  aria-label="Enlace seguro de activación"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(whatsappActivationLink.link);
                        setMessage("Enlace copiado. Ya puedes pegarlo donde lo necesites.");
                      } catch {
                        setError("No se pudo copiar automáticamente. Selecciona el enlace y cópialo manualmente.");
                      }
                    }}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Copiar enlace
                  </button>
                  <button
                    type="button"
                    onClick={abrirWhatsAppPropietario}
                    className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
                  >
                    Abrir WhatsApp
                  </button>
                </div>
                <p className="text-xs text-amber-700">
                  Trata este enlace como una credencial privada. Compártelo solo con el propietario y genera otro si el enlace se expone.
                </p>
              </div>
            )}
          </div>
        )}
        {selectedEmpresa && (
          <div className="p-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                <p className="text-xs uppercase tracking-wide text-slate-500">
                  Empresa
                </p>
                <p className="font-bold text-slate-900 mt-1">
                  {selectedEmpresa.nombre}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                <p className="text-xs uppercase tracking-wide text-slate-500">
                  NIT
                </p>
                <p className="font-bold text-slate-900 mt-1">
                  {selectedEmpresa.nit}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                <p className="text-xs uppercase tracking-wide text-slate-500">
                  Estado
                </p>
                <p className="font-bold text-emerald-600 mt-1">
                  {selectedEmpresa.estado}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      <section>
        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="flex items-center gap-2">
              <Package size={19} className="text-slate-700" />
              <h2 className="font-bold text-slate-900">
                Aplicaciones SETII
              </h2>
            </div>
            <p className="text-sm text-slate-500 mt-1">
              Estado de las aplicaciones disponibles para la empresa.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Activity size={16} />
            {aplicaciones.length} aplicaciones
          </div>
        </div>

        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 flex items-center justify-center gap-3 text-slate-500">
            <Loader2 size={20} className="animate-spin" />
            Cargando aplicaciones SETII...
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {aplicaciones.map((aplicacion) => {
              const suscripcion = getSuscripcion(aplicacion.id);
              const activa = suscripcion?.estado === "ACTIVA";

              return (
                <div
                  key={aplicacion.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className="w-12 h-12 rounded-xl flex items-center justify-center text-white font-bold"
                      style={{
                        backgroundColor: aplicacion.color || "#334155",
                      }}
                    >
                      {aplicacion.icono || "S"}
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        activa
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {activa ? "ACTIVA" : "NO HABILITADA"}
                    </span>
                  </div>

                  <h3 className="font-bold text-lg text-slate-900 mt-4">
                    {aplicacion.nombre}
                  </h3>

                  <p className="text-sm text-slate-500 mt-1 min-h-[40px]">
                    {aplicacion.descripcion || "Aplicación SETII."}
                  </p>

                  <div className="mt-5 pt-4 border-t border-slate-100">
                    {activa ? (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-emerald-700 text-sm font-semibold">
                          <CheckCircle2 size={17} />
                          Aplicación habilitada
                        </div>

                        {onEnterEmpresa &&
                          selectedEmpresa &&
                          aplicacion.codigo === "FLOTAIA" && (
                            <button
                              type="button"
                              onClick={entrarAFloTAIA}
                              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition"
                            >
                              Entrar a FLOTAIA
                              <ExternalLink size={16} />
                            </button>
                          )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => activarAplicacion(aplicacion)}
                        disabled={
                          activating === aplicacion.id ||
                          !selectedEmpresa ||
                          aplicacion.estado !== "activa"
                        }
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition"
                      >
                        {activating === aplicacion.id ? (
                          <>
                            <Loader2 size={16} className="animate-spin" />
                            Habilitando...
                          </>
                        ) : (
                          <>
                            <Sparkles size={16} />
                            Habilitar aplicación
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {loadingSuscripciones && (
          <div className="mt-3 text-xs text-slate-400 flex items-center gap-2">
            <Loader2 size={14} className="animate-spin" />
            Consultando estado de la empresa...
          </div>
        )}
      </section>
    </div>
  );
}


