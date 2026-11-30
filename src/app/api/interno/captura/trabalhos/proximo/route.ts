import { NextResponse } from "next/server";

import { autorizadoCaptura, reivindicarCaptura } from "@/lib/capturas";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!autorizadoCaptura(req)) return NextResponse.json({ ok: false }, { status: 401 });
  const trabalho = await reivindicarCaptura();
  return trabalho ? NextResponse.json({ trabalho }, { headers: { "cache-control": "no-store" } }) : new Response(null, { status: 204 });
}
