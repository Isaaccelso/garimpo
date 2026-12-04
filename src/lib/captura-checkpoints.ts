import { z } from "zod";
import { esquemaResultado } from "@/lib/captura-resultados";

const inteiro = z.number().int().nonnegative();
export const esquemaCheckpoint = z.object({
  areaId: z.string().min(1).max(120),
  indice: z.number().int().min(0).max(4),
  rotulo: z.string().max(120),
  estado: z.enum(["executando", "retry", "concluida", "falhou", "ignorada"]),
  tentativas: z.number().int().min(0).max(3),
  erro: z.string().regex(/^[a-zA-Z0-9_-]+$/).max(100).optional(),
  resultados: z.array(esquemaResultado).max(750).default([]),
  metricas: z.object({ capturados: inteiro, qualificados: inteiro, descartados: inteiro, limiteDeAnalise: inteiro.max(750) }).optional(),
}).refine(cp => cp.estado === "ignorada" || cp.tentativas > 0).refine(cp => cp.estado === "concluida" ? !!cp.metricas && !cp.erro && cp.resultados.length <= cp.metricas.limiteDeAnalise : cp.resultados.length === 0 && !cp.metricas);
export type Checkpoint = z.infer<typeof esquemaCheckpoint>;
