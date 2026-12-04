"use client";
import { Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { LogoMark, LogoName } from "@/components/brand/Logo";
import { POSTER_VARS } from "@/components/landing/poster";
import { signInHref } from "@/lib/auth/returnPath";
import { SkipLink } from "./SkipLink";
import { isTabBarHidden } from "./TabBar";
import { useReturnPath } from "./useReturnPath";

/**
 * En-tête du visiteur, à la place de la barre d'onglets. Masqué comme elle (lecteur, connexion).
 * Sur l'accueil, aux couleurs de l'affiche (spec § 10) : papier, sans filet, bouton encre.
 */
export function VisitorHeader() {
  const t = useTranslations();
  const pathname = usePathname();
  const retour = useReturnPath();
  if (isTabBarHidden(pathname)) return null;
  const poster = pathname === "/";

  return (
    <>
      <SkipLink />
      <header
        data-poster={poster ? "" : undefined}
        style={poster ? POSTER_VARS : undefined}
        className="sticky top-0 z-(--z-tabbar) border-b border-line-subtle bg-page text-ink pt-[env(safe-area-inset-top)]"
      >
        <div className={`mx-auto flex min-h-14 ${poster ? "max-w-wide" : "max-w-page"} items-center gap-(--space-1) px-(--space-4)`}>
          {/* Marges, loupe et place du signe en px : elles ne grandissent pas avec le texte et laissent la place au bouton.
              Sans place (320 px, texte à 200 %), le nom passe à la ligne et sort de la hauteur visible : le signe reste. */}
          <Link href="/" aria-label={t("app.name")} className="flex min-h-11 min-w-(--size-touch) flex-1 items-center rounded-md">
            <span aria-hidden="true" className="flex h-8 flex-wrap items-center gap-x-2 overflow-hidden text-ink *:h-8 *:leading-8">
              <LogoMark size={28} className="shrink-0" />
              <LogoName />
            </span>
          </Link>
          <Link href="/recherche" aria-label={t("nav.search")} className="inline-flex size-(--size-touch) shrink-0 items-center justify-center rounded-full hover:bg-well">
            <Search aria-hidden="true" className="size-5" />
          </Link>
          <Link href={signInHref(retour)} className="hidden min-h-11 shrink-0 items-center rounded-full px-3 text-sm font-medium text-link hover:bg-well md:inline-flex">
            {t("visitor.signIn")}
          </Link>
          <Link href={signInHref(retour, "start", { isNew: true })} className={`inline-flex min-h-11 items-center rounded-full px-(--space-4) text-center text-sm leading-tight font-medium ${
            poster ? "bg-inverse text-ink-inverse hover:bg-ink-2" : "bg-accent text-accent-ink hover:bg-accent-hover"
          }`}>
            {t("visitor.signUp")}
          </Link>
        </div>
      </header>
    </>
  );
}
