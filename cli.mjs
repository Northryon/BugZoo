#!/usr/bin/env node
import { parseArgs } from 'node:util'
import path from 'node:path'
import fs from 'node:fs'
import { run } from './lib/engine.mjs'
import { normalize, demo, fixed, isDemo } from './lib/team.mjs'
import { aiReady } from './lib/agent.mjs'

function help() {
  console.log(`BugZoo / Node.js 22.13+
  node cli.mjs demo [--fix] [--compare fixed]
  node cli.mjs http://localhost:3000 --authorized [--active] [--goal "Add → View → expect:Cart"]
  node cli.mjs --config plan.json --out ./artifacts
Flags
  --authorized        I can test this origin
  --active            Allow interactions on disposable staging only
  --team owl,turtle   Subset of monkey,turtle,wood,elephant,owl,fox
  --count 3           Repeat the task with up to 100 simulated visits
  --model             Use the configured ZOO_AI_* endpoint
  --fix               Save a proposed CSS patch and retest in the sandbox
  --compare URL       Queue a second run with the same parameters
  --no-video          Capture still frames only
  --fail              Return 1 for findings or a skipped step
  --out DIR           Parent directory for a new, timestamped result folder`)
}
function target(arg) {
  return arg === 'demo' ? demo : arg === 'fixed' ? fixed : arg
}
async function main() {
  const { values: v, positionals } = parseArgs({
    allowPositionals: true,
    options: Object.fromEntries(
      [
        'authorized',
        'active',
        'model',
        'fix',
        'no-video',
        'fail',
        'help',
        'team',
        'count',
        'goal',
        'config',
        'out',
        'compare',
      ].map((k, i) => [k, { type: i < 7 ? 'boolean' : 'string' }]),
    ),
  })
  const base = v.config ? JSON.parse(fs.readFileSync(v.config, 'utf8')) : {}
  if (v.help || (!positionals.length && !base.url)) return help()
  const url = target(positionals[0] || base.url)
  const config = {
    ...base,
    url,
    team: v.team?.split(',') || base.team,
    approved: Boolean(v.authorized),
    active: Boolean(v.active),
    model: Boolean(v.model),
    goal: v.goal ?? base.goal,
    count: v.count ?? base.count,
    video: !v['no-video'],
  }
  for (const k of Object.keys(config)) if (config[k] === undefined) delete config[k]
  if (config.model && !aiReady())
    throw Error('Configure ZOO_AI_URL, ZOO_AI_KEY and ZOO_AI_MODEL first.')
  const options = normalize(config, { ai: aiReady() })
  const root = path.resolve(v.out || '.bugzoo', 'run-' + Date.now())
  const execute = async (name, opts, css = '') => {
    const dir = path.join(root, name)
    console.log('▶', name, opts.url)
    const report = await run(opts, dir, {
      css,
      notify: (r) => console.log('  ' + r.events.at(-1).label),
    })
    fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(report, null, 2))
    fs.writeFileSync(path.join(dir, 'plan.json'), JSON.stringify(report.config, null, 2))
    const lines = [
      '# BugZoo · ' + report.score + '/100',
      opts.url,
      '',
      'Checks ' + report.checks.length + ' · Findings ' + report.issues.length,
      ...report.issues.map((i) =>
        [
          '',
          '## ' + i.title,
          i.detail,
          '`' + i.selector + '`',
          i.aiFix || i.fix,
          '[Evidence](' + i.shot + ')',
        ].join('\n\n'),
      ),
    ]
    fs.writeFileSync(path.join(dir, 'report.md'), lines.join('\n'))
    console.log('Score', report.score, '·', report.issues.length, 'findings', dir)
    return report
  }
  const before = await execute('baseline', options)
  let final = before
  if (v.fix && before.patch) {
    fs.writeFileSync(path.join(root, 'suggested.css'), before.patch)
    final = await execute('preview', options, before.patch)
  }
  if (v.compare) {
    const other = normalize({ ...config, url: target(v.compare) }, { ai: aiReady() })
    final = await execute('challenger', other)
  }
  if (final !== before) {
    const key = (x) => [x.key, x.selector, x.animal].join('|')
    const missing = (a, b) =>
      a.issues.filter((x) => !b.issues.some((y) => key(x) === key(y))).map((x) => x.title)
    const diff = {
      before: before.score,
      after: final.score,
      notReproduced: missing(before, final),
      new: missing(final, before),
    }
    fs.writeFileSync(path.join(root, 'diff.json'), JSON.stringify(diff, null, 2))
    console.log(diff)
  }
  if (v.fail && (final.issues.length || final.checks.some((c) => c.status === 'skip')))
    process.exitCode = 1
}
main().catch((e) => {
  console.error(e.message)
  process.exitCode = 2
})
