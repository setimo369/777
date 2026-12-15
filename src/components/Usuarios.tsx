import React, { useState } from "react";
import { Plus, Edit2, Shield, Mail, Phone, Building, UserCheck, Key, ToggleLeft, ToggleRight, X, RefreshCw, MessageCircle } from "lucide-react";
import { Usuario, Empresa } from "../types.ts";

interface UsuariosProps {
  usuarios: Usuario[];
  empresas: Empresa[];
  onCreate: (data: Omit<Usuario, "fechaCreacion">) => Promise<{ email: string; password: string; tipo: string }>;
  onUpdate: (id: string, data: Partial<Usuario>) => Promise<void>;
  onGenerateAccessLink: (id: string) => Promise<{ email: string; accessLink: string; tipo: string }>;
  isLoading: boolean;
  currentUserRole: string;
}
function generarUUIDCompatible(): string {
  const cryptoAPI = globalThis.crypto;

  if (cryptoAPI?.randomUUID) {
    return cryptoAPI.randomUUID();
  }

  if (cryptoAPI?.getRandomValues) {
    const bytes = new Uint8Array(16);
    cryptoAPI.getRandomValues(bytes);

    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;

    const hex = Array.from(bytes, b =>
      b.toString(16).padStart(2, "0")
    );

    return [
      hex.slice(0, 4).join(""),
      hex.slice(4, 6).join(""),
      hex.slice(6, 8).join(""),
      hex.slice(8, 10).join(""),
      hex.slice(10, 16).join(""),
    ].join("-");
  }

  // Último recurso para generar un identificador local.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
    const r = Math.floor(Math.random() * 16);
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}
function normalizarTelefonoWhatsApp(telefono: string): string | null {
  let numero = telefono.replace(/\D/g, "");

  if (numero.startsWith("00")) {
    numero = numero.slice(2);
  }

  // Bolivia: un número local de 8 dígitos recibe el prefijo 591.
  if (numero.length === 8) {
    numero = `591${numero}`;
  }

  // Acepta números internacionales de 10 a 15 dígitos.
  if (numero.length >= 10 && numero.length <= 15) {
    return numero;
  }

  return null;
}
export default function Usuarios({
  usuarios,
  empresas,
  onCreate,
  onUpdate,
  onGenerateAccessLink,
  isLoading,
  currentUserRole,
}: UsuariosProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUsuario, setEditingUsuario] = useState<Usuario | null>(null);

  // Form states
  const [id, setId] = useState(""); // Used during creation (Firebase UID or custom ID)
  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [correo, setCorreo] = useState("");
  const [telefono, setTelefono] = useState("");
  const [rol, setRol] = useState<Usuario["rol"]>("Conductor");
  const [empresaId, setEmpresaId] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [activation, setActivation] = useState<{
    email: string;
    password: string;
    tipo: string;
  } | null>(null);

  const handleOpenCreate = () => {
    setEditingUsuario(null);
    setId("");
    setNombre("");
    setApellido("");
    setCorreo("");
    setTelefono("");
    setRol("Conductor");
    setEmpresaId(empresas[0]?.id.toString() || "");
    setErrorMsg("");
    setSuccessMsg("");
    setActivation(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (user: Usuario) => {
    setEditingUsuario(user);
    setId(user.id);
    setNombre(user.nombre);
    setApellido(user.apellido);
    setCorreo(user.correo);
    setTelefono(user.telefono);
    setRol(user.rol);
    setEmpresaId(user.empresaId?.toString() || "");
    setErrorMsg("");
    setSuccessMsg("");
    setActivation(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!nombre.trim() || !apellido.trim() || !correo.trim() || !rol) {
      setErrorMsg("Nombre, Apellido, Correo y Rol son requeridos");
      return;
    }

    try {
      if (editingUsuario) {
        await onUpdate(editingUsuario.id, {
          nombre,
          apellido,
          correo: correo.trim().toLowerCase(),
          telefono,
          rol,
          empresaId: empresaId || null,
        });
        setIsModalOpen(false);
        setSuccessMsg("Usuario actualizado correctamente.");
      } else {
        const publicId = id.trim() || generarUUIDCompatible();
        const acceso = await onCreate({
          id: publicId,
          setiiId: "SETII-" + publicId.slice(0, 8).toUpperCase(),
          nombre: nombre.trim(),
          apellido: apellido.trim(),
          correo: correo.trim().toLowerCase(),
          telefono,
          rol,
          empresaId: empresaId || null,
          estado: "Activo",
        });

        setActivation(acceso);
        setSuccessMsg("Usuario creado. Comparte las credenciales iniciales con su titular.");
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Error al guardar usuario");
    }
  };
  const handleToggleEstado = async (user: Usuario) => {
    const nuevoEstado = user.estado === "Activo" ? "Inactivo" : "Activo";
    try {
      await onUpdate(user.id, { estado: nuevoEstado });
    } catch (err) {
      console.error("Error updating user status:", err);
    }
  };

  const handleSendResetPassword = async (user: Usuario) => {
    try {
      const acceso = await onGenerateAccessLink(user.id);
      const numero = normalizarTelefonoWhatsApp(user.telefono || "");
      if (numero) {
        const nombreCompleto = `${user.nombre} ${user.apellido}`.trim();
        const mensaje = `Hola ${nombreCompleto},

Aquí tienes tu enlace seguro para recuperar el acceso a FLOTAIA:

${acceso.accessLink}

Abre el enlace para crear tu nueva contraseña.`;
        window.open(`https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`, "_blank", "noopener,noreferrer");
        setSuccessMsg(`Enlace generado para ${acceso.email}. Revisa WhatsApp para compartirlo.`);
      } else {
        window.prompt("Enlace de acceso generado. Copia el enlace para compartirlo:", acceso.accessLink);
        setSuccessMsg(`Enlace generado para ${acceso.email}. No hay un teléfono WhatsApp válido registrado.`);
      }
      setTimeout(() => setSuccessMsg(""), 5000);
    } catch (err: any) {
      setErrorMsg(err.message || "Error al generar el enlace de acceso");
    }
  };

  const canWrite = currentUserRole === "Propietario" || currentUserRole === "Gerente";

  return (
    <div className="space-y-6" id="usuarios-container">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-black text-[#1A1A1A] uppercase tracking-tight">Módulo de Usuarios</h1>
          <p className="text-slate-500 text-xs mt-1">
            Gestión y asignación de roles jerárquicos (Propietario, Gerente, Asistente, Supervisor, Conductor).
          </p>
        </div>
        {canWrite && (
          <button
            onClick={handleOpenCreate}
            className="bg-[#FF6321] hover:bg-[#e05318] text-white font-black uppercase tracking-wider text-xs px-4 py-2.5 flex items-center gap-1.5 transition-colors cursor-pointer"
            id="btn-crear-usuario"
          >
            <Plus className="w-4 h-4" />
            Crear Usuario
          </button>
        )}
      </div>

      {successMsg && (
        <div className="bg-emerald-50 text-emerald-700 border-2 border-emerald-200 text-xs p-3 font-bold">
          {successMsg}
        </div>
      )}

      <div className="bg-white border-2 border-black overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-black bg-slate-50 text-xs text-[#1A1A1A] uppercase tracking-wider font-black font-mono">
                <th className="px-5 py-4">Usuario</th>
                <th className="px-5 py-4">SETII ID</th>
                <th className="px-5 py-4">Rol</th>
                <th className="px-5 py-4">Empresa</th>
                <th className="px-5 py-4">Contacto</th>
                <th className="px-5 py-4">Estado</th>
                {canWrite && <th className="px-5 py-4 text-right">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {usuarios.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-slate-500 font-bold uppercase">
                    No hay usuarios registrados
                  </td>
                </tr>
              ) : (
                usuarios.map((user) => {
                  const company = empresas.find((e) => e.id === user.empresaId);
                  return (
                    <tr
                      key={user.id}
                      className={`hover:bg-slate-50 transition-colors ${
                        user.estado !== "Activo" ? "opacity-75 bg-slate-50/50" : ""
                      }`}
                    >
                      <td className="px-5 py-4">
                        <div>
                          <div className="font-black text-[#1A1A1A] uppercase">
                            {user.nombre} {user.apellido}
                          </div>
                          <div className="text-xs text-slate-400 font-mono font-bold">{user.id}</div>
                        </div>
                      </td>
                      <td className="px-5 py-4 font-mono text-xs text-[#FF6321] font-black">{user.setiiId}</td>
                      <td className="px-5 py-4">
                        <span
                          className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 border ${
                            user.rol === "Propietario"
                              ? "bg-orange-50 text-orange-700 border-orange-200"
                              : user.rol === "Gerente"
                              ? "bg-purple-50 text-purple-700 border-purple-200"
                              : user.rol === "Supervisor"
                              ? "bg-blue-50 text-blue-700 border-blue-200"
                              : user.rol === "Asistente"
                              ? "bg-cyan-50 text-cyan-700 border-cyan-200"
                              : "bg-slate-100 text-slate-700 border-slate-200"
                          }`}
                        >
                          {user.rol}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-xs text-[#1A1A1A] font-bold">
                        {company ? (
                          <div className="flex items-center gap-1">
                            <Building className="w-3.5 h-3.5 text-slate-400" />
                            {company.nombre}
                          </div>
                        ) : (
                          <span className="text-slate-400 font-mono">Sin asignar</span>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <div className="space-y-0.5 text-xs">
                          <div className="flex items-center gap-1 text-[#1A1A1A] font-medium">
                            <Mail className="w-3.5 h-3.5 text-slate-400" />
                            {user.correo}
                          </div>
                          {user.telefono && (
                            <div className="flex items-center gap-1 text-slate-500 font-medium">
                              <Phone className="w-3.5 h-3.5 text-slate-400" />
                              {user.telefono}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`text-[10px] uppercase font-black tracking-wider px-2 py-0.5 border ${
                            user.estado === "Activo"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-red-50 text-red-700 border-red-200"
                          }`}
                        >
                          {user.estado}
                        </span>
                      </td>
                      {canWrite && (
                        <td className="px-5 py-4 text-right">
                          <div className="flex items-center justify-end gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                const numero = normalizarTelefonoWhatsApp(user.telefono || "");
                                if (!numero) {
                                  window.alert("El teléfono no es válido. Revisa el número y el prefijo internacional.");
                                  return;
                                }
                                const nombreCompleto = `${user.nombre} ${user.apellido}`.trim();
                                const mensaje = `Hola ${nombreCompleto}, te contactamos desde FLOTAIA. Si necesitas ayuda con tu cuenta, responde a este mensaje.`;
                                window.open(`https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`, "_blank", "noopener,noreferrer");
                              }}
                              title="Contactar por WhatsApp"
                              aria-label={`Contactar por WhatsApp a ${user.nombre} ${user.apellido}`}
                              className="text-emerald-600 hover:text-emerald-800 p-1.5 hover:bg-emerald-50 transition-all cursor-pointer border border-transparent hover:border-emerald-600"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleSendResetPassword(user)}
                              title="Enviar correo de restablecimiento de contraseña"
                              className="text-slate-400 hover:text-black p-1.5 hover:bg-slate-100 transition-all cursor-pointer border border-transparent hover:border-black"
                            >
                              <Key className="w-4 h-4 text-amber-500" />
                            </button>

                            <button
                              onClick={() => handleToggleEstado(user)}
                              title={user.estado === "Activo" ? "Desactivar" : "Activar"}
                              className="text-slate-400 hover:text-black p-1.5 hover:bg-slate-100 transition-all cursor-pointer border border-transparent hover:border-black"
                            >
                              {user.estado === "Activo" ? (
                                <ToggleRight className="w-5 h-5 text-emerald-600" />
                              ) : (
                                <ToggleLeft className="w-5 h-5 text-slate-300" />
                              )}
                            </button>

                            <button
                              onClick={() => handleOpenEdit(user)}
                              title="Editar"
                              className="text-[#FF6321] hover:text-[#e05318] p-1.5 hover:bg-slate-100 transition-all cursor-pointer border border-transparent hover:border-black"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Dialog */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 backdrop-blur-sm p-3 sm:items-center sm:p-4">
          <div className="bg-white border-4 border-black w-full max-w-md max-h-[calc(100dvh-1.5rem)] rounded-none shadow-2xl overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
            <div className="border-b-2 border-black px-5 py-4 flex justify-between items-center bg-slate-50">
              <h3 className="font-black text-[#1A1A1A] uppercase tracking-wide text-sm">{editingUsuario ? "Editar Usuario" : "Crear Nuevo Usuario"}</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-500 hover:text-black cursor-pointer font-bold">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {errorMsg && <div className="bg-red-50 text-red-700 border-2 border-red-200 text-xs p-3 font-bold">{errorMsg}</div>}

              {!editingUsuario && (
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Firebase UID (Opcional)</label>
                  <input
                    type="text"
                    value={id}
                    onChange={(e) => setId(e.target.value)}
                    placeholder="Dejar en blanco para autogenerar"
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Nombre</label>
                  <input
                    type="text"
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    placeholder="ej. Juan"
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Apellido</label>
                  <input
                    type="text"
                    value={apellido}
                    onChange={(e) => setApellido(e.target.value)}
                    placeholder="ej. Pérez"
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-slate-400">Correo Electrónico</label>
                <input
                  type="email"
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  placeholder="ej. juan.perez@flotaia.com"
                  className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-slate-400">Teléfono</label>
                <input
                  type="text"
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                  placeholder="ej. +591 70000000"
                  className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Rol</label>
                  <select
                    value={rol}
                    onChange={(e) => setRol(e.target.value as Usuario["rol"])}
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  >
                    <option value="Gerente">Gerente</option>
                    <option value="Supervisor">Supervisor</option>
                    <option value="Asistente">Asistente</option>
                    <option value="Conductor">Conductor</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Empresa</label>
                  <select
                    value={empresaId}
                    onChange={(e) => setEmpresaId(e.target.value)}
                    className="w-full bg-slate-50 border-2 border-black px-3 py-2 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#FF6321] font-medium"
                  >
                    <option value="">Sin asignar</option>
                    {empresas.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {activation && (
                <div className="space-y-3 border-2 border-emerald-300 bg-emerald-50 p-3">
                  <p className="text-xs font-black text-emerald-800">
                    CREDENCIALES INICIALES PARA {activation.email}
                  </p>
                  <label className="block text-[10px] font-bold uppercase text-slate-600">
                    Correo electrónico
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={activation.email}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full border border-emerald-300 bg-white px-2 py-2 text-xs"
                  />
                  <label className="block text-[10px] font-bold uppercase text-slate-600">
                    Contraseña inicial
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={activation.password}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full border border-emerald-300 bg-white px-2 py-2 text-xs"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(activation.password);
                          setSuccessMsg("Contraseña copiada.");
                        } catch {
                          setErrorMsg("No se pudo copiar automáticamente. Selecciona y copia la contraseña manualmente.");
                        }
                      }}
                      className="border-2 border-black bg-white px-3 py-2 text-[10px] font-black uppercase cursor-pointer"
                    >
                      Copiar contraseña
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const mensaje = `Hola ${nombre} ${apellido}, tus credenciales de FLOTAIA son: correo ${activation.email} y contraseña inicial ${activation.password}. Por seguridad, cambia tu contraseña después de ingresar.`;
                        window.open(
                          `https://wa.me/?text=${encodeURIComponent(mensaje)}`,
                          "_blank",
                          "noopener,noreferrer"
                        );
                      }}
                      className="border-2 border-emerald-700 bg-emerald-600 px-3 py-2 text-[10px] font-black uppercase text-white cursor-pointer"
                    >
                      Compartir credenciales por WhatsApp
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-600">
                    Comparte estas credenciales únicamente con su titular. No guardes contraseñas en registros ni mensajes grupales.
                  </p>
                </div>
              )}
              <div className="border-t border-slate-100 pt-4 flex justify-end gap-2">
                {activation ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setIsModalOpen(false);
                        setActivation(null);
                        setErrorMsg("");
                      }}
                      className="px-4 py-2 border-2 border-[#1A1A1A] text-[#1A1A1A] hover:bg-slate-100 font-bold uppercase text-[10px] transition-colors cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsModalOpen(false);
                        setActivation(null);
                        setEditingUsuario(null);
                        setId("");
                        setNombre("");
                        setApellido("");
                        setCorreo("");
                        setTelefono("");
                        setRol("Conductor");
                        setEmpresaId(empresas[0]?.id.toString() || "");
                        setErrorMsg("");
                        setSuccessMsg("Usuario creado correctamente.");
                      }}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase text-[10px] tracking-wider transition-colors cursor-pointer"
                    >
                      Aceptar
                    </button>
                  </>
                ) : (
                  <>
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
                      {editingUsuario ? "Guardar Cambios" : "Crear Usuario"}
                    </button>
                  </>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}





