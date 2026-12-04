import { Search } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Select } from "@/components/form/Select";
import { TextField } from "@/components/form/TextField";
import { BUTTON_PRIMARY } from "@/components/ui/styles";
import { type AdminUserFilters, adminUsersHref } from "@/lib/admin/userFilters";
import { GLOBAL_ROLES } from "@/lib/auth/types";

/** Recherche et filtres de la liste, envoyés dans l'adresse (formulaire GET) : un nouvel envoi revient à la page 1. */
export async function UserFilters({ filters }: { filters: AdminUserFilters }) {
  const t = await getTranslations("admin");

  return (
    <form
      // Champs non contrôlés : ils repartent de l'adresse quand elle change (« Effacer les filtres »).
      key={adminUsersHref(filters)}
      action="/admin/comptes"
      role="search"
      aria-label={t("users.filters.label")}
      className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end lg:grid-cols-[2fr_1fr_1fr_auto]"
    >
      <TextField
        className="md:col-span-3 lg:col-span-1"
        label={t("users.filters.search")}
        type="search"
        name="q"
        dir="auto"
        defaultValue={filters.q}
      />
      <Select
        label={t("users.filters.role")}
        name="role"
        defaultValue={filters.role ?? ""}
        placeholder={t("users.filters.allRoles")}
        options={[...GLOBAL_ROLES, "animator" as const].map((role) => ({ value: role, label: t(`roles.${role}`) }))}
      />
      <Select
        label={t("users.filters.state")}
        name="etat"
        defaultValue={filters.state === "active" ? "actif" : filters.state === "suspended" ? "suspendu" : ""}
        placeholder={t("users.filters.allStates")}
        options={[
          { value: "actif", label: t("states.active") },
          { value: "suspendu", label: t("states.suspended") },
        ]}
      />
      <button type="submit" className={`${BUTTON_PRIMARY} min-h-12`}>
        <Search aria-hidden="true" className="size-4" />
        {t("users.filters.submit")}
      </button>
    </form>
  );
}
