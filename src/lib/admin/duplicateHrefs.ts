// Adresses des écrans de fusion des doublons. Sans accès à la base : partagées par les pages et l'action.

/** La liste des doublons de tous les artistes. */
export const duplicatesHref = (page: number, statut?: string): string => {
  const query = new URLSearchParams();
  if (page > 1) query.set("page", String(page));
  if (statut) query.set("statut", statut);
  return `/admin/chansons/doublons${query.size > 0 ? `?${query}` : ""}`;
};

/** La comparaison des versions `ids` ; `page` : la page de la liste globale d'où l'on vient. */
export const mergeHref = (ids: string[], page: number | null = null): string =>
  `/admin/chansons/fusion?ids=${ids.map(encodeURIComponent).join(",")}${page ? `&page=${page}` : ""}`;
