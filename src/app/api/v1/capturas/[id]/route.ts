import { ErroApi, ok, rota } from "@/lib/api";
import { resumirCaptura } from "@/lib/capturas";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export const GET = rota(async (_req, _quem, params: { id: string }) => {
  const captura = await db.buscaCaptura.findUnique({ where: { id: params.id } });
  if (!captura) throw new ErroApi(404, "captura_nao_encontrada", "Não encontrei essa captura.");
  return ok({ captura: resumirCaptura(captura) });
});
