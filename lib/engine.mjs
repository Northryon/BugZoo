import fs from 'node:fs'
import path from 'node:path'
import { animals, scenarios, groups, isDemo } from './team.mjs'
import { prepare, sleep, launch } from './browser.mjs'
import { initPage, inspect, stress, snapshot } from './page.mjs'
import { modelFeedback, journey, click, controls, roasts } from './agent.mjs'

export function scores(issues, checks) {
  const rows = groups.map((name, index) => {
    const selected = issues.filter((i) => i.group === index)
    const seen =
      checks.some((c) => c.groups.includes(index) && c.status !== 'skip') || selected.length > 0
    const penalty = selected.reduce(
      (cost, i) => cost + ({ high: 22, medium: 12, low: 6 }[i.level] || 8),
      0,
    )
    return { name, score: seen ? Math.max(0, 100 - penalty) : null }
  })
  const available = rows.filter((r) => r.score !== null)
  return {
    rows,
    score: Math.round(available.reduce((n, r) => n + r.score, 0) / Math.max(1, available.length)),
  }
}
export async function run(o, dir, { online = false, signal, notify = () => {}, css = '' } = {}) {
  fs.mkdirSync(dir, { recursive: true })
  const start = Date.now(),
    fixture = isDemo(o.url),
    data = {
      config: o,
      started: new Date(start).toISOString(),
      issues: [],
      checks: [],
      events: [],
      logs: [],
      journeys: [],
      status: 'running',
      patched: Boolean(css),
    }
  const { issues, checks, events, logs, journeys } = data
  const { browser, close } = await launch(online, fixture)
  let ctx,
    page,
    animal = 'base',
    mode = '',
    at = 0,
    shots = 0,
    step = 0,
    videoStart = 0
  const actions = o.active
  const netState = { mode: '', api: 0, writes: [] }
  const duration = () => Math.max(0, Date.now() - videoStart)
  const log = (type, msg) => {
    if (logs.length < 260)
      logs.push({
        time: duration(),
        type,
        msg: String(msg)
          .replace(/([?&][a-z0-9_]+=)[^ &]*/gi, '$1…')
          .slice(0, 260),
        mode,
      })
  }
  const ensure = () => {
    if (signal?.aborted) throw Error('任务已停止')
  }
  const stop = () => {
    void close()
  }
  signal?.addEventListener('abort', stop, { once: true })
  const shot = async (force = false) => {
    if (shots >= 35 && !force) return null
    const name = 'shot-' + ++shots + '.jpg'
    try {
      await page.screenshot({ path: path.join(dir, name), type: 'jpeg', quality: 76, timeout: 2300 })
      data.last = name
      return name
    } catch {
      return data.last
    }
  }
  const emit = async (label, capture = false, point = null) => {
    ensure()
    const captured = capture ? await shot() : data.last
    events.push({ animal, label, mode, time: duration(), shot: captured, point })
    notify(data)
  }
  const check = (name, groups, issue = null, skip = '') => {
    checks.push({
      animal,
      mode,
      name,
      groups,
      status: skip ? 'skip' : issue ? 'fail' : 'pass',
      skip,
      time: duration(),
      shot: data.last,
    })
    if (issue) {
      const row = {
        animal,
        mode,
        name,
        time: duration(),
        shot: data.last,
        key: 'check',
        group: 0,
        level: 'medium',
        selector: '',
        ...issue,
      }
      const existing = issues.find(
        (i) =>
          i.animal === animal &&
          i.key === row.key &&
          i.selector === row.selector &&
          i.title === row.title,
      )
      if (existing) {
        if (existing.mode !== mode && !existing.also?.includes(mode)) (existing.also ??= []).push(mode)
      } else if (issues.length < 60) issues.push(row)
    }
  }
  const note = (key, title, detail, fix, group = 0, level = 'medium', selector = '') => ({
    key,
    title,
    detail,
    fix,
    group,
    level,
    selector,
  })
  const skip = (name, msg) => check(name, [], null, msg)
  const selected = (id) => o.scenarios.includes(id)
  const viewport = { width: 1280, height: 800 }
  const open = async (id = '', size = viewport, persona = '') => {
    ensure()
    mode = id
    netState.mode = id
    netState.writes = []
    netState.api = 0
    at = logs.length
    await page
      .evaluate((id) => {
        window.name = id
        try {
          localStorage.clear()
          sessionStorage.clear()
        } catch {}
      }, id)
      .catch(() => {})
    await page.setViewportSize(size)
    await page.emulateMedia({ colorScheme: id === 'dark' ? 'dark' : 'light', reducedMotion: 'reduce' })
    await page
      .goto(o.url, { waitUntil: 'domcontentloaded', timeout: online ? 12000 : 18000 })
      .then((r) => {
        if (r && r.status() >= 400) throw Error('站点返回 HTTP ' + r.status())
      })
    await page.waitForLoadState('load', { timeout: 1600 }).catch(() => {})
    await sleep(id === 'slow' ? 600 : 160)
    if (persona === '年长访客') await page.evaluate(stress, 'zoom')
    return page.evaluate(inspect)
  }
  async function readLayout(a, name, filters = ['overflow', 'clip']) {
    const rows = a.issues.filter((i) => filters.includes(i.key))
    await shot()
    for (const key of filters) {
      let result = rows.find((i) => i.key === key)
      check(
        name +
          ' · ' +
          {
            overflow: '横向溢出',
            clip: '文字边界',
            label: '控件名称',
            alt: '图片描述',
            link: '占位链接',
            contrast: '文字对比度',
            small: '点击区域',
          }[key],
        [['label', 'alt', 'contrast', 'small'].includes(key) ? 2 : key === 'link' ? 0 : 1],
        result,
      )
    }
  }
  async function safe(id, fn) {
    mode = id
    step++
    await emit(scenarios[id] || id)
    try {
      await fn()
    } catch (e) {
      ensure()
      if (page.isClosed()) throw e
      log('步骤', e.message)
      skip(scenarios[id] || id, '页面未就绪或当前操作不适用')
      await emit('该步骤未完成，已记录原因')
    }
  }
  try {
    ensure()
    ctx = await browser.newContext({
      viewport,
      locale: 'zh-CN',
      timezoneId: 'Asia/Shanghai',
      acceptDownloads: false,
      serviceWorkers: 'block',
      ...(o.video ? { recordVideo: { dir, size: { width: 896, height: 560 } } } : {}),
    })
    await prepare(ctx, o, netState, online, log)
    // Each navigation gets an independent simulation flag.
    await ctx.addInitScript(initPage, { mode: '', css })
    await ctx.addInitScript(() => {
      if (window.top !== window) return
      // Keep storage intact between an action and a verification reload.
      if (window.name === 'storage')
        Storage.prototype.setItem = () => {
          throw new DOMException('Storage full', 'QuotaExceededError')
        }
      if (window.name === 'cookies') {
        Object.defineProperty(document, 'cookie', { get: () => '', set: () => {} })
        Object.defineProperty(navigator, 'cookieEnabled', { get: () => false })
      }
    })
    ctx.on('page', (p) => {
      p.on('dialog', (d) => d.dismiss().catch(() => {}))
      p.on('popup', (popup) => popup.close().catch(() => {}))
    })
    videoStart = Date.now()
    page = await ctx.newPage()
    page.on('pageerror', (e) => log('脚本异常', e.message))
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) log('控制台', m.text())
    })
    page.on('response', (res) => {
      if (res.status() >= 400 || ['xhr', 'fetch'].includes(res.request().resourceType()))
        log('网络', res.status() + ' ' + res.request().method() + ' ' + new URL(res.url()).pathname)
    })
    page.on('requestfailed', (req) =>
      log('请求失败', new URL(req.url()).pathname + ' ' + req.failure()?.errorText),
    )
    await emit('启动隔离浏览器')
    const a = await open()
    data.metrics = {
      time: a.time,
      title: a.title,
      controls: a.controls,
      count: a.count,
      width: a.width,
      height: a.height,
    }
    data.heat = a.heat
    await readLayout(a, '首页', ['overflow', 'clip', 'label', 'alt', 'small', 'contrast', 'link'])
    data.cover = data.last
    check(
      '页面加载耗时',
      [4],
      a.time > 3000
        ? note(
            'load',
            '页面加载偏慢',
            '本轮单次耗时 ' + a.time + ' ms。',
            '核对阻塞资源、接口延迟和缓存策略。',
            4,
          )
        : null,
    )
    const err = logs.find((l) => l.type === '脚本异常')
    check(
      '未处理异常',
      [0],
      err
        ? note('js', '页面抛出脚本异常', err.msg, '在开发者工具中定位未捕获的异常。', 0, 'high')
        : null,
    )
    const net = logs.find((l) => l.type === '网络' && /^[45]/.test(l.msg))
    check(
      '失败资源',
      [4],
      net ? note('net', '部分请求未成功', net.msg, '检查资源地址与服务端响应。', 4) : null,
    )
    await emit('基线截图与注意力分析完成')

    for (const id of o.team) {
      animal = id
      mode = ''
      await emit(animals[id].name + ' 出发')
      if (id === 'monkey') {
        if (!actions) {
          skip('探索操作', '只读模式不会点击控件')
          continue
        }
        await safe('随机点按', async () => {
          await open('随机点按')
          const buttons = (await controls(page)).filter(
            (c) =>
              ['button', 'a', 'div'].includes(c.type) &&
              c.t &&
              !/(删|付款|支付|注册|登录|转账|发送|发布|buy|pay|delete|post|send|register|log in|subscribe|remove)/i.test(
                c.t,
              ),
          )
          const unique = buttons.filter((c, i) => buttons.findIndex((b) => b.t === c.t) === i)
          if (!unique.length) return skip('按钮反馈', '未找到可点控件')
          let seed = o.seed
          const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
          for (let i = unique.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1))
            ;[unique[i], unique[j]] = [unique[j], unique[i]]
          }
          for (const c of unique.slice(0, 6)) {
            await open('随机点按')
            const before = await page.evaluate(snapshot)
            const writes = netState.writes.length,
              fromLog = logs.length
            let point
            try {
              point = await click(page, c.s)
            } catch {
              skip(c.t, '控件暂不可点击')
              continue
            }
            await sleep(360)
            let after = await page.evaluate(snapshot)
            if (after === before) {
              await sleep(500)
              after = await page.evaluate(snapshot)
            }
            await emit('点击「' + c.t + '」', true, point)
            check(
              c.t + ' · 操作反馈',
              [0],
              before === after && writes === netState.writes.length
                ? note(
                    'dead',
                    '“' + c.t + '”疑似没有响应',
                    '两次观察均未发现可见文本、地址、滚动位置或写请求的变化。',
                    '核对点击事件，补充成功、失败或进度提示。',
                    0,
                    'medium',
                    c.s,
                  )
                : null,
            )
            const broken =
              c.type === 'a' &&
              logs.slice(fromLog).find((l) => l.type === '网络' && /^40[4]|^410/.test(l.msg))
            if (c.type === 'a')
              check(
                c.t + ' · 链接状态',
                [0],
                broken
                  ? note(
                      'broken-link',
                      '链接目标不可用',
                      broken.msg,
                      '修正目标地址或更新失效的链接。',
                      0,
                      'high',
                      c.s,
                    )
                  : null,
              )
            if (/已保存|保存成功|saved successfully/i.test(after) && !before.includes('已保存')) {
              const changed = await page
                .locator('css=' + c.s)
                .first()
                .innerText()
                .catch(() => '')
              await page.reload({ waitUntil: 'domcontentloaded', timeout: 7000 })
              await sleep(260)
              const now = await page
                .locator('css=' + c.s)
                .first()
                .innerText()
                .catch(() => '')
              await emit('刷新并检查保存状态', true)
              check(
                '刷新后状态',
                [0],
                changed && changed !== c.t && now === c.t
                  ? note(
                      'persist',
                      '保存后刷新，控件恢复原状',
                      '出现保存提示，但刷新后“' +
                        changed +
                        '”变回“' +
                        now +
                        '”，需确认数据是否持久化。',
                      '保存后读取真实数据源验证状态。',
                      0,
                      'high',
                      c.s,
                    )
                  : null,
              )
            }
          }
        })
        await safe('搜索与加载反馈', async () => {
          await open('搜索与加载反馈')
          const field = page
            .locator('input[type=search],input[placeholder*="搜索"],input[placeholder*="Search"]')
            .first()
          if (await field.isVisible()) {
            const samples = []
            const q1 = await page.evaluate(
              () =>
                document
                  .querySelector('[role=listitem],article,li')
                  ?.innerText.match(/[\p{L}]{2,10}/u)?.[0] || 'a',
            )
            for (const q of [q1, 'bz-795x']) {
              await field.fill(q)
              await field.press('Enter')
              await sleep(550)
              samples.push(await page.evaluate(snapshot))
            }
            await emit('比较两次搜索', true)
            check(
              '搜索结果差异',
              [0],
              samples[0] === samples[1]
                ? note(
                    'search',
                    '搜索结果疑似不变',
                    '两组不同的搜索词返回相同的可见内容。',
                    '检查搜索参数、筛选逻辑和空结果提示。',
                    0,
                    'medium',
                    'input[type=search]',
                  )
                : null,
            )
          } else skip('搜索反馈', '没有找到搜索框')
          const busy = () => page.locator('[aria-busy=true]:visible,[role=progressbar]:visible').count()
          if (await busy()) {
            await sleep(2400)
            check(
              '加载状态',
              [0],
              (await busy())
                ? note(
                    'spinner',
                    '加载中的状态持续未结束',
                    '多次观察到进度指示器。',
                    '核对异常分支和超时反馈。',
                  )
                : null,
            )
          } else check('加载状态', [0])
        })
      }
      if (id === 'wood') {
        if (!actions) {
          skip('重复操作', '只读模式不连点')
          continue
        }
        await safe('重复操作', async () => {
          await open('重复操作')
          const list = (await controls(page)).filter(
            (c) =>
              c.type === 'button' &&
              !/删除|付款|支付|购买|发送|注册|下单|提交|登录|delete|buy|send|purchase|pay|submit|sign|remove|publish/i.test(
                c.t,
              ),
          )
          const c =
            list.find((x) => /加入|添加|add/i.test(x.t)) ||
            list.find((x) => /收藏|like/i.test(x.t)) ||
            list[0]
          if (!c) return skip('重复操作', '没有可用按钮')
          const el = page.locator('css=' + c.s).first()
          await el.scrollIntoViewIfNeeded()
          const b = await el.boundingBox(),
            x = b.x + b.width / 2,
            y = b.y + b.height / 2
          for (let i = 0; i < o.clicks; i++) await page.mouse.click(x, y)
          await sleep(600)
          await emit('连续点击 ' + o.clicks + ' 次「' + c.t + '」', true, { x, y })
          const many = netState.writes.filter((v, i, a) => a.indexOf(v) !== i)
          check(
            '重复写请求',
            [0],
            many.length
              ? note(
                  'repeat',
                  '连点触发重复写请求',
                  many[0] +
                    ' 共触发 ' +
                    netState.writes.filter((v) => v === many[0]).length +
                    ' 次。确认是否符合预期。',
                  '操作中禁用按钮，必要时用幂等标识。',
                  0,
                  'high',
                  c.s,
                )
              : null,
          )
        })
      }
      if (id === 'elephant') {
        for (const key of ['emoji', 'numbers', 'german', 'empty'].filter(selected))
          await safe(key, async () => {
            await open(key)
            if (key === 'empty' && netState.api) {
              const stats = await page.evaluate(() =>
                [...document.querySelectorAll('[data-stat],[data-metric],.stat-value,.metric-value')]
                  .slice(0, 8)
                  .filter((e) => /\d/.test(e.innerText))
                  .map((e) => e.innerText.trim().slice(0, 32)),
              )
              if (stats.length) {
                await shot()
                check(
                  '空数据时指标展示',
                  [0],
                  note(
                    'static',
                    '接口返回空数据，页面仍展示数值',
                    '仍显示 ' + stats.join('、') + '，可能来自缓存、服务端渲染或写死的样例。',
                    '核对这些指标的数据源与空数据分支。',
                    0,
                    'low',
                  ),
                )
              }
            }
            const n = key === 'empty' && netState.api ? netState.api : await page.evaluate(stress, key)
            if (!n && !(key === 'empty' && netState.api)) return skip(scenarios[key], '没有适用的内容')
            const info = await page.evaluate(inspect)
            await readLayout(info, scenarios[key])
            if (key === 'empty') {
              const noHint = await page.evaluate(
                () =>
                  !/(暂无|没有|空空|无记录|empty|no results|no items)/i.test(document.body.innerText),
              )
              check(
                '空状态提示',
                [0],
                noHint
                  ? note(
                      'empty',
                      '空列表缺少明确提示',
                      '清空列表后未找到常见的空状态说明，需复核。',
                      '在真实空数据分支中说明下一步操作。',
                      0,
                      'low',
                    )
                  : null,
              )
            }
            await emit(scenarios[key] + ' · 检查完成')
          })
      }
      if (id === 'owl') {
        if (selected('small'))
          await safe('small', async () => {
            let info = await open('small', { width: 320, height: 740 })
            await readLayout(info, '320 px')
            let last = info.over > 3
            for (const width of [360, 390, 430, 480, 600, 768, 1024]) {
              await page.setViewportSize({ width, height: 740 })
              const bad = await page.evaluate(
                () => document.documentElement.scrollWidth - innerWidth > 3,
              )
              if (bad !== last) {
                let lo = [320, 360, 390, 430, 480, 600, 768][
                    [360, 390, 430, 480, 600, 768, 1024].indexOf(width)
                  ],
                  hi = width
                while (hi - lo > 1) {
                  const mid = Math.floor((lo + hi) / 2)
                  await page.setViewportSize({ width: mid, height: 740 })
                  if (
                    (await page.evaluate(
                      () => document.documentElement.scrollWidth - innerWidth > 3,
                    )) === last
                  )
                    lo = mid
                  else hi = mid
                }
                const edge = last ? lo : hi
                await page.setViewportSize({ width: edge, height: 740 })
                const detail = await page.evaluate(inspect)
                await shot()
                const issue = detail.issues.find((i) => i.key === 'overflow')
                if (issue) {
                  issue.detail += ' 临界区间 ' + lo + '–' + hi + ' px。'
                  issue.title = '在 ' + edge + ' px 复现横向溢出'
                  issue.key = 'boundary'
                  check('临界宽度', [1], issue)
                }
                break
              }
              last = bad
            }
            await emit('小屏边界检测完成')
          })
        for (const key of ['dark', 'zoom'].filter(selected))
          await safe(key, async () => {
            await open(key)
            if (key === 'zoom') await page.evaluate(stress, key)
            await readLayout(await page.evaluate(inspect), scenarios[key], [
              'overflow',
              'clip',
              'contrast',
            ])
            await emit(scenarios[key] + ' · 检查完成')
          })
        if (selected('keyboard'))
          await safe('keyboard', async () => {
            const info = await open('keyboard')
            const reached = new Set()
            for (let i = 0; i < Math.min(18, info.controls + 3); i++) {
              await page.keyboard.press('Tab')
              const s = await page.evaluate(
                () =>
                  document.activeElement !== document.body &&
                  window.__bz.selector(document.activeElement),
              )
              if (s) reached.add(s)
            }
            await emit('Tab 到达 ' + reached.size + ' 个控件', true)
            check(
              '键盘焦点',
              [2],
              info.controls && !reached.size
                ? note(
                    'focus',
                    '键盘无法到达控件',
                    '多次 Tab 操作均未获得有效焦点。',
                    '使用原生可聚焦控件，核对 tabindex。',
                    2,
                    'high',
                  )
                : null,
            )
          })
      }
      if (id === 'turtle') await turtle()
      if (id === 'fox') await fox()
    }
    data.roasts = roasts(issues)
    if (o.model && issues.length) {
      await emit('整理模型建议')
      try {
        data.roasts = await modelFeedback(issues)
        data.aiFeedback = true
      } catch {
        log('模型', '点评使用本地模板，未获得有效模型响应')
      }
    }
    Object.assign(data, scores(issues, checks))
    data.patch = [
      ...new Set(
        issues
          .map((x) => x.patch)
          .filter(
            (p) =>
              typeof p === 'string' &&
              /^[a-zA-Z0-9_ #>():.!%{};\-]+$/.test(p) &&
              p.length < 650 &&
              !/url\s*\(/i.test(p),
          ),
      ),
    ].join('\n')
    data.seconds = Math.round((Date.now() - start) / 100) / 10
    const video = page.video()
    await ctx.close()
    if (video) {
      await video.saveAs(path.join(dir, 'replay.webm'))
      data.video = 'replay.webm'
    }
    data.status = 'done'
    return data
  } finally {
    signal?.removeEventListener('abort', stop)
    await close()
    for (const f of fs.readdirSync(dir)) if (/^[a-f0-9]+\.webm$/.test(f)) fs.rmSync(path.join(dir, f))
  }

  async function turtle() {
    for (const key of [
      'slow',
      'broken',
      'offline',
      'error',
      'expired',
      'storage',
      'cookies',
      'reload',
      'tabs',
      'year',
    ].filter(selected)) {
      await safe(key, async () => {
        const name = scenarios[key]
        let info
        if (key === 'year') {
          const zone = await browser.newContext({
            timezoneId: 'Pacific/Auckland',
            serviceWorkers: 'block',
            acceptDownloads: false,
          })
          await prepare(zone, o, netState, online, log)
          await zone.addInitScript(initPage, { mode: '', css })
          const alt = await zone.newPage()
          alt.on('pageerror', (e) => log('脚本异常', e.message))
          try {
            await alt.clock.install({ time: new Date('2026-12-31T10:59:58Z') })
            await alt.goto(o.url, { waitUntil: 'domcontentloaded', timeout: 9000 })
            await alt.clock.fastForward(5000)
            info = await alt.evaluate(inspect)
            await emit('奥克兰时间 · ' + (await alt.evaluate(() => new Date().toLocaleString())))
          } finally {
            await zone.close()
          }
        } else if (key === 'tabs') {
          const others = []
          try {
            info = await open(key)
            for (let i = 1; i < o.chaosTabs; i++) others.push(await ctx.newPage())
            await Promise.all(
              others.map((p) => p.goto(o.url, { waitUntil: 'domcontentloaded', timeout: 9500 })),
            )
            await emit('已打开 ' + o.chaosTabs + ' 个标签页')
          } finally {
            await Promise.all(others.map((p) => p.close().catch(() => {})))
          }
        } else if (key === 'reload') {
          netState.mode = key
          at = logs.length
          await page.goto(o.url, { waitUntil: 'domcontentloaded', timeout: 9000 })
          await page.reload({ waitUntil: 'domcontentloaded', timeout: 9000 })
          await sleep(500)
          info = await page.evaluate(inspect)
        } else info = await open(key)
        if (['error', 'expired'].includes(key) && !netState.api)
          return skip(name, '没有匹配的 fetch 或 XHR 请求')
        if (key === 'storage' && actions) {
          const save = (await controls(page)).find(
            (c) => c.type === 'button' && /^(保存|收藏|save|favorite)$/i.test(c.t),
          )
          if (save) {
            await click(page, save.s).catch(() => {})
            await sleep(200)
          }
        }
        if (key === 'offline' && actions) {
          await ctx.setOffline(true)
          try {
            const el = (await controls(page)).find(
              (c) => c.type === 'button' && /^(加入购物车|收藏|add to cart)$/i.test(c.t),
            )
            if (el) {
              await click(page, el.s).catch(() => {})
              await sleep(250)
            }
          } finally {
            await ctx.setOffline(false)
          }
        }
        const errs = logs.slice(at).filter((x) => x.type === '脚本异常')
        const bad = errs.length || (!info.content && !info.controls)
        const screen = await page.evaluate(() => document.body.innerText.slice(0, 3200))
        const missing =
          key === 'broken' &&
          (await page.evaluate(() => [...document.images].some((i) => !i.naturalWidth && !i.alt)))
        const noState =
          ['expired', 'error'].includes(key) &&
          !/(retry|timeout|error|fail|login|sign in|重试|登录|连接|出错|失败|异常|超时)/i.test(screen)
        await emit(name + ' · 浏览器已响应', bad || noState || missing)
        check(
          name,
          [3],
          bad
            ? note(
                key,
                name + '下页面异常',
                errs[0]?.msg || '未发现可见内容。',
                '捕获异常，提供重试与保底内容。',
                3,
                'high',
              )
            : noState
              ? note(
                  key,
                  name + '后未找到明显提示',
                  '模拟接口失败，页面没有常见的错误或登录提示。',
                  '检查错误处理，提示用户如何恢复。',
                  3,
                  'low',
                )
              : missing
                ? note(
                    key,
                    '资源失败时缺少文字替代',
                    '有图片加载失败且未提供替代文字。',
                    '保留尺寸并补全必要的图片描述。',
                    3,
                    'low',
                  )
                : null,
        )
        if (key === 'offline') {
          const restored = await open('恢复连接')
          check(
            '恢复连接',
            [3],
            !restored.content && info.content
              ? note('recovery', '恢复网络后页面仍为空', '重新加载未恢复内容。', '增加重试入口。', 3)
              : null,
          )
        }
      })
    }
  }
  async function fox() {
    if (!actions) return skip('用户任务', '只读模式不会自动操作')
    if (!o.goal) return skip('用户任务', '未填写目标，可在测试配置中指定')
    for (let i = 0; i < o.count; i++) {
      const persona = o.personas[i % o.personas.length]
      const profile = persona === o.custom ? o.customMode : persona
      await safe('任务 ' + (i + 1) + ' · ' + persona, async () => {
        const phone = profile === '第一次来访' && i % 2 === 1
        const shape = phone ? { width: 390, height: 820 } : viewport
        await open(
          profile === '慢网用户' ? 'slow' : profile === '挑剔设计师' ? 'dark' : '任务闯关',
          shape,
          profile,
        )
        if (profile === '海外访客')
          await page.evaluate(() => {
            document.documentElement.lang = 'de-DE'
            document.body.style.letterSpacing = '1px'
          })
        if (profile === '随机探索') await page.mouse.wheel(0, Math.floor(((o.seed + i) * 23) % 580))
        const jr = await journey(
          page,
          o,
          persona,
          i + 1,
          async (s) => await emit(persona + ' · ' + s.name + ' · ' + s.detail, true, s.point),
          log,
        )
        journeys.push(jr)
        const last = jr.steps.at(-1)
        check(
          '任务 ' + (i + 1) + ' · ' + persona,
          [0],
          jr.completed
            ? null
            : note(
                'journey',
                '任务在“' + (last?.name || '起点') + '”受阻',
                last?.detail || '未完成目标',
                '重放任务，检查目标、控件可见性与交互反馈。',
                0,
                'high',
                last?.selector,
              ),
        )
      })
    }
  }
}
