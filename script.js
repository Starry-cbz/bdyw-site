// Keep whitespace and the final newline from the original code block.
async function writeCodeToClipboard(text, button) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers and some embedded pages need the selection-based API.
    const field = document.createElement('textarea');
    field.className = 'copy-buffer';
    field.value = text;
    field.readOnly = true;
    document.body.append(field);
    field.select();

    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      field.remove();
      button.focus({ preventScroll: true });
    }
  }
}

const languageNames = {
  bash: 'Shell',
  caddyfile: 'Caddyfile',
  ini: 'INI',
  nginx: 'Nginx',
  text: '文本',
  toml: 'TOML',
  yaml: 'YAML',
};

for (const code of document.querySelectorAll('.prose pre > code')) {
  const pre = code.parentElement;
  const wrapper = document.createElement('div');
  const toolbar = document.createElement('div');
  const language = document.createElement('span');
  const button = document.createElement('button');
  const status = document.createElement('span');

  wrapper.className = 'code-wrap';
  toolbar.className = 'code-toolbar';
  const languageKey = Array.from(code.classList).find(name => name.startsWith('language-'));
  language.textContent = languageNames[languageKey?.slice('language-'.length)] ?? '配置';
  pre.setAttribute('role', 'region');
  pre.setAttribute('aria-label', `${language.textContent}代码块`);
  button.className = 'copy-btn';
  button.type = 'button';
  button.innerHTML = '<svg class="icon" aria-hidden="true"><use href="/images/icons.svg#copy"></use></svg><span>复制</span>';
  const label = button.querySelector('span');
  status.className = 'visually-hidden';
  status.setAttribute('role', 'status');

  pre.before(wrapper);
  toolbar.append(language, button, status);
  wrapper.append(toolbar, pre);

  let resetTimer;
  let copying = false;
  button.addEventListener('click', async () => {
    if (copying) return;
    copying = true;
    clearTimeout(resetTimer);
    status.textContent = '';

    const copied = await writeCodeToClipboard(code.textContent, button);
    button.classList.toggle('copied', copied);
    label.textContent = copied ? '已复制' : '复制失败';
    status.textContent = copied ? '代码已复制到剪贴板' : '无法访问剪贴板，请手动选中代码复制';
    copying = false;
    resetTimer = setTimeout(() => {
      button.classList.remove('copied');
      label.textContent = '复制';
      status.textContent = '';
    }, 3000);
  });
}

const themeToggle = document.querySelector('.theme-toggle');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
const themeColor = document.querySelector('meta[name="theme-color"]');

function storedTheme() {
  try {
    const value = localStorage.getItem('bdyw-theme');
    return value === 'dark' || value === 'light' ? value : null;
  } catch {
    return null;
  }
}

const fallbackTheme = () => systemTheme.matches ? 'dark' : 'light';
let themeOverride = storedTheme();

function applyTheme(theme) {
  const dark = theme === 'dark';
  document.documentElement.dataset.theme = theme;
  themeColor.content = dark ? '#151e20' : '#f3f5f2';
  themeToggle.setAttribute('aria-pressed', String(dark));
  themeToggle.title = dark ? '切换到浅色模式' : '切换到深色模式';
}

applyTheme(themeOverride ?? fallbackTheme());
themeToggle.hidden = false;
let fadeTimer;
themeToggle.addEventListener('click', () => {
  const root = document.documentElement;
  themeOverride = (themeOverride ?? root.dataset.theme) === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('bdyw-theme', themeOverride); } catch {}
  if (!reduceMotion.matches && document.startViewTransition) {
    const { left, top, width, height } = themeToggle.getBoundingClientRect();
    root.style.setProperty('--switch-origin', `${left + width / 2}px ${top + height / 2}px`);
    document.startViewTransition(() => applyTheme(themeOverride ?? fallbackTheme()));
    return;
  }
  if (!reduceMotion.matches) {
    root.classList.add('theme-fade');
    clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => root.classList.remove('theme-fade'), 300);
  }
  applyTheme(themeOverride);
});
systemTheme.addEventListener('change', () => {
  if (!themeOverride) applyTheme(fallbackTheme());
});
window.addEventListener('storage', event => {
  if (event.key === 'bdyw-theme' || event.key === null) {
    themeOverride = storedTheme();
    applyTheme(themeOverride ?? fallbackTheme());
  }
});

function initPostComments(section) {
  const path = location.pathname.replace(/\/$/, '');
  const list = section.querySelector('.comment-list');
  const listStatus = section.querySelector('[data-comments-status]');
  const form = section.querySelector('.comment-form');
  const submitStatus = form.querySelector('[role="status"]');
  const submitButton = form.querySelector('button');
  if (!/^\/\d{1,3}$/.test(path)) {
    listStatus.textContent = '请从文章归档打开此页面查看评论。';
    return;
  }

  async function loadComments() {
    listStatus.textContent = '正在加载评论…';
    try {
      const response = await fetch(`/api/comments?${new URLSearchParams({ path })}`);
      if (!response.ok) throw new Error();
      const { comments } = await response.json();
      const format = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });
      const items = comments.map(comment => {
        const item = document.createElement('li');
        const meta = document.createElement('p');
        const name = document.createElement('strong');
        const time = document.createElement('time');
        const content = document.createElement('p');
        meta.className = 'comment-meta';
        name.textContent = comment.nickname;
        time.dateTime = comment.created_at;
        time.textContent = format.format(new Date(comment.created_at));
        content.className = 'comment-content';
        content.textContent = comment.content;
        meta.append(name, time);
        item.append(meta, content);
        return item;
      });
      list.replaceChildren(...items);
      listStatus.textContent = items.length ? '' : '还没有评论，欢迎留言。';
    } catch {
      listStatus.textContent = '评论加载失败，请稍后刷新页面重试。';
    }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submitButton.disabled) return;
    const fields = Object.fromEntries(new FormData(form));
    submitButton.disabled = true;
    submitStatus.textContent = '正在提交…';
    try {
      const response = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...fields, path }),
      });
      const result = await response.json();
      if (!response.ok) {
        submitStatus.textContent = result.error ?? '评论提交失败，请稍后再试。';
        return;
      }
      form.reset();
      submitStatus.textContent = '已提交，审核通过后显示';
    } catch {
      submitStatus.textContent = '评论提交失败，请稍后再试。';
    } finally {
      submitButton.disabled = false;
    }
  });

  form.hidden = false;
  void loadComments();
}

const postComments = document.querySelector('[data-post-comments]');
if (postComments) initPostComments(postComments);

const toc = document.querySelector('.toc');
const tocToggle = document.querySelector('.toc-toggle');
if (toc && tocToggle) {
  tocToggle.hidden = false;
  tocToggle.addEventListener('click', () => {
    tocToggle.setAttribute('aria-expanded', String(tocToggle.getAttribute('aria-expanded') !== 'true'));
  });
  const links = Array.from(toc.querySelectorAll('a'));
  const headings = links.map(link => document.getElementById(decodeURIComponent(link.hash.slice(1))));
  let current;
  function trackChapter() {
    const active = links[headings.findLastIndex(heading => heading && heading.getBoundingClientRect().top <= 110)];
    if (active === current) return;
    current?.removeAttribute('aria-current');
    current = active;
    current?.setAttribute('aria-current', 'location');
  }
  toc.addEventListener('click', event => {
    if (event.target.closest('a')) tocToggle.setAttribute('aria-expanded', 'false');
  });
  window.addEventListener('scroll', trackChapter, { passive: true });
  trackChapter();
}

const viewer = document.querySelector('.viewer');
if (viewer) {
  const links = [...document.querySelectorAll('.prose figure a, .cover-preview')];
  const slides = [...new Set(links.map(link => link.href))];
  const image = viewer.querySelector('img');
  const zoom = viewer.querySelector('[data-action="zoom"]');
  let position = 0;
  function setZoom(on) {
    viewer.classList.toggle('zoomed', on);
    zoom.title = on ? '缩小截图' : '放大截图';
    zoom.setAttribute('aria-label', zoom.title);
    image.parentElement.scrollTo(0, 0);
  }
  function showSlide(index) {
    position = (index + slides.length) % slides.length;
    const src = slides[position];
    const link = links.find(item => item.href === src);
    image.src = src;
    image.alt = link.querySelector('img').alt;
    if (viewer.open && !reduceMotion.matches) {
      image.animate?.([{ opacity: .55, transform: 'scale(.98)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 180 });
    }
    viewer.querySelector('.viewer-source').href = src;
    viewer.querySelector('.viewer-caption').textContent = link.nextElementSibling?.matches('figcaption')
      ? link.nextElementSibling.textContent : image.alt;
    viewer.querySelector('.viewer-count').textContent = `${position + 1} / ${slides.length}`;
    setZoom(false);
  }
  for (const link of links) {
    link.addEventListener('click', event => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      showSlide(slides.indexOf(link.href));
      viewer.showModal();
    });
  }
  viewer.addEventListener('click', event => {
    const action = event.target.closest('button')?.dataset.action;
    if (action === 'next') showSlide(position + 1);
    if (action === 'previous') showSlide(position - 1);
    if (action === 'close' || event.target === image.parentElement) viewer.close();
    if (action === 'zoom' || event.target === image) setZoom(!viewer.classList.contains('zoomed'));
  });
  viewer.addEventListener('keydown', event => {
    if (viewer.classList.contains('zoomed')) return;
    if (event.key === 'ArrowLeft') showSlide(position - 1);
    if (event.key === 'ArrowRight') showSlide(position + 1);
  });
}

const archive = document.querySelector('.archive-main');
const topic = new URLSearchParams(location.search).get('q')?.trim();
if (archive && topic) {
  let count = 0;
  for (const group of archive.querySelectorAll('.archive-group')) {
    let matches = 0;
    for (const row of group.querySelectorAll('.entry-list > li')) {
      row.hidden = !Array.from(row.querySelectorAll('[data-topic]')).some(tag =>
        normalizeSearch(tag.textContent) === normalizeSearch(topic));
      if (!row.hidden) matches++;
    }
    group.hidden = !matches;
    group.querySelector('.entry-count').textContent = `${matches} 篇`;
    count += matches;
  }
  const clear = document.createElement('a');
  clear.className = 'text-link';
  clear.href = '/articles';
  clear.textContent = '清除筛选';
  archive.querySelector('.page-heading p').textContent = `#${topic} · ${count} 篇`;
  archive.querySelector('.page-heading').append(clear);
  for (const tag of archive.querySelectorAll('.topic-list a')) {
    if (normalizeSearch(tag.textContent) === normalizeSearch(topic)) tag.setAttribute('aria-current', 'true');
  }
}

const sidebarToggle = document.querySelector('.sidebar-toggle');
const sidebarDrawer = document.querySelector('#site-sidebar-drawer');
const desktopSidebar = document.querySelector('.site-sidebar');
const sidebarBody = desktopSidebar.querySelector('.sidebar-body');
const mobileSidebar = matchMedia('(max-width: 860px)');

function syncSidebar() {
  if (mobileSidebar.matches) {
    sidebarDrawer.append(sidebarBody);
    sidebarToggle.hidden = false;
  } else {
    sidebarDrawer.close();
    desktopSidebar.append(sidebarBody);
    sidebarToggle.hidden = true;
  }
}

syncSidebar();
mobileSidebar.addEventListener('change', syncSidebar);
sidebarToggle.addEventListener('click', () => {
  if (!mobileSidebar.matches || sidebarDrawer.open) return;
  sidebarToggle.focus({ preventScroll: true });
  sidebarDrawer.showModal();
  sidebarToggle.setAttribute('aria-expanded', 'true');
});
sidebarDrawer.addEventListener('close', () => {
  if (!sidebarDrawer.open) sidebarToggle.setAttribute('aria-expanded', 'false');
});
sidebarDrawer.addEventListener('click', event => {
  if (event.target.closest('.sidebar-close, a')) {
    sidebarDrawer.close();
  } else if (event.target === sidebarDrawer) {
    const rect = sidebarDrawer.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) {
      sidebarDrawer.close();
    }
  }
});

const searchToggle = document.querySelector('.search-toggle');
const searchDialog = document.querySelector('#site-search');
const searchQuery = document.querySelector('#search-query');
const searchStatus = searchDialog.querySelector('.search-status');
const searchResults = searchDialog.querySelector('.search-results');
const searchIndexUrl = new URL('search-index.21d9f706.json', document.currentScript.src);
let searchIndex;
let loadingIndex;
let searchFailed = false;

function normalizeSearch(text) {
  return text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}

function prepareSearch(entries) {
  return entries.map(entry => ({
    ...entry,
    fields: [entry.title, entry.tags.join(' '), entry.category, entry.summary, entry.paragraphs.join(' ')]
      .map(normalizeSearch),
  }));
}

function renderSearch() {
  const query = normalizeSearch(searchQuery.value);
  searchResults.replaceChildren();
  if (!searchIndex) {
    searchStatus.textContent = searchFailed ? '搜索暂时不可用，请关闭后重新打开。' : '正在加载文章索引…';
    return;
  }
  if (!query) {
    searchStatus.textContent = '';
    return;
  }

  const terms = query.split(' ');
  const scores = [24, 14, 9, 6, 2];
  const matches = [];
  for (const entry of searchIndex) {
    const hits = terms.map(term => entry.fields.findIndex(field => field.includes(term)));
    if (hits.includes(-1)) continue;
    const phraseBoost = entry.fields[0].includes(query) ? 20 : 0;
    const score = hits.reduce((sum, field) => sum + scores[field], phraseBoost);
    matches.push({ entry, score });
  }
  matches.sort((a, b) => b.score - a.score);
  searchStatus.textContent = matches.length ? `找到 ${matches.length} 篇文章` : '没有找到相关文章';

  for (const { entry } of matches) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    const title = document.createElement('strong');
    const context = document.createElement('span');
    link.href = new URL(entry.url, searchIndexUrl);
    title.textContent = entry.title;
    let excerpt = entry.summary;
    if (!terms.some(term => entry.fields.slice(0, 4).some(field => field.includes(term)))) {
      const paragraph = entry.paragraphs.find(text => terms.some(term => normalizeSearch(text).includes(term)));
      if (paragraph) {
        const normalized = normalizeSearch(paragraph);
        const matchedTerm = terms.find(term => normalized.includes(term));
        const start = Math.max(0, normalized.indexOf(matchedTerm) - 20);
        const end = start + Math.max(86, matchedTerm.length + 24);
        excerpt = `${start ? '…' : ''}${paragraph.slice(start, end)}${paragraph.length > end ? '…' : ''}`;
      }
    }
    context.textContent = `${entry.category} · ${excerpt}`;
    link.append(title, context);
    item.append(link);
    searchResults.append(item);
  }
}

async function loadSearch() {
  if (searchIndex || loadingIndex) return;
  loadingIndex = true;
  searchFailed = false;
  renderSearch();
  try {
    const response = await fetch(searchIndexUrl);
    if (!response.ok) throw new Error('Could not load search index');
    searchIndex = prepareSearch(await response.json());
  } catch {
    searchFailed = true;
  } finally {
    loadingIndex = false;
    renderSearch();
  }
}

searchToggle.hidden = false;
for (const sidebarSearch of document.querySelectorAll('.sidebar-search')) {
  sidebarSearch.addEventListener('click', () => {
    sidebarDrawer.close();
    searchToggle.click();
  });
}
searchToggle.addEventListener('click', () => {
  const source = searchToggle.getBoundingClientRect();
  searchDialog.showModal();
  searchQuery.focus();
  if (!reduceMotion.matches && searchDialog.animate) {
    const target = searchDialog.getBoundingClientRect();
    const x = source.left - target.left;
    const y = source.top - target.top;
    searchDialog.animate([
      { transform: `translate(${x}px, ${y}px) scale(${source.width / target.width}, ${source.height / target.height})`, opacity: .25 },
      { transform: 'none', opacity: 1 }
    ], { duration: 290, easing: 'cubic-bezier(.2,.8,.22,1)' });
  }
  loadSearch();
});
searchDialog.querySelector('.search-close').addEventListener('click', () => searchDialog.close());
searchDialog.addEventListener('click', event => {
  if (event.target === searchDialog) searchDialog.close();
});
searchQuery.addEventListener('input', renderSearch);
searchQuery.addEventListener('keydown', event => {
  if (event.isComposing) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    searchDialog.close();
    return;
  }
  const firstResult = searchResults.querySelector('a');
  if (event.key === 'ArrowDown' && firstResult) {
    event.preventDefault();
    firstResult.focus();
  }
  if (event.key === 'Enter' && firstResult) firstResult.click();
});
