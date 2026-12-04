const plataformas = ["linktr.ee", "facebook.com", "instagram.com", "linkedin.com", "twitter.com", "x.com", "youtube.com", "tiktok.com", "olx.com.br", "vivareal.com.br", "zapimoveis.com.br", "imovelweb.com.br", "chavesnamao.com.br", "quintoandar.com.br", "nestoria.com.br", "empresas.serasaexperian.com.br", "econodata.com.br", "cnpj.biz", "google.com", "google.com.br", "wikipedia.org"];

export function diagnosticoSite(n: { site: string | null; siteStatus: string | null; siteProblemas: string | null }) {
  let host = "";
  try { if (n.site) host = new URL(n.site.includes("://") ? n.site : "https://" + n.site).hostname.toLowerCase().replace(/\.$/, ""); } catch { /* URL inválida */ }
  if (plataformas.some(p => host === p || host.endsWith("." + p))) return {
    status: "sem_site", problemas: "Endereço em plataforma de terceiros; site próprio não identificado.", suprimirChecklist: true, suprimirScore: n.siteStatus !== "sem_site",
  };
  // Registros antigos analisavam inclusive o HTML de respostas de erro.
  const falhaAntiga = /HTTP\s+[45]\d{2}|site fora do ar|domínio não encontrado|certificado de segurança\s*\(SSL\)|sem sinal de atualização desde/i.test(n.siteProblemas ?? "");
  if (n.siteStatus === "inconclusivo" || falhaAntiga) return {
    status: "inconclusivo", problemas: n.siteStatus === "inconclusivo" ? n.siteProblemas : "Diagnóstico anterior não confirmado. É necessário reavaliar o site.", suprimirChecklist: true, suprimirScore: true,
  };
  return {status:n.siteStatus, problemas:n.siteProblemas, suprimirChecklist:n.siteStatus === "sem_site", suprimirScore:false};
}
