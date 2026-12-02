import { z } from "zod";

import { corpo, ErroApi, ok, rota } from "@/lib/api";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export const PATCH = rota<{ id: string; eventoId: string }>(async (req, _, { id, eventoId }) => {
  const { texto } = await corpo(req, z.object({ texto: z.string().trim().min(1).max(4000) }));
  const atualizada = await db.evento.updateMany({ where: { id: eventoId, negocioId: id, tipo: "NOTA" }, data: { texto } });
  if (!atualizada.count) throw new ErroApi(404, "nao_encontrado", "Anotação não encontrada.");
  return ok({ evento: await db.evento.findUnique({ where: { id: eventoId } }) });
});

export const DELETE = rota<{ id: string; eventoId: string }>(async (_, __, { id, eventoId }) => {
  const removida = await db.evento.deleteMany({ where: { id: eventoId, negocioId: id, tipo: "NOTA" } });
  if (!removida.count) throw new ErroApi(404, "nao_encontrado", "Anotação não encontrada.");
  return ok();
});
