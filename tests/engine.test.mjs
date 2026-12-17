import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { normalize, demo, fixed, all, task } from '../lib/team.mjs'
import { run, scores } from '../lib/engine.mjs'
import { publicAddress } from '../lib/browser.mjs'
import { parseGoal, modelFeedback } from '../lib/agent.mjs'

test('configuration preserves the demo and limits hosted visitors', () => {
  const opts = { online: true, owner: false }
  const o = normalize({ url: demo, count: 100, clicks: 999, team: [...all, 'bad'] }, opts)
  assert.deepEqual(o.team, all)
  assert.equal(o.count, 3)
  assert.equal(o.clicks, 20)
  assert.equal(o.active, true)
  assert.equal(o.goal, task)
  assert.throws(() => normalize({ url: demo + '?url=x' }, opts))
  assert.throws(() =>
    normalize({ url: 'https://example.com', approved: true, active: true }, { online: true }),
  )
  assert.throws(() => normalize({ url: 'http://127.0.0.1/', approved: true }, { online: true }))
  assert.throws(() => normalize({ url: 'file:///private', approved: true }))
  assert.throws(() => normalize({ url: 'https://user:key@demo.invalid', approved: true }))
  assert.throws(() => normalize({ url: 'https://example.com' }))
  assert.equal(
    normalize(
      { url: 'https://staging.invalid', active: true, approved: true },
      { online: true, activeHosts: ['https://staging.invalid'] },
    ).active,
    true,
  )
})
test('cloud gateway rejects private and special address space', () => {
  for (const ip of [
    '127.0.0.1',
    '169.254.169.254',
    '10.0.0.1',
    '192.168.0.14',
    '100.64.0.1',
    '::1',
    '::ffff:127.0.0.1',
    '0.0.0.0',
    '172.31.0.1',
    'localhost',
  ])
    assert.equal(publicAddress(ip), false)
  assert.equal(publicAddress('1.1.1.1'), true)
})
test('deterministic plans and scoring', () => {
  assert.deepEqual(parseGoal('点击加入购物车，然后选择优惠券 → 看到 订单已确认'), [
    '加入购物车',
    '优惠券',
    '看到 订单已确认',
  ])
  const r = scores([{ group: 0, level: 'high' }], [{ groups: [1], status: 'skip' }])
  assert.equal(r.score, 78)
  assert.equal(r.rows[1].score, null)
})
async function temp(t) {
  const dir = await mkdtemp(join(tmpdir(), 'bugzoo-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return dir
}
test(
  'demo catches seeded issues, produces evidence, and completes the repaired journey',
  { timeout: 120000 },
  async (t) => {
    const dir = await temp(t),
      cfg = { video: false }
    const a = await run(normalize({ ...cfg, url: demo }), join(dir, 'a'))
    for (const key of ['dead', 'search', 'contrast', 'repeat', 'boundary', 'journey'])
      assert.ok(
        a.issues.some((i) => i.key === key),
        'missing ' + key,
      )
    assert.ok(a.heat.length && a.cover && a.patch)
    assert.ok((await readFile(join(dir, 'a', a.cover))).length > 1000)
    const b = await run(normalize({ ...cfg, url: fixed }), join(dir, 'b'))
    assert.ok(b.score > a.score)
    assert.ok(b.journeys[0].completed)
    assert.ok(!b.issues.some((i) => ['search', 'journey', 'persist', 'dead', 'repeat'].includes(i.key)))
    assert.ok(!b.logs.some((l) => l.type === '步骤'))
  },
)
test('read-only mode blocks writes on an actual local site', { timeout: 30000 }, async (t) => {
  let posts = 0
  const server = createServer((req, res) => {
    if (req.method === 'POST') posts++
    res.writeHead(200, { 'Content-Type': 'text/html' })
    res.end(
      '<html><body><h1>Local</h1><button>Test</button><script>fetch("/write",{method:"POST"}).catch(()=>{})</script></body></html>',
    )
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const d = await run(
    normalize({
      url: 'http://127.0.0.1:' + server.address().port,
      team: ['monkey', 'wood', 'fox'],
      approved: true,
      video: false,
    }),
    await temp(t),
  )
  assert.equal(posts, 0)
  assert.ok(d.checks.filter((x) => x.status === 'skip').length >= 3)
  assert.ok(d.logs.some((x) => x.type === '限制'))
})
test(
  'optional model can plan a journey and select only built-in style patches',
  { timeout: 35000 },
  async (t) => {
    const server = createServer(async (req, res) => {
      let buf = ''
      for await (const b of req) buf += b
      const payload = JSON.parse(JSON.parse(buf).messages[1].content)
      const data = payload.controls
        ? payload.steps.length
          ? { op: 'done', reason: 'test' }
          : { op: 'click', index: payload.controls.findIndex((c) => c[1] === '加入购物车') }
        : {
            voices: ['a', 'b', 'c', 'd', 'e'],
            fixes: ['fix1', 'fix2'],
            styles: ['contrast', 'import url(unsafe)'],
          }
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(data) } }] }))
    })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    t.after(() => server.close())
    const restore = { ...process.env }
    t.after(() => {
      for (const k of ['ZOO_AI_KEY', 'ZOO_AI_MODEL', 'ZOO_AI_URL'])
        if (k in restore) process.env[k] = restore[k]
        else delete process.env[k]
    })
    Object.assign(process.env, {
      ZOO_AI_KEY: 'fixture',
      ZOO_AI_URL: 'http://127.0.0.1:' + server.address().port,
      ZOO_AI_MODEL: 'mock',
    })
    const issues = [
      { selector: '#text', patch: 'old' },
      { selector: '#a', patch: 'old' },
    ]
    await modelFeedback(issues)
    assert.match(issues[0].patch, /color/)
    assert.equal(issues[1].patch, 'old')
    const r = await run(
      normalize({ url: demo, team: ['fox'], model: true, video: false }, { ai: true }),
      await temp(t),
    )
    assert.ok(r.journeys[0].usedModel && r.journeys[0].completed && r.aiFeedback)
  },
)
