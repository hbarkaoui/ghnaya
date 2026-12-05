import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { AppearanceOptions } from "@/components/me/AppearanceOptions";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { APPEARANCE_COOKIE, resolveAppearance } from "@/lib/appearance/appearance";
import { getCurrentUser } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("appearance"))("title") };
}

/** Apparence (spec § 4.1) : ouverte aux visiteurs (cookie seul). */
export default async function AppearancePage() {
  const t = await getTranslations("appearance");
  const [user, store] = await Promise.all([getCurrentUser(), cookies()]);
  const current = resolveAppearance(user, store.get(APPEARANCE_COOKIE)?.value);
  return (
    <>
      <PageHeader variant="sub" split title={t("title")} backHref="/moi" backToHistory />
      <PageMain width="split">
        <AppearanceOptions current={current} />
        <h2 className="mt-8 mb-2 text-xs font-semibold tracking-wide text-ink-2 uppercase">{t("reader")}</h2>
        <p className="text-sm text-ink-2">{t("readerHint")}</p>
      </PageMain>
    </>
  );
}
