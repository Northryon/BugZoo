// Self-contained functions evaluated inside the page, with no Node bindings.
export function initPage({ mode, css }) {
  if (window.top !== window) return
  if (mode === 'storage')
    Storage.prototype.setItem = () => {
      throw new DOMException('Quota reached', 'QuotaExceededError')
    }
  if (mode === 'cookies') {
    Object.defineProperty(document, 'cookie', { get: () => '', set: () => {} })
    Object.defineProperty(navigator, 'cookieEnabled', { get: () => false })
  }
  if (css)
    document.addEventListener(
      'DOMContentLoaded',
      () => {
        const style = document.createElement('style')
        style.textContent = css
        document.head.appendChild(style)
      },
      { once: true },
    )
  const selector = (el) => {
    if (!el) return ''
    const parts = []
    while (el && el.tagName !== 'HTML' && parts.length < 7) {
      if (el.id && /^[a-z][a-z0-9_-]{0,60}$/i.test(el.id)) {
        parts.unshift('#' + el.id)
        break
      }
      const tag = el.localName
      const same = [...(el.parentElement?.children || [])].filter((s) => s.localName === tag)
      parts.unshift(tag + (same.length > 1 ? ':nth-of-type(' + (same.indexOf(el) + 1) + ')' : ''))
      el = el.parentElement
    }
    return parts.join(' > ')
  }
  const visible = (e) => {
    let b = e.getBoundingClientRect(),
      s = getComputedStyle(e)
    return (
      b.width > 1 &&
      b.height > 1 &&
      s.visibility !== 'hidden' &&
      s.display !== 'none' &&
      s.opacity !== '0'
    )
  }
  const text = (e) =>
    (
      e.getAttribute('aria-label') ||
      e.innerText ||
      e.getAttribute('placeholder') ||
      e.title ||
      e.getAttribute('alt') ||
      ''
    )
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 80)
  const controls = () =>
    Array.from(
      document.querySelectorAll(
        'button,[role=button],a[href],input:not([type=hidden]),textarea,select,[tabindex="0"]',
      ),
    )
      .slice(0, 300)
      .filter((e) => visible(e) && !e.disabled)
      .map((el) => ({
        s: selector(el),
        t: text(el),
        type: el.localName === 'input' ? el.type : el.localName,
      }))
  window.__bz = { selector, text, controls, visible }
  // Mark the position in evidence and in the screencast without stealing focus.
  document.addEventListener(
    'pointerdown',
    (e) => {
      let p = document.createElement('i')
      p.setAttribute('data-bz-dot', '')
      p.style.cssText =
        'position:fixed;z-index:2147483647;pointer-events:none;width:23px;height:23px;box-sizing:border-box;border:3px solid #ed512f;background:#ff823c77;border-radius:50%;left:' +
        (e.clientX - 11) +
        'px;top:' +
        (e.clientY - 11) +
        'px'
      document.body?.append(p)
      setTimeout(() => p.remove(), 440)
    },
    true,
  )
}
export function inspect() {
  const { selector, visible, text, controls } = window.__bz
  const width = innerWidth,
    height = innerHeight,
    rect = (e) => e.getBoundingClientRect()
  const issues = [],
    heat = [],
    used = new Set(),
    count = {}
  const add = (key, title, detail, el, fix, group = 1, level = 'medium', patch = '') => {
    count[key] = (count[key] || 0) + 1
    const s = selector(el)
    if (used.has(key) || !s) return
    used.add(key)
    const { x, y, width: w, height: h } = rect(el)
    issues.push({
      key,
      title,
      detail,
      selector: s,
      fix,
      group,
      level,
      box: { x, y, w, h },
      patch: patch ? s + ' { ' + patch + ' }' : '',
    })
  }
  const pick = (q) => [...document.querySelectorAll(q)].slice(0, 800).filter(visible)
  const nodes = pick('body *:not(script,style,svg,path,[data-bz-dot])')
  const rgb = (s) => s.match(/[\d.]+/g)?.map(Number) || []
  function lum([r, g, b]) {
    return [r, g, b].reduce((v, c, i) => {
      let f = c / 255
      return v + [0.2126, 0.7152, 0.0722][i] * (f < 0.04045 ? f / 12.92 : ((f + 0.055) / 1.055) ** 2.4)
    }, 0)
  }
  function contrast(el, st) {
    const fg = rgb(st.color)
    let bg,
      par = el
    if (fg[3] < 1 || fg.length < 3) return 0
    while (par) {
      const s = getComputedStyle(par)
      if (s.backgroundImage !== 'none' || s.opacity !== '1') return 0
      bg = rgb(s.backgroundColor)
      if (bg.length === 3 || bg[3] === 1) break
      if (bg[3] > 0) return 0
      par = par.parentElement
    }
    if (!par) return 0
    let a = lum(fg) + 0.05,
      b = lum(bg) + 0.05
    return Math.max(a, b) / Math.min(a, b)
  }
  const over = document.documentElement.scrollWidth - width
  const flexFix =
    'max-width: 100% !important; min-width: 0 !important; flex-wrap: wrap !important; overflow-wrap: anywhere !important; white-space: normal !important; box-sizing: border-box !important;'
  if (over > 3) {
    let culprit =
      nodes.find(
        (e) =>
          rect(e).right > width + 3 && rect(e).left >= 0 && getComputedStyle(e).position !== 'absolute',
      ) || document.body
    add(
      'overflow',
      '页面出现横向滚动',
      '视口 ' + width + ' px，内容超出 ' + over + ' px。',
      culprit,
      '检查固定宽度、最小宽度与不换行规则，允许子项收缩。',
      1,
      'high',
      flexFix,
    )
  }
  for (const e of nodes) {
    const b = rect(e),
      s = getComputedStyle(e),
      t = text(e),
      font = parseFloat(s.fontSize)
    const interactive = e.matches('button,a,[role=button],input,select,textarea')
    if (e.matches('img:not([alt])'))
      add(
        'alt',
        '图片缺少替代文本',
        '读屏用户可能不知道图片含义。',
        e,
        '为信息图片填写 alt，纯装饰图用空 alt。',
        2,
      )
    if (
      interactive &&
      !t &&
      !e.labels?.length &&
      !e.getAttribute('aria-labelledby') &&
      !e.querySelector('img[alt],svg title')
    )
      add(
        'label',
        '控件缺少可访问名称',
        '按钮或输入框没有可读说明。',
        e,
        '补充可见标签或 aria-label。',
        2,
        'high',
      )
    if (
      e.matches('a[href]') &&
      ['', '#', 'javascript:void(0)'].includes(e.getAttribute('href')) &&
      !e.onclick
    )
      add(
        'link',
        '疑似占位链接',
        '“' + t + '”没有明确目的地址，需核对绑定事件。',
        e,
        '补全链接或使用有事件处理的按钮。',
        0,
        'low',
      )
    if (e.matches('button,[role=button]') && (b.width < 24 || b.height < 24))
      add(
        'small',
        '点击区域偏小',
        '“' + t + '”为 ' + Math.round(b.width) + ' × ' + Math.round(b.height) + ' px。',
        e,
        '增加可点击区域与相邻间距。',
        2,
        'low',
        'min-width: 32px !important; min-height: 32px !important;',
      )
    if (
      e.clientWidth &&
      e.scrollWidth > e.clientWidth + 5 &&
      t &&
      e.children.length < 2 &&
      s.textOverflow !== 'ellipsis' &&
      !['auto', 'scroll'].includes(s.overflowX) &&
      !e.matches('input,textarea,pre,code,select')
    )
      add(
        'clip',
        '文字超出容器',
        '“' + t.slice(0, 24) + '”超出 ' + (e.scrollWidth - e.clientWidth) + ' px。',
        e,
        '允许内容换行，避免固定尺寸。',
        1,
        'medium',
        flexFix + ' width: auto !important;',
      )
    if (b.top >= height || b.bottom < 0 || b.right <= 0 || b.left >= width) continue
    const direct = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    const ratio = direct ? contrast(e, s) : 0
    if (ratio && ratio < (font >= 24 || (font >= 18.66 && Number(s.fontWeight) >= 700) ? 3 : 4.5)) {
      add(
        'contrast',
        '文字对比度偏低',
        '“' + t.slice(0, 24) + '”估算对比度 ' + ratio.toFixed(2) + '∶1。',
        e,
        '核对实际背景，提高文字明暗差。',
        2,
        'medium',
        'color: #183828 !important; background-color: #ffffff !important;',
      )
    }
    if (interactive || e.matches('img,video,h1,h2,h3') || direct) {
      const x = Math.min(width, b.right),
        y = Math.min(height, b.bottom),
        a = Math.max(0, b.left),
        d = Math.max(0, b.top)
      const weight =
        (interactive ? 1.65 : e.matches('img,video,h1') ? 1.75 : 1) *
        Math.sqrt((x - a) * (y - d)) *
        Math.sqrt(font || 14) *
        (1 + Math.min(ratio, 10) / 15) *
        (1.35 - (d / height) * 0.45)
      heat.push({
        x: (a + x) / 2 / width,
        y: (y + d) / 2 / height,
        w: weight,
        label: t.slice(0, 30) || e.localName,
        s: selector(e),
      })
    }
  }
  for (const issue of issues) issue.instances = count[issue.key]
  heat.sort((a, b) => b.w - a.w)
  const nav = performance.getEntriesByType('navigation')[0]
  return {
    issues,
    heat: heat.slice(0, 16),
    over,
    width,
    height,
    count: nodes.length,
    controls: controls().length,
    time: Math.round(nav?.loadEventEnd || performance.now()),
    title: document.title.slice(0, 100),
    content: document.body.innerText.trim().length,
  }
}
export function stress(mode) {
  const nodes = [
    ...document.querySelectorAll('h1,h2,h3,p,span,a,button,b,label,strong,li,td,[data-name]'),
  ]
    .slice(0, 180)
    .filter((e) => !e.children.length && e.innerText.trim() && window.__bz.visible(e))
  if (mode === 'zoom') {
    const sizes = [...document.querySelectorAll('body,body *')]
      .slice(0, 1000)
      .map((e) => [e, parseFloat(getComputedStyle(e).fontSize)])
    for (const [e, v] of sizes) e.style.setProperty('font-size', 2 * v + 'px', 'important')
    return sizes.length
  }
  if (mode === 'empty') {
    const lists = [...document.querySelectorAll('tbody,ul:not(nav ul),[role=list]')].slice(0, 5)
    for (const e of lists) e.replaceChildren()
    return lists.length
  }
  let n = 0
  for (const e of nodes) {
    if (mode === 'numbers' && /\d/.test(e.innerText))
      e.innerText = e.innerText.replace(/\d+(?:[.,]\d+)*/g, '999,999,999.99')
    else if (mode === 'german' && e.innerText.length < 42)
      e.innerText = 'Kontoeinstellungen aktualisieren · ' + e.innerText
    else if (mode === 'emoji' && e.innerText.length < 36)
      e.innerText = '🌳 Zoë_森林探险家_AlexandriaNightingale🦊'
    else continue
    n++
  }
  return n
}
export function snapshot() {
  return [
    location.href,
    document.body.innerText.slice(0, 8000),
    document.querySelectorAll('[open],:checked,[aria-expanded=true],dialog[open]').length,
    window.scrollY,
  ].join('|')
}
