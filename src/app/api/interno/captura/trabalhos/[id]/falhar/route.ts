import { NextResponse } from "next/server";
import { z } from "zod";

import { autorizadoCaptura, falharCaptura } from "@/lib/capturas";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: RouteContext<"/api/interno/captura/trabalhos/[id]/falhar">) {
  if (!autorizadoCaptura(req)) return NextResponse.json({ ok: false }, { status: 401 });
  const { id } = await ctx.params;
  try {
    const body = z.object({ mensagem: z.string().max(500) }).parse(await req.json());
    const result = await falharCaptura(id, body.mensagem);
    return NextResponse.json({ ok: result.count === 1 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
