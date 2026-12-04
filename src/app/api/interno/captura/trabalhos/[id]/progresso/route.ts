import { loggedRoute, loggedJson } from "@/lib/observability-next";
import { failure, observedFetch } from "@/lib/observability";
import { NextResponse } from "next/server";
import { z } from "zod";

import { autorizadoCaptura, atualizarProgresso } from "@/lib/capturas";

export const dynamic = "force-dynamic";

async function handlePOST(req: Request, ctx: RouteContext<"/api/interno/captura/trabalhos/[id]/progresso">) {
  if (!autorizadoCaptura(req)) return loggedJson({ ok: false }, { status: 401 });
  const { id } = await ctx.params;
  try {
    const body = z.record(z.string(), z.unknown()).parse(await req.json());
    const result = await atualizarProgresso(id, body);
    return loggedJson({ ok: result.count === 1 }, { status: result.count === 1 ? 200 : 409 });
  } catch {
    return loggedJson({ ok: false }, { status: 400 });
  }
}

export const POST = loggedRoute("/api/interno/captura/trabalhos/[id]/progresso", handlePOST);
