import { type NextRequest, NextResponse } from "next/server";
import { contentSecurityPolicy } from "@/lib/system/contentSecurityPolicy";

// Un nonce neuf par requête, donc un rendu dynamique de toutes les pages : la mise en page racine lit déjà
// les cookies (langue, session).
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = contentSecurityPolicy(nonce, process.env.NODE_ENV === "development");
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

// Tout sauf les fichiers compilés, qui n'exécutent rien par eux-mêmes.
export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
