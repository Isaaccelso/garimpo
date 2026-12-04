/** Converte um usuário ou URL de perfil em um link externo do Instagram. */
export function linkInstagram(valor?: string | null): string | null {
  const texto = valor?.trim();
  if (!texto) return null;
  const url = texto.match(/^(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\/([a-z0-9._]{1,30})\/?(?:[?#][^\s]*)?$/i);
  const usuario = url?.[1] ?? (/^(?:(?:www|m)\.)?instagram\.com$/i.test(texto) ? undefined : texto.match(/^@?([a-z0-9._]{1,30})$/i)?.[1]);
  if (!usuario || usuario.startsWith(".") || usuario.endsWith(".") || usuario.includes("..")) return null;
  return `https://www.instagram.com/${usuario}/`;
}
