'use strict';

const crypto = require('crypto');
const { marked } = require('marked');
const sanitizeHtml = require('sanitize-html');

const SITE_URL = 'https://www.enatingal.com';

/* ---------- helpers ---------- */

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
}

function isValidSlug(s) {
  return typeof s === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) && s.length <= 80;
}

function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/* ---------- markdown ---------- */

function renderMarkdown(md) {
  const raw = marked.parse(String(md || ''), { gfm: true, breaks: false });
  return sanitizeHtml(raw, {
    allowedTags: [
      'h2', 'h3', 'h4', 'p', 'a', 'ul', 'ol', 'li', 'strong', 'em', 'b', 'i', 'blockquote',
      'code', 'pre', 'hr', 'br', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'del'
    ],
    allowedAttributes: {
      a: ['href', 'title', 'rel'],
      img: ['src', 'alt', 'title', 'loading'],
      th: ['align'],
      td: ['align']
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: { img: ['https'] },
    transformTags: {
      h1: 'h2',
      a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }),
      img: sanitizeHtml.simpleTransform('img', { loading: 'lazy' })
    },
  });
}

function plainExcerpt(html, max = 160) {
  const text = sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= max) return text;
  return text.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
}

/* ---------- page templates (match the main site look) ---------- */

function pageShell({ title, description, canonicalPath, body, jsonLd }) {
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
    <meta property="og:type" content="article">
    <meta property="og:url" content="${esc(canonical)}">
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

function renderPostPage(post, html) {
  const description = post.excerpt || plainExcerpt(html);
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description,
    datePublished: post.date,
    dateModified: post.updated || post.date,
    author: { '@type': 'Person', name: post.author || 'Enatingal Ltd' },
    publisher: { '@type': 'Organization', name: 'Enatingal Ltd' },
    mainEntityOfPage: `${SITE_URL}/blog/${post.slug}.html`
  });
  const body = `
    <main class="post">
        <p class="back"><a href="/blog/">&larr; All posts</a></p>
        <h1>${esc(post.title)}</h1>
        <p class="meta">${esc(formatDate(post.date))}${post.author ? ' &middot; ' + esc(post.author) : ''}</p>
        <article class="post-body">
${html}
        </article>
    </main>`;
  return pageShell({
    title: `${post.title} | Enatingal Ltd`,
    description,
    canonicalPath: `/blog/${post.slug}.html`,
    body,
    jsonLd
  });
}

function renderIndexPage(posts) {
  const sorted = [...posts].sort((a, b) => (a.date < b.date ? 1 : -1));
  const items = sorted.length
    ? sorted.map(p => `
        <article class="card">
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
    body
  });
}

/* ---------- GitHub: read files and commit several files at once ---------- */

function ghConfig() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error('GITHUB_TOKEN is not set on the server');
  return {
    token,
    repo: process.env.GITHUB_REPO || 'Djamauk/enatingal.co.uk',
    branch: process.env.GITHUB_BRANCH || 'main'
  };
}

async function gh(path, { method = 'GET', body, accept } = {}) {
  const { token } = ghConfig();
  const res = await fetch('https://api.github.com' + path, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: accept || 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'enatingal-blog-gateway',
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  if (res.status === 404 && method === 'GET') return null;
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub ${method} ${path} failed (${res.status}): ${text.slice(0, 200)}`);
  }
  return accept && accept.includes('raw') ? res.text() : res.json();
}

async function readRepoFile(filePath) {
  const { repo, branch } = ghConfig();
  const text = await gh(
    `/repos/${repo}/contents/${filePath.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(branch)}`,
    { accept: 'application/vnd.github.raw+json' }
  );
  return text;
}

/**
 * Commit many file changes in ONE commit (so Vercel only deploys once).
 * changes: [{ path, content }]  -> create/update (utf-8 text)
 *          [{ path, delete: true }] -> remove
 */
async function commitFiles(changes, message) {
  const { repo, branch } = ghConfig();
  const ref = await gh(`/repos/${repo}/git/ref/heads/${encodeURIComponent(branch)}`);
  const baseSha = ref.object.sha;
  const baseCommit = await gh(`/repos/${repo}/git/commits/${baseSha}`);

  const tree = changes.map(c =>
    c.delete
      ? { path: c.path, mode: '100644', type: 'blob', sha: null }
      : { path: c.path, mode: '100644', type: 'blob', content: c.content }
  );
  const newTree = await gh(`/repos/${repo}/git/trees`, {
    method: 'POST',
    body: { base_tree: baseCommit.tree.sha, tree }
  });
  const commit = await gh(`/repos/${repo}/git/commits`, {
    method: 'POST',
    body: {
      message,
      tree: newTree.sha,
      parents: [baseSha],
      author: { name: 'Blog gateway', email: 'saiddirie@enatingal.com' }
    }
  });
  await gh(`/repos/${repo}/git/refs/heads/${encodeURIComponent(branch)}`, {
    method: 'PATCH',
    body: { sha: commit.sha }
  });
  return commit.sha;
}

async function loadPosts() {
  const text = await readRepoFile('blog/posts.json');
  if (!text) return [];
  try {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

module.exports = {
  esc,
  safeEqual,
  slugify,
  isValidSlug,
  renderMarkdown,
  plainExcerpt,
  renderPostPage,
  renderIndexPage,
  readRepoFile,
  commitFiles,
  loadPosts
};
