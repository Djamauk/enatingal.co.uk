import {
  safeEqual,
  slugify,
  isValidSlug,
  cleanHttpsUrl,
  renderMarkdown,
  plainExcerpt,
  loadPosts,
  loadPost,
  savePost,
  removePost
} from './_lib.js';

const MAX_TITLE = 140;
const MAX_EXCERPT = 300;
const MAX_AUTHOR = 80;
const MAX_BODY = 200000;

function send(res, status, payload) {
  res.status(status).json(payload);
}

export default async function handler(req, res) {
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
        const post = await loadPost(body.slug);
        if (!post) return send(res, 404, { error: 'Post not found' });
        return send(res, 200, { post });
      }

      case 'preview': {
        const html = renderMarkdown(String(body.markdown || '').slice(0, MAX_BODY));
        return send(res, 200, { html });
      }

      case 'publish': {
        const title = String(body.title || '').trim().slice(0, MAX_TITLE);
        const markdown = String(body.markdown || '').slice(0, MAX_BODY);
        const author = String(body.author || '').trim().slice(0, MAX_AUTHOR);
        const cover = cleanHttpsUrl(body.cover);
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
        const date = existing ? existing.date : now;
        const entry = { slug, title, excerpt, author, cover, date };
        const nextPosts = existing ? posts.map(p => (p.slug === slug ? entry : p)) : [...posts, entry];

        await savePost({ ...entry, updated: now, markdown }, nextPosts);
        return send(res, 200, { ok: true, slug, url: `/blog/${slug}.html` });
      }

      case 'delete': {
        if (!isValidSlug(body.slug)) return send(res, 400, { error: 'Invalid post' });
        const posts = await loadPosts();
        if (!posts.find(p => p.slug === body.slug)) return send(res, 404, { error: 'Post not found' });
        await removePost(body.slug, posts.filter(p => p.slug !== body.slug));
        return send(res, 200, { ok: true });
      }

      default:
        return send(res, 400, { error: 'Unknown action' });
    }
  } catch (err) {
    console.error('blog api error:', err.message);
    return send(res, 500, { error: 'Something went wrong while saving. Please try again.' });
  }
}
