export type StatusRdap = "consultando" | "ok" | "sem_contato" | "nao_encontrado" | "nao_suportado" | "erro" | "limite";
const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;

export function deveConsultarRdap(n: { site: string | null; rdapConsultadoEm: Date | null; rdapStatus: string | null; rdapNomeResponsavel: string | null; rdapEmailResponsavel: string | null }, agora = Date.now()) {
  if (!n.site) return false;
  if (!n.rdapConsultadoEm) return true;
  const intervalo = n.rdapStatus === "consultando" ? 5 * 60 * 1000
    : n.rdapStatus === "limite" ? DIA
    : n.rdapStatus === "erro" || (!n.rdapStatus && !n.rdapNomeResponsavel && !n.rdapEmailResponsavel) ? HORA
    : 30 * DIA;
  return agora - n.rdapConsultadoEm.getTime() >= intervalo;
}

/** Consultar o hostname e subir apenas após 404, até o domínio registrado.
 * Não presumir que todos os domínios .br têm exatamente três rótulos. */
export function candidatosDominioBr(site: string): string[] {
  try {
    const entrada = /^[a-z][a-z\d+.-]*:\/\//i.test(site.trim()) ? site.trim() : "https://" + site.trim();
    const url = new URL(entrada);
    if (url.protocol !== "https:" && url.protocol !== "http:") return [];
    const host = url.hostname.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
    if (!host.endsWith(".br") || host.length > 253) return [];
    const partes = host.split(".");
    if (partes.some((parte) => !/^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/.test(parte))) return [];
    const candidatos: string[] = [];
    for (let i = Math.max(0, partes.length - 6); i < partes.length - 1; i++) candidatos.push(partes.slice(i).join("."));
    return candidatos;
  } catch { return []; }
}

export type ResponsavelDominio = { nome: string | null; email: string | null };
export type ResultadoRdap = { status: Exclude<StatusRdap, "consultando">; contato: ResponsavelDominio; tentativas: number; httpStatus?: number; motivo?: string };

type EntidadeRdap = {
  roles?: unknown;
  vcardArray?: unknown;
  entities?: unknown;
  legalRepresentative?: unknown;
};



function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function entidades(valor: unknown): EntidadeRdap[] {
  return Array.isArray(valor) ? valor.filter(ehObjeto) as EntidadeRdap[] : [];
}

function papeis(entidade: EntidadeRdap): string[] {
  return Array.isArray(entidade.roles) ? entidade.roles.filter((papel): papel is string => typeof papel === "string") : [];
}

function buscarPapel(lista: EntidadeRdap[], papel: string, profundidade = 0): EntidadeRdap | null {
  if (profundidade > 5) return null;
  for (const entidade of lista) {
    if (papeis(entidade).includes(papel)) return entidade;
    const encontrada = buscarPapel(entidades(entidade.entities), papel, profundidade + 1);
    if (encontrada) return encontrada;
  }
  return null;
}

function vcard(entidade: EntidadeRdap | null, campo: "fn" | "email"): string | null {
  if (!entidade || !Array.isArray(entidade.vcardArray) || !Array.isArray(entidade.vcardArray[1])) return null;
  const linha = entidade.vcardArray[1].find((item) => Array.isArray(item) && item[0] === campo);
  const valor = Array.isArray(linha) ? linha[3] : null;
  return typeof valor === "string" && valor.trim() ? valor.trim().slice(0, campo === "email" ? 254 : 200) : null;
}

function mapearResponsavel(dados: unknown): ResponsavelDominio {
  if (!ehObjeto(dados)) return { nome: null, email: null };
  const lista = entidades(dados.entities);
  const registrante = buscarPapel(lista, "registrant");
  const responsavelAdministrativo = buscarPapel(entidades(registrante?.entities), "administrative")
    ?? buscarPapel(lista, "administrative");
  const nomeLegal = typeof registrante?.legalRepresentative === "string" ? registrante.legalRepresentative.trim() : "";
  const nome = nomeLegal || vcard(responsavelAdministrativo, "fn") || vcard(registrante, "fn");
  const email = vcard(responsavelAdministrativo, "email") || vcard(registrante, "email");
  return {
    nome: nome && nome.length <= 200 ? nome : nome?.slice(0, 200) ?? null,
    email: email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null,
  };
}


export async function consultarDominio(site: string, buscar: typeof fetch = fetch): Promise<ResultadoRdap> {
  const vazio = { nome: null, email: null };
  const candidatos = candidatosDominioBr(site);
  let tentativas = 0;
  if (!candidatos.length) return { status: "nao_suportado", contato: vazio, tentativas };
  // O mesmo prazo limita toda a cadeia de consultas, inclusive subdomínios.
  const signal = AbortSignal.timeout(8_000);
  for (const dominio of candidatos) {
    tentativas++;
    try {
      const resposta = await buscar("https://rdap.registro.br/domain/" + encodeURIComponent(dominio), {
        headers: { Accept: "application/rdap+json, application/json" }, signal, cache: "no-store", redirect: "error",
      });
      if (resposta.status === 404) continue;
      if (resposta.status === 429) return { status: "limite", contato: vazio, tentativas, httpStatus: 429, motivo: "rate_limited" };
      if (!resposta.ok) return { status: "erro", contato: vazio, tentativas, httpStatus: resposta.status, motivo: "upstream_http" };
      const dados: unknown = await resposta.json();
      if (!ehObjeto(dados) || dados.objectClassName !== "domain") return { status: "erro", contato: vazio, tentativas, httpStatus: resposta.status, motivo: "invalid_response" };
      const contato = mapearResponsavel(dados);
      return { status: contato.nome || contato.email ? "ok" : "sem_contato", contato, tentativas, httpStatus: resposta.status };
    } catch (erro) {
      const motivo = signal.aborted || (erro instanceof Error && /timeout|abort/i.test(erro.name)) ? "timeout" : erro instanceof SyntaxError ? "invalid_json" : "network_error";
      return { status: "erro", contato: vazio, tentativas, motivo };
    }
  }
  return { status: "nao_encontrado", contato: vazio, tentativas, httpStatus: 404 };
}
