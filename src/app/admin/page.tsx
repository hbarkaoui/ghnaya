import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin/gate";

/** Entrée de l'administration : les comptes. */
export default async function AdminPage() {
  await requireAdmin("/admin");
  redirect("/admin/comptes");
}
