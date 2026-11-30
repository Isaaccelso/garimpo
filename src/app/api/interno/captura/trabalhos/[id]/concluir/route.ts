import { NextResponse } from "next/server";
import { z } from "zod";

import { autorizadoCaptura, concluirCaptura } from "@/lib/capturas";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request, ctx: RouteContext<"/api/interno/captura/trabalhos/[id]/concluir">) {
  if (!autorizadoCaptura(req)) return NextResponse.json({ ok: false }, { status: 401 });
  const { id } = await ctx.params;
  try {
    const body = z.record(z.string(), z.unknown()).parse(await req.json());
    const result = await concluirCaptura(id, body);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("[captura] falha ao importar resultados", error);
    return NextResponse.json({ ok: false, mensagem: error instanceof Error ? error.message : "Não foi possível importar os resultados." }, { status: 400 });
  }
}
