import { loggedRoute, loggedJson } from "@/lib/observability-next";
import { failure, observedFetch } from "@/lib/observability";
import { NextResponse } from "next/server";

import { ativo } from "@/lib/config";
import { usuarioAtual } from "@/lib/sessao";

export const dynamic = "force-dynamic";

async function handleGET() {
  if (!(await usuarioAtual())) return loggedJson({ ok: false }, { status: 401 });
  const config = await ativo("rastro");
  const base = String(config?.valores.url ?? "").replace(/\/+$/, "");
  const token = String(config?.valores.token ?? "");
  if (!base || !token) return loggedJson({ temSessao: false });
  try {
    const response = await observedFetch('webhook_or_capture.http', `${base}/sessao-instagram`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(4_000), cache: "no-store" });
    if (!response.ok) return loggedJson({ temSessao: false });
    return loggedJson(await response.json(), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    failure('capture.instagram_session', error);
    return loggedJson({ temSessao: false });
  }
}

async function handlePOST(req: Request) {
  if (!(await usuarioAtual())) return loggedJson({ ok: false, mensagem: "Entre na sua conta." }, { status: 401 });
  const config = await ativo("rastro");
  const base = String(config?.valores.url ?? "").replace(/\/+$/, "");
  const token = String(config?.valores.token ?? "");
  if (!base || !token) return loggedJson({ ok: false, mensagem: "Ligue o serviço em Conexões → Captura." }, { status: 503 });
  try {
    const form = await req.formData();
    const arquivo = form.get("sessao");
    if (!(arquivo instanceof File) || arquivo.size > 1_500_000 || !arquivo.name.toLowerCase().endsWith(".json")) return loggedJson({ ok: false, mensagem: "Escolha um arquivo de sessão JSON de até 1,5 MB." }, { status: 400 });
    const conteudo = await arquivo.text();
    let dados: unknown;
    try { dados = JSON.parse(conteudo); } catch { return loggedJson({ ok: false, mensagem: "Esse arquivo não contém um JSON válido." }, { status: 400 }); }
    if (!dados || typeof dados !== "object" || Array.isArray(dados)) return loggedJson({ ok: false, mensagem: "O arquivo não parece uma sessão do Instagram." }, { status: 400 });
    const usuarioInstagram = String((dados as { username?: unknown })?.username ?? (dados as { user_id?: unknown })?.user_id ?? "sessao").replace(/[^a-zA-Z0-9_.-]/g, "").slice(0, 60) || "sessao";
    const response = await observedFetch('webhook_or_capture.http', `${base}/sessao-instagram`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ filename: `session-${usuarioInstagram}.json`, conteudo }),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    const result = await response.json().catch(() => ({})) as { erro?: string };
    if (!response.ok) return loggedJson({ ok: false, mensagem: result.erro ?? `O serviço respondeu ${response.status}.` }, { status: 502 });
    return loggedJson({ ok: true, mensagem: "Sessão do Instagram salva no serviço de captura." });
  } catch (error) {
    failure('route.handled_error', error);
    const message = error instanceof Error && error.name === "TimeoutError" ? "O serviço de captura demorou demais para responder." : "Não foi possível enviar a sessão ao serviço de captura.";
    return loggedJson({ ok: false, mensagem: message }, { status: 502 });
  }
}

export const GET = loggedRoute("/api/captura/sessao", handleGET);
export const POST = loggedRoute("/api/captura/sessao", handlePOST);
