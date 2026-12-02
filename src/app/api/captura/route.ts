import { loggedRoute, loggedJson } from "@/lib/observability-next";
import { failure, observedFetch } from "@/lib/observability";
import { NextResponse } from "next/server";
import { z } from "zod";

import { buscarCapturas, criarCaptura, excluirCaptura, excluirLeadsCaptura, esquemaNovaCaptura } from "@/lib/capturas";
import { ativo } from "@/lib/config";
import { usuarioAtual } from "@/lib/sessao";

export const dynamic = "force-dynamic";

async function handleGET(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) return loggedJson({ ok: false }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id") ?? undefined;
  const capturas = await buscarCapturas(usuario.id, id);
  return loggedJson({ ok: true, capturas }, { headers: { "cache-control": "no-store" } });
}

async function handlePOST(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) return loggedJson({ ok: false, mensagem: "Entre na sua conta para iniciar uma captura." }, { status: 401 });
  try {
    const entrada = esquemaNovaCaptura.parse(await req.json());
    const config = await ativo("rastro");
    if (!config?.valores.url || !config.valores.token) return loggedJson({ ok: false, mensagem: "Ligue o serviço LeadTrack em Conexões → Captura antes de iniciar." }, { status: 503 });
    if (entrada.canal === "MAPS" && entrada.modo === "texto" && !entrada.queries?.length) return loggedJson({ ok: false, mensagem: "Informe uma busca por nicho e cidade." }, { status: 400 });
    if (entrada.canal === "MAPS" && entrada.modo === "mapa" && (!entrada.nichos?.length || !entrada.areas?.length)) return loggedJson({ ok: false, mensagem: "Escolha ao menos um nicho e um ponto do mapa." }, { status: 400 });
    const result = await criarCaptura(usuario.id, entrada);
    return loggedJson({ ok: true, ...result }, { status: result.jaExistia ? 200 : 202 });
  } catch (error) {
    failure('route.handled_error', error);
    if (error instanceof z.ZodError) return loggedJson({ ok: false, mensagem: error.issues[0]?.message ?? "Confira os dados da captura." }, { status: 400 });
    return loggedJson({ ok: false, mensagem: "Não foi possível iniciar a captura." }, { status: 500 });
  }
}

async function handleDELETE(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) return loggedJson({ ok: false, mensagem: "Entre na sua conta para excluir uma captura." }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return loggedJson({ ok: false, mensagem: "Informe a captura que deseja excluir." }, { status: 400 });

  const resultado = await excluirCaptura(usuario.id, id);
  if ("naoEncontrada" in resultado) return loggedJson({ ok: false, mensagem: "Essa captura não está mais no histórico." }, { status: 404 });
  if ("emAndamento" in resultado) return loggedJson({ ok: false, mensagem: "Espere a captura terminar antes de excluí-la." }, { status: 409 });
  return loggedJson({ ok: true });
}

async function handlePATCH(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) return loggedJson({ ok: false, mensagem: "Entre na sua conta para excluir leads." }, { status: 401 });
  try {
    const entrada = z.object({ id: z.string().min(1).max(100), indices: z.array(z.number().int().min(0)).min(1).max(500) }).parse(await req.json());
    const resultado = await excluirLeadsCaptura(usuario.id, entrada.id, entrada.indices);
    if ("naoEncontrada" in resultado) return loggedJson({ ok: false, mensagem: "Essa captura não está mais no histórico." }, { status: 404 });
    if ("emAndamento" in resultado) return loggedJson({ ok: false, mensagem: "Espere a captura terminar para remover leads." }, { status: 409 });
    if ("indicesInvalidos" in resultado) return loggedJson({ ok: false, mensagem: "Um ou mais leads já foram removidos. Atualize o histórico e tente novamente." }, { status: 400 });
    return loggedJson({ ok: true, ...resultado });
  } catch (error) {
    failure('route.handled_error', error);
    if (error instanceof z.ZodError) return loggedJson({ ok: false, mensagem: "Selecione ao menos um lead válido." }, { status: 400 });
    return loggedJson({ ok: false, mensagem: "Não foi possível remover os leads." }, { status: 500 });
  }
}

export const GET = loggedRoute("/api/captura", handleGET);
export const POST = loggedRoute("/api/captura", handlePOST);
export const DELETE = loggedRoute("/api/captura", handleDELETE);
export const PATCH = loggedRoute("/api/captura", handlePATCH);
