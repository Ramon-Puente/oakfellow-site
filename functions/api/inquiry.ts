/*
 * Cloudflare Pages Function: POST /api/inquiry.
 * Bindings: LEADS_DB (D1). Variables and secrets: see .env.example.
 */
import type { LeadEnv } from '../../src/lead/config.ts';
import type { D1Database } from '../../src/lead/d1.ts';
import { handleInquiry } from '../../src/lead/handler.ts';

interface Context {
  request: Request;
  env: LeadEnv & { LEADS_DB?: D1Database };
  waitUntil(promise: Promise<unknown>): void;
}

export const onRequest = (context: Context) =>
  handleInquiry(context.request, {
    env: context.env,
    db: context.env.LEADS_DB,
    waitUntil: (promise) => context.waitUntil(promise),
  });
