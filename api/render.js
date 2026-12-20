import {
  isValidSlug,
  renderMarkdown,
  renderPostPage,
  renderIndexPage,
  renderNotFound,
  loadPosts,
  loadPost
} from './_lib.js';

// Public pages: /blog/ and /blog/<slug>.html are rewritten to this function (see vercel.json).
export default async function handler(req, res) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  try {
    const file = String((req.query && req.query.file) || '').replace(/\.html$/i, '');

    if (!file || file === 'index') {
      const posts = await loadPosts();
      res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
      return res.status(200).send(renderIndexPage(posts));
    }

    const post = isValidSlug(file) ? await loadPost(file) : null;
    if (!post) {
      res.setHeader('Cache-Control', 'public, s-maxage=30');
      return res.status(404).send(renderNotFound());
    }
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return res.status(200).send(renderPostPage(post, renderMarkdown(post.markdown)));
  } catch (err) {
    console.error('render error:', err.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(500).send('Something went wrong. Please try again shortly.');
  }
}
