'use strict';

const {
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
} = require('./_lib');

const MAX_TITLE = 140;
const MAX_EXCERPT = 300;
const MAX_AUTHOR = 80;
const MAX_BODY = 200000;

function send(res, status, payload) {
  res.status(status).json(payload);
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return send(res, 405, { error: 'Method not allowed' });
  }

  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return send(res, 500, { error: 'ADMIN_PASSWORD is not set on the server' });

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const { password, action } = body;

  if (typeof password !== 'string' || !safeEqual(password, expected)) {
    await new Promise(r => setTimeout(r, 800)); // slow down guessing
    return send(res, 401, { error: 'Wrong password' });
  }

  try {
    switch (action) {
      case 'login':
        return send(res, 200, { ok: true });

      case 'list': {
        const posts = await loadPosts();
        posts.sort((a, b) => (a.date < b.date ? 1 : -1));
        return send(res, 200, { posts });
      }

      case 'get': {
        if (!isValidSlug(body.slug)) return send(res, 400, { error: 'Invalid post' });
        const text = await readRepoFile(`content/blog/${body.slug}.json`);
        if (!text) return send(res, 404, { error: 'Post not found' });
        return send(res, 200, { post: JSON.parse(text) });
      }

      case 'preview': {
        const html = renderMarkdown(String(body.markdown || '').slice(0, MAX_BODY));
        return send(res, 200, { html });
      }

      case 'publish': {
        const title = String(body.title || '').trim().slice(0, MAX_TITLE);
        const markdown = String(body.markdown || '').slice(0, MAX_BODY);
        const author = String(body.author || '').trim().slice(0, MAX_AUTHOR);
        if (!title) return send(res, 400, { error: 'Please add a title' });
        if (!markdown.trim()) return send(res, 400, { error: 'Please write some content' });

        const html = renderMarkdown(markdown);
        const excerpt = (String(body.excerpt || '').trim() || plainExcerpt(html)).slice(0, MAX_EXCERPT);

        const posts = await loadPosts();
        const editing = body.slug && isValidSlug(body.slug) ? body.slug : null;
        let slug = editing || slugify(title);
        if (!isValidSlug(slug)) return send(res, 400, { error: 'Could not make a web address from that title' });

        if (!editing && posts.find(p => p.slug === slug)) {
          // new post whose title matches an old one: make the address unique
          let n = 2;
          while (posts.find(p => p.slug === `${slug}-${n}`)) n++;
          slug = `${slug}-${n}`;
        }
        const existing = posts.find(p => p.slug === slug);

        const now = new Date().toISOString();
        const post = {
          slug,
          title,
          excerpt,
          author,
          date: existing ? existing.date : now,
          updated: now
        };

        const nextPosts = existing
          ? posts.map(p => (p.slug === slug ? { slug, title, excerpt, author, date: post.date } : p))
          : [...posts, { slug, title, excerpt, author, date: post.date }];

        await commitFiles(
          [
            { path: `blog/${slug}.html`, content: renderPostPage(post, html) },
            { path: `content/blog/${slug}.json`, content: JSON.stringify({ ...post, markdown }, null, 2) + '\n' },
            { path: 'blog/posts.json', content: JSON.stringify(nextPosts, null, 2) + '\n' },
            { path: 'blog/index.html', content: renderIndexPage(nextPosts) }
          ],
          `Blog: ${existing ? 'update' : 'publish'} "${title}"`
        );
        return send(res, 200, { ok: true, slug, url: `/blog/${slug}.html` });
      }

      case 'delete': {
        if (!isValidSlug(body.slug)) return send(res, 400, { error: 'Invalid post' });
        const posts = await loadPosts();
        if (!posts.find(p => p.slug === body.slug)) return send(res, 404, { error: 'Post not found' });
        const nextPosts = posts.filter(p => p.slug !== body.slug);
        await commitFiles(
          [
            { path: `blog/${body.slug}.html`, delete: true },
            { path: `content/blog/${body.slug}.json`, delete: true },
            { path: 'blog/posts.json', content: JSON.stringify(nextPosts, null, 2) + '\n' },
            { path: 'blog/index.html', content: renderIndexPage(nextPosts) }
          ],
          `Blog: delete "${body.slug}"`
        );
        return send(res, 200, { ok: true });
      }

      default:
        return send(res, 400, { error: 'Unknown action' });
    }
  } catch (err) {
    console.error('blog api error:', err.message);
    return send(res, 500, { error: 'Something went wrong while saving. Please try again.' });
  }
};
