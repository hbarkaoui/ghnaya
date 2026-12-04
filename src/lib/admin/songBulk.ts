// Actions en lot sur les chansons (spec 2026-12-04 § 5.4) : constantes et lecture du formulaire. Sans accès à la base.
import { normalizeMultiline } from "@/lib/contribution/validate";
import { isUuid } from "@/lib/db/uuid";
import { NOTE_MAX } from "@/lib/moderation/review";
import { DIALECTS, type Dialect } from "@/types/catalog";

export const BULK_MAX = 50;

export type BulkInput =
  | { action: "dialect"; ids: string[]; dialect: Dialect }
  | { action: "remove"; ids: string[]; reason: string }
  | { action: "restore"; ids: string[] };

export type BulkError = "nothing" | "tooMany" | "actionRequired" | "dialectRequired" | "reasonRequired" | "reasonTooLong";

/** Champs `id` (répétés), `bulk`, puis `dialect` ou `reason` selon l'action. */
export function parseBulk(formData: FormData): { ok: true; input: BulkInput } | { ok: false; error: BulkError } {
  const fail = (error: BulkError) => ({ ok: false as const, error });
  const done = (input: BulkInput) => ({ ok: true as const, input });
  // En minuscules : PostgreSQL tient les deux casses d'un UUID pour la même chanson.
  const ids = [
    ...new Set(
      formData.getAll("id").flatMap((id) => (typeof id === "string" && isUuid(id) ? [id.toLowerCase()] : [])),
    ),
  ];
  if (ids.length === 0) return fail("nothing");
  if (ids.length > BULK_MAX) return fail("tooMany");

  const action = formData.get("bulk");
  if (action === "restore") return done({ action, ids });
  if (action === "dialect") {
    const dialect = DIALECTS.find((value) => value === formData.get("dialect"));
    return dialect ? done({ action, ids, dialect }) : fail("dialectRequired");
  }
  if (action === "remove") {
    const raw = formData.get("reason");
    const reason = typeof raw === "string" ? normalizeMultiline(raw).trim() : "";
    if (!reason) return fail("reasonRequired");
    return reason.length > NOTE_MAX ? fail("reasonTooLong") : done({ action, ids, reason });
  }
  return fail("actionRequired");
}
