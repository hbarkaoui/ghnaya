import { CircleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { MagicLinkForm } from "@/components/auth/MagicLinkForm";
import { SignInLayout } from "@/components/auth/SignInLayout";
import { isGoogleEnabled } from "@/lib/auth/auth";
import { signInErrorKey } from "@/lib/auth/signInError";
import { safeReturnPath } from "@/lib/auth/returnPath";
import { getCurrentUser } from "@/lib/session";

/** Lien vers une page juridique, dans la phrase d'acceptation : souligné, pour se distinguer du texte. */
function legalLink(href: string) {
  return function LegalLink(chunks: ReactNode) {
    return (
      <Link href={href} className="font-medium text-link underline underline-offset-4">
        {chunks}
      </Link>
    );
  };
}

export async function generateMetadata({ searchParams }: PageProps<"/connexion">): Promise<Metadata> {
  const t = await getTranslations("signIn");
  const isNew = (await searchParams).nouveau === "1";
  return { title: t(isNew ? "newMetaTitle" : "metaTitle"), robots: { index: false } };
}

/**
 * Connexion (IA) : Google, puis le lien magique par e-mail. Pas de « Créer un compte » séparé : le compte
 * est créé à la première connexion (spec, §4.1) ; `nouveau=1` change seulement les textes, pour une
 * création de compte. `retour` n'est suivi que s'il est un chemin interne.
 * Déjà connecté : on revient directement à `retour`.
 */
export default async function SignInPage({ searchParams }: PageProps<"/connexion">) {
  const { retour: rawRetour, error, nouveau } = await searchParams;
  const isNew = nouveau === "1";
  const retour = safeReturnPath(rawRetour);
  const errorKey = signInErrorKey(error);
  if (await getCurrentUser()) redirect(retour);
  const t = await getTranslations("signIn");

  return (
    <SignInLayout backHref="/" backToHistory wordmark>
      <div className="mt-2 flex flex-col items-center gap-3 text-center">
        <h1 className="font-display text-3xl font-semibold text-balance">{t(isNew ? "newTitle" : "title")}</h1>
        <p className="text-ink-2 text-pretty">{t(isNew ? "newIntro" : "intro")}</p>
      </div>

      <div className="mt-8 flex flex-col gap-6">
        {errorKey ? (
          <p role="alert" className="flex items-start gap-1.5 text-sm text-error">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{t(`errors.${errorKey}`)}</span>
          </p>
        ) : null}
        {isGoogleEnabled() ? (
          <>
            <GoogleSignInButton retour={retour} />
            <div className="flex items-center gap-3 text-sm text-ink-2">
              <span aria-hidden="true" className="h-px flex-1 bg-line-subtle" />
              {t("or")}
              <span aria-hidden="true" className="h-px flex-1 bg-line-subtle" />
            </div>
          </>
        ) : null}
        <MagicLinkForm retour={retour} />
      </div>

      {isNew ? null : <p className="mt-8 text-center text-sm text-ink-2 text-pretty">{t("noAccount")}</p>}
      {/* Acceptation des conditions : le compte naît à la première connexion, la phrase est donc ici. */}
      <p className="mt-3 text-center text-sm text-ink-2 text-pretty">
        {t.rich("accept", {
          terms: legalLink("/a-propos/conditions"),
          privacy: legalLink("/a-propos/confidentialite"),
        })}
      </p>
    </SignInLayout>
  );
}
