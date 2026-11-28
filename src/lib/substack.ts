/**
 * Reading the Substack RSS feed. Shared by the homepage "Latest" list (read at
 * build time) and the /api/latest-posts.json endpoint (read live, so the list
 * can refresh between deploys).
 */
import type { CollectionEntry } from 'astro:content';

export const FEED_URL = 'https://genfutures.substack.com/feed';

export interface FeedItem {
  title: string;
  /** The post's Substack subtitle (the feed's <description>). */
  subtitle: string | null;
  url: string;
  /** ISO date, or null if the feed's date was unreadable. */
  date: string | null;
  type: 'podcast' | 'essay';
  slug: string | null;
}

/** Strip CDATA and decode the XML/HTML entities Substack uses. */
function decode(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
}

function tag(block: string, name: string): string | null {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? decode(m[1]) : null;
}

/** Extract the post slug from a Substack /p/<slug> URL. */
export function slugFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = url.match(/\/p\/([^/?#]+)/);
  return m ? m[1] : null;
}

/** Map of Substack slug to this site's page, for posts that have one. */
export function localPathsBySlug(posts: CollectionEntry<'posts'>[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const p of posts) {
    const slug = slugFromUrl(p.data.substackUrl);
    if (slug) map.set(slug, `/posts/${p.id}`);
  }
  return map;
}

/** Fetch and parse the newest `max` posts. Throws if the feed is unreachable. */
export async function fetchFeed(max = 8, timeoutMs = 6000): Promise<FeedItem[]> {
  const res = await fetch(FEED_URL, {
    headers: {
      'User-Agent': 'GenerativeFutures-site/1.0 (+https://generativefutures.app)',
      Accept: 'application/rss+xml, application/xml, text/xml',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Feed responded ${res.status}`);
  const xml = await res.text();

  const blocks = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  return blocks.slice(0, max).map((block) => {
    const url = (tag(block, 'link') ?? '').trim();
    const pubDate = tag(block, 'pubDate');
    let date: string | null = null;
    if (pubDate) {
      const d = new Date(pubDate);
      if (!Number.isNaN(d.valueOf())) date = d.toISOString();
    }
    return {
      title: tag(block, 'title') ?? 'Untitled',
      subtitle: tag(block, 'description') || null,
      url,
      date,
      type: /<enclosure[^>]+type="audio/i.test(block) ? 'podcast' : 'essay',
      slug: slugFromUrl(url),
    };
  });
}
