import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { fetchFeed, localPathsBySlug } from '../../lib/substack';

/**
 * Live "latest posts" endpoint.
 *
 * Runs on demand (Vercel serverless), NOT prerendered, so it can fetch the
 * Substack RSS feed server-side, sidestepping the browser CORS restrictions
 * that block a direct client fetch. The homepage "Latest" list calls it to
 * pick up posts published since the last deploy. Each item says whether it
 * already has a page on this site.
 */
export const prerender = false;

const MAX_ITEMS = 8;

export const GET: APIRoute = async () => {
  const posts = await getCollection('posts', ({ data }) => !data.draft);
  const onSite = localPathsBySlug(posts);

  let feed;
  try {
    feed = await fetchFeed(MAX_ITEMS);
  } catch {
    return new Response(
      JSON.stringify({ ok: false, error: 'Could not reach Substack', items: [] }),
      { status: 502, headers: { 'Content-Type': 'application/json' } },
    );
  }

  const items = feed.map((it) => {
    const localPath = it.slug ? onSite.get(it.slug) ?? null : null;
    return {
      title: it.title,
      subtitle: it.subtitle,
      url: it.url,
      date: it.date,
      type: it.type,
      onSite: Boolean(localPath),
      localPath,
    };
  });

  return new Response(JSON.stringify({ ok: true, items }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      // Cache at the edge for 15 min; serve stale while revalidating so we
      // don't hammer Substack and the homepage list refreshes instantly.
      'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=3600',
    },
  });
};
