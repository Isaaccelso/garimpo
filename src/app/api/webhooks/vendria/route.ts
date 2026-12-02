import { loggedRoute } from "@/lib/observability-next";
import { failure, observedFetch } from "@/lib/observability";
import { assinaturaVendriaValida, conferirPagamento } from "@/lib/checkout";
import { integracao } from "@/lib/config";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

type EventoVendria = {
  id?: string;
  type?: string;
  livemode?: boolean;
  data?: { order?: { id?: string } };
};

async function handlePOST(req: Request) {
  const v = await integracao("checkout", "vendria");
  if (!v) return Response.json({ ok: false }, { status: 404 });
  if (!v.webhookSecret) return Response.json({ ok: false }, { status: 404 });

  const corpo = await req.text();
  if (!assinaturaVendriaValida(
    String(v.webhookSecret),
    req.headers.get("webhook-signature"),
    req.headers.get("webhook-id"),
    req.headers.get("webhook-timestamp"),
    corpo,
  )) return Response.json({ ok: false }, { status: 401 });

  let evento: EventoVendria;
  try {
    evento = JSON.parse(corpo) as EventoVendria;
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }

  if (evento.type !== "order.paid" || !evento.id || !evento.data?.order?.id) return Response.json({ ok: true });
  if (typeof evento.livemode !== "boolean" || evento.livemode === (v.sandbox === true)) return Response.json({ ok: false }, { status: 400 });

  const cobranca = await db.cobranca.findFirst({ where: { provedor: "vendria", externoId: evento.data.order.id } });
  if (cobranca) await conferirPagamento(cobranca.id);
  return Response.json({ ok: true });
}

export const POST = loggedRoute("/api/webhooks/vendria", handlePOST);
