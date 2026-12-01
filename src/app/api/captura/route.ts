import { NextResponse } from "next/server";
import { z } from "zod";

import { buscarCapturas, criarCaptura, excluirCaptura, excluirLeadsCaptura, esquemaNovaCaptura } from "@/lib/capturas";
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

export async function DELETE(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ ok: false, mensagem: "Entre na sua conta para excluir uma captura." }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, mensagem: "Informe a captura que deseja excluir." }, { status: 400 });

  const resultado = await excluirCaptura(usuario.id, id);
  if ("naoEncontrada" in resultado) return NextResponse.json({ ok: false, mensagem: "Essa captura não está mais no histórico." }, { status: 404 });
  if ("emAndamento" in resultado) return NextResponse.json({ ok: false, mensagem: "Espere a captura terminar antes de excluí-la." }, { status: 409 });
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ ok: false, mensagem: "Entre na sua conta para excluir leads." }, { status: 401 });
  try {
    const entrada = z.object({ id: z.string().min(1).max(100), indices: z.array(z.number().int().min(0)).min(1).max(500) }).parse(await req.json());
    const resultado = await excluirLeadsCaptura(usuario.id, entrada.id, entrada.indices);
    if ("naoEncontrada" in resultado) return NextResponse.json({ ok: false, mensagem: "Essa captura não está mais no histórico." }, { status: 404 });
    if ("emAndamento" in resultado) return NextResponse.json({ ok: false, mensagem: "Espere a captura terminar para remover leads." }, { status: 409 });
    if ("indicesInvalidos" in resultado) return NextResponse.json({ ok: false, mensagem: "Um ou mais leads já foram removidos. Atualize o histórico e tente novamente." }, { status: 400 });
    return NextResponse.json({ ok: true, ...resultado });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ ok: false, mensagem: "Selecione ao menos um lead válido." }, { status: 400 });
    return NextResponse.json({ ok: false, mensagem: "Não foi possível remover os leads." }, { status: 500 });
  }
}
