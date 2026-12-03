import "server-only";

import { db } from "@/lib/db";

const TEMPO_LIMITE_MS = 4_000;
const INTERVALO_NOVA_CONSULTA_MS = 30 * 24 * 60 * 60 * 1000;
const CONCORRENCIA = 8;

type EntidadeRdap = {
  roles?: unknown;
  vcardArray?: unknown;
  entities?: unknown;
  legalRepresentative?: unknown;
};

type ResponsavelDominio = { nome: string | null; email: string | null };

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

function dominioBr(site: string): string | null {
  try {
    const entrada = /^[a-z][a-z\d+.-]*:\/\//i.test(site) ? site : `https://${site}`;
    const url = new URL(entrada);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const host = url.hostname.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
    if (!host.endsWith(".br")) return null;
    const partes = host.split(".");
    if (partes.length < 2 || partes.some((parte) => !/^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/.test(parte))) return null;
    return host;
  } catch {
    return null;
  }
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

async function consultarDominio(site: string): Promise<ResponsavelDominio> {
  const dominio = dominioBr(site);
  if (!dominio) return { nome: null, email: null };

  try {
    const resposta = await fetch(`https://rdap.registro.br/domain/${encodeURIComponent(dominio)}`, {
      headers: { Accept: "application/rdap+json, application/json" },
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
      cache: "no-store",
      redirect: "error",
    });
    if (!resposta.ok) return { nome: null, email: null };
    return mapearResponsavel(await resposta.json());
  } catch {
    return { nome: null, email: null };
  }
}

async function preencherRdapNegocio(id: string) {
  const negocio = await db.negocio.findUnique({
    where: { id },
    select: { id: true, site: true, rdapConsultadoEm: true },
  });
  if (!negocio?.site) return;
  if (negocio.rdapConsultadoEm && Date.now() - negocio.rdapConsultadoEm.getTime() < INTERVALO_NOVA_CONSULTA_MS) return;

  const consultadoEm = new Date();
  const reservado = await db.negocio.updateMany({
    where: { id, site: negocio.site, rdapConsultadoEm: negocio.rdapConsultadoEm },
    data: { rdapConsultadoEm: consultadoEm },
  });
  if (!reservado.count) return;

  const responsavel = await consultarDominio(negocio.site);
  await db.negocio.updateMany({
    where: { id, site: negocio.site, rdapConsultadoEm: consultadoEm },
    data: {
      rdapNomeResponsavel: responsavel.nome,
      rdapEmailResponsavel: responsavel.email,
    },
  });
}

/** Preenche, com concorrência limitada, os dados RDAP de negócios que ainda usam o mesmo domínio. */
export async function preencherRdapNegocios(ids: string[]) {
  const unicos = [...new Set(ids)].slice(0, 500);
  let proximo = 0;
  await Promise.all(Array.from({ length: Math.min(CONCORRENCIA, unicos.length) }, async () => {
    while (proximo < unicos.length) {
      const id = unicos[proximo++];
      if (!id) continue;
      try {
        await preencherRdapNegocio(id);
      } catch {
        // Uma falha de RDAP não deve impedir a captura nem a exibição dos leads.
      }
    }
  }));
}
