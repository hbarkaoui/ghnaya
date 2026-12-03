import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { PageMain } from "@/components/shell/PageMain";
import { ShellSync } from "@/components/shell/ShellSync";
import { BUTTON_PRIMARY, BUTTON_SECONDARY } from "@/components/ui/styles";
import { signInHref } from "@/lib/auth/returnPath";
import { searchHref } from "@/lib/search/searchParams";
import { DeviceFrame } from "./DeviceFrame";
import { DeviceScene } from "./DeviceScene";
import { FeatureSection } from "./FeatureSection";

const EXAMPLES = [
  { q: "sidi mansour", lang: undefined, dir: "ltr" },
  { q: "3la nar", lang: undefined, dir: "ltr" },
  { q: "سيدي منصور", lang: "ar", dir: "rtl" },
] as const;

/** Un libellé sur plusieurs lignes (320 px, texte à 200 %) reste centré et ne touche pas les bords. */
const CTA_PRIMARY = `${BUTTON_PRIMARY} py-2 text-center`;
const CTA_SECONDARY = `${BUTTON_SECONDARY} py-2 text-center`;

/** Accueil du visiteur : présentation du projet en six sections (spec 2026-12-03, § 5). */
export async function LandingHome({ accountDeleted }: { accountDeleted: boolean }) {
  const [t, home, tMe, visitor, locale] = await Promise.all([
    getTranslations("landing"), getTranslations("home"), getTranslations("me"), getTranslations("visitor"), getLocale(),
  ]);
  const signUp = (
    <Link href={signInHref("/", "start", { isNew: true })} className={CTA_PRIMARY}>{visitor("signUp")}</Link>
  );

  return (
    <>
      <ShellSync kind="visitor" />
      <PageMain width="wide">
        {/* Lueur de l'ambiance, sur toute la largeur de la page et côté fin. */}
        <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-[40rem] bg-(image:--gradient-glow) rtl:-scale-x-100" />
        {accountDeleted ? (
          <p role="status" className="mb-6 rounded-lg bg-success-soft px-4 py-3 text-success">{tMe("accountDeleted")}</p>
        ) : null}

        <section className="grid grid-cols-1 items-center gap-8 md:grid-cols-2 md:gap-12 md:pt-6">
          <div>
            <span aria-hidden="true" className="block w-fit font-graphic text-6xl leading-[1.3] text-gradient md:text-7xl">غناية</span>
            {/* 18vw : à 320 px et texte à 200 %, le mot le plus long tient dans la largeur. */}
            <h1 className="mt-2 text-[min(var(--text-3xl),18vw)] leading-tight font-bold text-balance md:text-4xl">{home("visitorTitle")}</h1>
            <p className="mt-3 text-md leading-relaxed text-ink-2 text-pretty">{home("meaning")} {t("heroBody")}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              {signUp}
              <Link href="/recherche" data-open-keyboard className={CTA_SECONDARY}>{t("search")}</Link>
            </div>
          </div>
          <div className="flex items-end justify-center">
            <DeviceFrame device="iphone" screen="lecteur" locale={locale} alt={t("alt.reader")} sizes="(min-width: 48rem) 230px, 46vw" preload className="relative z-10 w-[48%] max-w-58" />
            <DeviceFrame device="android" screen="accueil-android" locale={locale} alt={t("alt.home")} sizes="(min-width: 48rem) 220px, 44vw" preload className="-ms-6 w-[46%] max-w-55" />
          </div>
        </section>

        <FeatureSection id="trouver" title={t("find.title")} body={t("find.body")}
          device={<DeviceFrame device="android" screen="recherche" locale={locale} alt={t("alt.search")} sizes="240px" className="w-60 max-w-full" />}>
          <ul className="mt-4 flex flex-wrap gap-2">
            {EXAMPLES.map(({ q, lang, dir }) => (
              <li key={q}>
                <Link href={searchHref({ q })} lang={lang} dir={dir} className="inline-flex min-h-11 items-center rounded-full border border-line bg-card px-4 py-2 text-center hover:bg-well">{q}</Link>
              </li>
            ))}
          </ul>
        </FeatureSection>

        <FeatureSection id="chanter" flip title={t("sing.title")} body={t("sing.body")}
          device={<DeviceFrame device="iphone" screen="lecteur-latin" locale={locale} alt={t("alt.latin")} sizes="240px" className="w-60 max-w-full" />} />

        <FeatureSection id="se-retrouver" title={t("gather.title")} body={t("gather.body")}
          device={<DeviceFrame device="ipad" screen="playlist" locale={locale} alt={t("alt.playlist")} sizes="(min-width: 48rem) 380px, 90vw" className="w-95 max-w-full" />} />

        <section aria-labelledby="ecrans" className="mt-16 text-center md:mt-24">
          <h2 id="ecrans" className="text-2xl font-bold text-balance md:text-3xl">{t("devices.title")}</h2>
          <p className="mt-2 text-md text-ink-2">{t("devices.body")}</p>
          <DeviceScene locale={locale} label={t("alt.scene")} />
        </section>

        <section aria-labelledby="projet" className="mx-auto mt-16 max-w-content text-center md:mt-24">
          <h2 id="projet" className="text-2xl font-bold text-balance md:text-3xl">{t("project.title")}</h2>
          <p className="mt-3 text-md leading-relaxed text-ink-2 text-pretty">{t("project.body")}</p>
          <div className="mt-5">{signUp}</div>
          <p className="mt-4 text-sm text-ink-2">{t("project.invite")}</p>
        </section>
      </PageMain>
    </>
  );
}
