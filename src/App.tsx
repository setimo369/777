import React, { useState, useEffect } from "react";
import { supabase } from "./lib/supabase.ts";
import { apiFetch, setActiveCompanyId } from "./lib/api.ts";
import { Empresa, Usuario, Conductor, Vehiculo, Asignacion, Documento, AuditoriaLog } from "./types.ts";

// Import components
import Dashboard from "./components/Dashboard.tsx";
import Empresas from "./components/Empresas.tsx";
import Usuarios from "./components/Usuarios.tsx";
import Conductores from "./components/Conductores.tsx";
import Vehiculos from "./components/Vehiculos.tsx";
import Asignaciones from "./components/Asignaciones.tsx";
import Documentos from "./components/Documentos.tsx";
import Auditoria from "./components/Auditoria.tsx";
import PortalConductor from "./components/PortalConductor.tsx";
import Turnos from "./components/Turnos.tsx";
import Combustible from "./components/Combustible.tsx";
import Rendiciones from "./components/Rendiciones.tsx";
import CajaAdministrativa from "./components/CajaAdministrativa.tsx";
import LiquidacionSemanal from "./components/LiquidacionSemanal.tsx";
import CentroControl from "./components/CentroControl.tsx";

import {
  LayoutDashboard,
  Building,
  Users,
  UserCheck,
  Car,
  FileText,
  Terminal,
  LogOut,
  Menu,
  X,
  RefreshCw,
  User,
  Shield,
  HelpCircle,
  AlertCircle,
  Clock,
  Fuel,
  Banknote,
  Gauge,
} from "lucide-react";

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<any>(null);
  const [token, setToken] = useState<string>("");
  const [currentUser, setCurrentUser] = useState<Usuario | null>(null);
  const [currentCompany, setCurrentCompany] = useState<Empresa | null>(null);

  // Core collections
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [conductores, setConductores] = useState<Conductor[]>([]);
  const [vehiculos, setVehiculos] = useState<Vehiculo[]>([]);
  const [asignaciones, setAsignaciones] = useState<Asignacion[]>([]);
  const [documentos, setDocumentos] = useState<Documento[]>([]);
  const [auditoriaLogs, setAuditoriaLogs] = useState<AuditoriaLog[]>([]);
  const [turnos, setTurnos] = useState<any[]>([]);
  const [combustibles, setCombustibles] = useState<any[]>([]);
  const [rendiciones, setRendiciones] = useState<any[]>([]);

  // View control
  const [activeTab, setActiveTab] = useState<string>("dashboard");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Loaders
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [recoveryNotice, setRecoveryNotice] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [isRecoveryMode, setIsRecoveryMode] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  // Track Supabase authentication state
  useEffect(() => {
    let mounted = true;

    const initializeAuth = async () => {
      setIsAuthLoading(true);
      setErrorMsg("");

      
      let session = null;

      try {
         // Supabase gestiona automaticamente la sesion persistida y el flujo OAuth.
        // No procesamos manualmente access_token/refresh_token desde la URL,
         // evitando reutilizar sesiones OAuth antiguas o refresh tokens invalidos.
        // Procesar enlace seguro de recuperación de FLOTAIA.
const recoveryParams = new URLSearchParams(
  window.location.hash.replace(/^#/, "")
);

const recoveryTokenHash = recoveryParams.get("recovery_token_hash");
const recoveryType = recoveryParams.get("recovery_type");

if (recoveryTokenHash && recoveryType === "recovery") {
  const { data: recoveryData, error: recoveryError } =
    await supabase.auth.verifyOtp({
      token_hash: recoveryTokenHash,
      type: "recovery",
    });

  if (recoveryError) {
    throw recoveryError;
  }

  if (!mounted) return;

  setIsRecoveryMode(true);
  setFirebaseUser(recoveryData.user);
  setToken(recoveryData.session?.access_token || "");

  // Retirar el código de la dirección después de validarlo.
  window.history.replaceState(
    {},
    document.title,
    window.location.pathname + window.location.search
  );

  return;
}
         const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        session = data.session;

        if (!mounted) return;

        if (session?.user) {
          const user = session.user;
          setFirebaseUser(user);
          setToken(session.access_token);

          // NOTA: el registro de "Inicio de sesion" ya no se hace aqui.
          // Se registra una sola vez en handleLoginWithPassword, no en cada recarga.

          const profile = await apiFetch("/api/me", session.access_token);
          if (!mounted) return;
          setCurrentUser(profile.user);
          setCurrentCompany(profile.company);
          setActiveCompanyId(profile.company?.id || null);
          const defaultTab = profile.user.rol === "Conductor" ? "portal-conductor" : profile.user.esGlobal === true ? "centro-control" : "dashboard";
const savedTab = sessionStorage.getItem("flotaia.activeTab." + user.id);
const roleAccess: Record<string, string[]> = {
  "centro-control": ["Propietario"],
  empresas: ["Propietario", "Gerente"],
  usuarios: ["Propietario", "Gerente"],
  combustible: ["Propietario", "Gerente", "Supervisor", "Asistente"],
  rendiciones: ["Propietario", "Gerente", "Supervisor", "Asistente"],
  "caja-administrativa": ["Propietario", "Gerente", "Supervisor", "Asistente"],
  "liquidacion-semanal": ["Propietario", "Gerente", "Supervisor", "Asistente"],
  auditoria: ["Propietario", "Gerente", "Supervisor"]
};
const commonTabs = ["dashboard", "conductores", "vehiculos", "asignaciones", "turnos", "documentos"];
const savedAllowed = savedTab === "portal-conductor"
  ? profile.user.rol === "Conductor"
  : savedTab === "empresas"
    ? profile.user.esGlobal === true
    : savedTab === "centro-control"
      ? profile.user.esGlobal === true && profile.user.rol === "Propietario"
      : !!savedTab && profile.user.rol !== "Conductor" && (commonTabs.includes(savedTab) || !!roleAccess[savedTab]?.includes(profile.user.rol));
setActiveTab(savedTab && savedAllowed ? savedTab : defaultTab);
        } else {
          setFirebaseUser(null);
          setToken("");
          setCurrentUser(null);
          setCurrentCompany(null);
        }
      } catch (err: any) {
        console.error("Auth initialization failed:", err);
        if (mounted) {
          setFirebaseUser(null);
          setToken("");
          setCurrentUser(null);
          setCurrentCompany(null);
          setErrorMsg("Error al sincronizar sesion de usuario. " + (err?.message || "Error desconocido"));
        }
      } finally {
        if (mounted) setIsAuthLoading(false);
      }
    };

    initializeAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
  if (!mounted) return;

if (event === "PASSWORD_RECOVERY") {
  setIsRecoveryMode(true);

  if (session?.user) {
    setFirebaseUser(session.user);
    setToken(session.access_token);
  }

  setIsAuthLoading(false);
  return;
}

  if (session?.user) {
    setFirebaseUser(session.user);
    setToken(session.access_token);

    // La renovación del token no necesita volver a consultar el perfil.
    if (event === "TOKEN_REFRESHED") return;

    // No ejecutar consultas de Supabase dentro del callback de Auth.
    window.setTimeout(() => {
      void (async () => {
        try {
          const profile = await apiFetch("/api/me", session.access_token);

          if (!mounted) return;

          setCurrentUser(profile.user);
          setCurrentCompany(profile.company);
          setActiveCompanyId(profile.company?.id || null);
          setErrorMsg("");
        } catch (err: any) {
          console.error("Auth profile synchronization failed:", err);

          if (mounted) {
            setErrorMsg(
              "Error al sincronizar el perfil. " +
              (err?.message || "Error desconocido")
            );
          }
        } finally {
          if (mounted) setIsAuthLoading(false);
        }
      })();
    }, 0);
  } else {
    setFirebaseUser(null);
    setToken("");
    setCurrentUser(null);
    setCurrentCompany(null);
    setActiveCompanyId(null);
    setIsAuthLoading(false);
  }
});

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleChangeActiveCompany = async (empresaId: string) => {
    const empresa = empresas.find((item) => String(item.id) === String(empresaId));
    if (!empresa) return;
    setActiveCompanyId(empresa.id);
    setCurrentCompany(empresa);
    setActiveTab("dashboard");
    await fetchAllData();
  };

  // Fetch all collections for admin roles
  const fetchAllData = async () => {
    if (!token || !currentUser || currentUser.rol === "Conductor") return;
    setIsDataLoading(true);
    setErrorMsg("");
    
      let session = null;

      try {
      const [
        empresasData,
        usuariosData,
        conductoresData,
        vehiculosData,
        asignacionesData,
        documentosData,
        auditoriaData,
        turnosData,
        combustiblesData,
        rendicionesData,
      ] = await Promise.all([
        apiFetch("/api/empresas", token),
        apiFetch("/api/usuarios", token),
        apiFetch("/api/conductores", token),
        apiFetch("/api/vehiculos", token),
        apiFetch("/api/asignaciones", token),
        apiFetch("/api/documentos", token),
        apiFetch("/api/auditoria", token),
        apiFetch("/api/turnos", token),
        apiFetch("/api/combustible", token),
        apiFetch("/api/rendiciones", token),
      ]);

      setEmpresas(empresasData);
      setUsuarios(usuariosData);
      setConductores(conductoresData);
      setVehiculos(vehiculosData);
      setAsignaciones(asignacionesData);
      setDocumentos(documentosData);
      setAuditoriaLogs(auditoriaData);
      setTurnos(turnosData);
      setCombustibles(combustiblesData);
      setRendiciones(rendicionesData);
    } catch (err: any) {
      console.error("Data fetching failed:", err);
      setErrorMsg("Error al descargar datos del servidor: " + err.message);
    } finally {
      setIsDataLoading(false);
    }
  };

  // Fetch only driver-related data for drivers
  const fetchConductorData = async () => {
    if (!token || !currentUser || currentUser.rol !== "Conductor") return;
    setIsDataLoading(true);
    setErrorMsg("");
    
      let session = null;

      try {
      const [conductoresData, vehiculosData, documentosData, asignacionesData, turnosData, combustiblesData, rendicionesData] = await Promise.all([
        apiFetch("/api/conductores", token),
        apiFetch("/api/vehiculos", token),
        apiFetch("/api/documentos", token),
        apiFetch("/api/asignaciones", token),
        apiFetch("/api/turnos?mine=true", token),
        apiFetch("/api/combustible?mine=true", token),
        apiFetch("/api/rendiciones?mine=true", token),
      ]);
      setConductores(conductoresData);
      setVehiculos(vehiculosData);
      setDocumentos(documentosData);
      setAsignaciones(asignacionesData);
      setTurnos(turnosData);
      setCombustibles(combustiblesData);
      setRendiciones(rendicionesData);
    } catch (err: any) {
      setErrorMsg("Error al descargar datos de conductor: " + err.message);
    } finally {
      setIsDataLoading(false);
    }
  };

  // Reload data when token or user profile is loaded
  useEffect(() => {
    if (token && currentUser) {
      if (currentUser.rol === "Conductor") {
        fetchConductorData();
      } else {
        fetchAllData();
      }
    }
  }, [currentUser?.id, currentUser?.rol]);

  // SINCRONIZACION AUTOMATICA DE DATOS FLOTAIA
  useEffect(() => {
    if (!token || !currentUser) return;

    let activo = true;
    let enCurso = false;

    const sincronizar = async () => {
      if (!activo || enCurso) return;
      enCurso = true;
      try {
        if (currentUser.rol === "Conductor") {
          const [conductoresData, vehiculosData, documentosData, asignacionesData, turnosData, combustiblesData, rendicionesData] = await Promise.all([
            apiFetch("/api/conductores", token),
            apiFetch("/api/vehiculos", token),
            apiFetch("/api/documentos", token),
            apiFetch("/api/asignaciones", token),
            apiFetch("/api/turnos?mine=true", token),
            apiFetch("/api/combustible?mine=true", token),
            apiFetch("/api/rendiciones?mine=true", token),
          ]);
          if (!activo) return;
          setConductores(conductoresData);
          setVehiculos(vehiculosData);
          setDocumentos(documentosData);
          setAsignaciones(asignacionesData);
          setTurnos(turnosData);
          setCombustibles(combustiblesData);
          setRendiciones(rendicionesData);
        } else {
          const [empresasData, usuariosData, conductoresData, vehiculosData, asignacionesData, documentosData, auditoriaData, turnosData, combustiblesData, rendicionesData] = await Promise.all([
            apiFetch("/api/empresas", token),
            apiFetch("/api/usuarios", token),
            apiFetch("/api/conductores", token),
            apiFetch("/api/vehiculos", token),
            apiFetch("/api/asignaciones", token),
            apiFetch("/api/documentos", token),
            apiFetch("/api/auditoria", token),
            apiFetch("/api/turnos", token),
            apiFetch("/api/combustible", token),
            apiFetch("/api/rendiciones", token),
          ]);
          if (!activo) return;
          setEmpresas(empresasData);
          setUsuarios(usuariosData);
          setConductores(conductoresData);
          setVehiculos(vehiculosData);
          setAsignaciones(asignacionesData);
          setDocumentos(documentosData);
          setAuditoriaLogs(auditoriaData);
          setTurnos(turnosData);
          setCombustibles(combustiblesData);
          setRendiciones(rendicionesData);
        }
      } catch (error) {
        if (activo) console.warn("Sincronizacion automatica temporalmente no disponible:", error);
      } finally {
        enCurso = false;
      }
    };

    const intervalo = window.setInterval(() => {
      void sincronizar();
    }, 15000);

    return () => {
      activo = false;
      window.clearInterval(intervalo);
    };
  }, [token, currentUser?.id, currentUser?.rol]);

  // Auth Operations
  const handleLoginWithPassword = async (email: string, password: string) => {
    setErrorMsg("");
    setRecoveryNotice("");

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) throw error;

      // Auditoría del inicio de sesión real (una sola vez por login).
      // El servidor debe sacar usuario, IP y empresa desde el token.
      // Es secundaria: nunca debe impedir entrar.
      if (data.session?.access_token) {
        void fetch("/api/auditoria/log", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${data.session.access_token}`,
          },
          body: JSON.stringify({
            accion: "Inicio de sesion",
            modulo: "Autenticacion",
          }),
        }).catch((auditError) => {
          console.warn("No se pudo registrar la auditoría de inicio:", auditError);
        });
      }
    } catch (err: any) {
      console.error("Email/password sign in failed:", err);
      setErrorMsg(
        "Error al iniciar sesión: " +
          (err?.message || "Credenciales inválidas")
      );
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg("");
    setRecoveryNotice("");

    const email = loginEmail.trim();
    if (!email) {
      setErrorMsg("Escribe tu correo para enviarte el enlace de recuperación.");
      return;
    }

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin,
      });
      if (error) throw error;

      // Mensaje genérico: no revela si el correo existe.
      setRecoveryNotice(
        "Si el correo está registrado, te enviamos un enlace para crear una nueva contraseña."
      );
    } catch (err: any) {
      setErrorMsg("No se pudo enviar el enlace: " + (err?.message || "Error desconocido"));
    }
  };

  const handleLogout = async () => {
    setErrorMsg("");

    try {
      // La auditoría es secundaria: nunca debe impedir salir de la cuenta.
      // El servidor debe sacar usuario, IP y empresa desde el token.
      try {
        await fetch("/api/auditoria/log", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            accion: "Cierre de sesion",
            modulo: "Autenticacion",
          }),
        });
      } catch (auditError) {
        console.warn("No se pudo registrar la auditoría de cierre:", auditError);
      }

      const { error } = await supabase.auth.signOut();
      if (error) throw error;

      if (firebaseUser?.id) {
        sessionStorage.removeItem("flotaia.activeTab." + firebaseUser.id);
      }
    } catch (err: any) {
      console.error("Logout failed:", err);
      setErrorMsg("Error al cerrar sesión: " + (err?.message || "Error desconocido"));
    }
  };

  // --- OPERACION 1.0: TURNOS ---
  const handleDeliverTurno = async (data: any) => {
    setIsActionLoading(true);
    setErrorMsg("");

    try {
      const result = await apiFetch("/api/turnos/entregar", token, {
        method: "POST",
        body: JSON.stringify(data),
      });

      const deliveredTurno = result?.turno || result;
      if (!deliveredTurno?.id) {
        throw new Error("La entrega no devolvió un turno válido.");
      }

      setTurnos((prev) => {
        const exists = prev.some((t) => String(t.id) === String(deliveredTurno.id));
        return exists
          ? prev.map((t) => String(t.id) === String(deliveredTurno.id) ? { ...t, ...deliveredTurno } : t)
          : [deliveredTurno, ...prev];
      });

      return deliveredTurno;
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleCloseTurno = async (id: string, data: any) => {
    setIsActionLoading(true);
    setErrorMsg("");
    
      let session = null;

      try {
      const updated = await apiFetch(`/api/turnos/${id}/cerrar`, token, {
        method: "PUT",
        body: JSON.stringify(data),
      });
      setTurnos((prev) => prev.map((t) => String(t.id) === String(id) ? updated : t));
    } finally {
      setIsActionLoading(false);
    }
  };

  const refreshOperational = async () => {
    if (!token) return;
    const mine = currentUser?.rol === "Conductor" ? "?mine=true" : "";
    const [turnosData, combustiblesData, rendicionesData] = await Promise.all([
      apiFetch(`/api/turnos${mine}`, token),
      apiFetch(`/api/combustible${mine}`, token),
      apiFetch(`/api/rendiciones${mine}`, token),
    ]);
    setTurnos(turnosData);
    setCombustibles(combustiblesData);
    setRendiciones(rendicionesData);
  };

  // --- CRUD DISPATCH OPERATIONS ---

  // 1. Empresas
  const handleCreateEmpresa = async (data: Omit<Empresa, "id" | "fechaRegistro">) => {
    setIsActionLoading(true);
    try {
      const newCompany = await apiFetch("/api/empresas", token, {
        method: "POST",
        body: JSON.stringify(data),
      });
      setEmpresas((prev) => [...prev, newCompany]);
      await fetchAllData();
      return newCompany;
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleUpdateEmpresa = async (id: string, data: Partial<Empresa>) => {
    setIsActionLoading(true);
    try {
      const updated = await apiFetch(`/api/empresas/${id}`, token, {
        method: "PUT",
        body: JSON.stringify(data),
      });
      setEmpresas((prev) => prev.map((e) => (e.id === id ? updated : e)));
      await fetchAllData();
    } finally {
      setIsActionLoading(false);
    }
  };

  // 2. Usuarios
  const handleCreateUsuario = async (data: Omit<Usuario, "fechaCreacion">) => {
    setIsActionLoading(true);
    try {
      const result = await apiFetch("/api/usuarios", token, {
        method: "POST",
        body: JSON.stringify(data),
      });

      if (!result?.usuario || !result?.acceso?.password) {
        throw new Error("El servidor no devolvía la CONTRASEÑA inicial.");
      }

      setUsuarios((prev) => [
        ...prev.filter((u) => u.id !== result.usuario.id),
        result.usuario,
      ]);
      await fetchAllData();

      return result.acceso as {
        email: string;
        password: string;
        tipo: string;
      };
    } finally {
      setIsActionLoading(false);
    }
  };
  const handleUpdateUsuario = async (id: string, data: Partial<Usuario>) => {
    setIsActionLoading(true);
    try {
      const updated = await apiFetch(`/api/usuarios/${id}`, token, {
        method: "PUT",
        body: JSON.stringify(data),
      });
      setUsuarios((prev) => prev.map((u) => (u.id === id ? updated : u)));
      // If we modified ourselves, refresh current profile
      if (id === currentUser?.id) {
        setCurrentUser(updated);
      }
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleGenerateAccessLink = async (id: string): Promise<{ email: string; accessLink: string; tipo: string }> => {
    
    const result = await apiFetch(`/api/usuarios/${id}/enlace-acceso`, token, { method: "POST" });
    if (!result?.success || !result?.acceso?.accessLink) {
      throw new Error(result?.error || "El servidor no devolvia un enlace de acceso valido.");
    }
    return result.acceso;
  };


  // 3. Conductores
  const handleCreateConductor = async (data: Omit<Conductor, "id">) => {
    setIsActionLoading(true);
    try {
      const newDriver = await apiFetch("/api/conductores", token, {
        method: "POST",
        body: JSON.stringify(data),
      });
      setConductores((prev) => [...prev, newDriver]);
      await fetchAllData();
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleUpdateConductor = async (id: string, data: Partial<Conductor>) => {
    setIsActionLoading(true);
    try {
      const updated = await apiFetch(`/api/conductores/${id}`, token, {
        method: "PUT",
        body: JSON.stringify(data),
      });
      setConductores((prev) => prev.map((c) => (c.id === id ? updated : c)));
      await fetchAllData();
    } finally {
      setIsActionLoading(false);
    }
  };

  // 4. Vehiculos
  const handleCreateVehiculo = async (data: Omit<Vehiculo, "id">) => {
    setIsActionLoading(true);
    try {
      const newVehicle = await apiFetch("/api/vehiculos", token, {
        method: "POST",
        body: JSON.stringify(data),
      });
      setVehiculos((prev) => [...prev, newVehicle]);
      await fetchAllData();
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleUpdateVehiculo = async (id: string, data: Partial<Vehiculo>) => {
    setIsActionLoading(true);
    try {
      const updated = await apiFetch(`/api/vehiculos/${id}`, token, {
        method: "PUT",
        body: JSON.stringify(data),
      });
      setVehiculos((prev) =>
        prev.map((v) => (v.id === id ? updated : v))
      );
    } finally {
      setIsActionLoading(false);
    }
  };
// 5. Asignaciones
  const handleCreateAsignacion = async (conductorId: string, vehiculoId: string) => {
    setIsActionLoading(true);
    try {
      const newAsig = await apiFetch("/api/asignaciones", token, {
        method: "POST",
        body: JSON.stringify({ conductorId, vehiculoId }),
      });
      setAsignaciones((prev) => [newAsig, ...prev]);
      await fetchAllData();
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleFinalizarAsignacion = async (id: string) => {
    setIsActionLoading(true);
    try {
      const updated = await apiFetch(`/api/asignaciones/${id}/finalizar`, token, {
        method: "PUT",
      });
      setAsignaciones((prev) => prev.map((a) => (a.id === id ? updated : a)));
      await fetchAllData();
    } finally {
      setIsActionLoading(false);
    }
  };

  // 6. Documentos
  const handleCreateDocumento = async (data: Omit<Documento, "id" | "usuarioId">) => {
    setIsActionLoading(true);
    try {
      const newDoc = await apiFetch("/api/documentos", token, {
        method: "POST",
        body: JSON.stringify(data),
      });
      setDocumentos((prev) => [...prev, newDoc]);
      if (currentUser?.rol === "Conductor") {
        await fetchConductorData();
      } else {
        await fetchAllData();
      }
    } finally {
      setIsActionLoading(false);
    }
  };

  // Remember the active module for this authenticated browser session.
  useEffect(() => {
    if (!firebaseUser?.id || !currentUser) return;
    try {
      sessionStorage.setItem("flotaia.activeTab." + firebaseUser.id, activeTab);
    } catch (err) {
      console.warn("No se pudo guardar el modulo activo.", err);
    }
  }, [firebaseUser?.id, currentUser, activeTab]);

  // Define Navigation tabs based on user role
  const isDriver = currentUser?.rol === "Conductor";
  const driverTabs = [
    { id: "inicio", label: "Inicio", icon: LayoutDashboard },
    { id: "perfil", label: "Mi Perfil", icon: User },
    { id: "vehiculo", label: "Mi Vehículo", icon: Car },
    { id: "turno", label: "Mi Turno", icon: Clock },
    { id: "combustible", label: "Combustible", icon: Fuel },
    { id: "rendicion", label: "Rendiciones", icon: Banknote },
    { id: "liquidacion", label: "Mi Liquidación", icon: Gauge },
    { id: "documentos", label: "Mis Documentos", icon: FileText },
    { id: "notificaciones", label: "Notificaciones", icon: AlertCircle },
  ] as const;
  

  const adminTabs = [
    { id: "centro-control", label: "Centro de Control", icon: Gauge, allowedRoles: ["Propietario"] },
    { id: "dashboard", label: "Panel", icon: LayoutDashboard },
    { id: "empresas", label: "Empresas", icon: Building, allowedRoles: ["Propietario", "Gerente"] },
    { id: "usuarios", label: "Usuarios", icon: Users, allowedRoles: ["Propietario", "Gerente"] },
    { id: "conductores", label: "Conductores", icon: UserCheck },
    { id: "vehiculos", label: "Vehículo", icon: Car },
    { id: "asignaciones", label: "Asignación de Vehículo", icon: Clock },
    { id: "turnos", label: "Entregar Turno", icon: Clock },
    { id: "combustible", label: "Combustible", icon: Fuel, allowedRoles: ["Propietario", "Gerente", "Supervisor", "Asistente"] },
    { id: "rendiciones", label: "Rendiciones y Caja", icon: Banknote, allowedRoles: ["Propietario", "Gerente", "Supervisor", "Asistente"] },
    { id: "caja-administrativa", label: "Caja Administrativa", icon: Banknote, allowedRoles: ["Propietario", "Gerente", "Supervisor", "Asistente"] },
    { id: "liquidacion-semanal", label: "Liquidacion Semanal", icon: Banknote, allowedRoles: ["Propietario", "Gerente", "Supervisor", "Asistente"] },
    { id: "documentos", label: "Documentos", icon: FileText },
    { id: "auditoria", label: "Auditoria Real", icon: Terminal, allowedRoles: ["Propietario", "Gerente", "Supervisor"] },
  ];

  const isSetiiControlContext = activeTab === "centro-control";

  const handleSetRecoveryPassword = async () => {
    setErrorMsg("");
    if (newPassword.length < 8) {
      setErrorMsg("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg("Las contraseñas no coinciden.");
      return;
    }

    setIsSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;

      setIsRecoveryMode(false);
      setNewPassword("");
      setConfirmPassword("");
      setErrorMsg("");
      window.history.replaceState({}, document.title, window.location.pathname);
      window.location.reload();
    } catch (err: any) {
      setErrorMsg("No se pudo guardar la contraseña: " + (err?.message || "Error desconocido"));
    } finally {
      setIsSavingPassword(false);
    }
  };
  const visibleTabs = adminTabs.filter(
    (tab) => {
      if (currentUser?.esGlobal !== true && (tab.id === "centro-control" || tab.id === "empresas")) {
        return false;
      }

      return tab.id === "empresas"
        ? currentUser?.esGlobal === true
        : !tab.allowedRoles || (currentUser && tab.allowedRoles.includes(currentUser.rol));
    }
  );
  if (isRecoveryMode) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 text-[#1A1A1A]">
        <form
          onSubmit={(event) => { event.preventDefault(); void handleSetRecoveryPassword(); }}
          className="w-full max-w-md bg-white border-4 border-black p-8 space-y-5 shadow-2xl relative"
        >
          <div className="absolute top-0 inset-x-0 h-2 bg-[#FF6321]" />
          <div className="text-center pt-2">
            <Shield className="w-10 h-10 mx-auto text-[#FF6321]" />
            <h1 className="text-2xl font-black uppercase mt-3">Activar cuenta FLOTAIA</h1>
            <p className="text-sm text-slate-500 mt-2">Crea una contraseña para acceder a tu empresa.</p>
          </div>

          {errorMsg && (
            <div className="bg-red-50 text-red-700 border-2 border-red-500 text-sm p-3 font-bold">
              {errorMsg}
            </div>
          )}

          <label className="block text-sm font-bold">
            Nueva contraseña
            <input
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              className="mt-2 w-full border-2 border-slate-300 p-3 outline-none focus:border-[#FF6321]"
              placeholder="Mínimo 8 caracteres"
            />
          </label>

          <label className="block text-sm font-bold">
            Confirmar contraseña
            <input
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="mt-2 w-full border-2 border-slate-300 p-3 outline-none focus:border-[#FF6321]"
              placeholder="Repite la contraseña"
            />
          </label>

          <button
            type="submit"
            disabled={isSavingPassword}
            className="w-full bg-[#1A1A1A] hover:bg-[#FF6321] disabled:opacity-60 text-white font-black uppercase text-xs tracking-wider py-4 px-4 border-2 border-[#1A1A1A]"
          >
            {isSavingPassword ? "GUARDANDO..." : "GUARDAR CONTRASEÑA"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans flex flex-col" id="app-wrapper">
      {/* 1. Loader screen */}
      {isAuthLoading && (
        <div className="fixed inset-0 bg-[#1A1A1A] z-50 flex flex-col items-center justify-center gap-4">
          <RefreshCw className="w-8 h-8 text-[#FF6321] animate-spin" />
          <p className="text-sm font-mono text-white/50 tracking-widest font-bold">CARGANDO ECOSISTEMA SETII...</p>
        </div>
      )}

      {/* 2. Login Screen */}
      {!isAuthLoading && !firebaseUser && (
        <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 text-[#1A1A1A]">
          <div className="w-full max-w-md bg-white border-4 border-black p-8 space-y-8 shadow-2xl relative">
            {/* Top orange highlight band */}
            <div className="absolute top-0 inset-x-0 h-2 bg-[#FF6321]"></div>
            
            <div className="text-center space-y-2 pt-2">
              <span className="text-[10px] bg-[#FF6321]/10 text-[#FF6321] border-2 border-[#FF6321] px-3 py-1 font-mono font-black uppercase inline-block tracking-widest">
                METODOLOGÍA SETII
              </span>
              <h1 className="text-3xl font-black text-[#1A1A1A] tracking-tighter mt-3 uppercase">FLOTAIA Enterprise</h1>
              <p className="text-slate-500 text-xs max-w-xs mx-auto leading-relaxed font-medium">
                Plataforma corporativa de gestión de flotas integrada para control vehicular, documental y auditoría de ruta.
              </p>
            </div>

            {errorMsg && (
              <div className="bg-red-50 text-red-700 border-2 border-red-500 text-xs p-3.5 flex items-start gap-2 font-bold">
                <AlertCircle className="w-4.5 h-4.5 shrink-0 mt-0.5 text-red-500" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleLoginWithPassword(loginEmail, loginPassword);
                }}
                className="space-y-3"
              >
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                    Correo electrónico
                  </label>
                  <input
                    type="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="correo@flotaia.com"
                    autoComplete="email"
                    required
                    className="w-full border-2 border-slate-300 focus:border-[#FF6321] outline-none px-3 py-3 text-sm font-medium"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                    CONTRASEÑA
                  </label>
                  <input
                    type="password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    
                    autoComplete="current-password"
                    required
                    className="w-full border-2 border-slate-300 focus:border-[#FF6321] outline-none px-3 py-3 text-sm font-medium"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full bg-[#FF6321] hover:bg-[#1A1A1A] text-white font-black uppercase text-xs tracking-wider py-4 px-4 border-2 border-[#FF6321] transition-all cursor-pointer"
                >
                  Iniciar sesión
                </button>

                <button
                  type="button"
                  onClick={() => void handleForgotPassword()}
                  className="w-full text-[11px] font-bold text-slate-500 hover:text-[#FF6321] underline cursor-pointer"
                >
                  ¿Olvidaste tu contraseña?
                </button>

                {recoveryNotice && (
                  <div className="bg-emerald-50 text-emerald-700 border-2 border-emerald-500 text-xs p-3 font-bold">
                    {recoveryNotice}
                  </div>
                )}
              </form>

            </div>

            <div className="border-t border-slate-200 pt-6 flex gap-3 items-start text-[10px] text-slate-400 font-medium">
              <Shield className="w-4.5 h-4.5 text-[#FF6321] shrink-0 mt-0.5" />
              <p className="leading-normal font-mono">
                Acceso seguro mediante correo electrónico y contraseña con Supabase Auth.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 3. Main Workspace Area */}
      {firebaseUser && currentUser && (
        <div className="flex-1 flex flex-col md:flex-row h-screen overflow-hidden">
          {/* A. Sidebar Navigation for Desktop */}
          {!isDriver && (
            <aside className="hidden md:flex flex-col fixed left-0 top-0 bottom-0 w-64 h-screen bg-[#1A1A1A] border-r border-black justify-between shrink-0 overflow-hidden z-50">
                {/* Branding Block: identidad completa en un unico recurso para evitar parpadeo */}
                <div className="h-[184px] px-5 py-3 border-b border-white/5 flex items-center justify-center shrink-0">
                  <img
                    src="/flotaia-enterprise-logo-gold.png"
                    alt="FLOTAIA ENTERPRISE — Powered by SETII"
                    width="160"
                    height="190"
                    loading="eager"
                    decoding="sync"
                    fetchPriority="high"
                    draggable={false}
                    className="block w-[150px] h-[176px] object-contain"
                  />
                </div>

                {/* Nav Items */}
                <nav className="sidebar-scroll flex-1 min-h-0 overflow-y-auto py-6 px-4 space-y-1">
                  <div className="text-white/30 text-[10px] font-bold uppercase mb-4 px-2 tracking-wider">
                    Core Operations
                  </div>
                  {visibleTabs.map((tab) => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        onClick={() => {
                          setActiveTab(tab.id);
                          setErrorMsg("");
                        }}
                        className={`w-full flex items-center space-x-3 px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer font-medium ${
                          isActive
                            ? "bg-[#FF6321] text-white"
                            : "text-white/70 hover:bg-white/5"
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </nav>

              {/* User Acc Block Footer */}
              <div className="p-6 mt-auto border-t border-white/5 bg-[#1A1A1A] space-y-4">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-full bg-[#FF6321] flex items-center justify-center font-bold text-white shrink-0">
                    {currentUser.nombre[0].toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1 text-left">
                    <span className="text-sm font-bold text-white block truncate leading-none">
                      {currentUser.nombre} {currentUser.apellido}
                    </span>
                    <span className="text-[10px] text-white/50 leading-none block mt-1.5 font-mono uppercase">
                      {currentUser.rol}
                    </span>
                  </div>
                </div>

                <button
                  onClick={handleLogout}
                  className="w-full border-2 border-white/20 text-white hover:border-white hover:bg-white/5 font-black uppercase text-[10px] py-2 px-3 transition-colors cursor-pointer tracking-wider"
                >
                  CERRAR SESION
                </button>
              </div>
            </aside>
          )}

          {/* B. Mobile Navigation Header */}
          <div className="md:hidden bg-[#1A1A1A] border-b border-black px-4 py-2 flex justify-between items-center z-10 text-white min-h-[76px]">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/flotaia-enterprise-logo-gold.png"
                alt="FLOTAIA ENTERPRISE — Powered by SETII"
                width="62"
                height="72"
                loading="eager"
                decoding="sync"
                fetchPriority="high"
                draggable={false}
                className="block w-[58px] h-[68px] object-contain shrink-0"
              />
              <span className="text-[9px] text-white/50 font-mono tracking-wider uppercase">
                {currentUser.rol}
              </span>
            </div>
            <div className="flex items-center gap-3">
              {!isDriver && (
                <button
                  onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                  className="p-1 text-white/70 hover:text-white"
                >
                  {isMobileMenuOpen ? <X className="w-5.5 h-5.5" /> : <Menu className="w-5.5 h-5.5" />}
                </button>
              )}
              {isDriver && (
                <button onClick={handleLogout} title="Cerrar sesion" className="text-white/70 hover:text-white p-1">
                  <LogOut className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>

          {/* Mobile Drawer (Admin tabs) */}
          {isMobileMenuOpen && !isDriver && (
            <div className="md:hidden fixed inset-x-0 top-[76px] bottom-0 bg-[#1A1A1A]/95 backdrop-blur-md z-40 animate-in slide-in-from-top-10 duration-150 text-white overflow-y-auto">
              <nav className="p-5 space-y-1.5">
                {(isDriver ? driverTabs : visibleTabs).map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => {
                        if (isDriver) {
                          window.dispatchEvent(
                            new CustomEvent("flotaia:driver-navigation", {
                              detail: tab.id as "inicio" | "perfil" | "vehiculo" | "turno" | "combustible" | "rendicion" | "liquidacion" | "documentos" | "notificaciones"
                            })
                          );
                        } else {
                          setActiveTab(tab.id);
                          setErrorMsg("");
                        }
                        setIsMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer ${
                        isActive ? "bg-[#FF6321] text-white shadow" : "text-white/70 hover:bg-white/5"
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {tab.label}
                    </button>
                  );
                })}

                <div className="border-t border-white/10 pt-5 mt-5">
                  <div className="flex items-center gap-2.5 mb-4">
                    <div className="w-8 h-8 rounded-full bg-[#FF6321] text-white flex items-center justify-center font-bold text-xs">
                      {currentUser.nombre[0]}
                    </div>
                    <div>
                      <span className="text-xs font-bold text-white block">
                        {currentUser.nombre} {currentUser.apellido}
                      </span>
                      <span className="text-[10px] text-white/50 font-mono block uppercase">{currentUser.rol}</span>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      handleLogout();
                      setIsMobileMenuOpen(false);
                    }}
                    className="w-full border-2 border-red-500 text-red-500 hover:bg-red-500/10 font-bold text-xs py-2.5 px-4 rounded transition-colors cursor-pointer"
                  >
                    CERRAR SESION
                  </button>
                </div>
              </nav>
            </div>
          )}

          {/* C. Primary Content View Area with Dynamic Top Header */}
          <div className={`flex-1 flex flex-col h-full min-w-0 overflow-hidden bg-slate-50 ${isDriver ? "" : "md:ml-64"}`}>
            {/* Desktop Header */}
            <header className="hidden md:flex h-20 bg-white border-b border-slate-200 shrink-0 items-center justify-between px-8">
              <div className="flex items-center space-x-4">
                <h1 className="text-xl font-black text-[#1A1A1A] uppercase tracking-tight">
                  {activeTab === "portal-conductor" ? "Portal del Conductor" : "Nucleo Operativo Real"}
                </h1>
                <span className="px-2 py-1 bg-emerald-100 text-emerald-700 text-[10px] font-bold rounded uppercase">
                  Conectado a PostgreSQL
                </span>
              </div>
              <div className="flex items-center space-x-6 text-sm font-medium">
                {isSetiiControlContext && currentUser.rol === "Propietario" && empresas.length > 0 && (
                  <select
                    value={currentCompany?.id || ""}
                    onChange={(e) => handleChangeActiveCompany(e.target.value)}
                    className="px-3 py-2 border-2 border-[#1A1A1A] bg-white text-xs font-bold uppercase cursor-pointer"
                    title="Empresa activa"
                  >
                    {empresas.map((empresa) => (
                      <option key={empresa.id} value={empresa.id}>{empresa.nombre}</option>
                    ))}
                  </select>
                )}
                <div className="flex items-center space-x-2 text-slate-400 text-xs font-mono">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
                  <span>Supabase Auth Active</span>
                </div>
                {isSetiiControlContext && (
                  <button
                    onClick={fetchAllData}
                    className="px-4 py-2 border-2 border-[#1A1A1A] text-[#1A1A1A] text-xs font-bold uppercase hover:bg-[#1A1A1A] hover:text-white transition-all cursor-pointer"
                  >
                    SINCRONIZAR SETII
                  </button>
                )}
                {!isSetiiControlContext && currentCompany && (
                  <span className="px-3 py-2 border border-slate-200 bg-white text-slate-600 text-xs font-bold uppercase">
                    EMPRESA: {currentCompany.nombre}
                  </span>
                )}
              </div>
            </header>

            <main className="flex-1 overflow-y-auto p-4 md:p-8 bg-slate-50 text-slate-900">

              {errorMsg && (
                <div className="bg-red-50 text-red-700 border-2 border-red-500 text-xs p-3.5 rounded flex items-start gap-2 mb-4 font-bold">
                  <AlertCircle className="w-4.5 h-4.5 shrink-0 mt-0.5 text-red-500" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* TAB Router Switch */}
              {activeTab === "centro-control" && currentUser?.esGlobal === true && (
                <CentroControl
                  token={token}
                  empresas={empresas}
                  onCreateEmpresa={handleCreateEmpresa}
                  onEnterEmpresa={handleChangeActiveCompany}
                />
              )}
              {activeTab === "dashboard" && (
                <Dashboard
                  conductores={conductores}
                  vehiculos={vehiculos}
                  usuarios={usuarios}
                  documentos={documentos}
                  onNavigate={(tab) => {
                    setActiveTab(tab);
                    setErrorMsg("");
                  }}
                />
              )}

              {activeTab === "empresas" && (
                <Empresas
                  empresas={empresas}
                  onCreate={handleCreateEmpresa}
                  onUpdate={handleUpdateEmpresa}
                  isLoading={isActionLoading}
                  userRole={currentUser.rol}
                />
              )}

              {activeTab === "usuarios" && (
                <Usuarios
                  usuarios={usuarios}
                  empresas={empresas}
                  onCreate={handleCreateUsuario}
                  onUpdate={handleUpdateUsuario}
                  onGenerateAccessLink={handleGenerateAccessLink}
                  isLoading={isActionLoading}
                  currentUserRole={currentUser.rol}
                />
              )}

              {activeTab === "conductores" && (
                <Conductores
                  conductores={conductores}
                  empresas={empresas}
                  usuarios={usuarios}
                  onCreate={handleCreateConductor}
                  onUpdate={handleUpdateConductor}
                  isLoading={isActionLoading}
                  userRole={currentUser.rol}
                />
              )}

              {activeTab === "vehiculos" && (
                <Vehiculos
                  vehiculos={vehiculos}
                  empresas={empresas}
                  onCreate={handleCreateVehiculo}
                  onUpdate={handleUpdateVehiculo}
                  isLoading={isActionLoading}
                  userRole={currentUser.rol}
                />
              )}

              {activeTab === "asignaciones" && (
                <Asignaciones
                  asignaciones={asignaciones}
                  conductores={conductores}
                  vehiculos={vehiculos}
                  onCreate={handleCreateAsignacion}
                  onFinalizar={handleFinalizarAsignacion}
                  isLoading={isActionLoading}
                  userRole={currentUser.rol}
                />
              )}

              {activeTab === "turnos" && (
                <Turnos
                  turnos={turnos}
                  conductores={conductores}
                  vehiculos={vehiculos}
                  asignaciones={asignaciones}
                  onCreate={handleDeliverTurno}
                  onClose={handleCloseTurno}
                  isLoading={isActionLoading}
                  userRole={currentUser.rol}
                />
              )}

              {activeTab === "combustible" && (
                <Combustible
                  turnos={turnos}
                  conductores={conductores}
                  vehiculos={vehiculos}
                  token={token}
                  empresaId={String(currentCompany?.id || "")}
                  isLoading={isActionLoading}
                  onRefresh={refreshOperational}
                />
              )}

              {activeTab === "liquidacion-semanal" && (
                <LiquidacionSemanal token={token} currentUser={currentUser} />
              )}

              {activeTab === "rendiciones" && (
                <Rendiciones
                  rendiciones={rendiciones}
                  turnos={turnos}
                  conductores={conductores}
                  token={token}
                  empresaId={String(currentCompany?.id || "")}
                  isLoading={isActionLoading}
                  onRefresh={refreshOperational}
                />
              )}

              {activeTab === "caja-administrativa" && (
                <CajaAdministrativa
                  token={token}
                  currentUser={currentUser}
                  currentCompany={currentCompany}
                />
              )}

              {activeTab === "documentos" && (
                <Documentos
                  documentos={documentos}
                  empresas={empresas}
                  onCreate={handleCreateDocumento}
                  isLoading={isActionLoading}
                  userRole={currentUser.rol}
                />
              )}

              {activeTab === "auditoria" && (
                <Auditoria logs={auditoriaLogs} isLoading={isDataLoading} onRefresh={fetchAllData} />
              )}

              {activeTab === "portal-conductor" && (
                <PortalConductor
                  currentUser={currentUser}
                  currentCompany={currentCompany}
                  conductores={conductores}
                  vehiculos={vehiculos}
                  documentos={documentos}
                  asignaciones={asignaciones}
                  turnos={turnos}
                  combustibles={combustibles}
                  rendiciones={rendiciones}
                  token={token}
                  empresaId={String(currentCompany?.id || "")}
                  onCloseTurno={handleCloseTurno}
                  onRefreshOperational={refreshOperational}
                  onUploadDocument={handleCreateDocumento}
                  onLogout={handleLogout}
                  isUploadLoading={isActionLoading}
                />
              )}
            </main>
          </div>
        </div>
      )}
    </div>
  );
}
