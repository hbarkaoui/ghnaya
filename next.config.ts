import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { securityHeaders } from "./src/lib/system/securityHeaders";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/**
 * Adresses IPv4 de cet ordinateur sur le réseau local, relues à chaque démarrage du serveur.
 * Pour tester sur un téléphone du même Wi-Fi (http://192.168.x.y:3000) : sans elles, Next refuse les
 * ressources de développement (scripts, rechargement à chaud) à toute origine autre que localhost, et la page
 * s'affiche sans jamais devenir interactive. Sans effet en production.
 */
function lanAddresses(): string[] {
  return Object.values(networkInterfaces())
    .flat()
    .filter((net) => net !== undefined && net.family === "IPv4" && !net.internal)
    .map((net) => net!.address);
}

const nextConfig: NextConfig = {
  // Image Docker (plan 1, tâche 16) : `.next/standalone` contient un server.js et les seuls modules utiles.
  // Sans effet sur Vercel. `next start` (tests de bout en bout) le signale par un avertissement, sans gêne.
  output: "standalone",
  allowedDevOrigins: lanAddresses(),
  // Cache Components désactivé, pour deux raisons :
  //  - la langue choisie (cookie) fixe <html lang dir> dans la mise en page racine, ce que Cache
  //    Components interdit hors d'une zone <Suspense> ;
  //  - le plan 1 utilise `export const dynamic = 'force-dynamic'`, incompatible avec Cache Components.
  cacheComponents: false,
  // L'indicateur de développement masquait l'onglet Accueil de la barre du bas.
  devIndicators: false,
  // Pas d'en-tête `X-Powered-By: Next.js` : il désigne le framework à qui cherche ses failles connues.
  poweredByHeader: false,
  // Plan 5, tâche 4 : en-têtes de sécurité et indexation, calculés au build.
  async headers() {
    return securityHeaders(process.env);
  },
  experimental: {
    // Cache de build de Turbopack (actif par défaut depuis Next 16.3, restauré par Vercel entre deux déploiements)
    // désactivé : avec le chargeur @tailwindcss/turbopack, il resservait une CSS compilée depuis un ancien
    // globals.css. En production, `.font-graphic` et `.text-gradient` manquaient : Reem Kufi retombait sur
    // Readex Pro, sans dégradé. Un build sans ce cache est plus lent, mais toujours fidèle aux sources.
    turbopackFileSystemCacheForBuild: false,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);
