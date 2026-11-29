import { Cover } from "@/components/ui/CoverArt";

/** Provisoire : délègue à `Cover`, supprimé quand les pages /moi et SignInInvite auront migré (tâche 4, 2e commit). */
export function ClubCover({ name, size = "md", label, className }: { name: string; size?: "sm" | "md" | "lg"; label?: string; className?: string }) {
  return <Cover name={name} size={size} label={label} className={className} />;
}
