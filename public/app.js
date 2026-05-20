const viewerSelect = document.getElementById('viewerSelect');
const peopleList = document.getElementById('peopleList');
const feedEl = document.getElementById('feed');
const profileCard = document.getElementById('profileCard');

const createUserForm = document.getElementById('createUserForm');
const newUsername = document.getElementById('newUsername');
const newBio = document.getElementById('newBio');

const createPostForm = document.getElementById('createPostForm');
const newPostContent = document.getElementById('newPostContent');

const postTemplate = document.getElementById('postTemplate');

let usersCache = [];
let selectedProfileUserId = null;

function viewerId() {
  const val = viewerSelect.value;
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function fmtTime(iso) {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

async function api(path, opts = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...opts
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error || `Request failed: ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

async function loadUsers() {
  const { users } = await api('/api/users');
  usersCache = users;

  viewerSelect.innerHTML = '';
  for (const u of users) {
    const opt = document.createElement('option');
    opt.value = u.id;
    opt.textContent = u.username;
    viewerSelect.appendChild(opt);
  }

  // Default selection
  if (users.length > 0 && !selectedProfileUserId) {
    selectedProfileUserId = users[0].id;
  }

  // Viewer select default
  if (viewerSelect.options.length > 0) {
    if (!viewerSelect.value) viewerSelect.value = users[0].id;
  }

  renderPeople();
  await loadProfile(selectedProfileUserId);
}

function renderPeople() {
  peopleList.innerHTML = '';
  for (const u of usersCache) {
    const item = document.createElement('div');
    item.className = 'person';
    item.dataset.userId = u.id;
    item.innerHTML = `
      <div>
        <div class="name">${escapeHtml(u.username)}</div>
        <div class="muted" style="font-size:12px;margin-top:4px;">${escapeHtml((u.bio || '').slice(0, 28))}</div>
      </div>
      <div style="color:var(--muted); font-size:12px;">#${u.id}</div>
    `;

    item.addEventListener('click', () => {
      selectedProfileUserId = u.id;
      loadProfile(u.id);
    });

    peopleList.appendChild(item);
  }
}

async function loadProfile(userId) {
  if (!userId) return;
  const vid = viewerId();
  const { profile, followersCount, followingCount, viewerFollows, posts } = await api(
    `/api/profile/${userId}?viewerId=${encodeURIComponent(vid || '')}`
  );

  profileCard.innerHTML = `
    <div style="display:flex; justify-content:space-between; gap:12px; align-items:flex-start">
      <div>
        <div style="font-weight:900; font-size:18px;">${escapeHtml(profile.username)}</div>
        <div class="muted" style="margin-top:6px">${escapeHtml(profile.bio || '')}</div>
      </div>
      <div style="text-align:right">
        <div class="muted">Followers</div>
        <div style="font-weight:900">${followersCount}</div>
        <div style="height:8px"></div>
        <div class="muted">Following</div>
        <div style="font-weight:900">${followingCount}</div>
      </div>
    </div>

    <div style="display:flex; gap:10px; margin-top:14px; align-items:center; flex-wrap:wrap">
      ${vid && vid !== profile.id
        ? `<button id="followBtn" class="btnPrimary">${viewerFollows ? 'Unfollow' : 'Follow'}</button>`
        : ''}
    </div>

    <div style="margin-top:14px; border-top:1px solid var(--border); padding-top:12px">
      <div class="muted" style="margin-bottom:10px">${posts.length} recent posts</div>
      <div id="profilePosts" style="display:flex; flex-direction:column; gap:12px"></div>
    </div>
  `;

  const profilePosts = document.getElementById('profilePosts');
  for (const p of posts) {
    const el = document.createElement('div');
    el.className = 'comment';
    el.innerHTML = `
      <div style="font-weight:900">${escapeHtml(profile.username)}</div>
      <div class="muted" style="font-size:12px; margin-top:6px">${fmtTime(p.created_at)}</div>
      <div style="margin-top:10px; white-space:pre-wrap">${escapeHtml(p.content)}</div>
      <div class="muted" style="font-size:12px; margin-top:10px">
        Likes: ${p.likesCount} • Comments: ${p.commentsCount}
      </div>
    `;
    profilePosts.appendChild(el);
  }

  const followBtn = document.getElementById('followBtn');
  if (followBtn) {
    followBtn.addEventListener('click', async () => {
      const targetUserId = profile.id;
      const isFollowingNow = followBtn.textContent.trim().toLowerCase() === 'unfollow';

      if (isFollowingNow) {
        await api('/api/unfollow', {
          method: 'POST',
          body: JSON.stringify({ viewerId: vid, targetUserId })
        });
      } else {
        await api('/api/follow', {
          method: 'POST',
          body: JSON.stringify({ viewerId: vid, targetUserId })
        });
      }

      await loadProfile(targetUserId);
    });
  }
}

async function loadFeed() {
  const vid = viewerId();
  const { posts } = await api(`/api/feed?viewerId=${encodeURIComponent(vid || '')}`);
  feedEl.innerHTML = '';

  for (const p of posts) {
    feedEl.appendChild(await renderPost(p));
  }
}

async function renderPost(p) {
  const node = postTemplate.content.cloneNode(true);
  const postEl = node.querySelector('.post');
  postEl.dataset.postId = p.id;

  node.querySelector('.username').textContent = p.username;
  node.querySelector('.meta').textContent = fmtTime(p.created_at);
  node.querySelector('.postContent').textContent = p.content;

  const likeBtn = node.querySelector('.likeBtn');
  const likesCountEl = node.querySelector('.likesCount');
  const likeCountEl = node.querySelector('.likeCount');
  const commentsCountEl = node.querySelector('.commentsCount');

  likeBtn.classList.toggle('active', !!p.likedByViewer);
  likesCountEl.textContent = String(p.likesCount);
  likeCountEl.textContent = String(p.likesCount);
  commentsCountEl.textContent = String(p.commentsCount);

  likeBtn.addEventListener('click', async () => {
    if (!viewerId()) return;
    const { liked, likesCount } = await api(`/api/posts/${p.id}/like?viewerId=${encodeURIComponent(viewerId())}`, {
      method: 'POST',
      body: JSON.stringify({ viewerId: viewerId() })
    });

    likeBtn.classList.toggle('active', liked);
    likesCountEl.textContent = String(likesCount);
    likeCountEl.textContent = String(likesCount);
  });

  // Comments lazy load
  const commentsList = node.querySelector('.commentsList');
  commentsList.innerHTML = `<div class="muted" style="font-size:13px">Loading comments...</div>`;
  loadComments(p.id, commentsList);

  const commentForm = node.querySelector('.commentForm');
  const commentInput = node.querySelector('.commentInput');

  commentForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const content = commentInput.value.trim();
    if (!content) return;

    const vid = viewerId();
    if (!vid) return;

    await api(`/api/posts/${p.id}/comments?viewerId=${encodeURIComponent(vid)}`, {
      method: 'POST',
      body: JSON.stringify({ viewerId: vid, content })
    });

    commentInput.value = '';
    await loadComments(p.id, commentsList);
    // refresh comments count locally
    const count = commentsList.querySelectorAll('.comment').length;
    commentsCountEl.textContent = String(count);
  });

  return node;
}

async function loadComments(postId, listEl) {
  const { comments } = await api(`/api/posts/${postId}/comments`);
  listEl.innerHTML = '';

  if (!comments.length) {
    listEl.innerHTML = `<div class="muted" style="font-size:13px">No comments yet.</div>`;
    return;
  }

  for (const c of comments) {
    const el = document.createElement('div');
    el.className = 'comment';
    el.innerHTML = `
      <div class="cUser">${escapeHtml(c.username)}</div>
      <div class="cText">${escapeHtml(c.content)}</div>
      <div class="cTime">${fmtTime(c.created_at)}</div>
    `;
    listEl.appendChild(el);
  }
}

createUserForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = newUsername.value.trim();
  const bio = newBio.value.trim();
  if (!username) return;

  try {
    const data = await api('/api/users', {
      method: 'POST',
      body: JSON.stringify({ username, bio })
    });

    newUsername.value = '';
    newBio.value = '';

    await loadUsers();
    // pick created user
    viewerSelect.value = data.user.id;
    selectedProfileUserId = data.user.id;
    await loadProfile(selectedProfileUserId);
    await loadFeed();
  } catch (err) {
    alert(err.message);
  }
});

createPostForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const vid = viewerId();
  if (!vid) return alert('Pick a viewer user');

  const content = newPostContent.value.trim();
  if (!content) return;

  await api('/api/posts', {
    method: 'POST',
    body: JSON.stringify({ viewerId: vid, userId: vid, content })
  });

  newPostContent.value = '';
  await loadFeed();
});

viewerSelect.addEventListener('change', async () => {
  await loadProfile(selectedProfileUserId);
  await loadFeed();
});

function escapeHtml(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '<')
    .replaceAll('>', '>')
    .replaceAll('"', '"')
    .replaceAll("'", '&#039;');
}

// Boot
(async function init() {
  try {
    await loadUsers();
    await loadFeed();
  } catch (e) {
    console.error(e);
    feedEl.innerHTML = `<div class="card">Failed to load: ${escapeHtml(e.message)}</div>`;
  }
})();

