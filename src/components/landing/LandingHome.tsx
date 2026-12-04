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

/** Téléphone des bandes : 208 px (en px, il ne grandit pas avec le texte), puis 285 px à partir de 768 px. */
const PHONE = "relative mx-auto w-[208px] max-w-full md:w-[min(17.8rem,80%)]";

const EXAMPLES = [
  { q: "sidi mansour", lang: undefined, dir: "ltr" },
  { q: "3la nar", lang: undefined, dir: "ltr" },
  { q: "سيدي منصور", lang: "ar", dir: "rtl" },
] as const;

/** Un libellé sur plusieurs lignes (320 px, texte à 200 %) reste centré et ne touche pas les bords. */
const CTA_PRIMARY = `${BUTTON_PRIMARY} py-2 text-center`;
const CTA_SECONDARY = `${BUTTON_SECONDARY} py-2 text-center`;

/** Accueil du visiteur : présentation du projet en six sections (spec 2026-12-03, § 5), en affiche de concert (§ 10). */
export async function LandingHome({ accountDeleted }: { accountDeleted: boolean }) {
  const [t, home, tMe, visitor, locale] = await Promise.all([
    getTranslations("landing"), getTranslations("home"), getTranslations("me"), getTranslations("visitor"), getLocale(),
  ]);
  const signUp = (
    <Link href={signInHref("/", "start", { isNew: true })} className={CTA_PRIMARY}>{visitor("signUp")}</Link>
  );
  // Titres en capitales en français (CSS : le texte lu reste inchangé) ; jamais en arabe, où l'interligne s'ouvre.
  const arabic = locale === "ar";
  const titleLeading = arabic ? "leading-[1.35]" : "leading-[1.02]";
  const titleCase = arabic ? titleLeading : `uppercase ${titleLeading}`;

  return (
    <>
      <ShellSync kind="visitor" />
      <PageMain width="poster">
        {/* 1. Le nom, la promesse et deux téléphones devant un soleil. Le soleil reste dans la colonne des téléphones
            (il ne déborde que vers le bord de l'écran) : le titre ne passe jamais dessus. */}
        <section className="overflow-hidden">
          <div className="mx-auto grid max-w-wide grid-cols-1 px-5 md:grid-cols-[7fr_5fr] md:gap-8 md:px-8">
            <div className="pt-2 md:pt-4 md:pb-16">
              {accountDeleted ? (
                <p role="status" className="mt-4 rounded-lg bg-success-soft px-4 py-3 text-success">{tMe("accountDeleted")}</p>
              ) : null}
              <span aria-hidden="true" lang="ar" className="block w-fit font-graphic text-[min(6.5rem,27vw)] leading-[1.3] text-(--poster-red) md:text-[min(14rem,17vw)] md:leading-[1.2]">غناية</span>
              {/* 11,5vw : à 320 px et texte à 200 %, le mot le plus long tient dans la largeur. */}
              <h1 className={`text-[min(2.75rem,11.5vw)] font-bold text-balance md:text-[min(4rem,5.4vw)] ${titleCase}`}>{home("visitorTitle")}</h1>
              <p className="mt-4 max-w-[35rem] text-md leading-relaxed text-ink-2 text-pretty md:mt-5 md:text-lg">{home("meaning")} {t("heroBody")}</p>
              <div className="mt-5 flex flex-wrap gap-3 md:mt-7">
                {signUp}
                <Link href="/recherche" data-open-keyboard className={CTA_SECONDARY}>{t("search")}</Link>
              </div>
            </div>
            <div className="relative mt-6 flex items-start justify-center pt-2 pb-10 md:mt-0 md:pt-10 md:pb-16">
              <div aria-hidden="true" className="absolute start-[2.5%] top-[14%] aspect-square w-[95%] rounded-full bg-(--poster-sun) md:start-0 md:top-[6%] md:w-[150%]" />
              <DeviceFrame device="iphone" screen="lecteur" locale={locale} alt={t("alt.reader")} sizes="(min-width: 48rem) 250px, 50vw" preload className="relative z-10 w-[50%] max-w-62 md:w-[60%]" />
              <DeviceFrame device="android" screen="accueil-android" locale={locale} alt={t("alt.home")} sizes="(min-width: 48rem) 210px, 40vw" preload className="relative -ms-[6%] mt-[28%] w-[40%] max-w-52 md:w-[48%]" />
            </div>
          </div>
        </section>

        {/* 2 à 4. Bandes rouge, encre et soleil. */}
        <FeatureSection id="trouver" tone="red" word="ابحث" flip titleClass={titleCase} title={t("find.title")} body={t("find.body")}
          device={<DeviceFrame device="android" screen="recherche" locale={locale} alt={t("alt.search")} sizes="(min-width: 48rem) 285px, 208px" className={PHONE} />}>
          <ul className="mt-5 flex flex-wrap gap-2">
            {EXAMPLES.map(({ q, lang, dir }) => (
              <li key={q}>
                <Link href={searchHref({ q })} lang={lang} dir={dir} className="inline-flex min-h-11 items-center rounded-full border border-line px-4 py-2 text-center hover:bg-well">{q}</Link>
              </li>
            ))}
          </ul>
        </FeatureSection>

        <FeatureSection id="chanter" tone="ink" word="غنّوا" titleClass={titleCase} title={t("sing.title")} body={t("sing.body")}
          device={<DeviceFrame device="iphone" screen="lecteur-latin" locale={locale} alt={t("alt.latin")} sizes="(min-width: 48rem) 285px, 208px" className={PHONE} />} />

        <FeatureSection id="se-retrouver" tone="sun" word="معًا" flip titleClass={titleCase} title={t("gather.title")} body={t("gather.body")}
          device={<DeviceFrame device="ipad" screen="playlist" locale={locale} alt={t("alt.playlist")} sizes="(min-width: 48rem) 450px, 300px" className="relative mx-auto w-[19rem] max-w-full md:w-[min(28rem,95%)]" />} />

        {/* 5. Papier : « iPhone » et « iPad » gardent leur forme, pas de capitales. */}
        <section aria-labelledby="ecrans" className="mx-auto max-w-wide px-5 pt-12 pb-10 text-center md:px-8 md:pt-20 md:pb-16">
          <h2 id="ecrans" className={`text-[min(2rem,9vw)] font-bold text-balance md:text-[min(3.25rem,4.6vw)] ${titleLeading}`}>{t("devices.title")}</h2>
          <p className="mt-3 text-md text-ink-2 md:text-lg">{t("devices.body")}</p>
          <DeviceScene locale={locale} label={t("alt.scene")} />
        </section>

        {/* 6. Bande rouge, bouton soleil. */}
        <section aria-labelledby="projet" data-band="red" className="bg-page px-5 py-12 text-center text-ink md:py-20">
          <div className="mx-auto max-w-[46rem]">
            <h2 id="projet" className={`text-[min(2.125rem,9.5vw)] font-bold text-balance md:text-[min(3.5rem,5vw)] ${titleCase}`}>{t("project.title")}</h2>
            <p className="mt-4 text-md leading-relaxed text-pretty md:text-lg">{t("project.body")}</p>
            <div className="mt-6">{signUp}</div>
            <p className="mt-4 text-sm">{t("project.invite")}</p>
          </div>
        </section>
      </PageMain>
    </>
  );
}
