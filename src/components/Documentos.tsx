import React, { useState, useRef } from "react";
import { Plus, Upload, Download, Eye, Search, FileText, Calendar, Building, X, RefreshCw, AlertCircle } from "lucide-react";
import { Documento, Empresa } from "../types.ts";

interface DocumentosProps {
  documentos: Documento[];
  empresas: Empresa[];
  onCreate: (data: Omit<Documento, "id" | "usuarioId">) => Promise<void>;
  isLoading: boolean;
  userRole: string;
}

export default function Documentos({
  documentos,
  empresas,
  onCreate,
  isLoading,
  userRole,
}: DocumentosProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Form states
  const [tipo, setTipo] = useState("Licencia");
  const [nombre, setNombre] = useState("");
  const [fechaEmision, setFechaEmision] = useState("");
  const [fechaVencimiento, setFechaVencimiento] = useState("");
  const [empresaId, setEmpresaId] = useState("");
  const [fileBase64, setFileBase64] = useState("");
  const [fileName, setFileName] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  // View Modal state
  const [viewingDoc, setViewingDoc] = useState<Documento | null>(null);

  const handleOpenCreate = () => {
    setTipo("Licencia");
    setNombre("");
    setFechaEmision("");
    setFechaVencimiento("");
    setEmpresaId(empresas[0]?.id.toString() || "");
    setFileBase64("");
    setFileName("");
    setErrorMsg("");
    setIsModalOpen(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      setErrorMsg("El tamaño del archivo no debe exceder los 8MB");
      return;
    }

    setFileName(file.name);
    if (!nombre) {
      setNombre(file.name.split(".")[0]);
    }

    const reader = new FileReader();
    reader.onload = () => {
      setFileBase64(reader.result as string);
    };
    reader.onerror = () => {
      setErrorMsg("Error al leer el archivo");
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tipo || !nombre || !fileBase64 || !fechaEmision || !fechaVencimiento || !empresaId) {
      setErrorMsg("Todos los campos y la selección de archivo son requeridos");
      return;
    }

    try {
      await onCreate({
        tipo,
        nombre,
        archivo: fileBase64,
        fechaEmision,
        fechaVencimiento,
        empresaId: empresaId,
      });
      setIsModalOpen(false);
    } catch (err: any) {
      setErrorMsg(err.message || "Error al subir documento");
    }
  };

  const handleDownload = (doc: Documento) => {
    const link = document.createElement("a");
    link.href = doc.archivo;
    link.download = doc.nombre;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredDocumentos = documentos.filter((d) => {
    const q = searchQuery.toLowerCase();
    return d.nombre.toLowerCase().includes(q) || d.tipo.toLowerCase().includes(q);
  });

  const isExpired = (dateStr: string) => {
    return new Date(dateStr) < new Date();
  };

  const isAboutToExpire = (dateStr: string) => {
    const d = new Date(dateStr);
    const diff = d.getTime() - new Date().getTime();
    const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
    return days > 0 && days <= 30;
  };

  return (
    <div className="space-y-6" id="documentos-container">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-black text-[#1A1A1A] uppercase tracking-tight">Módulo de Documentos</h1>
          <p className="text-slate-500 text-xs mt-1">
            Gestión y custodia documental real (SOAT, Licencias de Conducir, Contratos de Seguro).
          </p>
        </div>
        <button
          onClick={handleOpenCreate}
          className="bg-[#FF6321] hover:bg-[#e05318] text-white font-black uppercase tracking-wider text-xs px-4 py-2.5 flex items-center gap-1.5 transition-colors cursor-pointer"
          id="btn-subir-documento"
        >
          <Upload className="w-4 h-4" />
          Subir Documento
        </button>
      </div>

      {/* Search Bar */}
      <div className="flex bg-white border-2 border-black px-3 py-2 items-center gap-2 max-w-md shadow-sm">
        <Search className="w-4 h-4 text-slate-400 shrink-0" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Buscar por nombre de archivo o tipo..."
          className="bg-transparent border-none text-sm text-[#1A1A1A] w-full focus:outline-none placeholder-slate-400 font-medium"
          id="input-buscar-documento"
        />
        {searchQuery && (
          <button onClick={() => setSearchQuery("")} className="text-slate-400 hover:text-[#1A1A1A]">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredDocumentos.length === 0 ? (
          <div className="col-span-full bg-white border-2 border-black p-10 text-center text-slate-500">
            <FileText className="w-10 h-10 mx-auto text-slate-300 mb-2" />
            <p className="font-black text-[#1A1A1A] text-sm uppercase">No se encontraron documentos</p>
            <p className="text-xs mt-1">Haga clic en subir documento para resguardar archivos reales en la base de datos.</p>
          </div>
        ) : (
          filteredDocumentos.map((doc) => {
            const company = empresas.find((e) => e.id === doc.empresaId);
            const expired = isExpired(doc.fechaVencimiento);
            const aboutToExpire = isAboutToExpire(doc.fechaVencimiento);

            return (
              <div
                key={doc.id}
                className={`bg-white border-2 ${
                  expired
                    ? "border-red-600 bg-red-50/10"
                    : aboutToExpire
                    ? "border-[#FF6321] bg-amber-50/10 animate-pulse"
                    : "border-black"
                } p-5 shadow-sm flex flex-col justify-between`}
              >
                <div>
                  <div className="flex justify-between items-start gap-2">
                    <div className="flex items-center gap-2">
                      <div className="p-2 bg-slate-100 text-[#1A1A1A]">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-black text-[#1A1A1A] uppercase tracking-tight text-sm leading-tight truncate max-w-[150px]">{doc.nombre}</h3>
                        <span className="text-[10px] text-slate-400 font-mono font-bold block uppercase">{doc.tipo}</span>
                      </div>
                    </div>

                    <span
                      className={`text-[9px] uppercase font-mono font-black tracking-wider px-2 py-0.5 border ${
                        expired
                          ? "bg-red-50 text-red-700 border-red-200"
                          : aboutToExpire
                          ? "bg-amber-50 text-amber-700 border-amber-200"
                          : "bg-slate-100 text-slate-700 border-slate-200"
                      }`}
                    >
                      {expired ? "Vencido" : aboutToExpire ? "Por Vencer" : "Vigente"}
                    </span>
                  </div>

                  <div className="space-y-2 mt-5 text-xs text-slate-600 border-t border-slate-100 pt-3">
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-black uppercase text-[10px] tracking-wider">Emisión:</span>
                      <span className="text-[#1A1A1A] font-mono font-bold">{doc.fechaEmision}</span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-slate-500 font-black uppercase text-[10px] tracking-wider">Vencimiento:</span>
                      <span className={`font-mono font-black ${expired ? "text-red-600" : aboutToExpire ? "text-[#FF6321]" : "text-[#1A1A1A]"}`}>
                        {doc.fechaVencimiento}
                      </span>
                    </div>

                    <div className="flex justify-between">
                      <span className="text-slate-500 font-black uppercase text-[10px] tracking-wider">Empresa:</span>
                      <span className="text-slate-700 font-bold truncate max-w-[150px]">{company?.nombre || "Global"}</span>
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-4 mt-5 flex justify-end gap-4">
                  <button
                    onClick={() => setViewingDoc(doc)}
                    className="text-slate-500 hover:text-black text-xs font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                    Visualizar
                  </button>

                  <button
                    onClick={() => handleDownload(doc)}
                    className="text-[#FF6321] hover:text-[#e05318] text-xs font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Descargar
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Upload Modal Dialog */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white border-4 border-black w-full max-w-md rounded-none shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="border-b-2 border-black px-5 py-4 flex justify-between items-center bg-slate-50">
              <h3 className="font-black text-[#1A1A1A] uppercase tracking-wide text-sm">Subir Documento al Ecosistema</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-500 hover:text-black cursor-pointer font-bold">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {errorMsg && (
                <div className="bg-red-50 text-red-700 border-2 border-red-200 text-xs p-3 font-bold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Drag and Drop / Area Selector */}
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-black hover:border-[#FF6321] bg-slate-50 rounded-none p-6 text-center cursor-pointer transition-colors"
              >
                <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" />
                <Upload className="w-8 h-8 text-[#FF6321] mx-auto mb-2" />
                <p className="text-xs text-[#1A1A1A] font-black uppercase tracking-wider">
                  {fileName ? `Seleccionado: ${fileName}` : "Haz clic para seleccionar o arrastra"}
                </p>
                <p className="text-[9px] text-slate-400 font-mono font-bold mt-1">PDF, PNG, JPG, DOC (Máx. 8MB)</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Tipo de Documento</label>
                  <select
                    value={tipo}
                    onChange={(e) => setTipo(e.target.value)}
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  >
                    <option value="SOAT">SOAT</option>
                    <option value="Licencia Conducir">Licencia Conducir</option>
                    <option value="Contrato Seguro">Contrato Seguro</option>
                    <option value="Inspección Técnica">Inspección Técnica</option>
                    <option value="Certificado Médico">Certificado Médico</option>
                    <option value="Otro">Otro Documento</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Nombre de Archivo *</label>
                  <input
                    type="text"
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    required
                    placeholder="ej. SOAT_HILUX_2026"
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Fecha Emisión *</label>
                  <input
                    type="date"
                    value={fechaEmision}
                    onChange={(e) => setFechaEmision(e.target.value)}
                    required
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Fecha Vencimiento *</label>
                  <input
                    type="date"
                    value={fechaVencimiento}
                    onChange={(e) => setFechaVencimiento(e.target.value)}
                    required
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-slate-400">Empresa Adscrita</label>
                <select
                  value={empresaId}
                  onChange={(e) => setEmpresaId(e.target.value)}
                  className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                >
                  {empresas.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nombre}
                    </option>
                  ))}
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
                  disabled={isLoading || !fileBase64}
                  className="px-4 py-2 bg-[#FF6321] hover:bg-[#e05318] text-white font-black uppercase text-[10px] tracking-wider transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  {isLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  Subir y Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Visualizer Modal Dialog */}
      {viewingDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white border-4 border-black w-full max-w-lg rounded-none shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[85vh]">
            <div className="border-b-2 border-black px-5 py-4 flex justify-between items-center bg-slate-50">
              <div>
                <h3 className="font-black text-[#1A1A1A] uppercase text-sm">{viewingDoc.nombre}</h3>
                <span className="text-[10px] text-slate-400 font-mono uppercase font-bold">{viewingDoc.tipo}</span>
              </div>
              <button onClick={() => setViewingDoc(null)} className="text-slate-500 hover:text-black cursor-pointer font-bold">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 flex flex-col items-center justify-center bg-slate-50">
              {viewingDoc.archivo.startsWith("data:image/") ? (
                <img
                  src={viewingDoc.archivo}
                  alt={viewingDoc.nombre}
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-[45vh] rounded-none object-contain border-2 border-black shadow-sm"
                />
              ) : viewingDoc.archivo.startsWith("data:application/pdf") ? (
                <div className="text-center py-10 space-y-4">
                  <div className="p-4 bg-orange-50 text-[#FF6321] border-2 border-black w-16 h-16 flex items-center justify-center mx-auto">
                    <FileText className="w-8 h-8" />
                  </div>
                  <div>
                    <p className="text-sm font-black text-[#1A1A1A] uppercase">Documento PDF Resguardado</p>
                    <p className="text-xs text-slate-500 mt-1 font-medium">
                      Por razones de aislamiento de sandbox, los PDF se deben descargar para visualización completa.
                    </p>
                  </div>
                  <button
                    onClick={() => handleDownload(viewingDoc)}
                    className="bg-[#FF6321] hover:bg-[#e05318] text-white font-black uppercase text-xs px-4 py-2 flex items-center gap-1.5 transition-colors mx-auto cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Descargar Archivo PDF
                  </button>
                </div>
              ) : (
                <div className="text-center py-10 space-y-4">
                  <div className="p-4 bg-slate-100 text-slate-600 border-2 border-black w-16 h-16 flex items-center justify-center mx-auto">
                    <FileText className="w-8 h-8" />
                  </div>
                  <div>
                    <p className="text-sm font-black text-[#1A1A1A] uppercase">Archivo de Texto / Binario</p>
                    <p className="text-xs text-slate-500 mt-1 font-medium">Este formato no se puede previsualizar directamente.</p>
                  </div>
                  <button
                    onClick={() => handleDownload(viewingDoc)}
                    className="bg-[#FF6321] hover:bg-[#e05318] text-white font-black uppercase text-xs px-4 py-2 flex items-center gap-1.5 transition-colors mx-auto cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Descargar Archivo
                  </button>
                </div>
              )}
            </div>

            <div className="border-t border-slate-200 px-5 py-4 bg-slate-50 flex justify-between text-xs text-slate-500 font-bold uppercase font-mono">
              <span>Emisión: {viewingDoc.fechaEmision}</span>
              <span className="font-black text-[#FF6321]">Vencimiento: {viewingDoc.fechaVencimiento}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
