import React, { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { createPortal } from 'react-dom'
import {
  IconPawFilled,
  IconAdjustmentsHorizontal,
  IconSettings,
  IconCheck,
  IconBook2,
  IconSwords,
  IconLayoutDashboard,
  IconReportAnalytics,
  IconArrowRight,
  IconCompass,
  IconChevronRight,
  IconBolt,
  IconDeviceDesktop,
  IconTargetArrow,
  IconArrowLeft,
  IconBulb,
  IconInfoCircle,
  IconDownload,
  IconPlus,
  IconPlayerPlayFilled,
  IconFlask,
  IconBrandGithub,
  IconChevronDown,
  IconShieldCheck,
} from '@tabler/icons-react'
import {
  api,
  go,
  label,
  Avatar,
  Dialog,
  Switch,
  Chip,
  flip,
  SiteInput,
  History,
  Primary,
} from './common.jsx'
import { team, all, scenarios, modes, defaults, demo, fixed, task, isDemo } from '../lib/team.mjs'
import { Report, Duel } from './report.jsx'
import '@fontsource-variable/nunito'
import './style.css'

const sections = [
  ['home', '测试台', IconLayoutDashboard],
  ['reports', '测试报告', IconReportAnalytics],
  ['arena', '竞技场', IconSwords],
  ['zoo', '动物图鉴', IconPawFilled],
]
const read = () => location.hash.substring(1) || 'home'
const fmt = (s) => {
  s = s.trim()
  return !s || /^https?:\/\//i.test(s)
    ? s
    : (/^(localhost|127\.0\.0\.1)(:|\/|$)/.test(s) ? 'http://' : 'https://') + s
}
function App() {
  const [path, setPath] = useState(read),
    [info, setInfo] = useState({}),
    [rows, setRows] = useState([]),
    [modal, show] = useState(''),
    [msg, say] = useState(''),
    [busy, setBusy] = useState(false)
  const [o, set] = useState(() => ({
    ...defaults,
    url: new URLSearchParams(location.search).get('url') || '',
  }))
  const [pair, setPair] = useState([demo, fixed]),
    [pending, wait] = useState(null),
    [key, setKey] = useState(sessionStorage.getItem('zoo-key') || '')
  const [section, a, b] = path.split('/'),
    close = () => show(''),
    update = (p) => set((c) => ({ ...c, ...p })),
    timer = useRef()
  function toast(s) {
    say(s)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => say(''), 3800)
  }
  const refresh = () =>
    api('jobs')
      .then(setRows)
      .catch((e) => toast(e.message))
  const status = () =>
    api('status')
      .then((i) => {
        setInfo({ ...i, up: true })
        return i
      })
      .catch(() => {
        setInfo({ up: false })
        toast('无法连接测试引擎')
      })
  useEffect(() => {
    const change = () => {
      setPath(read())
      window.scrollTo(0, 0)
      close()
    }
    window.addEventListener('hashchange', change)
    status().then(refresh)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  useEffect(() => {
    if (!['report', 'duel'].includes(section)) {
      refresh()
      const tick = setInterval(refresh, 12000)
      return () => clearInterval(tick)
    }
  }, [path])
  async function saveKey() {
    sessionStorage.setItem('zoo-key', key.trim())
    const result = await status()
    if (!result?.owner && key.trim()) {
      sessionStorage.removeItem('zoo-key')
      return toast('密钥无效')
    }
    toast(key.trim() ? '已启用站点测试' : '已退出管理模式')
    if (pending && result?.owner) show('approve')
    else close()
  }
  async function start(urls, options = o, extras = {}) {
    if (busy) return
    if (!options.team.length) {
      toast('请先选一位动物测试员')
      return
    }
    const sites = urls.map(fmt)
    if (sites.some((s) => !s)) {
      toast('请先填写网址，或点击「试跑示例」')
      document.querySelector('.siteinput input')?.focus()
      return
    }
    try {
      for (const s of sites) {
        const u = new URL(s)
        if (!['http:', 'https:'].includes(u.protocol) || !u.hostname || u.username || u.password)
          throw Error()
      }
    } catch {
      return toast('请填写有效的网址')
    }
    if (sites.some((s) => !isDemo(s)) && !extras.approved) {
      wait({ sites, options, extras })
      show(info.online && !info.owner ? 'settings' : 'approve')
      return
    }
    setBusy(true)
    close()
    wait(null)
    try {
      const ids = []
      for (const url of sites) {
        const j = await api('jobs', { ...options, url, ...extras })
        ids.push(j.id)
      }
      go(ids.length === 2 ? 'duel/' + ids.join('/') : 'report/' + ids[0])
      refresh()
    } catch (e) {
      toast(e.message)
      refresh()
    } finally {
      setBusy(false)
    }
  }
  const run = (url) => start([url])
  const pick = (id) => update({ team: flip(o.team, id) })
  const active = section === 'report' ? 'reports' : section === 'duel' ? 'arena' : section
  const [remove, askRemove] = useState()
  const props = {
    rows,
    del: (j) => {
      askRemove(j)
      show('remove')
    },
    run,
    online: info.online,
  }
  return (
    <>
      <nav className="top">
        <div className="wrap navinner">
          <a href="#home" className="brand" aria-label="BugZoo 测试台">
            <IconPawFilled size={37} />
            BugZoo
          </a>
          <div className="navlinks">
            {sections.map(([id, name, I]) => (
              <a key={id} href={'#' + id} aria-current={active === id ? 'page' : undefined}>
                <I size={19} />
                {name}
              </a>
            ))}
          </div>
          <div className="row navright">
            <span className={'status ' + (info.up ? '' : 'idle')}>
              <i />
              {info.up
                ? info.online
                  ? '云端在线'
                  : '本地在线'
                : info.up === false
                  ? '连接失败'
                  : '连接中'}
            </span>
            <button
              title="使用指南"
              aria-label="使用指南"
              className="icon"
              onClick={() => show('guide')}
            >
              <IconBook2 />
            </button>
            <button
              title="设置"
              aria-label="设置"
              className="icon"
              onClick={() => {
                wait(null)
                show('settings')
              }}
            >
              <IconSettings />
            </button>
          </div>
        </div>
      </nav>
      <main className="wrap" key={path}>
        {section === 'home' ? (
          <>
            <section className="hero">
              <div className="pitch">
                <h1>
                  放出动物，揪出 <em>Bug!</em>
                </h1>
                <p>让动物测试小队模拟真实用户，发现网站隐藏的问题。</p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    run(o.url)
                  }}
                >
                  <SiteInput value={o.url} onChange={(url) => update({ url })}>
                    <Primary disabled={busy}>{busy ? '准备中' : '开始测试'}</Primary>
                  </SiteInput>
                </form>
                <div className="row heroactions">
                  <button onClick={() => run(demo)}>
                    <IconFlask size={18} />
                    试跑示例
                  </button>
                  <span />
                  <button onClick={() => show('config')}>
                    <IconAdjustmentsHorizontal size={18} />
                    测试配置
                  </button>
                </div>
              </div>
            </section>
            <section className="team">
              <header className="row split">
                <h2>
                  <IconPawFilled />
                  测试小队 <small>已选 {o.team.length} / 6</small>
                </h2>
                <button
                  className="link"
                  onClick={() => update({ team: o.team.length === 6 ? [] : all })}
                >
                  <span className={'checkbox ' + (o.team.length === 6 ? 'checked' : '')}>
                    {o.team.length === 6 && <IconCheck size={13} stroke={3.5} />}
                  </span>
                  {o.team.length === 6 ? '取消全选' : '全选小队'}
                </button>
              </header>
              <div className="animals">
                {team.map((m) => (
                  <button
                    key={m.id}
                    aria-pressed={o.team.includes(m.id)}
                    className={'animal ' + m.id}
                    onClick={() => pick(m.id)}
                    title={m.desc}
                  >
                    <span className="tick">
                      <IconCheck size={15} stroke={3.2} />
                    </span>
                    <div className="pet">
                      <img alt="" src={'./' + m.id + '.webp'} />
                    </div>
                    <strong>{m.name}</strong>
                    <span>{m.tag}</span>
                  </button>
                ))}
              </div>
            </section>
            <section className="quick panel">
              {[
                ['goal', IconTargetArrow, '闯关任务', o.goal || '设置用户目标与操作路径'],
                ['chaos', IconBolt, '混沌模式', o.scenarios.length + ' 个场景已启用'],
                [
                  'config',
                  IconDeviceDesktop,
                  '测试环境',
                  o.video ? 'Chromium · 录制回放' : 'Chromium · 仅保留截图',
                ],
              ].map(([id, I, title, sub]) => (
                <button key={id} className={id} onClick={() => show(id)}>
                  <span className="sq">
                    <I />
                  </span>
                  <span>
                    <b>{title}</b>
                    <small>{sub}</small>
                  </span>
                  <IconChevronRight size={18} />
                </button>
              ))}
            </section>
            <History {...props} short />
          </>
        ) : section === 'reports' ? (
          <History {...props} />
        ) : section === 'arena' ? (
          <>
            <Title title="网站竞技场" subtitle="让同一支小队用相同的配置，分别测试两个站点或版本。" />
            <div className="panel arena">
              <div className="versus">
                {pair.map((v, i) => (
                  <React.Fragment key={i}>
                    {i === 1 && <strong>VS</strong>}
                    <div className="side">
                      <Avatar id={i ? 'fox' : 'monkey'} size={90} />
                      <h2>{i ? '挑战方 B' : '基准方 A'}</h2>
                      <SiteInput
                        placeholder={i ? '第二个网址' : '第一个网址'}
                        value={v}
                        onChange={(s) => setPair((a) => a.map((x, j) => (i === j ? s : x)))}
                      />
                      <small>{isDemo(v) ? label(v) : '已填入自定义站点'}</small>
                    </div>
                  </React.Fragment>
                ))}
              </div>
              <div className="row center">
                <button className="outline" onClick={() => setPair([demo, fixed])}>
                  加载示例
                </button>
                <button className="outline" onClick={() => show('config')}>
                  配置小队
                </button>
                <Primary disabled={busy} icon={<IconSwords size={19} />} onClick={() => start(pair)}>
                  开始对战
                </Primary>
              </div>
            </div>
            {rows.filter((x) => x.status === 'done').length > 1 && (
              <ComparePicker rows={rows.filter((x) => x.status === 'done')} />
            )}
          </>
        ) : section === 'zoo' ? (
          <>
            <Title
              title="动物图鉴"
              subtitle="每一只动物负责一类问题。点击卡片上的按钮，把它加入或移出本次测试。"
            />
            <div className="zoo">
              {team.map((m) => (
                <article key={m.id} className={'panel ' + m.id}>
                  <Avatar id={m.id} size={106} />
                  <div>
                    <small>{m.kind}</small>
                    <h2>{m.name}</h2>
                    <p>{m.story}</p>
                    <p className="muted">{m.desc}</p>
                    <Chip selected={o.team.includes(m.id)} onClick={() => pick(m.id)}>
                      {o.team.includes(m.id) ? '已加入小队' : '加入小队'}
                    </Chip>
                  </div>
                </article>
              ))}
            </div>
            <div className="row center">
              <button className="outline" onClick={() => show('goal')}>
                <IconPlus size={18} />
                自定义用户
              </button>
              <Primary icon={<IconArrowRight />} onClick={() => go()}>
                返回测试台
              </Primary>
            </div>
          </>
        ) : section === 'duel' ? (
          <Duel a={a} b={b} toast={toast} />
        ) : section === 'report' ? (
          <Report id={a} start={start} toast={toast} busy={busy} />
        ) : (
          <button className="link" onClick={() => go()}>
            返回测试台
          </button>
        )}
        <footer className="foot">
          <span>BugZoo · 让每次发布更从容</span>
          <button onClick={() => show('guide')}>使用指南</button>
          {info.repo && (
            <a href={info.repo}>
              <IconBrandGithub size={16} /> GitHub
            </a>
          )}
        </footer>
      </main>
      {['config', 'goal', 'chaos'].includes(modal) && (
        <Config {...{ o, update, show, modal, info, close }} />
      )}
      {modal === 'settings' && (
        <Dialog title="工作台设置" close={close}>
          {info.online ? (
            <>
              <div className="notice">
                <IconShieldCheck />
                {info.owner
                  ? '已解锁 HTTPS 站点只读检测。只有白名单测试环境可以执行操作。'
                  : '访客可以免费体验两版芽芽商店。测试自己的网站，请在此输入部署时生成的工作台密钥，或运行本地版。'}
              </div>
              <label className="field">
                工作台密钥
                <input
                  type="password"
                  autoComplete="off"
                  value={key}
                  placeholder="仅保存在当前标签页"
                  onChange={(e) => setKey(e.target.value)}
                />
              </label>
              <div className="row">
                <Primary icon={<IconCheck />} onClick={saveKey}>
                  {info.owner ? '更新设置' : '解锁站点测试'}
                </Primary>
                {info.owner && (
                  <button
                    className="outline"
                    onClick={() => {
                      sessionStorage.removeItem('zoo-key')
                      setKey('')
                      status()
                      close()
                    }}
                  >
                    退出
                  </button>
                )}
              </div>
            </>
          ) : (
            <p>本地运行中。可直接测试 localhost 项目。</p>
          )}
          <h3>模型服务</h3>
          <p>
            {info.ai
              ? '已配置，可在「闯关任务」中启用。'
              : '当前使用脚本探索、规则分析与本地点评。启用模型需在服务端配置 ZOO_AI_URL、ZOO_AI_MODEL 和 ZOO_AI_KEY。'}
          </p>
          <button className="link" onClick={() => show('guide')}>
            查看使用指南 <IconArrowRight size={18} />
          </button>
        </Dialog>
      )}
      {modal === 'approve' && pending && (
        <Approve data={pending} info={info} close={close} start={start} />
      )}
      {modal === 'remove' && (
        <Dialog title="移除这份报告？" close={close}>
          <p>将删除「{label(remove.url)}」的报告、截图与录像，正在运行的任务将停止。</p>
          <div className="row">
            <button className="outline" onClick={close}>
              取消
            </button>
            <button
              className="outline danger"
              onClick={async () => {
                try {
                  await api('jobs/' + remove.id, null, 'DELETE')
                  refresh()
                  close()
                } catch (e) {
                  toast(e.message)
                }
              }}
            >
              确认移除
            </button>
          </div>
        </Dialog>
      )}
      {modal === 'guide' && (
        <Dialog title="如何使用 BugZoo" close={close}>
          <h3>从示例开始</h3>
          <p>
            在测试台选择动物并试跑示例。芽芽商店在独立浏览器中运行，订单和付款完全模拟。在竞技场可以对比初版与修复版。
          </p>
          <h3>测试自己的页面</h3>
          <p>
            仅测试有权限访问的页面，请勿提供敏感链接。只读检测不自动点击或填写表单，会重新加载页面、拦截写请求并修改当前浏览器里的展示数据。请使用不依赖登录和写入的页面。云端限制为公开
            HTTPS，测试本地开发站请使用本地版。
          </p>
          <h3>让探路狐完成任务</h3>
          <p>
            用箭头分隔步骤。输入框使用「字段名:值」，最后一步用「看到 目标文字」验证。例如「搜索:种子 →
            查询 → 看到
            向日葵」。只在可重置的授权测试环境中开启交互。模型模式会将可见文字与步骤发送给配置的模型服务。
          </p>
          <h3>解读报告</h3>
          <p>
            每项从 100 分起按高、中、低优先级各扣 22、12、6
            分，综合分是已测维度的均值。结果仅作排查线索，跳过不代表通过。注意力热区按元素面积、位置、对比度和类型估算。修复预览只在隔离浏览器里应用
            CSS。
          </p>
          <div className="row">
            <Primary onClick={() => run(demo)}>试跑示例</Primary>
            <button className="outline" onClick={() => show('settings')}>
              工作台设置
            </button>
          </div>
        </Dialog>
      )}
      {msg &&
        createPortal(
          <div role="alert" className="toast">
            {msg}
          </div>,
          (modal && document.querySelector('dialog[open] .dcontent')) || document.body,
        )}
    </>
  )
}
function Title({ title, subtitle }) {
  return (
    <header className="heading">
      <h1>{title}</h1>
      <p>{subtitle}</p>
    </header>
  )
}
function ComparePicker({ rows }) {
  const [a, setA] = useState(rows[1].id),
    [b, setB] = useState(rows[0].id)
  return (
    <section>
      <h2>对比已有报告</h2>
      <div className="panel row comparepicker">
        {[a, b].map((v, i) => (
          <select
            key={i}
            aria-label={'报告 ' + (i ? 'B' : 'A')}
            value={v}
            onChange={(e) => (i ? setB : setA)(e.target.value)}
          >
            {rows.map((r) => (
              <option key={r.id} value={r.id}>
                {label(r.url)} · {r.score} 分 · {new Date(r.date).toLocaleTimeString()}
              </option>
            ))}
          </select>
        ))}
        <button className="outline" disabled={a === b} onClick={() => go('duel/' + a + '/' + b)}>
          对比报告
        </button>
      </div>
    </section>
  )
}
function Approve({ data: { sites, options, extras }, info, close, start }) {
  const allowed =
    !info.online || sites.every((s) => isDemo(s) || info.activeHosts?.includes(new URL(s).origin))
  const [active, toggle] = useState(allowed && options.active)
  return (
    <Dialog title="确认测试范围" close={close}>
      <p>请确认你拥有以下页面的测试权限。请使用不含个人资料或敏感信息的环境。</p>
      {sites.map((s, i) => (
        <pre key={i}>{s}</pre>
      ))}
      {allowed ? (
        <Switch on={active} change={toggle} sub="可能引起真实写入，仅用于可重置的测试环境。">
          允许点击、填写及重复操作
        </Switch>
      ) : (
        <p>云端使用只读模式。随机点按、连点和任务闯关只对测试白名单开放。</p>
      )}
      <Primary onClick={() => start(sites, options, { ...extras, approved: true, active })}>
        我有权限，开始测试
      </Primary>
    </Dialog>
  )
}

function Config({ o, update, show, modal, info, close }) {
  return (
    <Dialog title="测试配置" close={close}>
      <div className="tabs">
        {[
          ['config', '小队与环境'],
          ['goal', '闯关任务'],
          ['chaos', '混沌模式'],
        ].map(([k, t]) => (
          <button key={k} className={modal === k ? 'on' : ''} onClick={() => show(k)}>
            {t}
          </button>
        ))}
      </div>
      {modal === 'config' ? (
        <>
          <h3>测试小队</h3>
          <div className="chips">
            {team.map((m) => (
              <Chip
                key={m.id}
                selected={o.team.includes(m.id)}
                onClick={() => update({ team: flip(o.team, m.id) })}
              >
                {m.name}
              </Chip>
            ))}
          </div>
          <h3>运行环境</h3>
          <p>Chromium · 1280 × 800 · 中文。侦探猫头鹰可额外检查多档屏幕宽度。</p>
          <Switch on={o.video} change={(video) => update({ video })} sub="关闭后仍会保留关键步骤截图。">
            录制测试回放
          </Switch>
          <label className="field">
            随机种子
            <input
              type="number"
              min="1"
              max="99999"
              value={o.seed}
              onChange={(e) => update({ seed: e.target.value })}
            />
          </label>
        </>
      ) : modal === 'goal' ? (
        <>
          <div className="row split">
            <h3>任务目标</h3>
            <button className="link" onClick={() => update({ goal: task })}>
              填入商店示例
            </button>
          </div>
          <textarea
            rows={3}
            placeholder={'输入步骤，例如 ' + task}
            maxLength={260}
            value={o.goal}
            onChange={(e) => update({ goal: e.target.value })}
          />
          <small>
            用 → 分隔按钮名称，输入用「字段名:值」。探路狐在交互模式下执行。示例商店有默认任务。
          </small>
          {!o.team.includes('fox') && (
            <button className="link" onClick={() => update({ team: [...o.team, 'fox'] })}>
              加入探路狐以启用任务
            </button>
          )}
          <h3>模拟用户</h3>
          <div className="chips">
            {modes.map((m) => (
              <Chip
                key={m}
                selected={o.personas.includes(m)}
                onClick={() => update({ personas: flip(o.personas, m) })}
              >
                {m}
              </Chip>
            ))}
          </div>
          <div className="row inputs">
            <label className="field">
              自定义角色
              <input
                value={o.custom}
                placeholder="名称或性格描述"
                maxLength={80}
                onChange={(e) => update({ custom: e.target.value })}
              />
            </label>
            <label className="field">
              行为模板
              <select value={o.customMode} onChange={(e) => update({ customMode: e.target.value })}>
                {modes.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="field">
            模拟人数 ·{' '}
            {Math.min(info.limit, Math.max(o.count, 1, o.personas.length + Number(!!o.custom)))} 人
            <input
              type="range"
              min="1"
              max={info.limit || 3}
              value={o.count}
              onChange={(e) => update({ count: +e.target.value })}
            />
          </label>
          <small>
            按选择顺序轮流执行，当前上限 {info.limit} 人。重复脚本的通过率不代表真实用户转化率。
          </small>
          {info.ai ? (
            <Switch
              on={o.model}
              change={(model) => update({ model })}
              sub="会向已配置的模型发送可见文字、控件名和检测证据。"
            >
              使用模型规划步骤和撰写点评
            </Switch>
          ) : (
            <p className="notice">当前使用文字匹配脚本，未连接大模型。</p>
          )}
        </>
      ) : (
        <>
          <div className="row split">
            <h3>模拟场景</h3>
            <button
              className="link"
              onClick={() =>
                update({ scenarios: o.scenarios.length === 18 ? [] : Object.keys(scenarios) })
              }
            >
              {o.scenarios.length === 18 ? '全部取消' : '全部选择'}
            </button>
          </div>
          {[
            ['turtle', 0, 10],
            ['elephant', 10, 14],
            ['owl', 14, 18],
          ].map(([id, a, b]) => (
            <div key={id} className="scenario">
              <b>
                <Avatar id={id} size={27} />
                {team.find((v) => v.id === id).name}
                {!o.team.includes(id) && '（未出队）'}
              </b>
              <div className="chips">
                {Object.entries(scenarios)
                  .slice(a, b)
                  .map(([k, name]) => (
                    <Chip
                      key={k}
                      selected={o.scenarios.includes(k)}
                      onClick={() => update({ scenarios: flip(o.scenarios, k) })}
                    >
                      {name}
                    </Chip>
                  ))}
              </div>
            </div>
          ))}
          <div className="row inputs">
            <label className="field">
              连续点击 {o.clicks} 次
              <input
                type="range"
                min="2"
                max="20"
                value={o.clicks}
                onChange={(e) => update({ clicks: +e.target.value })}
              />
            </label>
            <label className="field">
              同时打开 {o.chaosTabs} 个标签页
              <input
                type="range"
                min="2"
                max={info.online ? 3 : 10}
                value={o.chaosTabs}
                onChange={(e) => update({ chaosTabs: +e.target.value })}
              />
            </label>
          </div>
        </>
      )}
      <div className="row end">
        <button className="link" onClick={() => update({ ...defaults, url: o.url })}>
          恢复默认
        </button>
        <Primary disabled={!o.team.length} icon={<IconCheck size={18} />} onClick={close}>
          完成
        </Primary>
      </div>
    </Dialog>
  )
}
createRoot(document.getElementById('root')).render(<App />)
