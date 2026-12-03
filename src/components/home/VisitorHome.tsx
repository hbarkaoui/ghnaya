import { LogIn } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SearchBar } from "@/components/search/SearchBar";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { Cover } from "@/components/ui/CoverArt";

const PROMISES = ["promise1", "promise2", "promise3"] as const;

/**
 * Accueil visiteur (spec § 5.3) : « غناية » en Reem Kufi dégradé, l'accroche et le sens du nom, la recherche,
 * trois promesses courtes. « Se connecter » est dans l'en-tête en mobile ; à partir de 768 px l'en-tête est masqué
 * (la barre d'onglets du haut le remplace) et le lien passe sous l'accroche. `accountDeleted` : « Votre compte a été
 * supprimé », en tête (`/?compte=supprime`, où mène la suppression du compte).
 */
export async function VisitorHome({ accountDeleted }: { accountDeleted: boolean }) {
  const [t, tMe] = await Promise.all([getTranslations("home"), getTranslations("me")]);

  return (
    <>
      <PageHeader variant="root" />
      <PageMain>
        {accountDeleted ? (
          <p role="status" className="mb-6 rounded-lg bg-success-soft px-4 py-3 text-success">{tMe("accountDeleted")}</p>
        ) : null}
        <section className="flex flex-col items-center gap-3 pt-4 text-center">
          <span aria-hidden="true" className="font-graphic text-7xl leading-[1.3] text-gradient">
            غناية
          </span>
          <h1 className="text-3xl font-bold text-balance">{t("visitorTitle")}</h1>
          <p className="text-ink-2">{t("meaning")}</p>
          <Link
            href="/connexion?retour=/"
            className="mt-1 hidden min-h-11 items-center gap-2 rounded-full bg-accent px-5 font-medium text-accent-ink hover:bg-accent-hover md:inline-flex"
          >
            <LogIn aria-hidden="true" className="size-4 rtl:-scale-x-100" />
            {t("signIn")}
          </Link>
        </section>
        <div className="mt-8">
          <SearchBar label={t("visitorSearch")} />
        </div>
        <ol className="mt-8 flex flex-col gap-3">
          {PROMISES.map((key, i) => (
            <li key={key} className="flex items-center gap-3 rounded-lg bg-card p-4">
              {/* Le numéro donne son nom à la pochette : un dégradé différent pour chacune. */}
              <Cover name={String(i + 1)} size="sm" />
              <p>{t(key)}</p>
            </li>
          ))}
        </ol>
      </PageMain>
    </>
  );
}
