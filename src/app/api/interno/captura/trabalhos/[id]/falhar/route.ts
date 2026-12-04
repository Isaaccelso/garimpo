import { loggedRoute, loggedJson } from "@/lib/observability-next";
import { failure, observedFetch } from "@/lib/observability";
import { NextResponse } from "next/server";
import { z } from "zod";

import { autorizadoCaptura, falharCaptura } from "@/lib/capturas";

export const dynamic = "force-dynamic";

async function handlePOST(req: Request, ctx: RouteContext<"/api/interno/captura/trabalhos/[id]/falhar">) {
  if (!autorizadoCaptura(req)) return loggedJson({ ok: false }, { status: 401 });
  const { id } = await ctx.params;
  try {
    const body = z.object({ mensagem: z.string().max(500), tentativa: z.number().int().positive() }).parse(await req.json());
    const result = await falharCaptura(id, body.mensagem, body.tentativa);
    return loggedJson({ ok: result.count === 1 }, { status: result.count === 1 ? 200 : 409 });
  } catch {
    return loggedJson({ ok: false }, { status: 400 });
  }
}

export const POST = loggedRoute("/api/interno/captura/trabalhos/[id]/falhar", handlePOST);
