import "server-only";

import { db } from "@/lib/db";
import type { Lugar } from "@/lib/rastro";

export type StatusBuscaRastro = "FILA" | "BUSCANDO" | "CONCLUIDA" | "ERRO";
export type EstadoBuscaRastro = {
  id: string;
  modo: "tipo" | "nome";
  termo: string;
  cidade: string;
  limite: number;
  semSite: boolean;
  status: StatusBuscaRastro;
  mensagem: string | null;
  lugares: (Lugar & { jaTem: boolean })[];
  iniciadoEm: string;
  atualizadoEm: string;
};

const TEMPO_LIMITE_MS = 3 * 60_000;

export async function lerBuscaRastro(usuarioId: string): Promise<EstadoBuscaRastro | null> {
  let busca = await db.buscaRastro.findUnique({ where: { usuarioId } });
  if (!busca) return null;
  if ((busca.status === "FILA" || busca.status === "BUSCANDO") && Date.now() - busca.atualizadoEm.getTime() > TEMPO_LIMITE_MS) {
    busca = await db.buscaRastro.update({
      where: { usuarioId },
      data: { status: "ERRO", mensagem: "A busca foi interrompida antes de terminar. Você pode iniciar outra." },
    });
  }
  let lugares: (Lugar & { jaTem: boolean })[] = [];
  try {
    const decodificado: unknown = JSON.parse(busca.lugares);
    if (Array.isArray(decodificado)) lugares = decodificado as (Lugar & { jaTem: boolean })[];
  } catch {
    /* registros antigos ou incompletos não impedem a tela de abrir */
  }
  return {
    id: busca.id,
    modo: busca.modo === "nome" ? "nome" : "tipo",
    termo: busca.termo,
    cidade: busca.cidade,
    limite: busca.limite,
    semSite: busca.semSite,
    status: busca.status as StatusBuscaRastro,
    mensagem: busca.mensagem,
    lugares,
    iniciadoEm: busca.criadoEm.toISOString(),
    atualizadoEm: busca.atualizadoEm.toISOString(),
  };
}
