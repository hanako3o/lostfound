// ── 常數 ──
const ADMIN_ID = 'admin';
const ADMIN_PW = 'admin1234';

const CATEGORIES = ['3C產品','證件','文具','水壺','衣物','鑰匙','錢包','書籍','其他'];
const STATUS = { PENDING: '待認領', REVIEWING: '審核中', CLOSED: '已結案' };

// ── localStorage helpers ──
function getData(key, def = []) {
  try { return JSON.parse(localStorage.getItem(key)) ?? def; } catch { return def; }
}
function setData(key, val) {
  localStorage.setItem(key, JSON.stringify(val));
}

// ── 用戶 ──
function getUsers() { return getData('lf_users', []); }
function saveUsers(u) { setData('lf_users', u); }

function registerUser(studentId, password, name) {
  const users = getUsers();
  if (users.find(u => u.id === studentId)) return { ok: false, msg: '學號已被註冊' };
  users.push({ id: studentId, password, name, createdAt: Date.now() });
  saveUsers(users);
  return { ok: true };
}

function loginUser(studentId, password) {
  if (studentId === ADMIN_ID && password === ADMIN_PW) {
    setData('lf_session', { id: ADMIN_ID, name: '管理員', isAdmin: true });
    return { ok: true, isAdmin: true };
  }
  const user = getUsers().find(u => u.id === studentId && u.password === password);
  if (!user) return { ok: false, msg: '學號或密碼錯誤' };
  setData('lf_session', { id: user.id, name: user.name, isAdmin: false });
  return { ok: true, isAdmin: false };
}

function logoutUser() { localStorage.removeItem('lf_session'); }
function getSession() { return getData('lf_session', null); }
function isLoggedIn() { return !!getSession(); }
function isAdmin() { const s = getSession(); return s?.isAdmin === true; }

// ── 貼文 ──
function getPosts() { return getData('lf_posts', []); }
function savePosts(p) { setData('lf_posts', p); }

function addPost(post) {
  const posts = getPosts();
  const newPost = {
    id: 'p' + Date.now(),
    ...post,
    status: STATUS.PENDING,
    createdAt: Date.now(),
  };
  posts.unshift(newPost);
  savePosts(posts);
  return newPost.id;
}

function getPost(id) { return getPosts().find(p => p.id === id) || null; }

function updatePostStatus(id, status) {
  const posts = getPosts();
  const idx = posts.findIndex(p => p.id === id);
  if (idx === -1) return false;
  posts[idx].status = status;
  savePosts(posts);
  return true;
}

function deletePost(id) {
  const posts = getPosts().filter(p => p.id !== id);
  savePosts(posts);
}

// ── 認領申請 ──
function getClaims() { return getData('lf_claims', []); }
function saveClaims(c) { setData('lf_claims', c); }

function addClaim(postId, claim) {
  const claims = getClaims();
  const newClaim = {
    id: 'c' + Date.now(),
    postId,
    ...claim,
    status: 'pending',
    createdAt: Date.now(),
  };
  claims.push(newClaim);
  saveClaims(claims);
  updatePostStatus(postId, STATUS.REVIEWING);
  return newClaim.id;
}

function getClaimsByPost(postId) { return getClaims().filter(c => c.postId === postId); }

function updateClaim(id, status) {
  const claims = getClaims();
  const idx = claims.findIndex(c => c.id === id);
  if (idx === -1) return false;
  claims[idx].status = status;
  saveClaims(claims);
  if (status === 'approved') {
    updatePostStatus(claims[idx].postId, STATUS.CLOSED);
  }
  return true;
}

// ── 私訊 ──
// 對話以 postId + 兩個參與者組成，雙方共用同一個 key
function getChatKey(postId, userA, userB) {
  const participants = [userA, userB].sort();
  return `lf_chat_${postId}_${participants[0]}_${participants[1]}`;
}

// 對話索引：記錄所有對話，讓任一方都能查到
function getConversations() { return getData('lf_conversations', []); }
function saveConversations(c) { setData('lf_conversations', c); }

function ensureConversation(postId, userA, nameA, userB, nameB) {
  const convs = getConversations();
  const key = getChatKey(postId, userA, userB);
  let conv = convs.find(c => c.key === key);
  if (!conv) {
    const post = getPost(postId);
    conv = {
      key, postId,
      postTitle: post ? post.title : '（已刪除貼文）',
      participants: [
        { id: userA, name: nameA },
        { id: userB, name: nameB },
      ],
      lastTime: Date.now(),
    };
    convs.push(conv);
    saveConversations(convs);
  }
  return conv;
}

function getMessages(postId, userA, userB) {
  const key = getChatKey(postId, userA, userB);
  return getData(key, []);
}

function sendMessage(postId, senderId, senderName, receiverId, receiverName, text) {
  const key = getChatKey(postId, senderId, receiverId);
  ensureConversation(postId, senderId, senderName, receiverId, receiverName);
  const msgs = getData(key, []);
  msgs.push({ senderId, senderName, text, time: Date.now() });
  setData(key, msgs);
  // 更新對話最後時間
  const convs = getConversations();
  const conv = convs.find(c => c.key === key);
  if (conv) { conv.lastTime = Date.now(); saveConversations(convs); }
  return true;
}

// 取得某用戶參與的所有對話（依最後時間排序）
function getMyConversations(userId) {
  return getConversations()
    .filter(c => c.participants.some(p => p.id === userId))
    .sort((a, b) => b.lastTime - a.lastTime);
}

// ── UI 工具 ──
function statusBadge(status) {
  const map = {
    [STATUS.PENDING]: 'badge-pending',
    [STATUS.REVIEWING]: 'badge-reviewing',
    [STATUS.CLOSED]: 'badge-closed',
  };
  return `<span class="badge ${map[status] || 'badge-pending'}">${status}</span>`;
}

function typeBadge(type) {
  return type === 'found'
    ? '<span class="badge badge-found">拾獲招領</span>'
    : '<span class="badge badge-lost">遺失協尋</span>';
}

function timeAgo(ts) {
  const diff = Date.now() - ts;
  const m = Math.floor(diff / 60000);
  if (m < 1) return '剛剛';
  if (m < 60) return `${m} 分鐘前`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} 小時前`;
  return `${Math.floor(h / 24)} 天前`;
}

function categoryIcon(cat) {
  const icons = {
    '3C產品': '💻', '證件': '🪪', '文具': '✏️', '水壺': '🫙',
    '衣物': '👕', '鑰匙': '🔑', '錢包': '👛', '書籍': '📚', '其他': '📦'
  };
  return icons[cat] || '📦';
}

// ── Navbar 渲染 ──
function renderNavbar(activePage) {
  const session = getSession();
  const navbar = document.getElementById('navbar');
  if (!navbar) return;

  const links = `
    <a href="index.html" ${activePage === 'home' ? 'style="color:var(--primary);font-weight:500"' : ''}>首頁</a>
    <a href="list.html" ${activePage === 'list' ? 'style="color:var(--primary);font-weight:500"' : ''}>失物列表</a>
  `;

  let rightSection = '';
  if (session) {
    const initial = session.name.charAt(0).toUpperCase();
    rightSection = `
      <div class="navbar-user">
        ${session.isAdmin ? '<a href="admin.html" style="color:var(--amber-dark);font-weight:700">後台</a>' : ''}
        <a href="add.html" class="btn btn-primary btn-sm">+ 新增</a>
        <a href="profile.html" title="個人中心" class="nav-profile" style="display:flex;align-items:center;gap:0.5rem;padding:0;">
          <div class="avatar">${initial}</div>
          <span class="nav-profile-text">個人中心</span>
        </a>
        <button onclick="handleLogout()">登出</button>
      </div>
    `;
  } else {
    rightSection = `
      <a href="login.html">登入</a>
      <a href="register.html" class="btn btn-primary btn-sm">註冊</a>
    `;
  }

  navbar.innerHTML = `
    <a class="navbar-brand" href="index.html">
      <img src="logo-icon.png" alt="找找" class="navbar-logo">
      <img src="logo-text.png" alt="找找" class="navbar-brand-text-logo">
    </a>
    <button class="navbar-toggle" id="navbar-toggle" aria-label="選單" onclick="toggleNavMenu()">☰</button>
    <div class="navbar-links" id="navbar-links">
      ${links}
      ${rightSection}
    </div>
  `;
}

function toggleNavMenu() {
  const links = document.getElementById('navbar-links');
  if (links) links.classList.toggle('open');
}

// 點選單外部自動收合
document.addEventListener('click', function(e) {
  const navbar = document.getElementById('navbar');
  const links = document.getElementById('navbar-links');
  if (!navbar || !links || !links.classList.contains('open')) return;
  if (!navbar.contains(e.target)) links.classList.remove('open');
});

function handleLogout() {
  logoutUser();
  window.location.href = 'index.html';
}

// ── 權限守衛 ──
function requireLogin(redirect = 'login.html') {
  if (!isLoggedIn()) { window.location.href = redirect; return false; }
  return true;
}

function requireAdmin(redirect = 'index.html') {
  if (!isAdmin()) { window.location.href = redirect; return false; }
  return true;
}

// ── 示範資料（第一次載入時植入）──
function seedDemoData() {
  if (getData('lf_seeded', false)) return;

  // 示範用戶
  saveUsers([
    { id: 'B11234001', password: 'pass1234', name: '王小明', createdAt: Date.now() - 86400000 * 3 },
    { id: 'B11234002', password: 'pass1234', name: '陳美華', createdAt: Date.now() - 86400000 * 2 },
  ]);

  // 示範貼文
  const demoPosts = [
    {
      id: 'p_demo1',
      type: 'found',
      title: '拾獲黑色 AirPods Pro',
      category: '3C產品',
      location: '圖書館二樓閱覽室',
      description: '在閱覽室座位旁撿到一副黑色 AirPods Pro，有充電盒，盒內有一個耳機，另一個耳機在旁邊地板。',
      imageUrl: '',
      authorId: 'B11234001',
      authorName: '王小明',
      status: STATUS.PENDING,
      createdAt: Date.now() - 3600000 * 5,
    },
    {
      id: 'p_demo2',
      type: 'lost',
      title: '遺失學生證（請協尋）',
      category: '證件',
      location: '學生餐廳',
      description: '昨天中午在餐廳用餐後發現學生證不見了，學號為 B11234002，有找到請聯絡我，感謝！',
      imageUrl: '',
      authorId: 'B11234002',
      authorName: '陳美華',
      status: STATUS.PENDING,
      createdAt: Date.now() - 3600000 * 12,
    },
    {
      id: 'p_demo3',
      type: 'found',
      title: '拾獲藍色水壺一個',
      category: '水壺',
      location: '工程館一樓走廊',
      description: '在工程館一樓走廊椅子旁撿到一個藍色 750ml 保溫水壺，底部有貼名字貼紙但字跡模糊。',
      imageUrl: '',
      authorId: 'B11234001',
      authorName: '王小明',
      status: STATUS.CLOSED,
      createdAt: Date.now() - 86400000 * 2,
    },
  ];

  setData('lf_posts', demoPosts);
  setData('lf_seeded', true);
}
