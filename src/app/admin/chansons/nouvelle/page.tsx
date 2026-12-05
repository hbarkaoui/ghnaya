import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ContributionForm } from "@/components/contribute/ContributionForm";
import { similarSongsFor } from "@/components/contribute/SimilarSongs";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { requireAdmin } from "@/lib/admin/gate";
import { contributeHref, prefillFromParams } from "@/lib/contribution/routes";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.songs");
  return { title: t("add"), robots: { index: false } };
}

/** Ajouter une chanson (spec 2026-12-04 § 5.2) : le formulaire de /contribuer, publié sans relecture. Réservé aux admins. */
export default async function NewSongPage({ searchParams }: PageProps<"/admin/chansons/nouvelle">) {
  const raw = await searchParams;
  const prefill = prefillFromParams({ titre: raw.titre, artiste: raw.artiste });
  await requireAdmin(contributeHref(prefill, "/admin/chansons/nouvelle"));
  const t = await getTranslations("admin.songs");

  return (
    <>
      <PageHeader variant="sub" split title={t("add")} backHref="/admin/chansons" />
      <PageMain width="split">
        <ContributionForm
          songId={null}
          initial={{ ...prefill, lyrics: "", dialect: "", translit: "" }}
          similar={similarSongsFor(prefill)}
          admin={{ readAt: null }}
        />
      </PageMain>
    </>
  );
}
