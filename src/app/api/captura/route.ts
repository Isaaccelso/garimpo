import { NextResponse } from "next/server";
import { z } from "zod";

import { buscarCapturas, criarCaptura, esquemaNovaCaptura } from "@/lib/capturas";
import { ativo } from "@/lib/config";
import { usuarioAtual } from "@/lib/sessao";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ ok: false }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id") ?? undefined;
  const capturas = await buscarCapturas(usuario.id, id);
  return NextResponse.json({ ok: true, capturas }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ ok: false, mensagem: "Entre na sua conta para iniciar uma captura." }, { status: 401 });
  try {
    const entrada = esquemaNovaCaptura.parse(await req.json());
    const config = await ativo("rastro");
    if (!config?.valores.url || !config.valores.token) return NextResponse.json({ ok: false, mensagem: "Ligue o serviço LeadTrack em Conexões → Captura antes de iniciar." }, { status: 503 });
    if (entrada.canal === "MAPS" && entrada.modo === "texto" && !entrada.queries?.length) return NextResponse.json({ ok: false, mensagem: "Informe uma busca por nicho e cidade." }, { status: 400 });
    if (entrada.canal === "MAPS" && entrada.modo === "mapa" && (!entrada.nichos?.length || !entrada.areas?.length)) return NextResponse.json({ ok: false, mensagem: "Escolha ao menos um nicho e um ponto do mapa." }, { status: 400 });
    const result = await criarCaptura(usuario.id, entrada);
    return NextResponse.json({ ok: true, ...result }, { status: result.jaExistia ? 200 : 202 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ ok: false, mensagem: error.issues[0]?.message ?? "Confira os dados da captura." }, { status: 400 });
    return NextResponse.json({ ok: false, mensagem: "Não foi possível iniciar a captura." }, { status: 500 });
  }
}
