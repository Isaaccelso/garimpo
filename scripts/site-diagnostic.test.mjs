import { test } from "node:test";
import assert from "node:assert/strict";
import { diagnosticoSite } from "../src/lib/diagnostico-site.ts";
test("legacy Linktree and HTTP error do not render fake missing items", () => {
  const n = {site:"https://linktr.ee/empresa",siteStatus:"site_ruim",siteProblemas:"site responde com erro (HTTP 406); página quase vazia"};
  const a = diagnosticoSite(n);
  assert.equal(a.status,"sem_site");
  assert.equal(a.suprimirChecklist,true);
  assert.equal(a.suprimirScore,true);
  const b = diagnosticoSite({...n,site:"https://empresa.com.br"});
  assert.equal(b.status,"inconclusivo");
  assert.equal(b.suprimirChecklist,true);
  assert.equal(diagnosticoSite({...n,site:"https://empresa.com.br",siteProblemas:"não adaptado para celular"}).suprimirChecklist,false);
});

test("legacy SSL and copyright findings are not asserted as facts", () => {
  for (const siteProblemas of ["certificado de segurança (SSL) inválido ou vencido; sem sinal de atualização desde 2024", "sem sinal de atualização desde 2024"]) {
    const d = diagnosticoSite({site:"https://empresa.com.br",siteStatus:"site_ruim",siteProblemas});
    assert.equal(d.status,"inconclusivo");
    assert.equal(d.suprimirScore,true);
    assert.equal(d.suprimirChecklist,true);
  }
});
