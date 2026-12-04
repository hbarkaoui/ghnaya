"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { signInHref } from "@/lib/auth/returnPath";
import { LocaleSwitcher } from "./LocaleSwitcher";
import { useShell } from "./ShellContext";
import { isTabBarHidden } from "./TabBar";
import { useReturnPath } from "./useReturnPath";

const LINKS = [
  ["/moi/apparence", "me.appearance"],
  ["/a-propos/conditions", "me.terms"],
  ["/a-propos/confidentialite", "me.privacy"],
  ["/a-propos/droits", "me.rights"],
] as const;
const LINK = "inline-flex min-h-11 items-center text-sm text-ink-2 underline-offset-4 hover:text-ink hover:underline";

/**
 * Pied de page du visiteur, en fin de zone défilante (`PageMain`) ; rien pour un membre. Sur l'accueil (l'affiche,
 * spec § 10), collé à la dernière bande et sans « Apparence » : l'affiche ne change pas avec l'apparence.
 */
export function VisitorFooter() {
  const shell = useShell();
  const t = useTranslations();
  const pathname = usePathname();
  const retour = useReturnPath();
  if (shell === "member" || isTabBarHidden(pathname)) return null;
  const poster = pathname === "/";
  const links = poster ? LINKS.filter(([href]) => href !== "/moi/apparence") : LINKS;

  return (
    <div data-testid="visitor-footer" className={`pb-[env(safe-area-inset-bottom)] ${poster ? "" : "mt-12 border-t border-line-subtle"}`}>
      <nav aria-label={t("visitor.footerLabel")} className={`mx-auto flex ${poster ? "max-w-wide" : "max-w-page"} flex-wrap items-center gap-x-5 gap-y-1 px-4 py-4`}>
        <LocaleSwitcher />
        {links.map(([href, key]) => (
          <Link key={href} href={href} className={LINK}>{t(key)}</Link>
        ))}
        <Link href={signInHref(retour)} className={LINK}>{t("visitor.signIn")}</Link>
      </nav>
    </div>
  );
}
