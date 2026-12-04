"use client";

import { AtSign, Check, Clock3, LoaderCircle, MapPin, Search, Star, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { MapaCaptura, type AreaCaptura } from "@/components/mapa-captura";

type ResultadoCaptura = {
  nome: string; telefone?: string | null; cidade?: string | null; categoria?: string | null; endereco?: string | null;
  site?: string | null; instagram?: string | null; nota?: number | null; avaliacoes?: number | null; placeId?: string | null;
  siteStatus?: string | null; siteProblemas?: string | null; score?: number | null; prioridade?: string | null;
  justificativa?: string | null; sugestaoDm?: string | null; seguidores?: number | null; biografia?: string | null;
  comentarios?: string[]; negocioId?: string; novo?: boolean;
};
type Captura = {
  id: string; canal: string; fonte: string | null; parametros: Record<string, unknown>;
  status: string; etapa: string | null; mensagem: string | null;
  progressoAtual: number; progressoTotal: number; capturados: number; qualificados: number; importados: number; descartados: number;
  resultados: ResultadoCaptura[]; criadoEm: string; atualizadoEm: string;
};

const SUGESTOES = ["barbearia", "clínica de estética", "pet shop", "dentista", "advogado", "nutricionista", "academia", "restaurante"];
const CATALOGO_NICHOS = {
  "Saúde e bem-estar": ["clínica de estética", "dentista", "fisioterapeuta", "nutricionista", "psicólogo", "academia"],
  "Casa e serviços": ["advogado", "arquiteto", "imobiliária", "oficina mecânica", "eletricista", "encanador"],
  "Comércio e alimentação": ["barbearia", "pet shop", "restaurante", "salão de beleza", "cafeteria", "loja de roupas"],
} as const;
const normalizarNicho = (valor: string) => valor.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
const emAndamento = (x?: Captura | null) => x?.status === "FILA" || x?.status === "BUSCANDO";

function dataCurta(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

function rotuloCaptura(captura: Captura) {
  if (captura.canal === "INSTAGRAM") return String(captura.parametros.postUrl ?? "Instagram");
  const consultas = captura.parametros.queries;
  if (Array.isArray(consultas) && consultas.length) return `${String(consultas[0])}${consultas.length > 1 ? ` +${consultas.length - 1}` : ""}`;
  const nichos = captura.parametros.nichos;
  if (Array.isArray(nichos) && nichos.length) return `${nichos.slice(0, 2).map(String).join(", ")}${nichos.length > 2 ? ` +${nichos.length - 2}` : ""} · áreas no mapa`;
  return captura.fonte === "places" ? "Google Places" : "Google Maps";
}

function CartaoLead({ lead, canal, indice, selecionado, aoSelecionar }: { lead: ResultadoCaptura; canal: Captura["canal"]; indice?: number; selecionado?: boolean; aoSelecionar?: (indice: number, selecionado: boolean) => void }) {
  return (
    <li className="caixa caixa-viva relative isolate flex min-w-0 flex-col p-4 focus-within:ring-2 focus-within:ring-acao sm:p-5">
      {aoSelecionar && indice != null && <label className="relative z-10 mb-3 flex w-fit cursor-pointer items-center gap-2 text-[12px] text-tinta-3"><input type="checkbox" checked={!!selecionado} onChange={(e) => aoSelecionar(indice, e.target.checked)} aria-label={`Selecionar ${lead.nome}`} className="h-4 w-4 accent-[var(--acao)]" />Selecionar lead</label>}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="display text-[17px] leading-snug">{lead.negocioId ? <Link href={`/negocios/${encodeURIComponent(lead.negocioId)}`} className="hover:text-acao focus-visible:outline-none after:absolute after:inset-0 after:z-0 after:rounded-xl" aria-label={`Abrir ficha de ${lead.nome}`}>{lead.nome}</Link> : lead.nome}</p>
          <p className="mt-1 truncate text-[13px] text-tinta-3">{lead.categoria || lead.cidade || "Lead capturado"}</p>
        </div>
        {lead.nota != null && <span className="num inline-flex shrink-0 items-center gap-1 rounded-full bg-rebaixo px-2 py-1 text-[13px]"><Star className="h-3.5 w-3.5 fill-current text-alerta" />{lead.nota.toLocaleString("pt-BR")}</span>}
      </div>
      {lead.endereco && <p className="mt-3 line-clamp-2 text-[13px] text-tinta-2">{lead.endereco}</p>}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {canal === "MAPS" && <span className={`selo ${lead.siteStatus === "sem_site" ? "selo-ok" : "selo-alerta"}`}>{lead.siteStatus === "sem_site" ? "sem site" : "site com problemas"}</span>}
        {lead.prioridade && <span className={`selo ${lead.prioridade === "alta" ? "selo-ok" : ""}`}>prioridade {lead.prioridade}</span>}
        {lead.score != null && <span className="selo">score {lead.score}</span>}
        {lead.novo === false && <span className="selo">já estava na esteira</span>}
      </div>
      {lead.siteProblemas && <p className="mt-3 line-clamp-3 text-[12px] text-tinta-3">{lead.siteProblemas}</p>}
      {lead.justificativa && <p className="mt-3 line-clamp-3 text-[13px] text-tinta-2">{lead.justificativa}</p>}
      {canal === "INSTAGRAM" && lead.biografia && <p className="mt-3 line-clamp-3 text-[12px] text-tinta-3">{lead.biografia}{lead.seguidores != null ? ` · ${lead.seguidores.toLocaleString("pt-BR")} seguidores` : ""}</p>}
      {canal === "INSTAGRAM" && lead.sugestaoDm && <div className="mt-3 rounded-lg bg-acao-suave p-3"><p className="text-[11px] font-semibold uppercase tracking-wide text-acao">Sugestão de primeira DM</p><p className="mt-1 text-[13px] text-tinta-2">{lead.sugestaoDm}</p></div>}
      {!lead.negocioId && <p className="mt-3 text-[12px] text-tinta-3">Negócio sem vínculo ou removido da esteira.</p>}
      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        {lead.negocioId && <Link className="btn btn-linha btn-sm relative z-10" href={`/negocios/${encodeURIComponent(lead.negocioId)}`}><Check className="h-3.5 w-3.5 text-ok" /> Abrir na esteira</Link>}
        {lead.instagram && <a className="btn btn-linha btn-sm relative z-10" href={lead.instagram} target="_blank" rel="noreferrer"><AtSign className="h-3.5 w-3.5" /> Instagram</a>}
        {lead.site && <a className="btn btn-linha btn-sm relative z-10" href={lead.site} target="_blank" rel="noreferrer">Site</a>}
      </div>
    </li>
  );
}

function PainelCaptura({ captura, editavel = false, selecionados = [], aoSelecionar, aoSelecionarTodos, aoExcluirLeads, aoExcluirBusca, excluindoLeads = false, excluindoBusca = false }: {
  captura: Captura;
  editavel?: boolean;
  selecionados?: number[];
  aoSelecionar?: (indice: number, selecionado: boolean) => void;
  aoSelecionarTodos?: () => void;
  aoExcluirLeads?: () => void;
  aoExcluirBusca?: () => void;
  excluindoLeads?: boolean;
  excluindoBusca?: boolean;
}) {
  const percentual = captura.progressoTotal ? Math.min(100, Math.round(captura.progressoAtual / captura.progressoTotal * 100)) : null;
  const ativa = emAndamento(captura);
  const todosSelecionados = captura.resultados.length > 0 && selecionados.length === captura.resultados.length;

  return (
    <section className="mt-7" aria-live="polite">
      <div className="caixa p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0"><div className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${ativa ? "animate-pulse bg-info" : captura.status === "CONCLUIDA" ? "bg-ok" : captura.status === "ERRO" ? "bg-erro" : "bg-linha-forte"}`} /><h3 className="display text-[17px]">{ativa ? captura.mensagem || "Captura em andamento" : captura.status === "CONCLUIDA" ? "Captura concluída" : captura.status === "ERRO" ? "A captura encontrou um problema" : "Captura"}</h3></div><p className="mt-1 text-[12px] text-tinta-3">{dataCurta(captura.criadoEm)} · {captura.canal === "MAPS" ? `Google Maps · ${captura.fonte ?? "scraper"}` : "Instagram"}</p></div>
          {ativa ? <LoaderCircle className="h-5 w-5 animate-spin text-info" /> : aoExcluirBusca && <button type="button" onClick={aoExcluirBusca} disabled={excluindoBusca} className="btn btn-linha btn-sm text-erro disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" />{excluindoBusca ? "Excluindo…" : "Excluir busca"}</button>}
        </div>
        {ativa && <div className="mt-4"><div className="h-1.5 overflow-hidden rounded-full bg-rebaixo"><div className="h-full rounded-full bg-ok transition-all" style={{ width: `${percentual ?? 8}%` }} /></div><div className="mt-2 flex justify-between text-[12px] text-tinta-3"><span>{captura.etapa ?? "Na fila"}</span><span>{captura.progressoTotal ? `${captura.progressoAtual}/${captura.progressoTotal}` : "Acompanhe nesta tela ou volte depois"}</span></div></div>}
        {!ativa && <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{[["Capturados", captura.capturados], ["Qualificados", captura.qualificados], ["Na esteira", captura.importados], ["Descartados", captura.descartados]].map(([label, value]) => <div key={String(label)} className="rounded-lg bg-fundo px-3 py-2"><p className="text-[11px] text-tinta-3">{label}</p><p className="num mt-0.5 text-[17px] font-semibold">{value}</p></div>)}</div>}
        {!ativa && captura.mensagem && <p className={`mt-3 text-[13px] ${captura.status === "ERRO" ? "text-erro" : "text-tinta-2"}`}>{captura.mensagem}</p>}
        {editavel && <p className="mt-3 text-[12px] text-tinta-3">Excluir leads daqui não remove negócios que já foram enviados para a esteira.</p>}
      </div>
      {captura.resultados.length > 0 ? <>
        <div className="mb-3 mt-6 flex flex-wrap items-center justify-between gap-3"><div><h3 className="display text-[18px]">Leads qualificados</h3><p className="mt-1 text-[12px] text-tinta-3">ordenados pela prioridade</p></div>{editavel && <div className="flex flex-wrap items-center gap-3"><label className="flex cursor-pointer items-center gap-2 text-[12px] text-tinta-3"><input type="checkbox" checked={todosSelecionados} onChange={aoSelecionarTodos} className="h-4 w-4 accent-[var(--acao)]" />Selecionar todos</label>{selecionados.length > 0 && <button type="button" onClick={aoExcluirLeads} disabled={excluindoLeads} className="btn btn-linha btn-sm text-erro disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" />{excluindoLeads ? "Excluindo…" : `Excluir selecionados (${selecionados.length})`}</button>}</div>}</div>
        <ul className="grid gap-3 sm:grid-cols-2">{captura.resultados.map((lead, i) => <CartaoLead key={`${lead.placeId ?? lead.instagram ?? lead.nome}-${i}`} lead={lead} canal={captura.canal} indice={i} selecionado={selecionados.includes(i)} aoSelecionar={editavel ? aoSelecionar : undefined} />)}</ul>
      </> : <div className="caixa mt-5 border-dashed p-5 text-[13px] text-tinta-3">Nenhum lead salvo nesta busca.</div>}
    </section>
  );
}

export function CapturaLeads({ iniciais, fonteInicial, temSessao, temIa }: { iniciais: Captura[]; fonteInicial: string; temSessao: boolean; temIa: boolean }) {
  const [historico, setHistorico] = useState(iniciais);
  const [selecionadaId, setSelecionadaId] = useState(iniciais[0]?.id ?? "");
  const [aba, setAba] = useState<"nova" | "historico">("nova");
  const [selecionados, setSelecionados] = useState<number[]>([]);
  const [excluindoId, setExcluindoId] = useState("");
  const [excluindoLeads, setExcluindoLeads] = useState(false);
  const [modo, setModo] = useState<"texto" | "mapa">("texto");
  const [canal, setCanal] = useState<"MAPS" | "INSTAGRAM">("MAPS");
  const [fonte, setFonte] = useState(fonteInicial === "places" ? "places" : "scraper");
  const [queries, setQueries] = useState("");
  const [cidade, setCidade] = useState("");
  const [limite, setLimite] = useState("30");
  const [nichos, setNichos] = useState<string[]>([]);
  const [nichoNovo, setNichoNovo] = useState("");
  const [filtroNicho, setFiltroNicho] = useState("");
  const [areas, setAreas] = useState<AreaCaptura[]>([]);
  const [raio, setRaio] = useState("5000");
  const [postUrl, setPostUrl] = useState("");
  const [nichoAlvo, setNichoAlvo] = useState("");
  const [arquivoSessao, setArquivoSessao] = useState<File | null>(null);
  const [temSessaoAtual, setTemSessaoAtual] = useState(temSessao);
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState("");

  const selecionada = historico.find((x) => x.id === selecionadaId) ?? historico[0] ?? null;
  const ativa = historico.find(emAndamento) ?? null;

  useEffect(() => {
    if (!ativa) return;
    let vivo = true;
    let timer: ReturnType<typeof setTimeout>;
    const atualizar = async () => {
      try {
        const r = await fetch(`/api/captura?id=${encodeURIComponent(ativa.id)}`, { cache: "no-store" });
        const d = await r.json() as { capturas?: Captura | null };
        if (vivo && d.capturas) setHistorico((lista) => lista.map((x) => x.id === d.capturas!.id ? d.capturas! : x));
      } catch { /* uma próxima consulta recupera a falha temporária */ }
      if (vivo) timer = setTimeout(atualizar, 2200);
    };
    timer = setTimeout(atualizar, 800);
    return () => { vivo = false; clearTimeout(timer); };
  }, [ativa?.id, ativa?.status]);

  function adicionarArea(lat: number, lng: number) {
    if (areas.length >= 5) { setMensagem("Cada captura aceita até cinco áreas."); return; }
    const raioM = Math.max(500, Math.min(50_000, Number(raio) || 5000));
    setAreas((atual) => [...atual, { id: crypto.randomUUID(), lat, lng, raio_m: raioM, rotulo: `${lat.toFixed(4)}, ${lng.toFixed(4)}` }]);
    setMensagem("");
  }

  function adicionarNicho(value: string) {
    const novo = value.trim();
    if (!novo) return;
    if (nichos.length >= 15) { setMensagem("Cada captura aceita até quinze nichos."); return; }
    if (!nichos.some((x) => normalizarNicho(x) === normalizarNicho(novo))) setNichos((atual) => [...atual, novo]);
    setNichoNovo("");
    setMensagem("");
  }

  async function subirSessao() {
    if (!arquivoSessao) return;
    setEnviando(true); setMensagem("");
    try {
      const form = new FormData(); form.set("sessao", arquivoSessao);
      const r = await fetch("/api/captura/sessao", { method: "POST", body: form });
      const data = await r.json() as { ok?: boolean; mensagem?: string };
      if (!r.ok) throw new Error(data.mensagem ?? "Não foi possível enviar a sessão.");
      setTemSessaoAtual(true); setArquivoSessao(null); setMensagem(data.mensagem ?? "Sessão salva.");
    } catch (e) { setMensagem(e instanceof Error ? e.message : "Não foi possível enviar a sessão."); }
    finally { setEnviando(false); }
  }

  async function iniciar() {
    setEnviando(true); setMensagem("");
    try {
      let entrada: Record<string, unknown>;
      if (canal === "INSTAGRAM") {
        entrada = { canal, postUrl, nichoAlvo, limite: Math.min(500, Math.max(1, Number(limite) || 200)) };
      } else if (modo === "texto") {
        const lista = queries.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
        entrada = { canal, modo, fonte, queries: lista, cidade: cidade.trim() || undefined, limite: Math.min(200, Math.max(1, Number(limite) || 30)) };
      } else {
        entrada = { canal, modo, fonte, nichos, areas: areas.map(({ lat, lng, raio_m, rotulo }) => ({ lat, lng, raio_m, rotulo })), cidade: cidade.trim() || undefined, limite: Math.min(200, Math.max(1, Number(limite) || 30)) };
      }
      const r = await fetch("/api/captura", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(entrada) });
      const data = await r.json() as { ok?: boolean; mensagem?: string; captura?: Captura };
      if (!r.ok || !data.captura) throw new Error(data.mensagem ?? "Não foi possível iniciar a captura.");
      setHistorico((list) => [data.captura!, ...list.filter((x) => x.id !== data.captura!.id)]);
      setSelecionadaId(data.captura.id);
      setSelecionados([]);
      setAba("nova");
      setMensagem("");
    } catch (e) { setMensagem(e instanceof Error ? e.message : "Confira os dados da captura."); }
    finally { setEnviando(false); }
  }

  const podeIniciar = !ativa && !enviando && (canal === "MAPS"
    ? modo === "texto" ? queries.split(/\r?\n/).some((x) => x.trim().length >= 2) : nichos.length > 0 && areas.length > 0
    : postUrl.trim().length > 0 && temSessaoAtual && temIa);

  function selecionarLead(indice: number, marcado: boolean) {
    setSelecionados((atuais) => marcado ? [...new Set([...atuais, indice])] : atuais.filter((x) => x !== indice));
  }

  function selecionarTodos() {
    if (!selecionada) return;
    setSelecionados((atuais) => atuais.length === selecionada.resultados.length ? [] : selecionada.resultados.map((_, indice) => indice));
  }

  async function excluirBusca(captura: Captura) {
    if (emAndamento(captura) || excluindoId) return;
    const quantidade = captura.resultados.length;
    const confirma = window.confirm(`Excluir esta busca e seus ${quantidade} ${quantidade === 1 ? "resultado" : "resultados"}? Os negócios já enviados para a esteira serão preservados.`);
    if (!confirma) return;

    setExcluindoId(captura.id);
    setMensagem("");
    try {
      const resposta = await fetch(`/api/captura?id=${encodeURIComponent(captura.id)}`, { method: "DELETE" });
      const dados = await resposta.json() as { mensagem?: string };
      if (!resposta.ok) throw new Error(dados.mensagem ?? "Não foi possível excluir a busca.");
      const restante = historico.filter((x) => x.id !== captura.id);
      setHistorico(restante);
      if (selecionadaId === captura.id) setSelecionadaId(restante[0]?.id ?? "");
      setSelecionados([]);
      setMensagem("Busca removida do histórico. Os negócios enviados à esteira foram preservados.");
    } catch (e) { setMensagem(e instanceof Error ? e.message : "Não foi possível excluir a busca."); }
    finally { setExcluindoId(""); }
  }

  async function excluirLeads() {
    if (!selecionada || !selecionados.length || excluindoLeads) return;
    const quantidade = selecionados.length;
    const confirma = window.confirm(`Remover ${quantidade} ${quantidade === 1 ? "lead" : "leads"} desta busca? Negócios já enviados para a esteira serão preservados.`);
    if (!confirma) return;

    setExcluindoLeads(true);
    setMensagem("");
    try {
      const resposta = await fetch("/api/captura", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: selecionada.id, indices: selecionados }) });
      const dados = await resposta.json() as { mensagem?: string; captura?: Captura };
      if (!resposta.ok || !dados.captura) throw new Error(dados.mensagem ?? "Não foi possível remover os leads.");
      setHistorico((lista) => lista.map((item) => item.id === dados.captura!.id ? dados.captura! : item));
      setSelecionados([]);
      setMensagem(`${quantidade} ${quantidade === 1 ? "lead removido" : "leads removidos"} desta busca. Os negócios enviados à esteira foram preservados.`);
    } catch (e) { setMensagem(e instanceof Error ? e.message : "Não foi possível remover os leads."); }
    finally { setExcluindoLeads(false); }
  }

  return (
    <div>
      <div className="mb-6 inline-flex rounded-full border border-linha bg-superficie p-1 text-[13px] font-semibold" role="tablist" aria-label="Área da captura">
        <button type="button" role="tab" aria-selected={aba === "nova"} aria-controls="painel-captura-nova" onClick={() => { setAba("nova"); setSelecionadaId(ativa?.id ?? historico[0]?.id ?? ""); setSelecionados([]); }} className={`rounded-full px-4 py-2 ${aba === "nova" ? "bg-tinta text-fundo" : "text-tinta-3 hover:text-tinta"}`}>Nova captura</button>
        <button type="button" role="tab" aria-selected={aba === "historico"} aria-controls="painel-captura-historico" onClick={() => { setAba("historico"); setSelecionados([]); }} className={`rounded-full px-4 py-2 ${aba === "historico" ? "bg-tinta text-fundo" : "text-tinta-3 hover:text-tinta"}`}>Histórico <span className="ml-1.5 rounded-full bg-fundo px-2 py-0.5 text-[11px]">{historico.length}</span></button>
      </div>

      {aba === "nova" && <section id="painel-captura-nova" role="tabpanel" className="min-w-0">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-full border border-linha bg-superficie p-1 text-[13px] font-semibold" role="tablist" aria-label="Canal de captura">
            <button type="button" role="tab" aria-selected={canal === "MAPS"} onClick={() => { setCanal("MAPS"); setMensagem(""); }} className={`rounded-full px-4 py-2 ${canal === "MAPS" ? "bg-tinta text-fundo" : "text-tinta-3 hover:text-tinta"}`}><MapPin className="mr-1.5 inline h-4 w-4" /> Google Maps</button>
            <button type="button" role="tab" aria-selected={canal === "INSTAGRAM"} onClick={() => { setCanal("INSTAGRAM"); setMensagem(""); }} className={`rounded-full px-4 py-2 ${canal === "INSTAGRAM" ? "bg-tinta text-fundo" : "text-tinta-3 hover:text-tinta"}`}><AtSign className="mr-1.5 inline h-4 w-4" /> Instagram</button>
          </div>
          {canal === "MAPS" && <label className="flex items-center gap-2 text-[13px] text-tinta-3">Fonte
            <select value={fonte} onChange={(e) => setFonte(e.target.value)} className="h-9 rounded-lg border border-linha bg-superficie px-2 text-tinta">
              <option value="scraper">Scraper gosom</option><option value="places">Google Places API</option>
            </select>
          </label>}
        </div>

        {canal === "MAPS" ? <>
          <div className="caixa p-5 sm:p-6">
            <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3">
              <div><h2 className="display text-[21px]">Encontre negócios que precisam de um site</h2><p className="mt-1 text-[14px] text-tinta-3">A captura confere nota, telefone e qualidade do site antes de importar.</p></div>
              <span className="selo">até 200 leads por busca</span>
            </div>
            <div className="mb-5 inline-flex rounded-full border border-linha bg-fundo p-1 text-[13px] font-semibold">
              <button type="button" onClick={() => setModo("texto")} className={`rounded-full px-3.5 py-1.5 ${modo === "texto" ? "bg-superficie text-tinta shadow-[var(--sombra)]" : "text-tinta-3"}`}>Nichos e cidades</button>
              <button type="button" onClick={() => setModo("mapa")} className={`rounded-full px-3.5 py-1.5 ${modo === "mapa" ? "bg-superficie text-tinta shadow-[var(--sombra)]" : "text-tinta-3"}`}>Áreas no mapa</button>
            </div>
            {modo === "texto" ? <>
              <label className="block text-[13px] font-semibold text-tinta-2" htmlFor="captura-queries">Uma busca por linha</label>
              <textarea id="captura-queries" rows={5} maxLength={10_000} value={queries} onChange={(e) => setQueries(e.target.value)} placeholder={'clínica de estética em Campinas\nbarbearia em Valinhos\ndentista em Jundiaí'} className="mt-2 w-full resize-y rounded-xl border border-linha bg-superficie px-4 py-3 text-[14px] outline-none placeholder:text-tinta-3 focus:border-foco" />
              <div className="mt-2 flex flex-wrap gap-2">{SUGESTOES.map((s) => <button key={s} type="button" onClick={() => setQueries((v) => `${v}${v.trim() ? "\n" : ""}${s}${cidade ? ` em ${cidade}` : ""}`)} className="rounded-full border border-dashed border-linha-forte px-3 py-1 text-[12px] text-tinta-3 hover:border-acao hover:text-tinta">+ {s}</button>)}</div>
            </> : <>
              <p className="mb-3 text-[13px] text-tinta-3">Escolha nichos e clique no mapa para marcar os centros e raios da busca.</p>
              <label className="mb-2 block text-[12px] font-semibold text-tinta-2" htmlFor="filtro-catalogo-nichos">Buscar no catálogo</label>
              <input id="filtro-catalogo-nichos" type="search" value={filtroNicho} onChange={(e) => setFiltroNicho(e.target.value)} placeholder="Ex.: clinica, pet shop…" className="mb-3 h-10 w-full rounded-lg border border-linha bg-superficie px-3 text-[13px] outline-none focus:border-foco" />
              <div className="mb-3 max-h-64 space-y-3 overflow-y-auto rounded-xl border border-linha bg-fundo p-3">{Object.entries(CATALOGO_NICHOS).map(([categoria, opcoes]) => {
                const visiveis = opcoes.filter((opcao) => normalizarNicho(opcao).includes(normalizarNicho(filtroNicho.trim())));
                if (!visiveis.length) return null;
                return <section key={categoria}><h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-tinta-3">{categoria}</h3><div className="flex flex-wrap gap-2">{visiveis.map((s) => {
                  const marcado = nichos.some((item) => normalizarNicho(item) === normalizarNicho(s));
                  return <button key={s} type="button" aria-pressed={marcado} disabled={!marcado && nichos.length >= 15} onClick={() => marcado ? setNichos((atual) => atual.filter((item) => normalizarNicho(item) !== normalizarNicho(s))) : adicionarNicho(s)} className={`rounded-full border px-3 py-1.5 text-[12px] disabled:cursor-not-allowed disabled:opacity-50 ${marcado ? "border-acao bg-acao-suave text-acao" : "border-linha text-tinta-3 hover:border-linha-forte"}`}>{marcado ? "✓ " : "+ "}{s}</button>;
                })}</div></section>;
              })}</div>
              <p className="mb-3 text-[12px] text-tinta-3">{nichos.length}/15 nichos selecionados</p>
              {nichos.length > 0 && <ul aria-label="Nichos selecionados" className="mb-3 flex flex-wrap gap-2">{nichos.map((nicho) => <li key={normalizarNicho(nicho)} className="flex items-center gap-2 rounded-lg border border-acao/30 bg-acao-suave px-3 py-1.5 text-[12px] text-acao">{nicho}<button type="button" aria-label={`Remover nicho ${nicho}`} onClick={() => setNichos((atual) => atual.filter((item) => normalizarNicho(item) !== normalizarNicho(nicho)))}>×</button></li>)}</ul>}
              <div className="mb-3 flex gap-2">
                <input value={nichoNovo} onChange={(e) => setNichoNovo(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); adicionarNicho(nichoNovo); } }} placeholder="Adicionar outro nicho" maxLength={100} className="h-10 min-w-0 flex-1 rounded-lg border border-linha bg-superficie px-3 text-[13px] outline-none focus:border-foco" />
                <button type="button" onClick={() => adicionarNicho(nichoNovo)} className="btn btn-linha btn-sm">Adicionar</button>
              </div>
              <div className="mb-3 flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-[13px] text-tinta-3">Raio de cada ponto
                  <select value={raio} onChange={(e) => setRaio(e.target.value)} className="h-9 rounded-lg border border-linha bg-superficie px-2 text-tinta"><option value="1000">1 km</option><option value="3000">3 km</option><option value="5000">5 km</option><option value="10000">10 km</option><option value="25000">25 km</option><option value="50000">50 km</option></select>
                </label>
                <span className="text-[12px] text-tinta-3">{areas.length}/5 áreas</span>
              </div>
              <MapaCaptura areas={areas} aoAdicionar={adicionarArea} />
              {areas.length > 0 && <ul className="mt-3 flex flex-wrap gap-2">{areas.map((area) => <li key={area.id} className="flex items-center gap-2 rounded-lg border border-linha bg-fundo px-3 py-1.5 text-[12px]"><MapPin className="h-3.5 w-3.5 text-ok" />{area.rotulo} · {area.raio_m / 1000} km <button type="button" aria-label={`Remover área ${area.rotulo}`} onClick={() => setAreas((all) => all.filter((x) => x.id !== area.id))} className="ml-1 text-tinta-3 hover:text-erro">×</button></li>)}</ul>}
            </>}
            <div className="mt-5 flex flex-wrap items-end gap-3">
              <label className="min-w-[170px] flex-1 text-[13px] font-semibold text-tinta-2">Cidade para completar os resultados <span className="font-normal text-tinta-3">(opcional)</span><input value={cidade} onChange={(e) => setCidade(e.target.value)} placeholder="Campinas, SP" maxLength={120} className="mt-1.5 h-10 w-full rounded-lg border border-linha bg-superficie px-3 font-normal outline-none focus:border-foco" /></label>
              <label className="w-28 text-[13px] font-semibold text-tinta-2">Importar até<input type="number" min={1} max={200} value={limite} onChange={(e) => setLimite(e.target.value)} className="num mt-1.5 h-10 w-full rounded-lg border border-linha bg-superficie px-3 font-normal outline-none focus:border-foco" /></label>
              <button type="button" onClick={iniciar} disabled={!podeIniciar} className="btn btn-acao h-10 px-5"><Search className="h-4 w-4" />{ativa ? "Captura em andamento" : "Iniciar captura"}</button>
            </div>
            <p className="mt-3 text-[12px] text-tinta-3">Sites bons são filtrados; sites sem presença ou com problemas ficam na lista com os motivos da análise.</p>
          </div>
        </> : <div className="caixa p-5 sm:p-6">
          <div className="max-w-[620px]"><h2 className="display text-[21px]">Encontre potenciais clientes pelos comentários</h2><p className="mt-1 text-[14px] text-tinta-3">A captura agrupa autores, enriquece perfis públicos e usa a IA ligada para priorizar e sugerir uma primeira DM.</p></div>
          {!temSessaoAtual && <div className="mt-5 rounded-xl border border-alerta/30 bg-alerta-suave p-4 text-[13px] text-alerta"><b className="font-semibold">Conecte uma sessão do Instagram.</b> Gere o arquivo de sessão no seu computador e envie o JSON aqui. A sessão fica no volume privado do serviço.</div>}
          {!temIa && <div className="mt-3 rounded-xl border border-alerta/30 bg-alerta-suave p-4 text-[13px] text-alerta"><b className="font-semibold">Conecte uma IA para classificar os perfis.</b> <Link href="/conexoes?g=ia" className="underline underline-offset-2">Configurar IA</Link>.</div>}
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="text-[13px] font-semibold text-tinta-2">Link do post público<input type="url" value={postUrl} onChange={(e) => setPostUrl(e.target.value)} placeholder="https://www.instagram.com/p/..." className="mt-1.5 h-11 w-full rounded-lg border border-linha bg-superficie px-3 font-normal outline-none focus:border-foco" /></label>
            <label className="text-[13px] font-semibold text-tinta-2">Nicho que você quer encontrar <span className="font-normal text-tinta-3">(opcional)</span><input value={nichoAlvo} onChange={(e) => setNichoAlvo(e.target.value)} maxLength={100} placeholder="Ex.: nutricionistas" className="mt-1.5 h-11 w-full rounded-lg border border-linha bg-superficie px-3 font-normal outline-none focus:border-foco" /></label>
          </div>
          <div className="mt-5 rounded-xl border border-linha bg-fundo p-4">
            <label className="block text-[13px] font-semibold text-tinta-2" htmlFor="sessao-instagram">Arquivo de sessão JSON</label>
            <div className="mt-2 flex flex-wrap items-center gap-3"><input id="sessao-instagram" type="file" accept="application/json,.json" onChange={(e) => setArquivoSessao(e.target.files?.[0] ?? null)} className="min-w-0 flex-1 text-[13px] text-tinta-3 file:mr-3 file:rounded-lg file:border-0 file:bg-acao-suave file:px-3 file:py-2 file:text-[12px] file:font-semibold file:text-acao" /><button type="button" onClick={subirSessao} disabled={!arquivoSessao || enviando} className="btn btn-linha btn-sm">Enviar sessão</button></div>
            <p className="mt-2 text-[12px] text-tinta-3">Crie a sessão pelo script <code>servicos/captura/instagram/login.py</code>; o login e a verificação acontecem no seu computador. O comando está no README.</p>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3"><label className="flex items-center gap-2 text-[13px] text-tinta-3">Limite de perfis<input type="number" min={1} max={500} value={limite} onChange={(e) => setLimite(e.target.value)} className="num h-9 w-24 rounded-lg border border-linha bg-superficie px-2 text-tinta" /></label><button type="button" onClick={iniciar} disabled={!podeIniciar} className="btn btn-acao h-10 px-5"><AtSign className="h-4 w-4" />{ativa ? "Captura em andamento" : "Analisar comentários"}</button></div>
          <p className="mt-3 text-[12px] text-tinta-3">A análise consulta cada autor e usa a IA conectada, com o consumo registrado em Custos. Se o Instagram limitar a sessão, o serviço pausa e mantém os dados parciais.</p>
        </div>}

        {mensagem && <p className="mt-4 rounded-lg border border-alerta/30 bg-alerta-suave px-4 py-3 text-[13px] text-alerta" role="status">{mensagem}</p>}
        {selecionada && <PainelCaptura captura={selecionada} />}
      </section>}

      {aba === "historico" && <section id="painel-captura-historico" role="tabpanel" className="grid items-start gap-8 xl:grid-cols-[minmax(280px,.72fr)_minmax(0,1.6fr)]">
        <div>
          <div className="mb-3 flex items-center justify-between"><h2 className="display text-[18px]">Buscas salvas</h2><span className="text-[12px] text-tinta-3">{historico.length} captura(s)</span></div>
          {historico.length ? <ol className="flex flex-col gap-2">{historico.map((item) => <li key={item.id} className={`flex items-stretch gap-2 rounded-xl border p-2 transition-colors ${selecionadaId === item.id ? "border-acao bg-acao-suave" : "border-linha bg-superficie"}`}>
            <button type="button" onClick={() => { setSelecionadaId(item.id); setSelecionados([]); setMensagem(""); }} aria-pressed={selecionadaId === item.id} className="min-w-0 flex-1 rounded-lg p-2 text-left hover:bg-fundo/60">
              <div className="flex items-center justify-between gap-3"><span className="flex min-w-0 items-center gap-2 text-[13px] font-semibold">{item.canal === "MAPS" ? <MapPin className="h-4 w-4 shrink-0 text-ok" /> : <AtSign className="h-4 w-4 shrink-0 text-info" />}<span className="truncate">{rotuloCaptura(item)}</span></span><span className="shrink-0 text-[11px] text-tinta-3">{dataCurta(item.criadoEm)}</span></div>
              <div className="mt-2 flex items-center justify-between gap-2"><span className={`text-[12px] ${item.status === "ERRO" ? "text-erro" : item.status === "CONCLUIDA" ? "text-ok" : "text-info"}`}>{item.status === "FILA" ? "Na fila" : item.status === "BUSCANDO" ? item.etapa ?? "Em andamento" : item.status === "CONCLUIDA" ? `${item.importados} novo(s) na esteira` : "Falhou"}</span>{item.status === "BUSCANDO" || item.status === "FILA" ? <Clock3 className="h-3.5 w-3.5 text-info" /> : <span className="num text-[11px] text-tinta-3">{item.capturados} capturados</span>}</div>
            </button>
            <button type="button" aria-label={`Excluir busca: ${rotuloCaptura(item)}`} title={emAndamento(item) ? "Espere a captura terminar" : "Excluir busca"} onClick={() => excluirBusca(item)} disabled={emAndamento(item) || !!excluindoId} className="self-center rounded-lg p-2 text-tinta-3 hover:bg-erro/10 hover:text-erro disabled:cursor-not-allowed disabled:opacity-35"><Trash2 className="h-4 w-4" /></button>
          </li>)}</ol> : <div className="caixa border-dashed p-5 text-[13px] text-tinta-3">Suas capturas e os resultados ficam salvos aqui.</div>}
          <Link href="/conexoes?g=rastro" className="mt-4 inline-flex text-[13px] text-tinta-3 underline decoration-linha-forte underline-offset-4 hover:text-tinta">Configurar LeadTrack e a IA</Link>
        </div>
        <div>
          {mensagem && <p className="mb-4 rounded-lg border border-alerta/30 bg-alerta-suave px-4 py-3 text-[13px] text-alerta" role="status">{mensagem}</p>}
          {selecionada ? <PainelCaptura captura={selecionada} editavel={!emAndamento(selecionada)} selecionados={selecionados} aoSelecionar={selecionarLead} aoSelecionarTodos={selecionarTodos} aoExcluirLeads={excluirLeads} aoExcluirBusca={() => excluirBusca(selecionada)} excluindoLeads={excluindoLeads} excluindoBusca={excluindoId === selecionada.id} /> : <div className="caixa border-dashed p-8 text-center text-[14px] text-tinta-3">Selecione uma busca para ver os leads capturados.</div>}
        </div>
      </section>}
    </div>
  );
}
