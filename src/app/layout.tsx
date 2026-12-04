import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { OpenKeyboardOnSearch } from "@/components/search/OpenKeyboardOnSearch";
import { AppHistory } from "@/components/shell/AppHistory";
import { ScrollMemory } from "@/components/shell/ScrollMemory";
import { ShellProvider } from "@/components/shell/ShellContext";
import { shellFor } from "@/components/shell/shellKind";
import { TabBar } from "@/components/shell/TabBar";
import { VisitorHeader } from "@/components/shell/VisitorHeader";
import { ToastProvider } from "@/components/ui/Toast";
import { isRtl } from "@/i18n/locale";
import { APPEARANCE_COOKIE, appearanceAttributes, resolveAppearance } from "@/lib/appearance/appearance";
import { getCurrentUser } from "@/lib/session";
import { siteUrl } from "@/lib/system/siteUrl";
import { throwIfRootErrorPreview } from "@/mocks/demoPreviewsServer";
import { fontVariables } from "./fonts";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("app");
  return {
    metadataBase: siteUrl(process.env.BETTER_AUTH_URL),
    title: { default: t("name"), template: `%s · ${t("name")}` },
    description: t("tagline"),
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF7F2" },
    { media: "(prefers-color-scheme: dark)", color: "#0E0D12" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  await throwIfRootErrorPreview(); // MAQUETTE : aperçu de global-error (/apercu/etats), inactif en production.
  const [locale, user, store] = await Promise.all([getLocale(), getCurrentUser(), cookies()]);
  const appearance = resolveAppearance(user, store.get(APPEARANCE_COOKIE)?.value);
  const shell = shellFor(user);

  return (
    <html lang={locale} dir={isRtl(locale) ? "rtl" : "ltr"} className={fontVariables} data-shell={shell} {...appearanceAttributes(appearance)}>
      <body className="flex min-h-dvh flex-col bg-page font-sans text-ink antialiased">
        <NextIntlClientProvider>
          <ShellProvider kind={shell}>
            <ToastProvider>
              {/* Avant le contenu. Membre : barre en haut de l'écran à partir de 768 px, fixée en bas en dessous.
                  Visiteur : en-tête, toujours en haut. */}
              {user ? <TabBar role={user.isAnimator ? "animator" : "member"} /> : <VisitorHeader />}
              {children}
              <OpenKeyboardOnSearch />
              <AppHistory />
              <ScrollMemory />
            </ToastProvider>
          </ShellProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
