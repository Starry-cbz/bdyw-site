const login = document.querySelector('#admin-login');
const passwordField = document.querySelector('#admin-password');
const actions = document.querySelector('#admin-actions');
const refresh = document.querySelector('#admin-refresh');
const logout = document.querySelector('#admin-logout');
const statusLine = document.querySelector('#admin-status');
const queue = document.querySelector('#admin-queue');
const list = queue.querySelector('.comment-list');
const storageKey = 'bdyw-admin-password';
const dateFormat = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });
let password = '';
let busy = false;

function setSession(value) {
  password = value;
  try {
    if (password) sessionStorage.setItem(storageKey, password);
    else sessionStorage.removeItem(storageKey);
  } catch {}
  login.hidden = Boolean(password);
  actions.hidden = !password;
  queue.hidden = !password;
  if (!password) list.replaceChildren();
}

function setBusy(value) {
  busy = value;
  for (const control of document.querySelectorAll('.comment-admin button, #admin-password')) {
    control.disabled = busy;
  }
}

async function adminRequest(credential, operation) {
  const headers = { 'x-admin-password': credential };
  const options = { headers };
  if (operation) {
    headers['Content-Type'] = 'application/json';
    options.method = 'POST';
    options.body = JSON.stringify(operation);
  }
  const response = await fetch('/api/admin', options);
  if (response.status === 401) setSession('');
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? '审核请求失败，请稍后再试。');
  return data;
}

function renderComment(comment) {
  const item = document.createElement('li');
  const meta = document.createElement('p');
  const name = document.createElement('strong');
  const path = document.createElement('span');
  const time = document.createElement('time');
  const content = document.createElement('p');
  const controls = document.createElement('div');
  meta.className = 'comment-meta';
  name.textContent = comment.nickname;
  path.textContent = comment.path;
  time.dateTime = comment.created_at;
  time.textContent = dateFormat.format(new Date(comment.created_at));
  content.className = 'comment-content';
  content.textContent = comment.content;
  controls.className = 'comment-actions';
  for (const [action, label] of [['approve', '批准'], ['delete', '删除']]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.action = action;
    button.textContent = label;
    button.addEventListener('click', () => moderate(item, action, comment.id));
    controls.append(button);
  }
  meta.append(name, path, time);
  item.append(meta, content, controls);
  return item;
}

async function loadQueue(credential) {
  if (busy) return;
  setBusy(true);
  statusLine.textContent = '正在加载待审核评论…';
  try {
    const { comments } = await adminRequest(credential);
    list.replaceChildren(...comments.map(renderComment));
    setSession(credential);
    passwordField.value = '';
    statusLine.textContent = comments.length ? `待审核：${comments.length} 条` : '没有待审核的评论。';
  } catch (error) {
    statusLine.textContent = error instanceof TypeError || error instanceof SyntaxError
      ? '无法加载待审核评论，请检查连接后重试。' : error.message;
  } finally {
    setBusy(false);
  }
}

async function moderate(item, action, id) {
  if (busy || !password) return;
  setBusy(true);
  statusLine.textContent = '正在处理…';
  try {
    await adminRequest(password, { action, id });
    item.remove();
    const result = action === 'approve' ? '评论已批准。' : '评论已删除。';
    statusLine.textContent = `${result}${list.children.length ? `待审核：${list.children.length} 条` : '没有待审核的评论。'}`;
  } catch (error) {
    statusLine.textContent = error instanceof TypeError || error instanceof SyntaxError
      ? '审核请求失败，请稍后再试。' : error.message;
  } finally {
    setBusy(false);
  }
}

login.addEventListener('submit', event => {
  event.preventDefault();
  void loadQueue(passwordField.value);
});
refresh.addEventListener('click', () => loadQueue(password));
logout.addEventListener('click', () => {
  setSession('');
  statusLine.textContent = '已退出审核。';
  passwordField.focus();
});

login.hidden = false;
let storedPassword;
try { storedPassword = sessionStorage.getItem(storageKey); } catch {}
if (storedPassword) void loadQueue(storedPassword);
