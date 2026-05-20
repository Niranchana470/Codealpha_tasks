const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'data.sqlite');

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function createDb() {
  ensureDir();
  const db = new Database(DB_PATH);

  // Enable foreign keys
  db.pragma('foreign_keys = ON');

  // Schema
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      bio TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- likes: one row per (user_id, post_id)
    CREATE TABLE IF NOT EXISTS likes (
      user_id INTEGER NOT NULL,
      post_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, post_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    );

    -- follows: one row per (follower_id, followed_id)
    CREATE TABLE IF NOT EXISTS follows (
      follower_id INTEGER NOT NULL,
      followed_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (follower_id, followed_id),
      FOREIGN KEY (follower_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (followed_id) REFERENCES users(id) ON DELETE CASCADE,
      CHECK (follower_id <> followed_id)
    );

    CREATE INDEX IF NOT EXISTS idx_posts_created_at ON posts(created_at);
    CREATE INDEX IF NOT EXISTS idx_comments_post_id ON comments(post_id);
    CREATE INDEX IF NOT EXISTS idx_likes_post_id ON likes(post_id);
    CREATE INDEX IF NOT EXISTS idx_follows_followed_id ON follows(followed_id);
  `);

  return db;
}

const db = createDb();

// Users
function getUserById(id) {
  return db.prepare('SELECT id, username, bio FROM users WHERE id = ?').get(id);
}

function getUserByUsername(username) {
  return db.prepare('SELECT id, username, bio FROM users WHERE username = ?').get(username);
}

function createUser({ username, bio }) {
  const info = db
    .prepare('INSERT INTO users (username, bio) VALUES (?, ?)')
    .run(username, bio || '');
  return getUserById(info.lastInsertRowid);
}

function listUsers() {
  return db.prepare('SELECT id, username, bio FROM users ORDER BY username').all();
}

// Follow
function isFollowing({ followerId, followedId }) {
  const row = db
    .prepare('SELECT 1 FROM follows WHERE follower_id = ? AND followed_id = ?')
    .get(followerId, followedId);
  return !!row;
}

function setFollow({ followerId, followedId }) {
  if (followerId === followedId) return;
  db.prepare('INSERT OR IGNORE INTO follows (follower_id, followed_id) VALUES (?, ?)').run(followerId, followedId);
}

function unsetFollow({ followerId, followedId }) {
  db.prepare('DELETE FROM follows WHERE follower_id = ? AND followed_id = ?').run(followerId, followedId);
}

function getFollowersCount(userId) {
  const row = db.prepare('SELECT COUNT(*) as c FROM follows WHERE followed_id = ?').get(userId);
  return row.c;
}

function getFollowingCount(userId) {
  const row = db.prepare('SELECT COUNT(*) as c FROM follows WHERE follower_id = ?').get(userId);
  return row.c;
}

// Posts
function createPost({ userId, content }) {
  const info = db
    .prepare('INSERT INTO posts (user_id, content) VALUES (?, ?)')
    .run(userId, content);
  return getPostById(info.lastInsertRowid);
}

function getPostById(id) {
  const post = db
    .prepare(`
      SELECT p.id, p.user_id, p.content, p.created_at,
             u.username
      FROM posts p
      JOIN users u ON u.id = p.user_id
      WHERE p.id = ?
    `)
    .get(id);

  if (!post) return null;

  const likesCount = db.prepare('SELECT COUNT(*) as c FROM likes WHERE post_id = ?').get(id).c;
  const commentsCount = db.prepare('SELECT COUNT(*) as c FROM comments WHERE post_id = ?').get(id).c;

  return { ...post, likesCount, commentsCount };
}

function toggleLike({ userId, postId }) {
  // Returns { liked: boolean, likesCount }
  const exists = db.prepare('SELECT 1 FROM likes WHERE user_id = ? AND post_id = ?').get(userId, postId);
  if (exists) {
    db.prepare('DELETE FROM likes WHERE user_id = ? AND post_id = ?').run(userId, postId);
  } else {
    db.prepare('INSERT OR IGNORE INTO likes (user_id, post_id) VALUES (?, ?)').run(userId, postId);
  }
  const liked = !exists;
  const likesCount = db.prepare('SELECT COUNT(*) as c FROM likes WHERE post_id = ?').get(postId).c;
  return { liked, likesCount };
}

function isPostLikedBy({ userId, postId }) {
  const row = db.prepare('SELECT 1 FROM likes WHERE user_id = ? AND post_id = ?').get(userId, postId);
  return !!row;
}

function listPostsForFeed({ viewerId }) {
  // Simple feed: latest posts from anyone, ordered by created_at
  // Include viewer-specific liked info and counts.
  const rows = db
    .prepare(`
      SELECT
        p.id,
        p.user_id,
        p.content,
        p.created_at,
        u.username
      FROM posts p
      JOIN users u ON u.id = p.user_id
      ORDER BY p.created_at DESC, p.id DESC
      LIMIT 50
    `)
    .all();

  return rows.map((p) => {
    const likesCount = db.prepare('SELECT COUNT(*) as c FROM likes WHERE post_id = ?').get(p.id).c;
    const commentsCount = db.prepare('SELECT COUNT(*) as c FROM comments WHERE post_id = ?').get(p.id).c;
    const likedByViewer = viewerId ? isPostLikedBy({ userId: viewerId, postId: p.id }) : false;
    return { ...p, likesCount, commentsCount, likedByViewer };
  });
}

function listPostsByUser({ userId, viewerId }) {
  const rows = db
    .prepare(`
      SELECT
        p.id,
        p.user_id,
        p.content,
        p.created_at,
        u.username
      FROM posts p
      JOIN users u ON u.id = p.user_id
      WHERE p.user_id = ?
      ORDER BY p.created_at DESC, p.id DESC
      LIMIT 50
    `)
    .all(userId);

  return rows.map((p) => {
    const likesCount = db.prepare('SELECT COUNT(*) as c FROM likes WHERE post_id = ?').get(p.id).c;
    const commentsCount = db.prepare('SELECT COUNT(*) as c FROM comments WHERE post_id = ?').get(p.id).c;
    const likedByViewer = viewerId ? isPostLikedBy({ userId: viewerId, postId: p.id }) : false;
    return { ...p, likesCount, commentsCount, likedByViewer };
  });
}

// Comments
function createComment({ userId, postId, content }) {
  const info = db
    .prepare('INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)')
    .run(postId, userId, content);
  const row = db
    .prepare(`
      SELECT c.id, c.post_id, c.user_id, c.content, c.created_at, u.username
      FROM comments c
      JOIN users u ON u.id = c.user_id
      WHERE c.id = ?
    `)
    .get(info.lastInsertRowid);
  return row;
}

function listCommentsForPost({ postId }) {
  return db
    .prepare(`
      SELECT c.id, c.post_id, c.user_id, c.content, c.created_at, u.username
      FROM comments c
      JOIN users u ON u.id = c.user_id
      WHERE c.post_id = ?
      ORDER BY c.created_at ASC, c.id ASC
    `)
    .all(postId);
}

module.exports = {
  db,
  // users
  getUserById,
  getUserByUsername,
  createUser,
  listUsers,
  // follow
  isFollowing,
  setFollow,
  unsetFollow,
  getFollowersCount,
  getFollowingCount,
  // posts
  createPost,
  getPostById,
  listPostsForFeed,
  listPostsByUser,
  toggleLike,
  isPostLikedBy,
  // comments
  createComment,
  listCommentsForPost
};

