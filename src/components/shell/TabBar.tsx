"use client";

import { House, Search, UserRound, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { Logo } from "@/components/brand/Logo";
import { isTextEntry } from "./textEntry";

type Tab = {
  href: string;
  key: "home" | "search" | "clubs" | "me";
  Icon: LucideIcon;
  matches: (path: string) => boolean;
};

const TABS: Tab[] = [
  { href: "/", key: "home", Icon: House, matches: (p) => p === "/" },
  {
    href: "/recherche",
    key: "search",
    Icon: Search,
    matches: (p) => ["/recherche", "/chanson", "/artiste", "/signaler"].some((s) => p.startsWith(s)),
  },
  {
    href: "/clubs",
    key: "clubs",
    Icon: Users,
    matches: (p) => p.startsWith("/clubs") || p.startsWith("/rejoindre"),
  },
  {
    href: "/moi",
    key: "me",
    Icon: UserRound,
    matches: (p) =>
      ["/moi", "/playlists", "/mes-contributions", "/contribuer", "/moderation", "/a-propos"].some((s) =>
        p.startsWith(s),
      ),
  },
];

/**
 * Barre masquée dans le lecteur de séance et pendant la connexion (IA, modèle de navigation).
 * Exportée pour les toasts, qui se posent au-dessus de la barre du bas quand elle est affichée.
 */
export const isTabBarHidden = (path: string) => path.includes("/lecture") || path.startsWith("/connexion");

/**
 * Vrai tant qu'un champ de saisie a le focus, donc que le clavier virtuel est ouvert sur un téléphone.
 * Sur iOS, le clavier ne réduit que la zone visible : la barre, fixée en bas de la page, reste sous le clavier,
 * puis remonte au-dessus de lui dès qu'on fait défiler. On la masque donc pendant la saisie, comme une app native.
 */
function subscribeToFocus(onChange: () => void) {
  document.addEventListener("focusin", onChange);
  document.addEventListener("focusout", onChange);
  return () => {
    document.removeEventListener("focusin", onChange);
    document.removeEventListener("focusout", onChange);
  };
}

function useTyping(): boolean {
  return useSyncExternalStore(
    subscribeToFocus,
    () => isTextEntry(document.activeElement as HTMLElement | null),
    () => false,
  );
}

/** Rôle de l'utilisateur, qui nomme le 3e onglet. */
export type TabBarRole = "animator" | "member" | "visitor";

/**
 * Barre de 4 onglets (IA, modèle de navigation).
 *  - En dessous de 768 px : fixée en bas de l'écran, au-dessus de la zone de sécurité.
 *  - À partir de 768 px : une barre en haut de l'écran, collante, dans la colonne de 640 px : le logo
 *    (lien vers l'accueil), puis les onglets. L'en-tête des pages de premier niveau (`RootHeaderBar`),
 *    qui porte le logo en mobile, est alors masqué ; celui des pages de second niveau (retour, titre) se place dessous.
 * Une seule navigation dans la page, placée avant le contenu : l'ordre de lecture et de tabulation suit
 * la barre du haut, et la même navigation descend en bas de l'écran sur mobile.
 * L'onglet actif est marqué par un trait d'accent (en haut en mobile, souligné au-delà) et un libellé en graisse 500 ; l'ordre suit le sens de
 * l'interface (en arabe, Accueil et le logo sont à droite).
 * Sur un écran tactile de moins de 768 px, la barre du bas est masquée pendant la saisie (clavier ouvert, voir useTyping).
 * Le 3e onglet s'appelle « Clubs » pour un animateur (il en a plusieurs) et « Mon club » pour un membre
 * (il n'en a qu'un) ; un visiteur voit « Clubs ».
 */
export function TabBar({ role }: { role: TabBarRole }) {
  const pathname = usePathname();
  const t = useTranslations();
  const typing = useTyping();
  if (isTabBarHidden(pathname)) return null;

  return (
    // En mobile, ce bloc n'a pas de hauteur : la navigation est fixée en bas et le reste est masqué.
    <div className="md:sticky md:top-0 md:z-(--z-tabbar) md:border-b md:border-line-subtle md:bg-page/90 md:backdrop-blur md:pt-[env(safe-area-inset-top)]">
      {/* Lien d'évitement (WCAG 2.4.1) : la navigation précède le contenu dans le DOM ; au clavier, le premier
          Tab le fait apparaître et Entrée saute au <main id="contenu"> de PageMain. Il n'existe qu'avec la barre. */}
      <a
        href="#contenu"
        className="sr-only z-(--z-toast) rounded-md bg-card px-4 font-medium text-link shadow-md focus:not-sr-only focus:fixed focus:start-4 focus:top-[calc(env(safe-area-inset-top)+0.5rem)] focus:inline-flex focus:min-h-11 focus:items-center"
      >
        {t("a11y.skipToContent")}
      </a>
      <div className="md:mx-auto md:flex md:max-w-content md:items-center md:gap-4 md:px-4">
        <nav
          aria-label={t("nav.label")}
          className={`${typing ? "max-md:pointer-coarse:hidden " : ""}fixed inset-x-0 bottom-0 z-(--z-tabbar) border-t border-line-subtle bg-card pb-[env(safe-area-inset-bottom)] md:static md:z-auto md:flex md:min-w-0 md:flex-1 md:items-center md:gap-6 md:border-t-0 md:bg-transparent md:pb-0`}
        >
          <Link href="/" aria-label={t("app.name")} className="hidden min-h-11 shrink-0 items-center rounded-md md:inline-flex">
            <Logo />
          </Link>
          <ul className="mx-auto grid max-w-content grid-cols-4 md:mx-0 md:flex md:gap-1">
            {TABS.map(({ href, key, Icon, matches }) => {
              const active = matches(pathname);
              return (
                <li key={key}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className="group relative flex h-(--size-tabbar) flex-col items-center justify-center gap-1 text-xs md:min-w-18 md:px-3"
                  >
                    {active ? (
                      <span
                        aria-hidden="true"
                        className="absolute top-0 h-0.75 w-8 rounded-b-full bg-accent md:top-auto md:bottom-0 md:rounded-t-full md:rounded-b-none"
                      />
                    ) : null}
                    {/* Icône en 24 px fixes (attributs de lucide), libellé en rem : quand le système agrandit le
                        texte, la barre (--size-tabbar, en rem) grandit pour le libellé, sur deux lignes au besoin. */}
                    <Icon
                      aria-hidden="true"
                      className={`shrink-0 ${active ? "text-ink" : "text-ink-2 group-hover:text-ink"}`}
                      strokeWidth={active ? 2 : 1.75}
                    />
                    <span
                      className={`text-center leading-tight ${active ? "font-medium text-ink" : "text-ink-2 group-hover:text-ink"}`}
                    >
                      {t(key === "clubs" && role === "member" ? "nav.myClub" : `nav.${key}`)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </div>
  );
}
