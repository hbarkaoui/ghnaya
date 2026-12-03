export type ShellKind = "visitor" | "member";
/** Coque de l'interface : barre d'onglets pour un membre, en-tête et pied de page pour un visiteur. */
export const shellFor = (user: unknown): ShellKind => (user ? "member" : "visitor");
