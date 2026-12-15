import { supabase } from "./supabase";

export let activeCompanyId: string | null = null;

export function setActiveCompanyId(id: string | null) {
  activeCompanyId = id;
}

export async function apiFetch(
  url: string,
  _token: string,
  options: RequestInit = {}
) {
  // Obtener la sesión vigente administrada por Supabase.
  const { data, error: sessionError } = await supabase.auth.getSession();

  if (sessionError) {
    throw new Error("No se pudo recuperar la sesión de FLOTAIA.");
  }

  const accessToken = data.session?.access_token;

  if (!accessToken) {
    throw new Error(
      "La sesión no está disponible. Inicia sesión nuevamente."
    );
  }

  // Preparar encabezados conservando los que envía cada módulo.
  const headers = new Headers(options.headers);

  headers.set("Authorization", `Bearer ${accessToken}`);

  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }

  if (activeCompanyId) {
    headers.set("X-SETII-EMPRESA-ID", activeCompanyId);
  }

  const res = await fetch(url, {
    ...options,
    headers,
    cache: "no-store",
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || `Error: ${res.status}`);
  }

  return res.json();
}