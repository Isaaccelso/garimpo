import { corpo, ErroApi, ok, rota } from "@/lib/api";
import { ativo } from "@/lib/config";
import { buscarCapturas, criarCaptura, esquemaNovaCaptura } from "@/lib/capturas";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

async function usuarioPainel() {
  return db.usuario.findFirst({ orderBy: { criadoEm: "asc" }, select: { id: true } });
}

export const GET = rota(async () => {
  const usuario = await usuarioPainel();
  if (!usuario) throw new ErroApi(503, "sem_usuario", "Crie a conta do painel antes de consultar capturas.");
  return ok({ capturas: await buscarCapturas(usuario.id) });
});

export const POST = rota(async (req) => {
  const config = await ativo("rastro");
  if (!config?.valores.url || !config.valores.token) throw new ErroApi(503, "captura_desligada", "Configure o serviço LeadTrack em Conexões → Captura.");
  const entrada = await corpo(req, esquemaNovaCaptura);
  if (entrada.canal === "MAPS" && entrada.modo === "texto" && !entrada.queries?.length) throw new ErroApi(400, "busca_vazia", "Informe ao menos uma busca de nicho e cidade.");
  if (entrada.canal === "MAPS" && entrada.modo === "mapa" && (!entrada.nichos?.length || !entrada.areas?.length)) throw new ErroApi(400, "mapa_vazio", "Informe ao menos um nicho e uma área no mapa.");
  const usuario = await usuarioPainel();
  if (!usuario) throw new ErroApi(503, "sem_usuario", "Crie a conta do painel antes de iniciar uma captura.");
  const result = await criarCaptura(usuario.id, entrada);
  return ok({ captura: result.captura, jaExistia: result.jaExistia }, result.jaExistia ? 200 : 202);
});
