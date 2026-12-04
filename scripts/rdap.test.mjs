import { test } from "node:test";
import assert from "node:assert/strict";
import { candidatosDominioBr, consultarDominio, deveConsultarRdap } from "../src/lib/rdap-core.ts";

test("normaliza URLs, www, subdomínios e rejeita outros TLDs", () => {
  assert.deepEqual(candidatosDominioBr("https://WWW.loja.Exemplo.com.br/caminho?q=x"), ["loja.exemplo.com.br","exemplo.com.br","com.br"]);
  assert.deepEqual(candidatosDominioBr("https://exemplo.com"), []);
  assert.deepEqual(candidatosDominioBr("ftp://exemplo.com.br"), []);
  assert.deepEqual(candidatosDominioBr("exemplo.br"), ["exemplo.br"]);
});
test("sobe ao domínio registrado apenas quando recebe 404", async () => {
  const urls = [];
  const r = await consultarDominio("loja.exemplo.com.br", async (url) => {
    urls.push(url);
    return urls.length === 1 ? new Response(null, { status: 404 }) : Response.json({objectClassName:"domain", entities: [{roles:["registrant"], vcardArray:["vcard",[["fn",{},"text","Empresa Exemplo"],["email",{},"text","registro@example.com"]]]}]});
  });
  assert.equal(r.status, "ok");
  assert.equal(r.contato.nome, "Empresa Exemplo");
  assert.equal(r.contato.email, "registro@example.com");
  assert.equal(urls.length, 2);
  assert.ok(urls[1].endsWith("/exemplo.com.br"));
});
test("não sobe em erros transitórios; distingue 429, timeout e dados ausentes", async () => {
  let calls = 0;
  assert.equal((await consultarDominio("loja.exemplo.com.br", async () => {calls++; return new Response(null,{status:503})})).status,"erro");
  assert.equal(calls, 1);
  assert.equal((await consultarDominio("exemplo.com.br", async () => new Response(null,{status:429}))).status,"limite");
  assert.equal((await consultarDominio("exemplo.com.br", async () => {throw new DOMException("timeout","TimeoutError")})).motivo,"timeout");
  assert.equal((await consultarDominio("exemplo.com.br", async () => Response.json({objectClassName:"domain"}))).status,"sem_contato");
  assert.equal((await consultarDominio("exemplo.com.br", async () => Response.json({}))).status,"erro");
});
test("intervalos de retry e recuperação de registros antigos", () => {
  const agora = Date.now(), hora = 3600000;
  const n = { site:"exemplo.com.br", rdapNomeResponsavel:null, rdapEmailResponsavel:null, rdapConsultadoEm:new Date(agora-hora), rdapStatus:"erro" };
  assert.equal(deveConsultarRdap(n, agora), true);
  assert.equal(deveConsultarRdap({...n,rdapStatus:"ok"}, agora), false);
  assert.equal(deveConsultarRdap({...n,rdapStatus:"limite"}, agora), false);
  assert.equal(deveConsultarRdap({...n,rdapStatus:"consultando"}, agora), true);
  assert.equal(deveConsultarRdap({...n,rdapStatus:null}, agora), true);
  assert.equal(deveConsultarRdap({...n,rdapStatus:"erro",rdapConsultadoEm:new Date(agora-1000)}, agora), false);
  assert.equal(deveConsultarRdap({...n,rdapStatus:"limite",rdapConsultadoEm:new Date(agora-24*hora)}, agora), true);
  assert.equal(deveConsultarRdap({...n,rdapStatus:"ok",rdapConsultadoEm:new Date(agora-30*24*hora)}, agora), true);
});
