import { NextResponse } from "next/server";
import { requestEvent, resultFlags } from "@/lib/observability";
export function loggedJson(body: unknown, init?: ResponseInit) { resultFlags(body); return NextResponse.json(body, init); }
export function loggedRoute<A extends unknown[]>(path: string, fn: (req: Request, ...args: A) => Promise<Response> | Response) {
  return (req: Request, ...args: A) => requestEvent(req, async () => fn(req, ...args), path);
}
