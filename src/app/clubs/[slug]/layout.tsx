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
 * Club (IA, « Club ») : la grande couverture zellige, le nom, le nombre de membres et votre rôle,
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
      {user.isAnimator ? <PageHeader variant="sub" backHref="/clubs" /> : <PageHeader variant="root" />}
      <PageMain>
        <header>
          <CoverBackdrop name={club.name} className="flex h-40 items-end rounded-3xl p-4">
            {/* Bidi : le nom (latin ou arabe) garde son sens d'écriture, le titre suit l'alignement de l'interface. */}
            <h1 className="font-display text-2xl leading-snug font-bold">
              <Bidi>{club.name}</Bidi>
            </h1>
          </CoverBackdrop>
          <p className="mt-3 flex flex-wrap items-center gap-2 text-ink-2">
            {t("memberCount", { count, n: String(count) })}
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="sr-only">{t("yourRole")} </span>
              <Badge tone={role === "animator" ? "info" : "neutral"}>{t(`roles.${role}`)}</Badge>
            </span>
          </p>
        </header>
        <div className="mt-5">
          <SubTabs label={t("tabs.label")} items={tabs} />
        </div>
        <div className="mt-6">{children}</div>
      </PageMain>
    </>
  );
}
