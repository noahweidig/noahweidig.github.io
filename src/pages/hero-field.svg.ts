import type { APIRoute } from 'astro';
import { fieldSvg } from '../lib/field';

export const GET: APIRoute = () =>
  new Response(fieldSvg(), { headers: { 'Content-Type': 'image/svg+xml' } });
