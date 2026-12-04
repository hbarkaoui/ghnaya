import "server-only";
import { getLocale, getTranslations } from "next-intl/server";
import type { ContributeState } from "@/app/actions/contribute";
import type { ProposalErrors, ProposalField } from "./validate";

/** Nombres dans les messages : « 20 000 » en français, chiffres occidentaux en arabe. */
const numberFormat = (locale: string) => new Intl.NumberFormat(locale === "ar" ? "ar-TN-u-nu-latn" : "fr-FR");

/** Les erreurs de `validateProposal` (des codes) dans la langue de l'interface. */
export async function translateErrors(errors: ProposalErrors): Promise<ContributeState["errors"]> {
  const [t, locale] = await Promise.all([getTranslations("contribute.errors"), getLocale()]);
  const format = numberFormat(locale);
  const out: ContributeState["errors"] = {};
  for (const [field, error] of Object.entries(errors) as [ProposalField, NonNullable<ProposalErrors[ProposalField]>][]) {
    const values = Object.fromEntries(Object.entries(error.values ?? {}).map(([k, v]) => [k, format.format(Number(v))]));
    out[field] = t(error.code, values);
  }
  return out;
}
