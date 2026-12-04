import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import ts from "typescript";
import { readFileSync } from "node:fs";
const source = readFileSync(new URL("../src/lib/captura-resultados.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source.replace('import { z } from "zod";', ''), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { esquemaResultado, esquemaResultadoPersistido } = await import(`data:text/javascript,${encodeURIComponent('import { z } from ' + JSON.stringify(import.meta.resolve('zod')) + ';' + compiled)}`);
const ler = (dados) => z.array(esquemaResultadoPersistido).parse(JSON.parse(JSON.stringify(dados)));
test("preserva vínculo e novo false na leitura e exclusão parcial", () => {
  const dados = [{ nome: "Maps", negocioId: "maps-1", novo: false }, { nome: "Instagram", negocioId: "ig-1", novo: true }];
  assert.deepEqual(ler(dados), dados);
  assert.deepEqual(ler(ler(dados).filter((_, i) => i !== 1)), [dados[0]]);
});
test("aceita capturas antigas sem vínculo", () => {
  assert.deepEqual(ler([{ nome: "Antigo" }]), [{ nome: "Antigo" }]);
});
test("worker não controla identidade nem status de importação", () => {
  assert.deepEqual(esquemaResultado.parse({ nome: "Lead", negocioId: "forjado", novo: false }), { nome: "Lead" });
});

// Carrega o módulo real com banco em memória para testar as operações sem serviço externo.
const { createRequire } = await import("node:module");
const require = createRequire(import.meta.url);
const modulo = { exports: {} };
let registro;
let negocios = [];
const tx = { buscaCaptura: {
  findFirst: async () => registro,
  findMany: async () => [registro],
  updateMany: async ({ data }) => { registro = { ...registro, ...data }; return { count: 1 }; },
}, negocio: { findMany: async () => negocios } };
const db = { ...tx, $transaction: async (fn) => fn(tx) };
const js = ts.transpileModule(readFileSync(new URL("../src/lib/capturas.ts", import.meta.url), "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
new Function("require", "module", "exports", js)((id) => {
  if (id === "server-only") return {};
  if (id === "@/lib/db") return { db };
  if (id === "@/lib/captura-resultados") return { esquemaResultado, esquemaResultadoPersistido };
  if (id.startsWith("@/")) return {};
  return require(id);
}, modulo, modulo.exports);
const api = modulo.exports;
const preparar = () => {
  registro = { id: "busca", canal: "MAPS", status: "CONCLUIDA", parametros: "{}", qualificados: 2,
    resultados: JSON.stringify([{ nome: "Primeiro", negocioId: "1", novo: false }, { nome: "Segundo", negocioId: "2", novo: true }]),
    criadoEm: new Date(), atualizadoEm: new Date(), iniciadoEm: null, finalizadoEm: null };
  negocios = [{ id: "1" }, { id: "2" }];
};
test("leitura inicial, polling e exclusão preservam os vínculos restantes", async () => {
  preparar();
  assert.equal((await api.buscarCapturas("usuario"))[0].resultados[0].novo, false);
  assert.equal((await api.buscarCapturas("usuario", "busca")).resultados[0].negocioId, "1");
  const resultado = await api.excluirLeadsCaptura("usuario", "busca", [1]);
  assert.ok(resultado.captura, JSON.stringify(resultado));
  assert.equal(resultado.captura.resultados[0].negocioId, "1");
  assert.equal(resultado.captura.resultados[0].novo, false);
  assert.equal(negocios.length, 2);
});
test("remove navegação de negócio apagado e recupera somente identificadores únicos", async () => {
  preparar();
  registro.resultados = JSON.stringify([{ nome: "Removido", negocioId: "apagado", placeId: "p" }, { nome: "Antigo", placeId: "p" }, { nome: "Ambíguo", instagram: "ig" }]);
  negocios = [{ id: "1", placeId: "p" }, { id: "2", instagram: "ig" }, { id: "3", instagram: "ig" }];
  const { resultados } = await api.buscarCapturas("usuario", "busca");
  assert.equal(resultados[0].negocioId, undefined);
  assert.equal(resultados[1].negocioId, "1");
  assert.equal(resultados[2].negocioId, undefined);
});
