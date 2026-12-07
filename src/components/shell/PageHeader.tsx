import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Avatar } from "@/components/ui/Avatar";
import { SPLIT_COLUMN, WIDE_COLUMN } from "@/components/ui/styles";
import { getCurrentUser } from "@/lib/session";
import { BackLink } from "./BackLink";
import { RootHeaderBar, SUB_HEADER_CLASS } from "./RootHeaderBar";
import { shellFor } from "./shellKind";
import { ShellSync } from "./ShellSync";

type Props =
  | { variant: "root" }
  | {
      variant: "sub";
      /** Titre de la page (son h1). Absent quand la page porte elle-même un grand titre (fiche chanson). */
      title?: string;
      backHref: string;
      /** Le retour revient à la page précédente (`backHref` à défaut). Ici, il remplace au contraire la page par `backHref`. */
      backReplace?: boolean;
      /** La page est en grilles (`PageMain width="wide"`) : l'en-tête s'aligne sur elle. */
      wide?: boolean;
      /** La page est en deux colonnes (`PageMain width="split"`) : de même. */
      split?: boolean;
    };

const BACK_CLASS =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink hover:bg-well";

/**
 * En-tête de page.
 *  - root : pages de premier niveau (onglets) — logo, et l'avatar (lien vers Moi). Rien pour un visiteur :
 *    `VisitorHeader`, dans la coque, le remplace.
 *  - sub  : pages de second niveau — bouton retour et titre (le h1 de la page).
 */
export async function PageHeader(props: Props) {
  const [t, user] = await Promise.all([getTranslations(), getCurrentUser()]);
  // La page vient d'être rendue avec la session actuelle : elle corrige une coque périmée.
  const sync = <ShellSync kind={shellFor(user)} />;

  if (props.variant === "root") {
    if (!user) return sync;
    return (
      <>
        {sync}
        <RootHeaderBar homeLabel={t("app.name")}>
          <Link href="/moi" aria-label={t("nav.me")} className="-me-1.5 inline-flex size-11 items-center justify-center rounded-full">
            <Avatar name={user.name} size="sm" />
          </Link>
        </RootHeaderBar>
      </>
    );
  }

  // « Moi » demande un compte : un visiteur revient à l'accueil.
  const backHref = !user && props.backHref === "/moi" ? "/" : props.backHref;

  // Un seul repère « bannière » par page : celui de `VisitorHeader` pour un visiteur.
  const Bar = user ? "header" : "div";

  return (
    <>
      {sync}
      <Bar className={SUB_HEADER_CLASS}>
        {/* Hauteur minimale et titre sur plusieurs lignes plutôt que tronqué : il reste entier quand le texte
            est agrandi à 200 % (WCAG 1.4.4), et les signes sous les lettres ne sont plus rognés. */}
        <div className={`mx-auto flex min-h-14 ${props.wide ? WIDE_COLUMN : props.split ? SPLIT_COLUMN : "max-w-content"} items-center gap-1 px-2`}>
          {props.backReplace ? (
            <Link href={backHref} replace aria-label={t("nav.back")} className={BACK_CLASS}>
              <ChevronLeft aria-hidden="true" className="size-6 rtl:-scale-x-100" />
            </Link>
          ) : (
            <BackLink fallbackHref={backHref} label={t("nav.back")} className={BACK_CLASS} />
          )}
          {props.title ? <h1 className="min-w-0 py-2 text-lg font-medium break-words">{props.title}</h1> : null}
        </div>
      </Bar>
    </>
  );
}
