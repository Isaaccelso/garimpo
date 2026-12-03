import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import type { IncomingMessage, ServerResponse } from "node:http";
type Fields = Record<string, unknown>;
const service = "garimpo.whatsapp";
const env = process.env;
export function logEvent(event: string, fields: Fields = {}, failed = false) {
  if (env.LOG_LEVEL === "silent" || (env.LOG_LEVEL === "error" && !failed)) return;
  console.log(JSON.stringify({ timestamp: new Date().toISOString(), service, version: env.SERVICE_VERSION || "0.2.0", environment: env.NODE_ENV || "production", commit_hash: env.COMMIT_SHA || null, instance_id: hostname(), deployment_id: env.DEPLOYMENT_ID || null, level: failed ? "error" : "info", event, outcome: failed ? "error" : "success", ...fields }));
}
export function errorCode(e: unknown) {
  const n = e instanceof Error ? e.name : "";
  return n === "TimeoutError" || n === "AbortError" ? "timeout" : "operation_failed";
}
const known = new Set(["/saude","/estado","/conectar","/desconectar","/verificar","/enviar","/enviar-audio","/vozes","/baixar","/falar"]);
const events = new WeakMap<ServerResponse, Fields>();
export function beginHttp(req: IncomingMessage, res: ServerResponse) {
  const started = performance.now();
  const incoming = req.headers["x-request-id"];
  const path = (req.url || "/").split("?")[0];
  const data: Fields = { request_id: randomUUID(), parent_request_id: typeof incoming === "string" && /^[a-f0-9-]{36}$/i.test(incoming) ? incoming : undefined, method: req.method, path: known.has(path) ? path : "/unmatched" };
  events.set(res, data);
  res.setHeader("x-request-id", String(data.request_id));
  let done = false;
  const finish = (aborted: boolean) => {
    if (done) return; done = true;
    const status = aborted ? 499 : res.statusCode;
    const duration = Math.round(performance.now() - started);
    const failed = status >= 400 || !!data.error;
    if (!failed && req.method === "GET" && duration < (Number(env.LOG_SLOW_MS) || 1000) && !(Math.random() < Number(env.LOG_POLL_SAMPLE_RATE ?? 0))) return;
    logEvent("http.request.completed", { ...data, status_code: status, duration_ms: duration, ...(failed && !data.error ? { error: { code: "http_" + status } } : {}) }, failed);
  };
  res.once("finish", () => finish(false)); res.once("close", () => finish(!res.writableFinished));
}
export function addContext(res: ServerResponse, fields: Fields) { const e = events.get(res); if (e) Object.assign(e, fields); }
export function responseContext(res: ServerResponse, body: unknown) {
  if (!body || typeof body !== "object") return;
  const b = body as Fields;
  if (typeof b.motivo === "string" && /^[a-z_]{3,60}$/.test(b.motivo)) addContext(res, { error: { code: b.motivo } });
  if (b.ok === false || b.sent === false) addContext(res, { error: { code: "business_operation_failed" } });
  if (typeof b.estado === "string" && /^(conectado|desconectado|reconectando|aguardando_qr)$/.test(b.estado)) addContext(res, { connection_state: b.estado });
}
