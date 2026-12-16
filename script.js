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
  ini: 'INI',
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
  button.textContent = '复制';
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
    button.textContent = copied ? '已复制' : '复制失败';
    status.textContent = copied ? '代码已复制到剪贴板' : '无法访问剪贴板，请手动选中代码复制';
    copying = false;
    resetTimer = setTimeout(() => {
      button.textContent = '复制';
      status.textContent = '';
    }, 3000);
  });
}
