import http from 'node:http'
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { run } from './lib/engine.mjs'
import { normalize } from './lib/team.mjs'
import { aiReady } from './lib/agent.mjs'

const root = path.dirname(fileURLToPath(import.meta.url)),
  dist = path.join(root, 'dist')
const online = process.env.ZOO_CLOUD === '1'
const port = Number(process.env.PORT || 4175)
const db = path.resolve(process.env.ZOO_DATA || '.bugzoo')
const host = process.env.ZOO_HOST || '127.0.0.1'
const activeHosts = (process.env.ZOO_ACTIVE_ORIGINS || '').split(',').filter(Boolean)
const ttl = online ? 24 * 3600000 : Infinity
const limit = online ? 24 : 150
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.webm': 'video/webm',
  '.svg': 'image/svg+xml',
  '.zip': 'application/zip',
}
fs.mkdirSync(db, { recursive: true, mode: 0o700 })
const id = () => randomBytes(16).toString('hex')
const hash = (x) => createHash('sha256').update(x).digest()
const jobs = new Map(),
  queue = [],
  limits = new Map()
let current
const dir = (j) => path.join(db, j.id)
const save = (j) =>
  fs.writeFileSync(
    path.join(dir(j), 'data.json'),
    JSON.stringify({ id: j.id, session: j.session, data: j.data, date: j.date }),
  )
const clean = () => {
  const old = [...jobs.values()]
    .filter((j) => !['queued', 'running'].includes(j.data.status))
    .sort((a, b) => b.date - a.date)
  for (const [i, j] of old.entries())
    if (i >= limit || Date.now() - j.date > ttl) {
      jobs.delete(j.id)
      fs.rmSync(dir(j), { recursive: true, force: true })
    }
  for (const [addr, entry] of limits) if (entry.until < Date.now()) limits.delete(addr)
}
for (const key of fs.readdirSync(db)) {
  if (!/^[a-f0-9]{32}$/.test(key)) continue
  try {
    const j = JSON.parse(fs.readFileSync(path.join(db, key, 'data.json'), 'utf8'))
    if (j.id !== key) continue
    if (['running', 'queued'].includes(j.data.status)) {
      j.data.status = 'error'
      j.data.error = '服务重启，请重新运行'
    }
    jobs.set(key, j)
  } catch {
    /* Ignore unrelated or incomplete folders. */
  }
}
clean()
setInterval(clean, 600000).unref()
async function pump() {
  if (current || !queue.length) return
  const j = (current = queue.shift())
  const controller = new AbortController()
  j.controller = controller
  const timer = setTimeout(
    () => controller.abort('任务超时'),
    online ? 160000 : Math.max(240000, j.data.config.count * 65000),
  )
  j.data.status = 'running'
  const update = (d) => ({ ...d, id: j.id, parent: j.parent })
  try {
    j.data = update(
      await run(j.data.config, dir(j), {
        online,
        signal: controller.signal,
        css: j.css,
        notify: (d) => {
          j.data = update(d)
        },
      }),
    )
  } catch (e) {
    console.error('Job', j.id, e.message.slice(0, 160))
    const error =
      controller.signal.reason ||
      (/HTTP \d{3}/.test(e.message)
        ? e.message.split('\n')[0]
        : '浏览器无法完成任务，请检查网址、网络和浏览器安装。云端不支持内网站点和跨域跳转。')
    j.data = { ...j.data, status: 'error', error }
  } finally {
    clearTimeout(timer)
    delete j.controller
    current = null
    save(j)
    clean()
    setImmediate(pump)
  }
}
function file(req, res, target) {
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) return res.writeHead(404).end()
  const type = mime[path.extname(target)]
  if (!type) return res.writeHead(404).end()
  const size = fs.statSync(target).size,
    match = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
  const start = match ? +match[1] : 0,
    end = match?.[2] ? Math.min(+match[2], size - 1) : size - 1
  if (start > end) return res.writeHead(416).end()
  if (match) res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size)
  res.writeHead(match ? 206 : 200, {
    'Content-Type': type,
    'Content-Length': end - start + 1,
    'Accept-Ranges': 'bytes',
  })
  if (req.method === 'HEAD') return res.end()
  fs.createReadStream(target, { start, end })
    .on('error', () => res.destroy())
    .pipe(res)
}
const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; object-src 'none'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
  )
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cache-Control', 'private, no-store')
  const json = (value, code = 200) => {
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify(value))
  }
  const fail = (error, code = 400) => json({ error }, code)
  try {
    const requestHost = req.headers.host || ''
    if (!online && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(requestHost))
      return fail('仅限本机访问', 403)
    const url = new URL(req.url, 'http://localhost'),
      p = url.pathname
    if (
      req.method !== 'GET' &&
      req.method !== 'HEAD' &&
      (!req.headers['content-type']?.startsWith('application/json') ||
        (req.headers.origin && new URL(req.headers.origin).host !== requestHost))
    )
      return fail('拒绝跨站请求', 403)
    const session = req.headers.cookie?.match(/(?:^|;\s*)bz_sid=([a-f0-9]{32})(?:$|;)/)?.[1] || id()
    if (!req.headers.cookie?.includes('bz_sid=' + session))
      res.setHeader(
        'Set-Cookie',
        'bz_sid=' +
          session +
          '; Max-Age=2592000; HttpOnly; SameSite=Strict; Path=' +
          (online ? (process.env.ZOO_PATH || '/') + '; Secure' : '/'),
      )
    if (!p.startsWith('/api/')) {
      if (!/^\/(?:assets\/)?[A-Za-z0-9_.-]*$/.test(p)) return fail('找不到该资源', 404)
      if (p.startsWith('/assets/'))
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
      return file(req, res, path.join(dist, p === '/' ? 'index.html' : p.slice(1)))
    }
    const owner =
      !online ||
      Boolean(
        process.env.ZOO_TOKEN &&
        timingSafeEqual(hash(req.headers['x-zoo-key'] || ''), hash(process.env.ZOO_TOKEN)),
      )
    const mine = (key) => {
      const j = jobs.get(key)
      return j?.session === session ? j : null
    }
    if (p === '/api/status')
      return json({
        online,
        owner,
        ai: owner && aiReady(),
        activeHosts: owner ? activeHosts : [],
        limit: online ? (owner ? 12 : 3) : 100,
        repo: process.env.ZOO_REPO || 'https://github.com/Northryon/BugZoo',
      })
    if (p === '/api/jobs' && req.method === 'GET') {
      const list = [...jobs.values()]
        .filter((j) => j.session === session)
        .sort((a, b) => b.date - a.date)
        .map(({ date, id, data: d }) => ({
          date,
          id,
          status: d.status,
          url: d.config.url,
          team: d.config.team,
          score: d.score,
          issues: d.issues?.length,
          seconds: d.seconds,
          patched: d.patched,
        }))
      return json(list)
    }
    if (p === '/api/jobs' && req.method === 'POST') {
      if (queue.length >= 4) return fail('测试队列已满，稍后重试', 429)
      if (
        [...jobs.values()].filter(
          (j) => j.session === session && ['queued', 'running'].includes(j.data.status),
        ).length >= 2
      )
        return fail('请等待当前任务完成', 429)
      let body = ''
      req.setEncoding('utf8')
      for await (const part of req) {
        body += part
        if (body.length > 12000) return fail('配置过长', 413)
      }
      const raw = JSON.parse(body)
      const parent = mine(raw.parent)
      if (raw.repair && !parent?.data.patch) return fail('没有可复测的 CSS 补丁')
      const config = normalize(raw.repair ? parent.data.config : raw, {
        online,
        owner,
        activeHosts,
        ai: aiReady(),
      })
      if (online) {
        const addr = req.headers['x-real-ip'] || req.socket.remoteAddress
        const bucket = limits.get(addr)
        const entry = bucket?.until > Date.now() ? bucket : { count: 0, until: Date.now() + 600000 }
        if (++entry.count > (owner ? 45 : 9)) return fail('测试较频繁，稍后重试', 429)
        limits.set(addr, entry)
        if (fs.statfsSync(db).bavail * fs.statfsSync(db).bsize < 520 * 1024 * 1024)
          return fail('磁盘空间不足，已暂停新测试', 503)
      }
      const key = id(),
        j = {
          date: Date.now(),
          id: key,
          session,
          css: raw.repair ? parent.data.patch : '',
          parent: parent?.id,
          data: { id: key, config, status: 'queued', events: [], issues: [], checks: [] },
        }
      fs.mkdirSync(dir(j))
      jobs.set(key, j)
      queue.push(j)
      save(j)
      json({ id: key }, 202)
      setImmediate(pump)
      return
    }
    const m = p.match(/^\/api\/jobs\/([a-f0-9]{32})(?:\/(shot-\d+\.jpg|replay\.webm))?$/)
    const job = m && mine(m[1])
    if (job) {
      if (m[2]) return file(req, res, path.join(dir(job), m[2]))
      if (req.method === 'GET') return json({ ...job.data, position: queue.indexOf(job) + 1 })
      if (req.method === 'DELETE') {
        if (job === current) {
          job.controller.abort('已手动停止')
          return json({ stopping: true })
        }
        const idx = queue.indexOf(job)
        if (idx >= 0) queue.splice(idx, 1)
        jobs.delete(job.id)
        fs.rmSync(dir(job), { recursive: true, force: true })
        return json({ deleted: true })
      }
    }
    fail('报告不存在或已过期', 404)
  } catch (e) {
    if (!res.headersSent) fail(e.code ? '请求失败，请检查配置' : e.message.slice(0, 160))
    else res.end()
  }
})
server.listen(port, host, () => console.log('BugZoo · http://' + host + ':' + port))
