import { label } from './common.jsx'
import { grade } from '../lib/team.mjs'
export function download(name, value, type = 'text/plain;charset=utf-8') {
  const a = document.createElement('a'),
    url = URL.createObjectURL(value instanceof Blob ? value : new Blob([value], { type }))
  a.download = name
  a.href = url
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
export function summary(d, items = d.issues) {
  return [
    '# BugZoo · ' + label(d.config.url),
    d.config.url,
    '得分 ' + d.score + ' / 100 · ' + d.checks.length + ' 项检查',
    '请先在授权测试环境中复现以下问题，核对证据并修复根因。保持原有功能和可访问性，用相同配置复测。',
    '任务 ' + (d.config.goal || '页面检测'),
    ...items.map((i, n) =>
      [
        '',
        n + 1 + '. ' + i.title,
        '场景 ' + (i.mode || '首页') + ' / ' + i.name,
        '选择器 ' + (i.selector || '见页面日志'),
        i.detail,
        '建议 ' + (i.aiFix || i.fix),
        '证据 ' + i.shot + ' · ' + (i.time / 1000).toFixed(1) + 's',
      ].join('\n'),
    ),
  ].join('\n')
}
export function script(d) {
  return (
    '# 在 BugZoo 仓库根目录执行，需 Node.js 22.13+\n'.replace('# ', '// ') +
    "import {run} from './lib/engine.mjs'\nimport {normalize} from './lib/team.mjs'\n" +
    'const options=' +
    JSON.stringify({ ...d.config, model: false }, null, 2) +
    '\n' +
    "const report=await run(normalize(options), '.bugzoo/retest-'+Date.now())\n" +
    'const before=' +
    JSON.stringify(d.issues.map((x) => x.key + '@' + x.selector)) +
    '\n' +
    "for(const x of report.issues)console.log(before.includes(x.key+'@'+x.selector)?'STILL':'NEW',x.title,x.selector)\n" +
    "if(report.issues.length||report.checks.some(x=>x.status==='skip'))process.exitCode=1\n"
  )
}
export async function poster(a, b, quote, shot) {
  const canvas = document.createElement('canvas'),
    c = canvas.getContext('2d')
  canvas.width = 1200
  canvas.height = 780
  const img = async (src) => {
    const i = new Image()
    i.src = src
    await i.decode()
    return i
  }
  const txt = (s, x, y, size, col = '#173e2b', weight = 800, max = 1050) => {
    c.font = weight + ' ' + size + 'px "Nunito Variable","Microsoft YaHei",sans-serif'
    c.fillStyle = col
    c.fillText(s, x, y, max)
  }
  c.fillStyle = '#faf9ef'
  c.fillRect(0, 0, 1200, 780)
  const bg = await img('./jungle.webp')
  c.drawImage(bg, 0, 0, 1200, 400)
  txt('BugZoo', 62, 92, 50)
  txt(b ? '网站竞技场' : quote ? '小队吐槽大会' : '网站体检报告', 60, 191, 65)
  txt(new Date(a.started).toLocaleDateString('zh-CN'), 65, 252, 27)
  if (quote) {
    const s = await img(shot)
    c.drawImage(s, 58, 449, 403, 254)
    for (let i = 0; i < 5; i++)
      txt(quote.slice(i * 19, i * 19 + 19), 500, 510 + i * 48, 31, '#234833', 800, 640)
  } else {
    for (const [j, d] of (b ? [a, b] : [a]).entries()) {
      const x = 66 + j * 563
      txt(label(d.config.url), x, 490, 34, '#254132', 800, 493)
      txt(d.score + ' / 100   ' + grade(d.score), x, 595, 72, '#206443')
      txt(d.checks.length + ' 项检查 · ' + d.issues.length + ' 条发现', x, 661, 28)
    }
    if (!b)
      a.rows.forEach((r, i) => {
        txt(r.name, 716, 481 + i * 52, 29)
        txt(r.score ?? '—', 1044, 481 + i * 52, 30)
      })
  }
  txt('BugZoo    /    模拟测试结果，仅供排查', 63, 750, 20, '#607566', 500)
  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/png'))
  download('bugzoo-' + (b ? 'arena' : quote ? 'roast' : 'report') + '.png', blob)
}
export function badge(n) {
  download(
    'bugzoo.svg',
    '<svg xmlns="http://www.w3.org/2000/svg" width="126" height="24" role="img" aria-label="BugZoo score ' +
      n +
      '"><rect width="126" height="24" rx="5" fill="#1d4630"/><rect x="71" width="55" height="24" rx="5" fill="#a0de72"/><g text-anchor="middle" font-family="Verdana,sans-serif" font-size="12" font-weight="bold"><text x="36" y="16" fill="white">BugZoo</text><text x="99" y="16" fill="#143528">' +
      n +
      '/100</text></g></svg>',
    'image/svg+xml',
  )
}
