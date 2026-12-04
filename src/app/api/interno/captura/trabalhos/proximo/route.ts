import { loggedRoute, loggedJson } from "@/lib/observability-next";
import { failure, observedFetch } from "@/lib/observability";
import { after } from "next/server";
export const maxDuration = 300;

import { autorizadoCaptura, reivindicarCaptura, processarRdapPendente } from "@/lib/capturas";

export const dynamic = "force-dynamic";

async function handlePOST(req: Request) {
  if (!autorizadoCaptura(req)) return loggedJson({ ok: false }, { status: 401 });
  const trabalho = await reivindicarCaptura();
  after(() => processarRdapPendente());
  return trabalho ? loggedJson({ trabalho }, { headers: { "cache-control": "no-store" } }) : new Response(null, { status: 204 });
}

export const POST = loggedRoute("/api/interno/captura/trabalhos/proximo", handlePOST);
