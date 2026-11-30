import "server-only";

import { ativo, configGeral } from "@/lib/config";
import { db } from "@/lib/db";

export class EmailIndisponivel extends Error {}

export async function enviarEmail(para: string, assunto: string, html: string) {
  const r = await ativo("email");
  if (!r?.valores.apiKey) throw new EmailIndisponivel("E-mail não configurado (Conexões → E-mail).");
  const { nomeSistema } = await configGeral();
  const millionsend = r.id === "millionsend";
  const remetente = String(r.valores.remetente || (millionsend ? "" : `${nomeSistema} <onboarding@resend.dev>`));
  if (!remetente) throw new EmailIndisponivel("Configure um remetente de domínio verificado em Conexões → E-mail.");
  const apiUrl = millionsend
    ? `${String(r.valores.baseUrl || "https://api.millionsend.com").replace(/\/+$/, "")}/emails`
    : "https://api.resend.com/emails";
  const resp = await fetch(apiUrl, {
    method: "POST",
    headers: { authorization: `Bearer ${r.valores.apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: remetente,
      to: [para],
      subject: assunto,
      html: `<div style="font:15px/1.6 -apple-system,Segoe UI,sans-serif;color:#151515;max-width:520px">${html}<p style="color:#777;font-size:13px;margin-top:32px">${nomeSistema}</p></div>`,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!resp.ok) throw new Error(`${millionsend ? "MillionSend" : "Resend"} respondeu ${resp.status}: ${(await resp.text()).slice(0, 200)}`);
}

/** Aviso para todos os usuários do painel (pagamento recebido etc.). */
export async function enviarEmailAdmin(assunto: string, html: string) {
  const usuarios = await db.usuario.findMany({ select: { email: true } });
  for (const u of usuarios) await enviarEmail(u.email, assunto, html);
}
