import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { lookup } from 'node:dns/promises'
import net from 'node:net'
import ipaddr from 'ipaddr.js'
import { isDemo } from './team.mjs'

const example = readFileSync(new URL('../examples/garden.html', import.meta.url))
const turtle = readFileSync(new URL('../public/turtle.webp', import.meta.url))
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
export function publicAddress(addr) {
  return (
    ipaddr.isValid(addr) &&
    ipaddr.parse(addr).kind() === 'ipv4' &&
    ipaddr.parse(addr).range() === 'unicast' &&
    !String(process.env.ZOO_BLOCK_IPS || '')
      .split(',')
      .includes(addr)
  )
}
// The cloud browser can only make HTTPS connections to a public, pinned IPv4.
// Resolve once per tunnel. Reject the whole answer if it includes a special range.
async function gateway() {
  const server = createServer((_, r) => r.writeHead(403).end())
  const sockets = new Set()
  server.on('connection', (s) => {
    sockets.add(s)
    s.on('error', () => {})
    s.on('close', () => sockets.delete(s))
    s.setTimeout(20000, () => s.destroy())
  })
  server.on('connect', async (req, s, rest) => {
    try {
      if (!/^[a-z0-9.-]{1,253}:443$/i.test(req.url)) throw Error()
      const ips = await lookup(req.url.slice(0, -4), { family: 4, all: true })
      if (!ips.length || !ips.every((i) => publicAddress(i.address)) || s.destroyed) throw Error()
      const to = net.connect({ host: ips[0].address, port: 443 }, () => {
        s.write('HTTP/1.1 200 Connection Established\r\n\r\n')
        if (rest.length) to.write(rest)
        s.pipe(to)
        to.pipe(s)
      })
      to.on('error', () => s.destroy())
      s.on('close', () => to.destroy())
      to.on('close', () => s.destroy())
    } catch {
      s.destroy()
    }
  })
  await new Promise((ok, fail) => server.listen(0, '127.0.0.1', ok).once('error', fail))
  return {
    url: 'http://127.0.0.1:' + server.address().port,
    close() {
      for (const s of sockets) s.destroy()
      server.close()
    },
  }
}
export async function launch(online, fixture) {
  const gatewayServer = online && !fixture ? await gateway() : null
  const env = Object.fromEntries(
    [
      'PATH',
      'HOME',
      'LANG',
      'LD_LIBRARY_PATH',
      'TMPDIR',
      'TEMP',
      'TMP',
      'SYSTEMROOT',
      'LOCALAPPDATA',
      'USERPROFILE',
      'SystemRoot',
      'WINDIR',
      'ProgramFiles',
      'ProgramFiles(x86)',
    ]
      .filter((k) => process.env[k])
      .map((k) => [k, process.env[k]]),
  )
  const opts = {
    chromiumSandbox: process.platform === 'linux' && process.env.ZOO_NO_SANDBOX !== '1',
    headless: true,
    env,
    args: [
      '--disable-dev-shm-usage',
      '--disable-quic',
      '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
      '--disable-background-networking',
      '--disable-extensions',
      '--disable-gpu',
    ],
  }
  if (online)
    opts.args.push(
      '--proxy-server=' + (gatewayServer?.url || 'http://127.0.0.1:1'),
      '--proxy-bypass-list=<-loopback>',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    )
  if (process.env.ZOO_CHROME) opts.executablePath = process.env.ZOO_CHROME
  if (process.env.ZOO_CHANNEL) opts.channel = process.env.ZOO_CHANNEL
  try {
    let browser
    try {
      browser = await chromium.launch(opts)
    } catch (e) {
      if (online || opts.executablePath || opts.channel || !e.message.includes('exist')) throw e
      browser = await chromium.launch({ ...opts, channel: 'chrome' })
    }
    return {
      browser,
      close: async () => {
        gatewayServer?.close()
        await browser.close().catch(() => {})
      },
    }
  } catch (e) {
    gatewayServer?.close()
    throw e
  }
}
export async function prepare(ctx, config, netState, online, log) {
  const fixture = isDemo(config.url),
    origin = new URL(config.url).origin
  let total = 0
  ctx.setDefaultTimeout(1800)
  await ctx.routeWebSocket('**/*', (ws) => ws.close())
  await ctx.route('**/*', async (route) => {
    const req = route.request(),
      u = new URL(req.url()),
      method = req.method(),
      kind = req.resourceType()
    const mode = netState.mode
    const abort = () => route.abort('blockedbyclient').catch(() => {})
    const reply = (data, status = 200, contentType = 'application/json') =>
      route.fulfill({ status, contentType, body: data }).catch(() => {})
    if (!['https:', 'http:'].includes(u.protocol) || ++total > 1800) return abort()
    if (fixture && u.origin !== origin) return abort()
    if (!fixture && online && (u.protocol !== 'https:' || u.port)) return abort()
    if (
      !fixture &&
      req.isNavigationRequest() &&
      u.origin !== origin &&
      req.frame().parentFrame() === null
    ) {
      log('限制', '已阻止跨站导航 ' + u.host)
      return abort()
    }
    const write = !['GET', 'HEAD', 'OPTIONS'].includes(method)
    if (write) {
      netState.writes.push(method + ' ' + u.pathname.slice(0, 100))
      if (!fixture && (!config.active || u.origin !== origin)) {
        log('限制', '拦截 ' + method + ' ' + u.pathname)
        return abort()
      }
    }
    if (mode === 'slow' || (mode === 'reload' && kind !== 'document')) await sleep(400)
    if (mode === 'broken' && ['image', 'font', 'media'].includes(kind)) return abort()
    if (mode === 'offline' && kind !== 'document') return abort()
    if (['xhr', 'fetch'].includes(kind)) {
      netState.api++
      if (mode === 'expired' || mode === 'error')
        return reply('{"error":"Simulation"}', mode === 'expired' ? 401 : 500)
      if (mode === 'empty') return reply('[]')
    }
    if (mode === 'cookies') await ctx.clearCookies().catch(() => {})
    if (!fixture) return route.continue().catch(() => {})
    if (u.pathname === '/garden' || u.pathname === '/garden-v2')
      return reply(example, 200, 'text/html; charset=utf-8')
    if (u.pathname === '/turtle.webp') return reply(turtle, 200, 'image/webp')
    if (u.pathname === '/api/cart') {
      await sleep(160)
      return reply('{"ok":true}')
    }
    if (u.pathname === '/api/list') return reply('[1,2,3]')
    return reply('{}', 404)
  })
}
