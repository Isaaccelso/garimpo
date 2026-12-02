type LocalMaps = {
  nome: string;
  endereco?: string | null;
  cidade?: string | null;
  placeId?: string | null;
  linkMaps?: string | null;
};

/** Inclui a busca obrigatória e usa o Place ID para identificar a unidade exata. */
export function linkGoogleMaps(local: LocalMaps): string {
  const query = [local.nome, local.endereco, local.cidade]
    .map((parte) => parte?.trim())
    .filter(Boolean)
    .join(", ");
  let placeId = local.placeId?.trim();

  if (!placeId && local.linkMaps) {
    try {
      const url = new URL(local.linkMaps);
      if (url.protocol === "https:" || url.protocol === "http:") {
        placeId = url.searchParams.get("query_place_id")?.trim();
        if (!placeId) return url.href;
      }
    } catch { /* Link antigo inválido: busca pelo nome e endereço. */ }
  }

  const params = new URLSearchParams({ api: "1", query });
  if (placeId) params.set("query_place_id", placeId);
  return `https://www.google.com/maps/search/?${params}`;
}
