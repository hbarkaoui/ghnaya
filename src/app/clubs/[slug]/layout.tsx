import { getTranslations } from "next-intl/server";
import { CoverBackdrop } from "@/components/ui/CoverArt";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { Badge } from "@/components/ui/Badge";
import { Bidi } from "@/components/ui/Bidi";
import { SubTabs } from "@/components/ui/SubTabs";
import { clubHref } from "@/lib/clubs/href";
import { memberCountOf } from "@/lib/clubs/queries";
import { loadClub } from "./loadClub";

/**
 * Club (IA, « Club », spec § 8) : l'en-tête en pochette (« Club · n membres », votre rôle, le nom),
 * puis les sous-onglets Playlists, Membres et Réglages (ce dernier pour l'animateur du club).
 * Pour un membre, c'est la page de l'onglet « Mon club » : pas de bouton retour vers une liste de clubs.
 */
export default async function ClubLayout({ children, params }: LayoutProps<"/clubs/[slug]">) {
  const { slug } = await params;
  const { user, club, role } = await loadClub(slug);
  const t = await getTranslations("clubs");
  const count = await memberCountOf(club.id);

  const tabs = [
    { href: clubHref(club.slug), label: t("tabs.playlists") },
    { href: clubHref(club.slug, "membres"), label: t("tabs.members") },
    ...(role === "animator" ? [{ href: clubHref(club.slug, "reglages"), label: t("tabs.settings") }] : []),
  ];

  return (
    <>
      {user.isAnimator ? <PageHeader variant="sub" backHref="/clubs" wide /> : <PageHeader variant="root" />}
      <PageMain width="wide">
        <header>
          {/* Même construction que l'en-tête de la playlist : le voile uniforme --hero-scrim couvre tout le texte blanc. */}
          <CoverBackdrop name={club.name} className="rounded-xl">
            <div className="flex min-h-40 w-full min-w-0 items-end p-4" style={{ backgroundImage: "var(--hero-scrim)" }}>
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
                  <span>
                    {t("kind")}
                    <span aria-hidden="true"> · </span>
                    {t("memberCount", { count, n: String(count) })}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="sr-only">{t("yourRole")} </span>
                    <Badge tone={role === "animator" ? "info" : "neutral"}>{t(`roles.${role}`)}</Badge>
                  </span>
                </p>
                {/* Bidi : le nom (latin ou arabe) garde son sens d'écriture, le titre suit l'alignement de l'interface. */}
                <h1 className="mt-1 font-display text-2xl leading-snug font-bold text-balance break-words">
                  <Bidi>{club.name}</Bidi>
                </h1>
              </div>
            </div>
          </CoverBackdrop>
        </header>
        <div className="mt-5">
          <SubTabs label={t("tabs.label")} items={tabs} />
        </div>
        <div className="mt-6">{children}</div>
      </PageMain>
    </>
  );
}
