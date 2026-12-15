import { Request, Response, NextFunction } from "express";
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";

export interface AuthenticatedUser {
  id: string;
  uid: string;
  email?: string;
  name?: string;
  user_metadata?: Record<string, any>;
  [key: string]: any;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
}

/**
 * Carga variables de entorno para el servidor Node/tsx.
 * Vite carga .env.local autometicamente para el frontend, pero
 * server.ts se ejecuta directamente con Node, por eso hacemos
 * una carga expli­cita aqui.
 */
function loadEnvFile(filePath: string, override = false) {
  if (!fs.existsSync(filePath)) return;

  const content = fs
  .readFileSync(filePath, "utf8")
  .replace(/^\uFEFF/, "");

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();

    if (!line || line.startsWith("#")) continue;

    const separator = line.indexOf("=");
    if (separator <= 0) continue;

    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (override || process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

// .env primero y .env.local después para que .env.local tenga prioridad.
loadEnvFile(path.join(process.cwd(), ".env"));
loadEnvFile(path.join(process.cwd(), ".env.local"), true);

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl) {
  throw new Error(
    "Falta VITE_SUPABASE_URL. Verifica el archivo .env.local."
  );
}

if (!supabaseAnonKey) {
  throw new Error(
    "Falta VITE_SUPABASE_ANON_KEY. Verifica el archivo .env.local."
  );
}

const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Unauthorized: Missing token",
    });
  }

  const token = authHeader.slice("Bearer ".length).trim();

  if (!token) {
    return res.status(401).json({
      error: "Unauthorized: Missing token",
    });
  }

  try {
    const {
      data: { user },
      error,
    } = await supabaseAuth.auth.getUser(token);

    if (error || !user) {
      const cause = error?.cause;
      const causeRecord = cause && typeof cause === "object"
        ? (cause as Record<string, unknown>)
        : undefined;
      console.error("Error verifying Supabase access token:", {
        name: error?.name,
        message: error?.message || "User not found",
        status: error?.status,
        code: error?.code,
        causeCode: causeRecord?.code,
        causeMessage: causeRecord?.message,
      });

      return res.status(401).json({
        error: "Unauthorized: Invalid Supabase token",
      });
    }

    req.user = {
      ...user,
      uid: user.id,
      name:
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email ||
        undefined,
    };

    next();
  } catch (error) {
    const diagnostic = error as {
      name?: unknown;
      message?: unknown;
      code?: unknown;
      cause?: { code?: unknown; message?: unknown };
    };

    console.error("Error verifying Supabase access token:", {
      name: diagnostic?.name,
      message: diagnostic?.message,
      code: diagnostic?.code,
      causeCode: diagnostic?.cause?.code,
      causeMessage: diagnostic?.cause?.message,
    });

    return res.status(401).json({
      error: "Unauthorized: Invalid Supabase token",
    });
  }
};


