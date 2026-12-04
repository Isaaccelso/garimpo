import { z } from "zod";

export const esquemaResultado = z.object({
  nome: z.string().trim().min(1).max(200), telefone: z.string().max(80).nullable().optional(), whatsapp: z.string().max(80).nullable().optional(),
  cidade: z.string().max(120).nullable().optional(), categoria: z.string().max(120).nullable().optional(), endereco: z.string().max(300).nullable().optional(),
  site: z.string().max(500).nullable().optional(), instagram: z.string().max(300).nullable().optional(), nota: z.number().nullable().optional(), avaliacoes: z.number().int().nullable().optional(),
  placeId: z.string().max(250).nullable().optional(), linkMaps: z.string().max(2048).nullable().optional(), siteStatus: z.string().max(30).nullable().optional(),
  siteProblemas: z.string().max(2000).nullable().optional(), siteChecklist: z.unknown().nullable().optional(), score: z.number().int().nullable().optional(),
  origem: z.string().max(30).optional(), prioridade: z.string().max(20).nullable().optional(), justificativa: z.string().max(1000).nullable().optional(),
  sugestaoDm: z.string().max(2000).nullable().optional(), seguidores: z.number().int().nullable().optional(), biografia: z.string().max(2000).nullable().optional(), comentarios: z.array(z.string().max(2000)).max(100).optional(),
});

export const esquemaResultadoPersistido = esquemaResultado.extend({
  negocioId: z.string().trim().min(1).optional(),
  novo: z.boolean().optional(),
});
