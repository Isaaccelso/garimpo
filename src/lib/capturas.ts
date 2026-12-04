import { enrich, id as logId, failure } from "@/lib/observability";
import "server-only";

import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";

import { esquemaCheckpoint, type Checkpoint } from "@/lib/captura-checkpoints";
import { esquemaResultado, esquemaResultadoPersistido } from "@/lib/captura-resultados";

import { db } from "@/lib/db";
import { ativo } from "@/lib/config";
import { criarNegocio, registrarEvento } from "@/lib/negocios";
import { normalizarNumero } from "@/lib/telefone";
import { preencherRdapNegocios } from "@/lib/rdap";

export const esquemaNovaCaptura = z.discriminatedUnion("canal", [
  z.object({ canal: z.literal("MAPS"), fonte: z.enum(["scraper", "places"]).optional(), modo: z.enum(["texto", "mapa"]), queries: z.array(z.string().trim().min(2).max(200)).max(50).optional(), nichos: z.array(z.string().trim().min(2).max(100)).max(15).optional(), areas: z.array(z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), raio_m: z.number().int().min(500).max(50_000), rotulo: z.string().max(120).optional() })).max(5).optional(), cidade: z.string().trim().max(120).optional(), limite: z.number().int().min(1).max(200).default(30) }),
  z.object({ canal: z.literal("INSTAGRAM"), postUrl: z.string().url().max(500), nichoAlvo: z.string().trim().max(100).optional(), limite: z.number().int().min(1).max(500).default(200) }),
]);

export type NovaCaptura = z.infer<typeof esquemaNovaCaptura>;

export function resumirCaptura(captura: { id: string; canal: string; fonte: string | null; parametros: string; status: string; etapa: string | null; mensagem: string | null; progressoAtual: number; progressoTotal: number; capturados: number; qualificados: number; importados: number; descartados: number; resultados: string; checkpoints?: string | null; metricasAreas?: string | null; rdapPendente?: boolean; rdapLeaseEm?: Date | null; criadoEm: Date; atualizadoEm: Date; iniciadoEm: Date | null; finalizadoEm: Date | null }) {
  let parametros: Record<string, unknown> = {};
  let resultados: z.infer<typeof esquemaResultadoPersistido>[] = [];
  try { parametros = JSON.parse(captura.parametros); } catch { /* registro antigo */ }
  try { resultados = z.array(esquemaResultadoPersistido).parse(JSON.parse(captura.resultados)); } catch { /* registro antigo ou inválido */ }
  const { checkpoints: _checkpoints, metricasAreas: _metricasAreas, rdapPendente: _rdapPendente, rdapLeaseEm: _rdapLeaseEm, ...publica } = captura;
  return { ...publica, parametros, resultados, criadoEm: captura.criadoEm.toISOString(), atualizadoEm: captura.atualizadoEm.toISOString(), iniciadoEm: captura.iniciadoEm?.toISOString() ?? null, finalizadoEm: captura.finalizadoEm?.toISOString() ?? null };
}

export async function criarCaptura(usuarioId: string, entrada: NovaCaptura) {
  const emAndamento = await db.buscaCaptura.findFirst({ where: { usuarioId, status: { in: ["FILA", "BUSCANDO"] } }, orderBy: { criadoEm: "desc" } });
  if (emAndamento) return { captura: resumirCaptura(emAndamento), jaExistia: true };
  const provedor = await ativo("rastro");
  const fonte = entrada.canal === "MAPS" ? entrada.fonte ?? String(provedor?.valores.fonte ?? "scraper") : "instagram";
  const parametros = { ...entrada };
  const captura = await db.buscaCaptura.create({
    data: { usuarioId, canal: entrada.canal, fonte, parametros: JSON.stringify(parametros), status: "FILA", etapa: "aguardando", mensagem: "Aguardando o serviço de captura.", resultados: "[]" },
  });
  enrich({ capture_id: logId(captura.id), channel: captura.canal, capture_status: 'FILA' });
  return { captura: resumirCaptura(captura), jaExistia: false };
}

type CapturaResumida = ReturnType<typeof resumirCaptura>;
// Só recupera vínculos antigos quando um identificador exato encontra um único negócio.
async function resolverVinculos(captura: CapturaResumida) {
  const ids = captura.resultados.flatMap((r) => r.negocioId ? [r.negocioId] : []);
  const places = captura.resultados.flatMap((r) => !r.negocioId && r.placeId ? [r.placeId] : []);
  const instagrams = captura.resultados.flatMap((r) => !r.negocioId && r.instagram ? [r.instagram] : []);
  if (!ids.length && !places.length && !instagrams.length) return captura;
  const negocios = await db.negocio.findMany({
    where: { OR: [{ id: { in: ids } }, { placeId: { in: places } }, { instagram: { in: instagrams } }] },
    select: { id: true, placeId: true, instagram: true },
  });
  return { ...captura, resultados: captura.resultados.map((lead) => {
    const candidatos = negocios.filter((n) => lead.negocioId ? n.id === lead.negocioId :
      lead.placeId ? n.placeId === lead.placeId : !!lead.instagram && n.instagram === lead.instagram);
    return { ...lead, negocioId: candidatos.length === 1 ? candidatos[0].id : undefined };
  }) };
}

export function buscarCapturas(usuarioId: string, id: string): Promise<CapturaResumida | null>;
export function buscarCapturas(usuarioId: string): Promise<CapturaResumida[]>;
export function buscarCapturas(usuarioId: string, id?: string): Promise<CapturaResumida | CapturaResumida[] | null>;
export async function buscarCapturas(usuarioId: string, id?: string) {
  if (id) {
    const captura = await db.buscaCaptura.findFirst({ where: { id, usuarioId } });
    return captura ? resolverVinculos(resumirCaptura(captura)) : null;
  }
  const lista = await db.buscaCaptura.findMany({ where: { usuarioId }, orderBy: { criadoEm: "desc" }, take: 20 });
  return Promise.all(lista.map((captura) => resolverVinculos(resumirCaptura(captura))));
}

export async function excluirCaptura(usuarioId: string, id: string) {
  const resultado = await db.buscaCaptura.deleteMany({
    where: { id, usuarioId, status: { notIn: ["FILA", "BUSCANDO"] } },
  });
  if (resultado.count) return { removida: true as const };

  const existente = await db.buscaCaptura.findFirst({ where: { id, usuarioId }, select: { status: true } });
  if (!existente) return { naoEncontrada: true as const };
  return { emAndamento: true as const };
}

export async function excluirLeadsCaptura(usuarioId: string, id: string, indices: number[]) {
  return db.$transaction(async (tx) => {
    const captura = await tx.buscaCaptura.findFirst({ where: { id, usuarioId } });
    if (!captura) return { naoEncontrada: true as const };
    if (captura.status === "FILA" || captura.status === "BUSCANDO") return { emAndamento: true as const };

    const resumo = resumirCaptura(captura);
    const unicos = [...new Set(indices)].sort((a, b) => a - b);
    if (!unicos.length || unicos.some((i) => i >= resumo.resultados.length)) return { indicesInvalidos: true as const };

    const removidos = new Set(unicos);
    const resultados = resumo.resultados.filter((_, indice) => !removidos.has(indice));
    const alteracao = await tx.buscaCaptura.updateMany({
      where: { id, usuarioId, status: { notIn: ["FILA", "BUSCANDO"] } },
      data: { resultados: JSON.stringify(resultados), qualificados: Math.max(0, captura.qualificados - unicos.length) },
    });
    if (!alteracao.count) return { naoEncontrada: true as const };
    const atualizada = await tx.buscaCaptura.findFirst({ where: { id, usuarioId } });
    return atualizada ? { captura: resumirCaptura(atualizada), removidos: unicos.length } : { naoEncontrada: true as const };
  });
}

function resposta(status: number, payload: Record<string, unknown> = {}) {
  return NextResponse.json(payload, { status, headers: { "cache-control": "no-store" } });
}

export function autorizadoCaptura(req: Request) {
  const esperado = process.env.CAPTURA_TOKEN || process.env.RASTRO_TOKEN || "";
  const recebido = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!esperado || esperado.length !== recebido.length) return false;
  return timingSafeEqual(Buffer.from(esperado), Buffer.from(recebido));
}

export function naoAutorizadoCaptura() {
  return resposta(401, { ok: false, mensagem: "Serviço de captura não autorizado." });
}

export async function reivindicarCaptura() {
  const agora = new Date();
  const limite = new Date(agora.getTime() - 30 * 60_000);
  await db.buscaCaptura.updateMany({
    where: { status: "BUSCANDO", heartbeatEm: { lt: limite }, OR: [{ tentativas: { lt: 3 } }, { checkpoints: { not: null }, tentativas: { lt: 6 } }] },
    data: { status: "FILA", etapa: "retomada", mensagem: "Retomada depois de uma interrupção do serviço.", heartbeatEm: null },
  });
  await db.buscaCaptura.updateMany({
    where: { status: "BUSCANDO", heartbeatEm: { lt: limite }, OR: [{ tentativas: { gte: 3 }, checkpoints: null }, { tentativas: { gte: 6 } }] },
    data: { status: "ERRO", etapa: "interrompida", mensagem: "O serviço foi interrompido três vezes. Confira a sessão ou a conexão e tente outra busca.", finalizadoEm: agora },
  });
  const captura = await db.buscaCaptura.findFirst({ where: { status: "FILA" }, orderBy: { criadoEm: "asc" } });
  if (!captura) return null;
  const reivindicada = await db.buscaCaptura.updateMany({ where: { id: captura.id, status: "FILA" }, data: { status: "BUSCANDO", etapa: "iniciando", mensagem: "A captura começou.", iniciadoEm: agora, heartbeatEm: agora, tentativas: { increment: 1 } } });
  if (!reivindicada.count) return null;
  const [trabalho, provider] = await Promise.all([
    db.buscaCaptura.findUniqueOrThrow({ where: { id: captura.id } }),
    ativo("rastro"),
  ]);
  let entrada: Record<string, unknown> = {};
  try { entrada = JSON.parse(trabalho.parametros); } catch { /* a validação da criação impede isso */ }
  const config = provider?.valores ?? {};
  enrich({ capture_id: logId(trabalho.id), channel: trabalho.canal, capture_status: 'BUSCANDO', force_keep: true });
  return {
    id: trabalho.id,
    canal: trabalho.canal,
    entrada,
    tentativa: trabalho.tentativas,
    checkpoints: trabalho.checkpoints ? JSON.parse(trabalho.checkpoints) : {},
    config: { fonte: trabalho.fonte ?? config.fonte ?? "scraper", placesApiKey: config.placesApiKey, proxies: config.proxies },
  };
}

export async function atualizarProgresso(id: string, dados: Record<string, unknown>) {
  const tentativa = z.number().int().positive().parse(dados.tentativa);
  if (dados.checkpoint !== undefined) {
    const cp = esquemaCheckpoint.parse(dados.checkpoint);
    return db.$transaction(async (tx) => {
      const atual = await tx.buscaCaptura.findFirst({ where: { id, status: "BUSCANDO", tentativas: tentativa } });
      if (!atual) return { count: 0 };
      const entrada = JSON.parse(atual.parametros);
      if (atual.canal !== "MAPS" || entrada.modo !== "mapa" || !entrada.areas?.[cp.indice]) throw new Error("Área inválida");
      if (cp.areaId !== "area-" + String(cp.indice)) throw new Error("Identidade inválida");
      const checkpoints: Record<string, Checkpoint> = JSON.parse(atual.checkpoints ?? "{}");
      const anterior = checkpoints[cp.areaId];
      if (anterior && JSON.stringify(anterior) === JSON.stringify(cp)) return { count: 1 };
      if (anterior?.estado === "concluida" || anterior?.estado === "falhou" || anterior?.estado === "ignorada") throw new Error("Área finalizada");
      const esperado = anterior?.tentativas ?? 0;
      if (cp.estado === "ignorada" ? cp.tentativas !== esperado : cp.estado === "executando" ? cp.tentativas !== esperado + 1 : cp.tentativas !== esperado || anterior?.estado !== "executando") throw new Error("Transição inválida");
      if (cp.metricas && cp.metricas.limiteDeAnalise > Math.floor(750 / entrada.areas.length) + Number(cp.indice < 750 % entrada.areas.length)) throw new Error("Orçamento de análise excedido");
      if (cp.estado === "executando" && tentativa > 3) throw new Error("Captura em finalização");
      checkpoints[cp.areaId] = cp;
      return tx.buscaCaptura.updateMany({ where: { id, status: "BUSCANDO", tentativas: tentativa, checkpoints: atual.checkpoints }, data: { checkpoints: JSON.stringify(checkpoints), heartbeatEm: new Date() } });
    });
  }
  return db.buscaCaptura.updateMany({ where: { id, status: "BUSCANDO", tentativas: tentativa }, data: {
    etapa: typeof dados.etapa === "string" ? dados.etapa.slice(0, 80) : undefined,
    mensagem: typeof dados.mensagem === "string" ? dados.mensagem.slice(0, 500) : undefined,
    progressoAtual: Number.isFinite(dados.progressoAtual) ? Math.max(0, Math.floor(Number(dados.progressoAtual))) : undefined,
    progressoTotal: Number.isFinite(dados.progressoTotal) ? Math.max(0, Math.floor(Number(dados.progressoTotal))) : undefined,
    capturados: Number.isFinite(dados.capturados) ? Math.max(0, Math.floor(Number(dados.capturados))) : undefined,
    heartbeatEm: new Date(),
  } });
}


export async function concluirCaptura(id: string, dados: Record<string, unknown>) {
  const tentativa = z.number().int().positive().parse(dados.tentativa);
  return db.$transaction(async (tx) => {
  // A atualização adquire a posse da linha durante toda a importação.
  const posse = await tx.buscaCaptura.updateMany({ where: { id, status: "BUSCANDO", tentativas: tentativa }, data: { heartbeatEm: new Date() } });
  if (!posse.count) {
    const anterior = await tx.buscaCaptura.findFirst({ where: { id, status: "CONCLUIDA", tentativas: tentativa } });
    return { achou: !!anterior, importados: anterior?.importados ?? 0, resultados: [] as Record<string, unknown>[] };
  }
  const entradas = z.array(esquemaResultado).max(500).parse(dados.resultados ?? []);
  const autor = { agente: "CAPTURA", agenteNome: "LeadTrack" };
  const saida: Record<string, unknown>[] = [];
  let importados = 0;
  for (const lead of entradas) {
    if (lead.prioridade === "descartado") continue;
    const observacoesInstagram = lead.origem === "instagram" ? [
      lead.biografia ? `Bio: ${lead.biografia}` : "",
      lead.prioridade ? `Prioridade: ${lead.prioridade}` : "",
      lead.justificativa ? `Qualificação: ${lead.justificativa}` : "",
      lead.sugestaoDm ? `Sugestão de DM: ${lead.sugestaoDm}` : "",
      lead.seguidores ? `Seguidores: ${lead.seguidores}` : "",
      lead.comentarios?.length ? `Comentários no post:\n${lead.comentarios.join("\n")}` : "",
    ].filter(Boolean).join("\n").slice(0, 3900) : null;
    const negocio = await criarNegocio({
      nome: lead.nome,
      telefone: lead.telefone ?? null,
      whatsapp: normalizarNumero(lead.whatsapp ?? lead.telefone ?? null),
      cidade: lead.cidade ?? null,
      categoria: lead.categoria ?? null,
      endereco: lead.endereco ?? null,
      site: lead.site ?? null,
      instagram: lead.instagram ?? null,
      nota: lead.nota ?? null,
      avaliacoes: lead.avaliacoes ?? null,
      linkMaps: lead.linkMaps ?? null,
      placeId: lead.placeId ?? null,
      origem: lead.origem === "instagram" ? "instagram" : "leadtrack",
      observacoes: observacoesInstagram,
      siteStatus: lead.siteStatus ?? null,
      siteProblemas: lead.siteProblemas ?? null,
      siteChecklist: lead.siteChecklist ? JSON.stringify(lead.siteChecklist) : null,
      score: lead.score ?? null,
    }, autor, tx);
    if (negocio.novo) {
      importados += 1;
      await registrarEvento({ negocioId: negocio.negocio.id, ...autor, tipo: "BUSCA", texto: lead.origem === "instagram" ? `Lead capturado dos comentários do Instagram${lead.instagram ? ` (${lead.instagram})` : ""}.` : `Lead qualificado pelo LeadTrack: ${lead.siteStatus === "sem_site" ? "sem site próprio identificado" : lead.siteStatus === "inconclusivo" ? "análise do site inconclusiva" : "site com problemas"}.` }, tx);
    } else if (lead.origem !== "instagram") {
      const siteAnterior = lead.site ? await tx.negocio.findUnique({
        where: { id: negocio.negocio.id }, select: { site: true },
      }) : null;
      await tx.negocio.update({ where: { id: negocio.negocio.id }, data: {
        nome: lead.nome,
        whatsapp: normalizarNumero(lead.whatsapp ?? lead.telefone ?? null) ?? undefined,
        telefone: lead.telefone || undefined,
        cidade: lead.cidade || undefined,
        categoria: lead.categoria || undefined,
        endereco: lead.endereco || undefined,
        site: lead.site || undefined,
        ...(lead.site && lead.site !== siteAnterior?.site ? { rdapNomeResponsavel: null, rdapEmailResponsavel: null, rdapConsultadoEm: null, rdapStatus: null } : {}),
        instagram: lead.instagram || undefined,
        nota: lead.nota ?? undefined,
        avaliacoes: lead.avaliacoes ?? undefined,
        linkMaps: lead.linkMaps || undefined,
        siteStatus: lead.siteStatus ?? undefined,
        siteProblemas: lead.siteProblemas === undefined ? undefined : lead.siteProblemas,
        siteChecklist: lead.siteChecklist === undefined ? undefined : lead.siteChecklist === null ? null : JSON.stringify(lead.siteChecklist),
        score: lead.score === undefined ? undefined : lead.score,
      } });
    }
    saida.push({ ...lead, negocioId: negocio.negocio.id, novo: negocio.novo });
  }
  const metrics = {
    capturados: Math.max(0, Math.floor(Number(dados.capturados) || 0)),
    qualificados: Math.max(0, Math.floor(dados.qualificados === undefined ? entradas.filter((lead) => lead.prioridade !== "descartado").length : Number(dados.qualificados) || 0)),
    importados,
    descartados: Math.max(0, Math.floor(Number(dados.descartados) || 0)),
  };
  const aviso = typeof dados.aviso === "string" && dados.aviso ? dados.aviso.slice(0, 450) : null;
  const metricasAreas = z.object({ duplicatas: z.number().int().nonnegative(), limiteDeAnalise: z.number().int().min(0).max(750) }).safeParse(dados);
  const mensagem = `${importados} lead(s) novo(s) na esteira. ${metrics.capturados} registro(s) capturado(s); ${metrics.qualificados} passaram pela qualificação.${aviso ? ` ${aviso}` : ""}`;
  await tx.buscaCaptura.update({ where: { id }, data: { status: "CONCLUIDA", etapa: "concluida", mensagem: mensagem.slice(0, 500), ...metrics, resultados: JSON.stringify(saida), metricasAreas: metricasAreas.success ? JSON.stringify(metricasAreas.data) : undefined, rdapPendente: saida.length > 0, rdapLeaseEm: null, heartbeatEm: new Date(), finalizadoEm: new Date() } });
  enrich({ capture_id: logId(id), capture_status: 'CONCLUIDA', ...metrics });
  return { achou: true, importados, resultados: saida };
  }, { timeout: 240_000, isolationLevel: "Serializable" });
}

export async function falharCaptura(id: string, mensagem: string, tentativa: number) {
  enrich({ capture_id: logId(id), capture_status: 'ERRO' });
  failure('capture.job', mensagem, 'capture_failed');
  return db.buscaCaptura.updateMany({ where: { id, status: "BUSCANDO", tentativas: tentativa }, data: { status: "ERRO", etapa: "erro", mensagem: mensagem.slice(0, 500), finalizadoEm: new Date(), heartbeatEm: new Date() } });
}


// O disparo de RDAP é recuperável mesmo se o processo cair após o commit da
// importação. O lease e a reserva por negócio em rdap.ts tornam replay seguro.
export async function processarRdapPendente(id?: string) {
  const limite = new Date(Date.now() - 30 * 60_000);
  const onde = { status: "CONCLUIDA", rdapPendente: true, OR: [{ rdapLeaseEm: null }, { rdapLeaseEm: { lt: limite } }] };
  const captura = await db.buscaCaptura.findFirst({ where: { ...onde, ...(id ? { id } : {}) }, orderBy: { finalizadoEm: "asc" } });
  if (!captura) return;
  const lease = new Date();
  const reservada = await db.buscaCaptura.updateMany({ where: { ...onde, id: captura.id }, data: { rdapLeaseEm: lease } });
  if (!reservada.count) return;
  const resultados = z.array(esquemaResultadoPersistido).parse(JSON.parse(captura.resultados));
  await preencherRdapNegocios(resultados.flatMap(r => r.negocioId ? [r.negocioId] : []));
  await db.buscaCaptura.updateMany({ where: { id: captura.id, rdapLeaseEm: lease }, data: { rdapPendente: false, rdapLeaseEm: null } });
}
