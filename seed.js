const db = require('./db');

function main() {
  // Seed only if empty
  const usersCount = db.db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  if (usersCount > 0) return;

  const alice = db.createUser({ username: 'alice', bio: 'Coffee enthusiast ☕️' });
  const bob = db.createUser({ username: 'bob', bio: 'Building things' });
  const charlie = db.createUser({ username: 'charlie', bio: 'React & Express' });

  db.setFollow({ followerId: alice.id, followedId: bob.id });
  db.setFollow({ followerId: bob.id, followedId: charlie.id });

  const p1 = db.createPost({ userId: alice.id, content: 'Hello world! This is my first post.' });
  const p2 = db.createPost({ userId: bob.id, content: 'Mini social app—let’s go 🚀' });

  db.createComment({ userId: charlie.id, postId: p1.id, content: 'Nice! Welcome 🎉' });
  db.createComment({ userId: bob.id, postId: p1.id, content: 'Great start!' });

  db.toggleLike({ userId: bob.id, postId: p1.id });
  db.toggleLike({ userId: charlie.id, postId: p2.id });
}

main();
console.log('Seed complete (if database was empty).');

