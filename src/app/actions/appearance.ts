"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { setUserAppearance } from "@/lib/account/write";
import {
  APPEARANCE_COOKIE,
  formatAppearanceCookie,
  isAmbiance,
  isColorMode,
  resolveAppearance,
} from "@/lib/appearance/appearance";
import { db } from "@/lib/db/client";
import { getCurrentUser } from "@/lib/session";

/** Change l'ambiance, le mode, ou les deux (champs `ambiance` et `mode`, chacun facultatif). Sur le modèle de setLocale. */
export async function setAppearance(formData: FormData): Promise<void> {
  const ambiance = formData.get("ambiance");
  const mode = formData.get("mode");
  const store = await cookies();
  const user = await getCurrentUser();
  const current = resolveAppearance(user, store.get(APPEARANCE_COOKIE)?.value);
  const next = {
    ambiance: isAmbiance(ambiance) ? ambiance : current.ambiance,
    mode: isColorMode(mode) ? mode : current.mode,
  };
  store.set(APPEARANCE_COOKIE, formatAppearanceCookie(next), { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  if (user) await setUserAppearance(db, user.id, next);
  revalidatePath("/", "layout");
}
