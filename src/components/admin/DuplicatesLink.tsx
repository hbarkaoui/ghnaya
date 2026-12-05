import { Merge } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { duplicatesHref } from "@/lib/admin/duplicateHrefs";
import { duplicateCount } from "@/lib/admin/duplicates";
import { db } from "@/lib/db/client";

/** Sous les onglets « Chansons » et « Artistes » : la liste de tous les doublons, s'il y en a. */
export async function DuplicatesLink() {
  const [t, count] = await Promise.all([getTranslations("admin.songs.merge"), duplicateCount(db)]);
  if (count === 0) return null;
  return (
    <p className="mt-3">
      <Link href={duplicatesHref(1)} className="inline-flex min-h-11 items-center gap-2 text-link underline underline-offset-4">
        <Merge aria-hidden="true" className="size-4" />
        {t("allLink", { n: String(count) })}
      </Link>
    </p>
  );
}
