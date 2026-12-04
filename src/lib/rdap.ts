import "server-only";

import { db } from "@/lib/db";
import { consultarDominio, deveConsultarRdap } from "@/lib/rdap-core";
import { operation, errorFields, id as logId } from "@/lib/observability";

const CONCORRENCIA = 8;

async function preencherRdapNegocio(id: string) {
  const negocio = await db.negocio.findUnique({
    where: { id },
    select: { id: true, site: true, rdapConsultadoEm: true, rdapStatus: true, rdapNomeResponsavel: true, rdapEmailResponsavel: true },
  });
  if (!negocio?.site || !deveConsultarRdap(negocio)) return;
  const consultadoEm = new Date();
  const reservado = await db.negocio.updateMany({
    where: { id, site: negocio.site, rdapConsultadoEm: negocio.rdapConsultadoEm, rdapStatus: negocio.rdapStatus },
    data: { rdapConsultadoEm: consultadoEm, rdapStatus: "consultando" },
  });
  if (!reservado.count) return;
  const inicio = performance.now();
  const resultado = await consultarDominio(negocio.site);
  const falhou = resultado.status === "erro" || resultado.status === "limite";
  const salvo = await db.negocio.updateMany({
    where: { id, site: negocio.site, rdapConsultadoEm: consultadoEm, rdapStatus: "consultando" },
    data: {
      rdapStatus: resultado.status,
      ...(!falhou ? { rdapNomeResponsavel: resultado.contato.nome, rdapEmailResponsavel: resultado.contato.email } : {}),
    },
  });
  operation({
    operation: "rdap.lookup", negocio_id: logId(id), rdap_status: resultado.status,
    outcome: falhou ? "error" : "success", duration_ms: Math.round(performance.now() - inicio),
    attempts: resultado.tentativas, upstream_status: resultado.httpStatus, persisted: !!salvo.count,
    ...((falhou) ? { error: { code: resultado.motivo ?? "rdap_failed" } } : {}),
  });
}

export async function preencherRdapNegocios(ids: string[]) {
  const unicos = [...new Set(ids)].slice(0, 500);
  let proximo = 0;
  await Promise.all(Array.from({ length: Math.min(CONCORRENCIA, unicos.length) }, async () => {
    while (proximo < unicos.length) {
      const id = unicos[proximo++];
      if (!id) continue;
      try {
        await preencherRdapNegocio(id);
      } catch (erro) {
        operation({ operation: "rdap.persist", negocio_id: logId(id), outcome: "error", error: errorFields(erro, "rdap_persist_failed") });
      }
    }
  }));
}
