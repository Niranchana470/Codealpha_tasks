const path = require('path');
const express = require('express');
const cors = require('cors');

const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Static frontend
app.use(express.static(path.join(__dirname, 'public')));

function requireUserId(req, res, next) {
  const viewerId = req.query.viewerId || req.body?.viewerId;
  if (!viewerId) return next();
  const n = Number(viewerId);
  if (Number.isNaN(n) || n <= 0) return res.status(400).json({ error: 'Invalid viewerId' });
  req.viewerId = n;
  return next();
}

app.get('/api/users', (req, res) => {
  res.json({ users: db.listUsers() });
});

app.post('/api/users', (req, res) => {
  const { username, bio } = req.body || {};
  if (!username || typeof username !== 'string' || !username.trim()) {
    return res.status(400).json({ error: 'username is required' });
  }
  const existing = db.getUserByUsername(username.trim());
  if (existing) {
    return res.status(409).json({ error: 'username already exists', user: existing });
  }
  const user = db.createUser({ username: username.trim(), bio: bio || '' });
  res.status(201).json({ user });
});

app.get('/api/profile/:userId', requireUserId, (req, res) => {
  const userId = Number(req.params.userId);
  if (!Number.isFinite(userId) || userId <= 0) return res.status(400).json({ error: 'Invalid userId' });

  const user = db.getUserById(userId);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const viewerId = req.viewerId;
  const followersCount = db.getFollowersCount(userId);
  const followingCount = db.getFollowingCount(userId);

  let viewerFollows = false;
  if (viewerId) {
    viewerFollows = db.isFollowing({ followerId: viewerId, followedId: userId });
  }

  const posts = db.listPostsByUser({ userId, viewerId: viewerId || null });

  res.json({
    profile: user,
    followersCount,
    followingCount,
    viewerFollows,
    posts
  });
});

app.get('/api/feed', requireUserId, (req, res) => {
  const posts = db.listPostsForFeed({ viewerId: req.viewerId || null });
  res.json({ posts });
});

app.post('/api/posts', requireUserId, (req, res) => {
  const { userId, content } = req.body || {};
  const viewerId = req.viewerId;
  const effectiveUserId = userId ?? viewerId;

  const uid = Number(effectiveUserId);
  if (!uid || Number.isNaN(uid) || uid <= 0) return res.status(400).json({ error: 'userId (or viewerId) is required' });
  if (!content || typeof content !== 'string' || !content.trim()) return res.status(400).json({ error: 'content is required' });

  const user = db.getUserById(uid);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const post = db.createPost({ userId: uid, content: content.trim() });
  res.status(201).json({ post });
});

app.post('/api/posts/:postId/like', requireUserId, (req, res) => {
  const postId = Number(req.params.postId);
  const viewerId = req.viewerId;
  if (!viewerId) return res.status(400).json({ error: 'viewerId is required' });

  if (!Number.isFinite(postId) || postId <= 0) return res.status(400).json({ error: 'Invalid postId' });

  const post = db.getPostById(postId);
  if (!post) return res.status(404).json({ error: 'Post not found' });

  const result = db.toggleLike({ userId: viewerId, postId });
  res.json({ ...result, postId });
});

app.get('/api/posts/:postId/comments', (req, res) => {
  const postId = Number(req.params.postId);
  if (!Number.isFinite(postId) || postId <= 0) return res.status(400).json({ error: 'Invalid postId' });

  res.json({ comments: db.listCommentsForPost({ postId }) });
});

app.post('/api/posts/:postId/comments', requireUserId, (req, res) => {
  const postId = Number(req.params.postId);
  const viewerId = req.viewerId;
  if (!viewerId) return res.status(400).json({ error: 'viewerId is required' });

  const { content } = req.body || {};
  if (!content || typeof content !== 'string' || !content.trim()) return res.status(400).json({ error: 'content is required' });

  const post = db.getPostById(postId);
  if (!post) return res.status(404).json({ error: 'Post not found' });

  const comment = db.createComment({ userId: viewerId, postId, content: content.trim() });
  res.status(201).json({ comment });
});

app.post('/api/follow', requireUserId, (req, res) => {
  const viewerId = req.viewerId;
  const { targetUserId } = req.body || {};

  if (!viewerId) return res.status(400).json({ error: 'viewerId is required' });
  const followedId = Number(targetUserId);
  if (!Number.isFinite(followedId) || followedId <= 0) return res.status(400).json({ error: 'Invalid targetUserId' });

  db.setFollow({ followerId: viewerId, followedId });
  res.json({ ok: true });
});

app.post('/api/unfollow', requireUserId, (req, res) => {
  const viewerId = req.viewerId;
  const { targetUserId } = req.body || {};

  if (!viewerId) return res.status(400).json({ error: 'viewerId is required' });
  const followedId = Number(targetUserId);
  if (!Number.isFinite(followedId) || followedId <= 0) return res.status(400).json({ error: 'Invalid targetUserId' });

  db.unsetFollow({ followerId: viewerId, followedId });
  res.json({ ok: true });
});

// API: does viewer follow profile? (optional helper)
app.get('/api/follows/:targetUserId', requireUserId, (req, res) => {
  const viewerId = req.viewerId;
  if (!viewerId) return res.status(400).json({ error: 'viewerId is required' });

  const targetUserId = Number(req.params.targetUserId);
  if (!Number.isFinite(targetUserId) || targetUserId <= 0) return res.status(400).json({ error: 'Invalid targetUserId' });

  res.json({ following: db.isFollowing({ followerId: viewerId, followedId: targetUserId }) });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Seed if needed before starting the server
try {
  require('./seed');
} catch (e) {
  console.error('Seed skipped/failed:', e?.message || e);
}

const server = app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Set a different PORT before starting the app, for example:`);
    console.error(`  set PORT=3001 && node server.js`);
    process.exit(1);
  }

  console.error('Server error:', err);
  process.exit(1);
});

