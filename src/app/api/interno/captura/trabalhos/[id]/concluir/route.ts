import { loggedRoute, loggedJson } from "@/lib/observability-next";
import { failure, observedFetch } from "@/lib/observability";
import { after, NextResponse } from "next/server";
import { z } from "zod";

import { autorizadoCaptura, concluirCaptura } from "@/lib/capturas";
import { preencherRdapNegocios } from "@/lib/rdap";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

async function handlePOST(req: Request, ctx: RouteContext<"/api/interno/captura/trabalhos/[id]/concluir">) {
  if (!autorizadoCaptura(req)) return loggedJson({ ok: false }, { status: 401 });
  const { id } = await ctx.params;
  try {
    const body = z.record(z.string(), z.unknown()).parse(await req.json());
    const result = await concluirCaptura(id, body);
    if (!result.achou) return loggedJson({ ok: false }, { status: 409 });
    const negocioIds = result.resultados
      .map((resultado) => resultado.negocioId)
      .filter((negocioId): negocioId is string => typeof negocioId === "string");
    if (negocioIds.length) after(() => preencherRdapNegocios(negocioIds));
    return loggedJson({ ok: true, ...result });
  } catch (error) {
    failure('capture.import', error);
    return loggedJson({ ok: false, mensagem: error instanceof Error ? error.message : "Não foi possível importar os resultados." }, { status: 400 });
  }
}

export const POST = loggedRoute("/api/interno/captura/trabalhos/[id]/concluir", handlePOST);
