"use client";

import { ChevronDown, ChevronLeft, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { Icone, type NomeIcone } from "@/components/icones";
import { Mascote } from "@/components/mascote";

type Item = { href: string; nome: string; conta?: number; icone: NomeIcone };
type Grupo = { nome: string; itens: Item[] };
export type StatusConexoes = { checkout: boolean; whatsapp: boolean; rastro: boolean; email: boolean };

/** Recolhida: só os ícones (a escolha fica no navegador; o script do <head> aplica antes de pintar). */
function useRecolhido() {
  const [recolhido, setRecolhido] = useState(false);
  useEffect(() => setRecolhido(document.documentElement.dataset.menu === "recolhido"), []);
  const alternar = useCallback(() => {
    setRecolhido((r) => {
      const novo = !r;
      document.documentElement.dataset.menu = novo ? "recolhido" : "aberto";
      try {
        localStorage.setItem("garimpo:menu", novo ? "recolhido" : "aberto");
      } catch {
        /* sem armazenamento */
      }
      return novo;
    });
  }, []);
  return [recolhido, alternar] as const;
}

export function Menu({
  nomeSistema,
  usuario,
  email,
  grupos,
  conexoes,
  sair,
}: {
  nomeSistema: string;
  usuario: string;
  email: string;
  grupos: Grupo[];
  conexoes: StatusConexoes;
  sair: () => Promise<void>;
}) {
  const caminho = usePathname();
  const [aberto, setAberto] = useState(false);
  const [recolhido, alternar] = useRecolhido();
  useEffect(() => setAberto(false), [caminho]);
  useEffect(() => {
    document.body.style.overflow = aberto ? "hidden" : "";
  }, [aberto]);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        alternar();
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [alternar]);

  const ativo = (href: string) => (href === "/" ? caminho === "/" : caminho === href || caminho.startsWith(`${href}/`));

  const conteudo = (mini: boolean) => (
    <>
      <div className={`flex h-16 shrink-0 items-center gap-2.5 ${mini ? "justify-center px-0" : "px-4"}`}>
        <Mascote tamanho={32} ladrilho seguir={false} />
        <span className={`menu-rotulo min-w-0 ${mini ? "hidden" : ""}`}>
          <span className="display block truncate text-[18px] leading-none tracking-[-0.025em]">{nomeSistema}</span>
          <span className="mt-1 block text-[11px] font-medium text-tinta-3">prospecção aberta</span>
        </span>
      </div>

      <Navegacao grupos={grupos} ativo={ativo} caminho={caminho} mini={mini} />

      {!mini && (
        <div className="shrink-0 [@media(max-height:780px)]:hidden">
          <StatusCard conexoes={conexoes} />
        </div>
      )}

      <div className={`border-t border-linha/80 ${mini ? "flex flex-col items-center gap-2 px-2 py-3" : "p-3"}`}>
        {mini ? (
          <>
            <form action={sair}>
              <button className="grid h-9 w-9 place-items-center rounded-[10px] text-tinta-3 hover:bg-rebaixo hover:text-tinta" aria-label="Sair" title="Sair">
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </>
        ) : (
          <div className="rounded-lg p-1">
            <div className="flex items-center gap-2.5 px-1">
              <span className="display grid h-8 w-8 shrink-0 place-items-center rounded-md bg-rebaixo text-[13px] font-semibold text-tinta">{usuario.slice(0, 1).toUpperCase()}</span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-[13px] font-semibold">{usuario}</span>
                <span className="block truncate text-[11px] text-tinta-3">{email}</span>
              </span>
              <form action={sair}>
                <button className="grid h-8 w-8 place-items-center rounded-lg text-tinta-3 hover:bg-rebaixo hover:text-tinta" aria-label="Sair" title="Sair">
                  <LogOut className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </>
  );

  return (
    <>
      <aside
        className="menu-lateral fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-linha bg-superficie lg:flex"
        style={{ width: "var(--menu)" }}
        aria-label="Menu"
      >
        <div className={`relative isolate flex min-h-0 flex-1 flex-col ${recolhido ? "" : "overflow-hidden"}`}>{conteudo(recolhido)}</div>
        {/* puxador no meio da borda */}
        <button
          onClick={alternar}
          aria-label={recolhido ? "Abrir o menu" : "Recolher o menu"}
          title={`${recolhido ? "Abrir" : "Recolher"} o menu (⌘B)`}
          className="absolute -right-3 top-1/2 z-10 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full border border-linha bg-superficie text-tinta-3 transition-colors hover:bg-rebaixo hover:text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tinta"
        >
          <ChevronLeft className={`h-3.5 w-3.5 transition-transform duration-300 ${recolhido ? "rotate-180" : ""}`} strokeWidth={1.8} />
        </button>
      </aside>

      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-linha bg-fundo/95 px-4 backdrop-blur lg:hidden">
        <span className="flex items-center gap-2.5">
          <Mascote tamanho={30} ladrilho seguir={false} />
          <span className="display text-[18px] tracking-[-0.035em]">{nomeSistema}</span>
        </span>
        <button className="btn btn-linha btn-sm" onClick={() => setAberto(true)} aria-expanded={aberto} aria-controls="menu-movel">
          Menu
        </button>
      </div>
      {aberto && (
        <div className="fixed inset-0 z-40 lg:hidden" id="menu-movel">
          <button className="fundo-entra absolute inset-0 bg-black/30" aria-label="Fechar menu" onClick={() => setAberto(false)} />
          <aside className="gaveta-esquerda absolute inset-y-0 left-0 isolate flex w-[min(86vw,300px)] flex-col overflow-hidden border-r border-linha bg-superficie">{conteudo(false)}</aside>
        </div>
      )}
    </>
  );
}

/** Saúde das conexões num relance: quatro pontos, verde = ligado. */
function StatusCard({ conexoes }: { conexoes: StatusConexoes }) {
  const itens: { id: keyof StatusConexoes; nome: string }[] = [
    { id: "checkout", nome: "Checkout" },
    { id: "whatsapp", nome: "WhatsApp" },
    { id: "rastro", nome: "Captura" },
    { id: "email", nome: "E-mail" },
  ];
  const ligadas = itens.filter((i) => conexoes[i.id]).length;
  return (
    <Link href="/conexoes" className="mx-3 mb-2 block rounded-md px-2 py-2 hover:bg-rebaixo/60 focus-visible:outline-2 focus-visible:outline-tinta">
      <span className="flex items-center justify-between text-xs font-medium text-tinta-3">
        Conexões
        <span className="num normal-case tracking-normal text-tinta-2">
          {ligadas}/{itens.length}
        </span>
      </span>
      <span className="mt-2 grid grid-cols-4 gap-1.5">
        {itens.map((i) => (
          <span key={i.id} className="flex flex-col items-center gap-1" title={`${i.nome}: ${conexoes[i.id] ? "ligado" : "desligado"}`}>
            <span className={`h-1.5 w-full rounded-full ${conexoes[i.id] ? "bg-ok" : "bg-linha-forte"}`} />
            <span className="text-[10px] text-tinta-3">{i.nome}</span>
          </span>
        ))}
      </span>
    </Link>
  );
}

/** Marca estática (aba, página de pagamento): o mascote no quadrado grafite. */
export function Marca({ tamanho = 22 }: { tamanho?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/simbolo.svg" width={tamanho} height={tamanho} alt="" aria-hidden className="shrink-0" />;
}

/** Seções expansíveis, com a visão geral fora dos grupos e o modo compacto em ícones. */
const iconesGrupo: Record<string, NomeIcone> = {
  "Operação": "fluxo",
  Material: "livro",
  Dinheiro: "dinheiro",
  Sistema: "conta",
  Comunidade: "usuarios",
};

function Navegacao({ grupos, ativo, caminho, mini }: { grupos: Grupo[]; ativo: (href: string) => boolean; caminho: string; mini: boolean }) {
  const lista = useRef<HTMLElement>(null);
  const id = useId();
  const [fechados, setFechados] = useState<Record<string, boolean>>({});
  const [etiqueta, setEtiqueta] = useState<{ nome: string; top: number; left: number } | null>(null);
  const pedagioPendente = usePedagioPendente();
  const grupoAtivo = grupos.find((g) => g.itens.some((i) => i.href !== "/" && ativo(i.href)))?.nome;

  // Ao navegar por um atalho externo, revela automaticamente a seção de destino.
  useEffect(() => {
    if (grupoAtivo) setFechados((anteriores) => anteriores[grupoAtivo] ? { ...anteriores, [grupoAtivo]: false } : anteriores);
  }, [caminho, grupoAtivo]);

  useEffect(() => {
    const nav = lista.current;
    const el = nav?.querySelector<HTMLElement>('a[aria-current="page"]');
    if (!nav || !el || nav.clientHeight === 0 || el.getClientRects().length === 0) return;
    const a = el.getBoundingClientRect();
    const n = nav.getBoundingClientRect();
    if (a.top < n.top + 4) nav.scrollTop -= n.top + 4 - a.top;
    else if (a.bottom > n.bottom - 4) nav.scrollTop += a.bottom - (n.bottom - 4);
  }, [caminho, mini, fechados]);

  const renderItem = (i: Item) => {
    const sim = ativo(i.href);
    const pendente = i.href === "/pedagio" && pedagioPendente;
    const mostrarEtiqueta = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      setEtiqueta({ nome: i.nome, top: r.top + r.height / 2, left: r.right + 12 });
    };
    return (
      <li key={i.href} className="relative">
        <Link
          href={i.href}
          aria-current={sim ? "page" : undefined}
          aria-label={mini || pendente ? [i.nome, i.conta ? String(i.conta) : "", pendente ? "Pedágio pendente" : ""].filter(Boolean).join(", ") : undefined}
          onMouseEnter={mini ? (e) => mostrarEtiqueta(e.currentTarget) : undefined}
          onMouseLeave={mini ? () => setEtiqueta(null) : undefined}
          onFocus={mini ? (e) => mostrarEtiqueta(e.currentTarget) : undefined}
          onBlur={mini ? () => setEtiqueta(null) : undefined}
          className={`relative flex items-center rounded-md text-[13px] transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tinta ${mini ? "h-9 justify-center" : "h-8 gap-2.5 px-2"} ${sim ? "bg-rebaixo font-medium text-tinta" : "text-tinta-2 hover:bg-rebaixo/70 hover:text-tinta"}`}
        >
          <Icone nome={i.icone} className="h-4 w-4 shrink-0" strokeWidth={1.7} />
          {!mini && <span className="min-w-0 flex-1 truncate">{i.nome}</span>}
          {!!i.conta && (
            <span className={`num grid min-w-5 place-items-center rounded-md bg-linha px-1.5 text-[11px] leading-[18px] text-tinta-2 ${mini ? "absolute right-0 top-0 min-w-4 px-1 text-[10px] leading-4" : ""}`}>
              {mini ? (i.conta > 9 ? "9+" : i.conta) : (i.conta > 99 ? "99+" : i.conta)}
            </span>
          )}
          {pendente && <span title="Pedágio pendente" aria-hidden className={`h-2 w-2 shrink-0 rounded-full bg-[#e3ad35] ${mini ? "absolute right-1 top-1" : ""}`} />}
        </Link>
      </li>
    );
  };

  const inicio = grupos.flatMap((g) => g.itens).find((i) => i.href === "/");
  return (
    <nav ref={lista} className={`min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-3 ${mini ? "px-2.5" : "px-3"}`} aria-label="Seções" onScroll={() => setEtiqueta(null)}>
      {inicio && (
        <div className="mb-2">
          {!mini && <p className="px-2 pb-1 text-xs text-tinta-3">Painel</p>}
          <ul>{renderItem(inicio)}</ul>
        </div>
      )}
      {grupos.map((g, index) => {
        const itens = g.itens.filter((i) => i.href !== "/");
        if (!itens.length) return null;
        const aberto = !fechados[g.nome];
        const subId = `${id}-${index}`;
        return (
          <div key={g.nome} className={mini ? "mt-3" : "mt-1.5"}>
            {mini ? (
              <>
                <span aria-hidden className="mx-auto mb-1.5 block h-px w-6 bg-linha" />
                <ul className="flex flex-col gap-0.5">{itens.map(renderItem)}</ul>
              </>
            ) : (
              <>
                <button
                  type="button"
                  aria-expanded={aberto}
                  aria-controls={subId}
                  onClick={() => setFechados((anteriores) => ({ ...anteriores, [g.nome]: !anteriores[g.nome] }))}
                  className="flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-left text-[13px] font-semibold text-tinta transition-colors hover:bg-rebaixo/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tinta"
                >
                  <Icone nome={iconesGrupo[g.nome] ?? "lista"} className="h-4 w-4 shrink-0" strokeWidth={1.7} />
                  <span className="min-w-0 flex-1 truncate">{g.nome}</span>
                  {!aberto && itens.some((i) => ativo(i.href)) && <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-tinta-3" />}
                  <ChevronDown aria-hidden className={`h-3.5 w-3.5 shrink-0 text-tinta-3 motion-safe:transition-transform ${aberto ? "" : "-rotate-90"}`} strokeWidth={1.7} />
                </button>
                <ul id={subId} hidden={!aberto} className="ml-4 mt-0.5 space-y-0.5 border-l border-linha pl-2">
                  {itens.map(renderItem)}
                </ul>
              </>
            )}
          </div>
        );
      })}
      {mini && etiqueta && (
        <span className="pointer-events-none fixed z-[60] -translate-y-1/2 whitespace-nowrap rounded-md bg-tinta px-2.5 py-1.5 text-xs font-medium text-fundo shadow-[var(--sombra)]" style={{ top: etiqueta.top, left: etiqueta.left }}>
          {etiqueta.nome}
        </span>
      )}
    </nav>
  );
}

/** Ainda falta pagar o pedágio? (guardado no navegador pela página Pedágio) */
function usePedagioPendente() {
  const [pendente, setPendente] = useState(false);
  useEffect(() => {
    const ler = () => {
      try {
        setPendente((JSON.parse(localStorage.getItem("garimpo:pedagio") ?? "[]") as string[]).length < 4);
      } catch {
        setPendente(true);
      }
    };
    ler();
    window.addEventListener("storage", ler);
    window.addEventListener("garimpo:pedagio", ler);
    return () => {
      window.removeEventListener("storage", ler);
      window.removeEventListener("garimpo:pedagio", ler);
    };
  }, []);
  return pendente;
}

/** Cancela de pedágio que pula de tempos em tempos, como uma notificação. */
export function Cancela() {
  return (
    <span className="pulso relative grid h-6 w-7 place-items-center rounded-full bg-[#e3ad35]/15" title="Pedágio pendente" aria-label="Pedágio pendente">
      <svg viewBox="0 0 24 20" className="cancela-pula h-[15px] w-[18px] overflow-visible" aria-hidden>
        <rect x="3" y="7" width="4" height="12" rx="1.5" fill="#3d4450" />
        <rect x="1.5" y="17.5" width="7" height="2.5" rx="1" fill="#3d4450" />
        <g className="cancela-braco">
          <rect x="4" y="8" width="19" height="4" rx="2" fill="#fff" stroke="#c0262d" strokeWidth="0.8" />
          <path d="M8 8h3l-2 4H6zM14 8h3l-2 4h-3zM20 8h2.5v1.5L21 12h-3z" fill="#c0262d" />
        </g>
        <circle cx="5" cy="10" r="1.6" fill="#e3ad35" />
      </svg>
    </span>
  );
}
