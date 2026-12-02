import { observedFetch } from "@/lib/observability";
import "server-only";

import type { Valores } from "@/lib/config";

function baseEtoken(valores: Valores) {
  return {
    base: String(valores.url ?? process.env.CAPTURA_URL ?? process.env.RASTRO_URL ?? "").replace(/\/+$/, ""),
    token: String(valores.token ?? process.env.CAPTURA_TOKEN ?? process.env.RASTRO_TOKEN ?? ""),
  };
}

export async function consultarSessaoInstagram(valores: Valores): Promise<boolean> {
  const { base, token } = baseEtoken(valores);
  if (!base || !token) return false;
  try {
    const response = await observedFetch('capture.http', `${base}/sessao-instagram`, {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(4_000),
      cache: "no-store",
    });
    if (!response.ok) return false;
    const data = await response.json() as { temSessao?: boolean };
    return data.temSessao === true;
  } catch {
    return false;
  }
}

export async function testarCaptura(url: string, token: string): Promise<{ ok: boolean; mensagem: string }> {
  const base = url.replace(/\/+$/, "");
  try {
    const response = await observedFetch('capture.http', `${base}/teste`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    if (!response.ok) return { ok: false, mensagem: `O serviço de captura respondeu ${response.status}.` };
    return { ok: true, mensagem: "LeadTrack conectado e token válido." };
  } catch (error) {
    return { ok: false, mensagem: error instanceof Error && error.name === "TimeoutError" ? "O serviço de captura demorou demais para responder." : `Não foi possível conectar ao serviço de captura em ${base}.` };
  }
}
