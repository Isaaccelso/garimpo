import { NextResponse } from "next/server";
import { z } from "zod";

import { autorizadoCaptura, atualizarProgresso } from "@/lib/capturas";

export const dynamic = "force-dynamic";

type RouteParams = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: RouteParams) {
  if (!autorizadoCaptura(req)) return NextResponse.json({ ok: false }, { status: 401 });
  const { id } = await ctx.params;
  try {
    const body = z.record(z.string(), z.unknown()).parse(await req.json());
    const result = await atualizarProgresso(id, body);
    return NextResponse.json({ ok: result.count === 1 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
