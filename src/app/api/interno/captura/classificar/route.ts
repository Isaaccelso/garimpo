import { loggedRoute, loggedJson } from "@/lib/observability-next";
import { failure, observedFetch } from "@/lib/observability";
import { NextResponse } from "next/server";
import { z } from "zod";

import { autorizadoCaptura } from "@/lib/capturas";
import { chamarIa } from "@/lib/ia/modelo";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handlePOST(req: Request) {
  if (!autorizadoCaptura(req)) return loggedJson({ ok: false }, { status: 401 });
  try {
    const body = z.object({ sistema: z.string().max(4000), prompt: z.string().max(6000) }).parse(await req.json());
    const resposta = await chamarIa({ sistema: body.sistema, mensagens: [{ papel: "usuario", texto: body.prompt }], maxTokens: 500, timeoutMs: 45_000 });
    const texto = resposta.texto.trim().replace(/^```json\s*/i, "").replace(/```$/, "").trim();
    const classificacao = JSON.parse(texto) as Record<string, unknown>;
    const prioridade = ["alta", "media", "baixa", "descartado"].includes(String(classificacao.prioridade)) ? String(classificacao.prioridade) : "baixa";
    return loggedJson({ prioridade, nicho: String(classificacao.nicho ?? "").slice(0, 100), justificativa: String(classificacao.justificativa ?? "").slice(0, 1000), sugestao_dm: String(classificacao.sugestao_dm ?? "").slice(0, 2000) });
  } catch (error) {
    failure('route.handled_error', error);
    return loggedJson({ ok: false, erro: error instanceof Error ? error.message : "Classificação indisponível." }, { status: 503 });
  }
}

export const POST = loggedRoute("/api/interno/captura/classificar", handlePOST);
