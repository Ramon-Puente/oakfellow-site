import type { APIRoute, GetStaticPaths } from 'astro';
import { INDEXNOW_KEY } from 'astro:env/server';
import { isValidIndexNowKey } from '@/lib/robots.mjs';

// IndexNow verifies ownership by fetching /<key>.txt and expecting the key as its body.
export const getStaticPaths = (() => {
  if (!INDEXNOW_KEY) return [];
  if (!isValidIndexNowKey(INDEXNOW_KEY)) {
    throw new Error('INDEXNOW_KEY must be 8–128 characters of letters, numbers and dashes.');
  }
  return [{ params: { indexNowKey: INDEXNOW_KEY } }];
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) =>
  new Response(params.indexNowKey, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
