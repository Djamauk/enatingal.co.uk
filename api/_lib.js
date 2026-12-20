import crypto from 'node:crypto';
import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';
import { put, get, del, list } from '@vercel/blob';

export const SITE_URL = 'https://www.enatingal.com';

/* ---------- helpers ---------- */

export function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
}

export function isValidSlug(s) {
  return typeof s === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) && s.length <= 80;
}

export function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** Only accept https web addresses (used for cover images). */
export function cleanHttpsUrl(u) {
  try {
    const url = new URL(String(u || '').trim());
    return url.protocol === 'https:' ? url.toString() : '';
  } catch (e) {
    return '';
  }
}

/* ---------- markdown with media support ---------- */

const VIDEO_RE = /\.(mp4|webm|mov|m4v)(\?|#|$)/i;
const AUDIO_RE = /\.(mp3|m4a|wav|ogg|aac)(\?|#|$)/i;
const YOUTUBE_LINE_RE =
  /^[ \t]*https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/watch\?(?:[^\s]*&)?v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})[^\s]*[ \t]*$/gm;

const renderer = new marked.Renderer();
renderer.image = function (href, title, text) {
  const url = String(href || '');
  if (VIDEO_RE.test(url)) {
    return `<video controls preload="metadata" src="${esc(url)}"></video>`;
  }
  if (AUDIO_RE.test(url)) {
    return `<audio controls preload="metadata" src="${esc(url)}"></audio>`;
  }
  return `<img src="${esc(url)}" alt="${esc(text)}"${title ? ` title="${esc(title)}"` : ''}>`;
};

export function renderMarkdown(md) {
  const withEmbeds = String(md || '').replace(
    YOUTUBE_LINE_RE,
    (_m, id) =>
      `\n<div class="video-embed"><iframe src="https://www.youtube-nocookie.com/embed/${id}" title="YouTube video" allowfullscreen loading="lazy"></iframe></div>\n`
  );
  const raw = marked.parse(withEmbeds, { gfm: true, breaks: false, renderer });
  return sanitizeHtml(raw, {
    allowedTags: [
      'h2', 'h3', 'h4', 'p', 'a', 'ul', 'ol', 'li', 'strong', 'em', 'b', 'i', 'blockquote',
      'code', 'pre', 'hr', 'br', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'del',
      'video', 'audio', 'div', 'iframe'
    ],
    allowedAttributes: {
      a: ['href', 'title', 'rel'],
      img: ['src', 'alt', 'title', 'loading'],
      video: ['src', 'controls', 'preload'],
      audio: ['src', 'controls', 'preload'],
      iframe: ['src', 'title', 'allowfullscreen', 'loading'],
      div: ['class'],
      th: ['align'],
      td: ['align']
    },
    allowedClasses: { div: ['video-embed'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: { img: ['https'], video: ['https'], audio: ['https'], iframe: ['https'] },
    allowedIframeHostnames: ['www.youtube-nocookie.com'],
    transformTags: {
      h1: 'h2',
      a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' })
    }
  });
}

export function plainExcerpt(html, max = 160) {
  const text = sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= max) return text;
  return text.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
}

/* ---------- page templates (match the main site look) ---------- */

function pageShell({ title, description, canonicalPath, body, jsonLd, image, ogType = 'article' }) {
  const canonical = SITE_URL + canonicalPath;
  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}">
    <link rel="canonical" href="${esc(canonical)}">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(description)}">
    <meta property="og:type" content="${ogType}">
    <meta property="og:url" content="${esc(canonical)}">${image ? `
    <meta property="og:image" content="${esc(image)}">
    <meta name="twitter:card" content="summary_large_image">` : ''}
    <link rel="stylesheet" href="/assets/css/blog.css">${jsonLd ? `
    <script type="application/ld+json">${jsonLd.replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body>
    <header>
        <div class="nav-container">
            <div class="logo"><a href="/">Enatingal Ltd</a></div>
            <nav>
                <ul>
                    <li><a href="/#products">Salt Range</a></li>
                    <li><a href="/wholesale.html">Wholesale</a></li>
                    <li><a href="/#books">Publications</a></li>
                    <li><a href="/blog/">Blog</a></li>
                    <li><a href="/#contact">Contact</a></li>
                </ul>
            </nav>
        </div>
    </header>
${body}
    <footer>
        <p>&copy; 2026 Enatingal Ltd. All rights reserved. Registered Office: London, UK.</p>
    </footer>
</body>
</html>
`;
}

export function renderPostPage(post, html) {
  const description = post.excerpt || plainExcerpt(html);
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description,
    datePublished: post.date,
    dateModified: post.updated || post.date,
    ...(post.cover ? { image: post.cover } : {}),
    author: { '@type': 'Person', name: post.author || 'Enatingal Ltd' },
    publisher: { '@type': 'Organization', name: 'Enatingal Ltd' },
    mainEntityOfPage: `${SITE_URL}/blog/${post.slug}.html`
  });
  const body = `
    <main class="post">
        <p class="back"><a href="/blog/">&larr; All posts</a></p>
        <h1>${esc(post.title)}</h1>
        <p class="meta">${esc(formatDate(post.date))}${post.author ? ' &middot; ' + esc(post.author) : ''}</p>${post.cover ? `
        <img class="cover" src="${esc(post.cover)}" alt="">` : ''}
        <article class="post-body">
${html}
        </article>
    </main>`;
  return pageShell({
    title: `${post.title} | Enatingal Ltd`,
    description,
    canonicalPath: `/blog/${post.slug}.html`,
    body,
    jsonLd,
    image: post.cover
  });
}

export function renderIndexPage(posts) {
  const sorted = [...posts].sort((a, b) => (a.date < b.date ? 1 : -1));
  const items = sorted.length
    ? sorted.map(p => `
        <article class="card">${p.cover ? `
            <a href="/blog/${esc(p.slug)}.html"><img class="thumb" src="${esc(p.cover)}" alt="" loading="lazy"></a>` : ''}
            <h2><a href="/blog/${esc(p.slug)}.html">${esc(p.title)}</a></h2>
            <p class="meta">${esc(formatDate(p.date))}${p.author ? ' &middot; ' + esc(p.author) : ''}</p>
            <p>${esc(p.excerpt)}</p>
            <a class="read-more" href="/blog/${esc(p.slug)}.html">Read more &rarr;</a>
        </article>`).join('\n')
    : '\n        <p class="empty">No posts yet. Check back soon.</p>';
  const body = `
    <main class="listing">
        <h1>Blog</h1>
        <div class="cards">${items}
        </div>
    </main>`;
  return pageShell({
    title: 'Blog | Enatingal Ltd',
    description: 'News, articles and updates from Enatingal Ltd.',
    canonicalPath: '/blog/',
    body,
    ogType: 'website'
  });
}

export function renderNotFound() {
  return pageShell({
    title: 'Post not found | Enatingal Ltd',
    description: 'This post could not be found.',
    canonicalPath: '/blog/',
    body: `
    <main class="listing">
        <h1>Post not found</h1>
        <p class="meta">It may have been moved or removed.</p>
        <p><a class="read-more" href="/blog/">&larr; Back to the blog</a></p>
    </main>`
  });
}

/* ---------- storage: Vercel Blob (public store, JSON documents) ---------- */

const POSTS_PREFIX = 'blog/posts/';
const postPath = slug => `${POSTS_PREFIX}${slug}.json`;

async function readJson(pathname) {
  try {
    const res = await get(pathname, { access: 'public', useCache: false });
    if (!res || res.statusCode !== 200) return null;
    return JSON.parse(await new Response(res.stream).text());
  } catch (e) {
    if (e && /not.?found/i.test(`${e.name} ${e.message}`)) return null;
    throw e;
  }
}

// Each post is its own file, and the list of posts is built from the store's
// file listing. There is no shared index file, so two quick saves can never
// overwrite each other or leave a stale list behind.
export async function loadPosts() {
  const { blobs } = await list({ prefix: POSTS_PREFIX, limit: 1000 });
  const docs = await Promise.all(
    blobs.filter(b => b.pathname.endsWith('.json')).map(b => readJson(b.pathname))
  );
  return docs
    .filter(Boolean)
    .map(({ markdown, updated, ...meta }) => meta);
}

export async function loadPost(slug) {
  return readJson(postPath(slug));
}

export async function savePost(post) {
  await put(postPath(post.slug), JSON.stringify(post), {
    access: 'public',
    allowOverwrite: true,
    addRandomSuffix: false,
    contentType: 'application/json',
    cacheControlMaxAge: 60
  });
}

export async function removePost(slug) {
  await del(postPath(slug));
}
