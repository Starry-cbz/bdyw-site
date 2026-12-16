const year = document.querySelector('[data-year]');
year.textContent = new Date().getFullYear();

const copyButton = document.querySelector('[data-copy-offer]');
const copyLabel = document.querySelector('[data-copy-label]');
const copyStatus = document.querySelector('[data-copy-status]');
const offerCode = document.querySelector('#offer-code');

// Some browsers restrict the Clipboard API on locally opened files.
function copyFromPage(text) {
  const field = document.createElement('textarea');
  field.value = text;
  field.readOnly = true;
  field.style.cssText = 'position: fixed; top: 0; left: 0; opacity: 0; font-size: 16px;';
  document.body.append(field);

  try {
    field.select();
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
    copyButton.focus({ preventScroll: true });
  }
}

copyButton.hidden = false;
copyButton.addEventListener('click', async () => {
  const code = offerCode.textContent.trim();
  let copied;

  try {
    await navigator.clipboard.writeText(code);
    copied = true;
  } catch {
    copied = copyFromPage(code);
  }

  copyLabel.textContent = copied ? '已复制' : '一键复制';
  copyStatus.textContent = copied ? `已复制优惠码 ${code}` : `复制失败，请手动复制优惠码 ${code}`;
});
