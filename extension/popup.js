const summary = document.querySelector('#summary')
async function tab() {
  const [current] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!current?.url?.match(/^https?:/)) throw Error()
  return current
}
document.querySelector('#inspect').onclick = async () => {
  try {
    const current = await tab()
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: current.id },
      func: () => {
        const all = (q) => [...document.querySelectorAll(q)].filter((n) => n.getClientRects().length)
        const controls = all('button,a[href],input,textarea,select,[role=button]')
        return [
          '视口 ' + innerWidth + ' × ' + innerHeight + ' · 发现 ' + controls.length + ' 个可见控件',
          '横向溢出 ' + Math.max(0, document.documentElement.scrollWidth - innerWidth) + ' px',
          '缺少 alt 的图片 ' + all('img:not([alt])').length + ' 张',
          '疑似无名称控件 ' +
            controls.filter(
              (c) =>
                !(
                  c.innerText.trim() ||
                  c.labels?.length ||
                  c.getAttribute('aria-label') ||
                  c.getAttribute('aria-labelledby') ||
                  c.title ||
                  c.querySelector('img[alt]')
                ),
            ).length +
            ' 个',
          '疑似空链接 ' + all('a[href="#"],a[href=""]').length + ' 个',
        ]
      },
    })
    summary.textContent = result.join('\n')
  } catch {
    summary.textContent = '这个页面不能检查。请在普通网页上使用。'
  }
}
document.querySelector('#open').onclick = async () => {
  try {
    const url = new URL((await tab()).url)
    await chrome.tabs.create({
      url: 'http://127.0.0.1:4175/?url=' + encodeURIComponent(url.origin + url.pathname),
    })
  } catch {
    summary.textContent = '请在普通网页上使用。'
  }
}
