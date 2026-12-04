import { getTranslations } from "next-intl/server";
import { LoadingStatus, SkeletonBar } from "@/components/ui/Skeleton";

/**
 * Chargement d'un sous-onglet du club : la mise en page du club (pochette, nom, sous-onglets) est déjà là ;
 * en dessous, les formes de l'onglet Playlists : la rangée d'avatars, puis le rail des séances (tuiles carrées).
 */
export default async function ClubTabLoading() {
  const t = await getTranslations("system.loading");
  return (
    <LoadingStatus label={t("club")}>
      <div className="flex -space-x-2">
        {[0, 1, 2].map((i) => (
          <SkeletonBar key={i} className="size-11 rounded-full ring-2 ring-page" />
        ))}
      </div>
      <SkeletonBar className="mt-6 h-5 w-32" />
      <div className="mt-3 flex gap-3 overflow-hidden md:grid md:grid-cols-4 md:gap-4 lg:grid-cols-6">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="w-28 shrink-0 md:w-auto">
            <SkeletonBar className="aspect-square w-full rounded-[18px]" />
            <SkeletonBar className="mt-2 h-4 w-3/4" />
            <SkeletonBar className="mt-1.5 h-3 w-1/2" />
          </div>
        ))}
      </div>
    </LoadingStatus>
  );
}
