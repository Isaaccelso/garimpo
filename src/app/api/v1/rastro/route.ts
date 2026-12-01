import { z } from "zod";

import { ErroApi, ok, rota } from "@/lib/api";
import { ativo } from "@/lib/config";
import { criarCaptura, esquemaNovaCaptura } from "@/lib/capturas";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

const legado = z.object({ tipo: z.string().trim().min(2).max(100).optional(), nome: z.string().trim().min(2).max(150).optional(), cidade: z.string().trim().min(2).max(150), limite: z.number().int().min(1).max(200).default(30), semSite: z.boolean().optional(), adicionar: z.boolean().optional() });

export const POST = rota(async (req) => {
  const config = await ativo("rastro");
  if (!config?.valores.url || !config.valores.token) throw new ErroApi(503, "captura_desligada", "Configure o serviço LeadTrack em Conexões → Captura.");
  let payload: unknown;
  try { payload = await req.json(); } catch { throw new ErroApi(400, "json_invalido", "O corpo precisa ser JSON."); }
  let entrada;
  if (payload && typeof payload === "object" && "canal" in payload) {
    entrada = esquemaNovaCaptura.parse(payload);
  } else {
    const d = legado.parse(payload);
    if (!d.tipo && !d.nome) throw new ErroApi(400, "parametros_invalidos", "Mande tipo e cidade, queries de busca, ou nichos e áreas.");
    const termo = d.tipo ?? d.nome!;
    entrada = esquemaNovaCaptura.parse({ canal: "MAPS", modo: "texto", queries: [`${termo} em ${d.cidade}`], cidade: d.cidade, limite: d.limite });
  }
  const usuario = await db.usuario.findFirst({ orderBy: { criadoEm: "asc" }, select: { id: true } });
  if (!usuario) throw new ErroApi(503, "sem_usuario", "Crie a conta do painel antes de iniciar uma captura.");
  const result = await criarCaptura(usuario.id, entrada);
  return ok({ captura: result.captura, jaExistia: result.jaExistia }, result.jaExistia ? 200 : 202);
});
