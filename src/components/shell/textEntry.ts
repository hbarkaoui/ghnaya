/** Types de <input> qui n'ouvrent pas de clavier : boutons, cases, curseurs, sélecteurs de fichier. */
const NO_KEYBOARD_INPUT_TYPES = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "hidden",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

/** Ce qu'il faut savoir d'un élément focalisé (forme minimale, testable sans DOM). */
export type FocusTarget = { tagName?: string; type?: string; isContentEditable?: boolean; readOnly?: boolean };

/**
 * Vrai si l'élément ouvre le clavier virtuel quand il reçoit le focus : champ de texte, zone de texte ou
 * élément éditable. Sert à masquer la barre d'onglets pendant la saisie (voir TabBar).
 */
export function isTextEntry(target: FocusTarget | null | undefined): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  if (target.readOnly) return false;
  const tag = target.tagName?.toUpperCase();
  if (tag === "TEXTAREA") return true;
  if (tag === "INPUT") return !NO_KEYBOARD_INPUT_TYPES.has((target.type ?? "text").toLowerCase());
  return false;
}
