/**
 * Novidades do Garimpo: o que mudou em cada versão, em português de gente.
 * A mais nova primeiro. O topo do painel avisa quando tem uma que você ainda não viu.
 */
export type Novidade = { versao: string; data: string; titulo: string; itens: string[] };

export const NOVIDADES: Novidade[] = [
  {
    versao: "0.3",
    data: "2026-12-03",
    titulo: "Prévias no ar, rastreamento e painel renovado",
    itens: [
      "Prévias no Cloudflare Pages: cada prévia vira um site próprio, no ar mesmo com o seu computador desligado.",
      "Rastreamento: veja quem abriu cada prévia, onde clicou (mapa de calor), até onde rolou e quem foi pro WhatsApp.",
      "Painel renovado, com tema claro ou escuro e acompanhamento dos resultados das prévias.",
      "Personalize a oferta para ajustar a forma como o Garimpo apresenta o seu serviço.",
      "Visão geral nova: números, caminho das etapas com os rostos de cada negócio e o painel dos mais quentes.",
    ],
  },
  {
    versao: "0.2",
    data: "2026-11-30",
    titulo: "IA, voz, áudio, travas e custos",
    itens: ["IA que conversa no WhatsApp (ou só sugere).", "Áudio: transcreve o que chega e responde em voz.", "Travas de segurança e o módulo de Custos."],
  },
];

export const NOVIDADE_ATUAL = NOVIDADES[0].versao;
