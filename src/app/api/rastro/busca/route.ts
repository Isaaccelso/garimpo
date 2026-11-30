import { NextResponse } from "next/server";

import { lerBuscaRastro } from "@/lib/busca-rastro";
import { usuarioAtual } from "@/lib/sessao";

export const dynamic = "force-dynamic";

export async function GET() {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ ok: false }, { status: 401, headers: { "cache-control": "no-store" } });
  return NextResponse.json({ ok: true, busca: await lerBuscaRastro(usuario.id) }, { headers: { "cache-control": "no-store, max-age=0" } });
}
