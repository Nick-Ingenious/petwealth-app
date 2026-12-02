import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AppError, type CustomerContext } from "@petwealth/api";
import { getCustomer } from "./auth";

/**
 * The JSON API the Petwealth mobile app calls (/api/mobile/v1/...).
 *
 * Same rules as the portal's server actions: the app signs in with Clerk and sends its
 * session token as `Authorization: Bearer ...`, which `getCustomer()` reads like a cookie.
 * Every handler gets the signed-in customer's context and calls the same services as the
 * web pages, so the app can never see more than the website shows.
 *
 * Errors use one shape the app can show as-is:
 *   { error: string, code: string, fieldErrors?: Record<string, string[]> }
 */
export type MobileHandler = (ctx: CustomerContext, req: MobileRequest) => Promise<unknown>;

export interface MobileRequest {
  params: Record<string, string>;
  body: unknown;
  search: URLSearchParams;
  origin: string;
}

interface RouteDef {
  method: string;
  pattern: string[];
  handler: MobileHandler;
  /** Customers who haven't finished onboarding can still call this route. */
  allowOnboarding?: boolean;
}

export function route(method: string, path: string, handler: MobileHandler, opts: { allowOnboarding?: boolean } = {}): RouteDef {
  return { method, pattern: path.split("/").filter(Boolean), handler, allowOnboarding: opts.allowOnboarding };
}

function match(def: RouteDef, method: string, parts: string[]): Record<string, string> | null {
  if (def.method !== method || def.pattern.length !== parts.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < parts.length; i++) {
    const p = def.pattern[i]!;
    if (p.startsWith(":")) params[p.slice(1)] = decodeURIComponent(parts[i]!);
    else if (p !== parts[i]) return null;
  }
  return params;
}

function error(status: number, code: string, message: string, fieldErrors?: Record<string, string[] | undefined>) {
  return NextResponse.json({ error: message, code, ...(fieldErrors ? { fieldErrors } : {}) }, { status, headers: { "cache-control": "private, no-store" } });
}

export function createMobileApi(routes: RouteDef[]) {
  return async function handle(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
    const { path } = await params;
    const def = routes.find((r) => match(r, req.method, path));
    if (!def) return error(404, "not_found", "Not found.");

    const ctx = await getCustomer();
    if (!ctx) return error(401, "unauthenticated", "Please sign in again.");
    if (ctx.needsOnboarding && !def.allowOnboarding) return error(403, "needs_onboarding", "Please finish setting up your account.");

    let body: unknown = undefined;
    if (req.method !== "GET" && req.method !== "DELETE") {
      const text = await req.text();
      try {
        body = text ? JSON.parse(text) : {};
      } catch {
        return error(400, "bad_json", "We couldn't read that request.");
      }
    }

    const url = new URL(req.url);
    try {
      const data = await def.handler(ctx, { params: match(def, req.method, path)!, body, search: url.searchParams, origin: url.origin });
      return NextResponse.json(data ?? { ok: true }, { headers: { "cache-control": "private, no-store" } });
    } catch (e) {
      if (e instanceof z.ZodError) {
        const flat = z.flattenError(e);
        return error(422, "invalid", flat.formErrors[0] ?? "Please check the highlighted fields.", flat.fieldErrors as Record<string, string[] | undefined>);
      }
      if (e instanceof AppError) return error(e.status, e.code, e.message);
      console.error("[mobile api] unexpected error", req.method, path.join("/"), e);
      return error(500, "server_error", "Something went wrong on our side. Please try again.");
    }
  };
}

/** A JSON object body, or an empty object (so services see `undefined` fields, never a crash). */
export function obj(body: unknown): Record<string, unknown> {
  return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
}
