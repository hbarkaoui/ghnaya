import {
  CirclePlus,
  FileClock,
  FileText,
  Languages,
  ListMusic,
  Lock,
  LogOut,
  Palette,
  Scale,
  Settings,
  ShieldCheck,
  UserCog,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { signOut } from "@/app/actions/account";
import { AppearanceDiscover } from "@/components/me/AppearanceDiscover";
import { MenuAction, MenuControl, MenuLink, MenuList } from "@/components/me/MenuList";
import { LocaleSwitcher } from "@/components/shell/LocaleSwitcher";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Bidi } from "@/components/ui/Bidi";
import { SPLIT } from "@/components/ui/styles";
import { requireUser } from "@/lib/auth/gate";
import { canAdminister } from "@/lib/auth/permissions";
import type { CurrentUser } from "@/lib/auth/types";
import type { ClubRef } from "@/lib/clubs/types";
import { pendingRevisionCountOf } from "@/lib/moderation/queries";
import { moderationQueueSize } from "@/lib/moderation/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("me");
  return { title: t("title") };
}

/**
 * Moi (IA, hiérarchie du contenu, spec § 8) : l'avatar, le nom et le club ; puis le menu en cartes : Mes playlists,
 * Mes contributions, Proposer une chanson ; Modération (modérateurs) et Administration (admins) ; Apparence,
 * Langue, Compte ; Vos droits, Confidentialité, Conditions d'utilisation, Se déconnecter.
 */
export default async function MePage() {
  const user = await requireUser("/moi");
  const t = await getTranslations("me");
  const pendingContributions = await pendingRevisionCountOf(user.id);
  const moderationQueue = user.isModerator ? await moderationQueueSize() : 0;

  return (
    <>
      <PageHeader variant="root" />
      <PageMain width="split">
        <section aria-labelledby="me-name" className="flex items-center gap-4">
          <Avatar name={user.name} size="lg" />
          <div className="min-w-0">
            {/* Le sens du nom est isolé dans le texte ; le titre garde l'alignement de l'interface. */}
            <h1 id="me-name" className="text-xl font-bold break-words">
              <Bidi>{user.name}</Bidi>
            </h1>
            <UserClubs user={user} clubs={user.clubs} />
          </div>
        </section>

        <div className="mt-8 flex flex-col gap-6">
          <AppearanceDiscover />
          <div className={`flex flex-col gap-6 ${SPLIT}`}>
            <MenuList>
              <MenuLink href="/playlists" Icon={ListMusic} label={t("myPlaylists")} flipIcon />
              <MenuLink
                href="/mes-contributions"
                Icon={FileClock}
                label={t("myContributions")}
                badge={
                  pendingContributions > 0 ? (
                    <Badge tone="warning">{t("pending", { n: String(pendingContributions) })}</Badge>
                  ) : undefined
                }
              />
              <MenuLink href="/contribuer" Icon={CirclePlus} label={t("propose")} />
            </MenuList>

            {user.isModerator ? (
              <MenuList>
                <MenuLink
                  href="/moderation"
                  Icon={ShieldCheck}
                  label={t("moderation")}
                  badge={
                    moderationQueue > 0 ? (
                      <Badge tone="info">{t("moderationQueue", { n: String(moderationQueue) })}</Badge>
                    ) : undefined
                  }
                />
                {canAdminister(user) ? <MenuLink href="/admin" Icon={Settings} label={t("administration")} /> : null}
              </MenuList>
            ) : null}

            <SettingsList />

            <MenuList>
              <LegalLinks />
              <MenuAction action={signOut} Icon={LogOut} label={t("signOut")} flipIcon />
            </MenuList>
          </div>
        </div>
      </PageMain>
    </>
  );
}

/**
 * Le club d'un membre, les clubs d'un animateur (règle des clubs), en texte secondaire sous le nom : chacun mène
 * à sa page. Sans club : un membre rejoint par un lien d'invitation ; seul un animateur peut créer un club.
 */
async function UserClubs({ user, clubs }: { user: CurrentUser; clubs: ClubRef[] }) {
  const t = await getTranslations("me");

  if (clubs.length === 0) {
    return (
      <p className="mt-1 text-ink-2">
        {t("noClub")}{" "}
        <Link
          href={user.isAnimator ? "/clubs/nouveau" : "/clubs"}
          className="font-medium text-link underline underline-offset-4"
        >
          {user.isAnimator ? t("createClub") : t("joinClub")}
        </Link>
      </p>
    );
  }

  return (
    <p className="mt-0.5 text-ink-2">
      <span className="sr-only">{t("clubsLabel", { count: clubs.length })} </span>
      {clubs.map((club, i) => (
        <span key={club.slug}>
          {i > 0 ? <span aria-hidden="true"> · </span> : null}
          {/* Cible de 44 px sans agrandir la ligne (marges négatives). */}
          <Link href={`/clubs/${club.slug}`} className="-my-3 inline-block py-3 underline-offset-4 hover:underline">
            <Bidi>{club.name}</Bidi>
          </Link>
        </span>
      ))}
    </p>
  );
}

/** Apparence, Langue et Compte. */
async function SettingsList() {
  const t = await getTranslations("me");

  return (
    <MenuList>
      <MenuLink href="/moi/apparence" Icon={Palette} label={t("appearance")} />
      <MenuControl Icon={Languages} label={t("language")}>
        <LocaleSwitcher />
      </MenuControl>
      <MenuLink href="/moi/compte" Icon={UserCog} label={t("account")} />
    </MenuList>
  );
}

/**
 * Droits d'auteur et retrait de contenus, politique de confidentialité et conditions d'utilisation ; regroupés
 * avec « Se déconnecter ».
 */
async function LegalLinks() {
  const t = await getTranslations("me");
  return (
    <>
      <MenuLink href="/a-propos/droits" Icon={Scale} label={t("rights")} />
      <MenuLink href="/a-propos/confidentialite" Icon={Lock} label={t("privacy")} />
      <MenuLink href="/a-propos/conditions" Icon={FileText} label={t("terms")} />
    </>
  );
}
