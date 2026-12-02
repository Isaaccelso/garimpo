import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { hostname } from "node:os";

type Fields = Record<string, unknown>;
type Context = { event: Fields; done: boolean };
const store = new AsyncLocalStorage<Context>();
const env = process.env;
const base = { service: env.LOG_SERVICE || "garimpo.sistema", environment: env.NODE_ENV || "development", version: env.SERVICE_VERSION || "0.2.0", commit_hash: env.COMMIT_SHA || null, deployment_id: env.DEPLOYMENT_ID || null, region: env.REGION || null, instance_id: env.INSTANCE_ID || hostname() };
const rate = (v: string | undefined, d: number) => v === undefined || v === "" || !Number.isFinite(Number(v)) ? d : Math.min(1, Math.max(0, Number(v)));
const routes = ["/api/interno/captura/trabalhos/proximo","/api/interno/captura/classificar","/api/v1/conversas/ia/escrever","/api/v1/conversas/transcrever","/api/v1/conversas/ia/sugerir","/api/v1/conversas/rascunhos","/api/v1/conversas/situacao","/api/v1/lista-negra/checar","/api/v1/lista-negra/limpar","/api/webhooks/mercadopago","/api/v1/conversas/enviar","/api/v1/conversas/travas","/api/v1/conversas/audio","/api/v1/conversas/novas","/api/v1/conversas/todas","/api/v1/skills/importar","/api/whatsapp/evolution","/api/v1/custos/precos","/api/v1/sistema/senha","/api/webhooks/vendria","/api/whatsapp/baileys","/api/v1/conversas/ia","/api/v1/openapi.json","/api/webhooks/stripe","/api/captura/sessao","/api/v1/lista-negra","/api/webhooks/asaas","/api/v1/voz/clonar","/api/whatsapp/meta","/api/whatsapp/zapi","/api/v1/cobrancas","/api/v1/capturas","/api/v1/conexoes","/api/v1/negocios","/api/v1/modelos","/api/v1/previas","/api/v1/sistema","/api/v1/custos","/api/v1/rastro","/api/v1/skills","/api/v1/travas","/api/captura","/api/v1","/api/interno/captura/trabalhos/[id]/progresso","/api/interno/captura/trabalhos/[id]/concluir","/api/interno/captura/trabalhos/[id]/falhar","/api/v1/conexoes/[grupo]/[provedor]/testar","/api/v1/conversas/avulsas/[id]/negocio","/api/v1/negocios/[id]/notas/[eventoId]","/api/v1/conversas/avulsas/[id]/enviar","/api/v1/conexoes/[grupo]/[provedor]","/api/v1/conversas/rascunhos/[id]","/api/v1/negocios/[id]/etapa","/api/v1/negocios/[id]/notas","/api/v1/lista-negra/[id]","/api/v1/cobrancas/[id]","/api/v1/capturas/[id]","/api/v1/negocios/[id]","/api/v1/skills/[slug]","/api/midia/[arquivo]","/api/v1/modelos/[id]","/api/v1/previas/[id]"];
const routeParts = routes.map(path => ({ path, parts: path.split("/") }));
export function routeName(path: string) {
  const parts = path.split("/");
  return routeParts.find(r => r.parts.length === parts.length && r.parts.every((p, i) => p.startsWith("[") || p === parts[i]))?.path || "/unmatched";
}
export function id(value: unknown) { return typeof value === "string" && /^[a-zA-Z][a-zA-Z0-9_-]{7,79}$/.test(value) ? value : undefined; }
export function provider(value: unknown) { return typeof value === "string" && /^(baileys|evolution|meta|zapi|whatsmiau|openai|anthropic|google|xai|deepseek|openrouter|compativel|elevenlabs|local|mercadopago|stripe|asaas|vendria|scraper|places|instagram)$/.test(value) ? value : "other"; }
const safeCode = (v: unknown) => typeof v === "string" && /^[a-zA-Z][a-zA-Z0-9_]{1,63}$/.test(v) ? v : undefined;
export function errorFields(error: unknown, fallback = "operation_failed"): Fields {
  const e = error as { name?: unknown; message?: unknown; code?: unknown; codigo?: unknown; motivo?: unknown; upstreamStatus?: unknown; stack?: unknown } | null;
  const message = typeof e?.message === "string" ? e.message : typeof error === "string" ? error : "";
  const status = Number(e?.upstreamStatus) || Number(message.match(/(?:HTTP|respondeu)\s+([45]\d\d)/i)?.[1]) || undefined;
  const category = /timeout|demorou demais|tempo limite|timed out/i.test(message) ? "timeout" : /sem conexão|fetch failed|ECONN|ENOTFOUND|sem resposta/i.test(message) ? "network_error" : /desconectad/i.test(message) ? "disconnected" : /chave não foi aceita|token|unauthorized|assinatura/i.test(message) ? "authentication_failed" : status ? "upstream_http_" + status : fallback;
  const frames = typeof e?.stack === "string" ? e.stack.split("\n").map(l => l.match(/(?:src\/|\.next\/server\/)([a-zA-Z0-9_./-]+:\d+:\d+)/)?.[1]).filter(Boolean).slice(0, 8) : [];
  return { code: safeCode(e?.codigo) || safeCode(e?.motivo) || safeCode(e?.code) || category, ...(status ? { upstream_status: status } : {}), ...(frames.length ? { stack_frames: frames } : {}) };
}
export function emit(event: Fields) {
  const level = event.outcome === "error" ? "error" : "info";
  if (env.LOG_LEVEL === "silent" || (env.LOG_LEVEL === "error" && level !== "error")) return;
  console.log(JSON.stringify({ ...base, timestamp: new Date().toISOString(), level, ...event }));
}
export function requestId() { return store.getStore()?.event.request_id as string | undefined; }
export function enrich(fields: Fields) { const ctx = store.getStore(); if (ctx && !ctx.done) Object.assign(ctx.event, fields); }
export function operation(fields: Fields) {
  const ctx = store.getStore();
  if (!ctx || ctx.done) { emit({ event: "operation.completed", request_id: randomUUID(), parent_request_id: ctx?.event.request_id, ...fields }); return; }
  const list = (ctx.event.operations ||= []) as Fields[];
  ctx.event.operation_count = Number(ctx.event.operation_count || 0) + 1;
  if (fields.outcome === "error") {
    ctx.event.error = fields.error || { code: "operation_failed" };
    ctx.event.failure_count = Number(ctx.event.failure_count || 0) + 1;
  }
  if (list.length < 40) list.push(fields); else if (fields.outcome === "error") list[39] = fields;
}
export function failure(name: string, error: unknown, fallback?: string) { operation({ operation: name, outcome: "error", error: errorFields(error, fallback) }); }
export function resultFlags(body: unknown) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return;
  const b = body as Fields;
  if (b.ok === false || b.funcionou === false || b.sent === false || b.success === false) enrich({ error: { code: safeCode(b.erro) || "business_operation_failed" } });
}
export async function observe<T>(name: string, fields: Fields, fn: () => Promise<T>, summary: (value: T) => Fields = () => ({})): Promise<T> {
  const current = store.getStore();
  const start = performance.now();
  const duration = () => Math.round(performance.now() - start);
  if (!current || current.done) {
    const ctx: Context = { done: false, event: { event: "operation.completed", request_id: randomUUID(), parent_request_id: current?.event.request_id, operation: name, ...fields } };
    try { const value = await store.run(ctx, fn); Object.assign(ctx.event, { outcome: "success", ...summary(value) }); return value; }
    catch (e) { ctx.event.error = errorFields(e); ctx.event.outcome = "error"; throw e; }
    finally { ctx.done = true; ctx.event.duration_ms = duration(); if (ctx.event.error) ctx.event.outcome = "error"; emit(ctx.event); }
  }
  try { const value = await fn(); operation({ operation: name, ...fields, duration_ms: duration(), outcome: "success", ...summary(value) }); return value; }
  catch (e) { operation({ operation: name, ...fields, duration_ms: duration(), outcome: "error", error: errorFields(e) }); throw e; }
}
export function shouldKeep(event: Fields, random = Math.random) {
  if (event.outcome === "error" || Number(event.status_code) >= 400 || Number(event.duration_ms) >= (Number(env.LOG_SLOW_MS) || 1000) || event.force_keep) return true;
  if (event.path === "/api/interno/captura/trabalhos/proximo" && event.status_code === 204 || event.path === "/api/interno/captura/trabalhos/[id]/progresso" && !event.force_keep) return random() < rate(env.LOG_POLL_SAMPLE_RATE, 0);
  if (!["GET","HEAD","OPTIONS"].includes(String(event.method))) return true;
  return random() < rate(env.LOG_READ_SAMPLE_RATE, 0.05);
}
export async function requestEvent(req: Request, fn: () => Promise<Response>, path = routeName(new URL(req.url).pathname)): Promise<Response> {
  const incoming = req.headers.get("x-request-id");
  const correlation = incoming && /^[a-f0-9-]{36}$/i.test(incoming) ? incoming : undefined;
  const ctx: Context = { done: false, event: { event: "http.request.completed", request_id: randomUUID(), parent_request_id: correlation, path, method: req.method } };
  const start = performance.now();
  try {
    const response = await store.run(ctx, fn);
    ctx.event.status_code = response.status;
    if (response.status >= 400) ctx.event.error ||= { code: "http_" + response.status };
    response.headers.set("x-request-id", String(ctx.event.request_id));
    return response;
  } catch (e) { ctx.event.status_code = 500; ctx.event.error = errorFields(e); throw e; }
  finally { ctx.done = true; ctx.event.duration_ms = Math.round(performance.now() - start); ctx.event.outcome = ctx.event.error ? "error" : "success"; if (shouldKeep(ctx.event)) emit(ctx.event); }
}
export function observedFetch(name: string, url: string | URL, init?: RequestInit): Promise<Response> {
  return observe(name, {}, async () => {
    // Only send correlation headers to the internal services, never to arbitrary external providers.
    const headers = new Headers(init?.headers);
    const host = new URL(url).hostname;
    const correlation = requestId();
    if (correlation && ["captura","whatsapp","voz","sistema"].includes(host)) headers.set("x-request-id", correlation);
    return fetch(url, { ...init, headers });
  }, r => ({ upstream_status: r.status, outcome: r.ok ? "success" : "error", ...(!r.ok ? { error: { code: "upstream_http_" + r.status } } : {}) }));
}
