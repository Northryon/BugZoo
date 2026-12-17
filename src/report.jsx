import React, { useEffect, useState, useRef } from 'react'
import {
  IconArrowLeft,
  IconDownload,
  IconCheck,
  IconCopy,
  IconMovie,
  IconRefresh,
  IconArrowRight,
  IconX,
  IconBrandGithub,
  IconCode,
  IconRosetteDiscountCheck,
  IconChevronRight,
  IconPawFilled,
  IconAlertTriangle,
  IconPlayerPlayFilled,
  IconWand,
  IconPhoto,
  IconCircleCheck,
  IconListDetails,
  IconHeartRateMonitor,
} from '@tabler/icons-react'
import {
  api,
  go,
  media,
  label,
  Avatar,
  Dialog,
  Switch,
  Chip,
  Primary,
  palette,
  Stamp,
} from './common.jsx'
import { animals, scenarios, groups, voices, grade } from '../lib/team.mjs'
import { poster, badge, summary, script, download } from './exports.js'
const names = { high: '优先', medium: '关注', low: '提示' }
const sec = (n) => (n / 1000).toFixed(1) + ' s'
const kind = (v) => scenarios[v] || v || '首页'
const phase = (d) => d?.status === 'done' || d?.status === 'error'
const tabs = ['问题清单', '操作回放', '任务路径', '注意力热图', '吐槽模式', '修复与复测', '检测日志']
function useJob(id) {
  const [d, set] = useState()
  useEffect(() => {
    let live = true,
      timer
    async function poll() {
      try {
        const j = await api('jobs/' + id)
        if (!live) return
        set(j)
        if (!phase(j)) timer = setTimeout(poll, 1100)
      } catch (e) {
        if (live) set({ status: 'error', error: e.message })
      }
    }
    poll()
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [id])
  return d
}
function Back({ where = 'reports', name = '全部报告' }) {
  return (
    <button className="link" onClick={() => go(where)}>
      <IconArrowLeft size={18} />
      {name}
    </button>
  )
}
function ErrorNote({ d }) {
  return (
    <div className="notice">
      <IconAlertTriangle />
      {d.error}
    </div>
  )
}
function Running({ d }) {
  const list = d?.events || [],
    e = list.at(-1)
  return (
    <section className="panel live" aria-live="polite">
      <div className="row">
        <Avatar id={e?.animal} size={62} />
        <div>
          <small>{label(d?.config?.url)}</small>
          <h2>
            {d?.status === 'queued'
              ? '排队中 · 第 ' + d.position + ' 位'
              : e?.label || '正在唤醒测试小队'}
          </h2>
        </div>
      </div>
      <div className="indeterminate" />
      <div className="livegrid">
        <div className="screen">
          {d?.last ? (
            <img src={media(d.id, d.last)} alt="最近采集的页面" />
          ) : (
            <IconPawFilled className="pulse" size={52} />
          )}
        </div>
        <div className="livelog">
          <h3>
            {d?.checks?.length || 0} 项检查 · {d?.issues?.length || 0} 条发现
          </h3>
          {list
            .slice(-7)
            .reverse()
            .map((s, i) => (
              <p key={i}>
                <time>{sec(s.time)}</time>
                {s.label}
              </p>
            ))}
        </div>
      </div>
    </section>
  )
}
function Score({ d }) {
  return (
    <div className="scores">
      <div className={'ring ' + palette(d.score)} style={{ '--score': d.score + '%' }}>
        <strong>
          {d.score}
          <small>综合评分</small>
        </strong>
      </div>
      <div>
        <h2>{label(d.config.url)}</h2>
        <p>
          {grade(d.score)} 级 · {d.issues.length} 条发现 · {d.seconds} 秒
        </p>
        <small>
          {d.checks.length} 项检查，其中 {d.checks.filter((x) => x.status === 'skip').length} 项跳过
        </small>
      </div>
    </div>
  )
}
function Rate({ d }) {
  const list = d.journeys
  if (!list?.length) return '—'
  return Math.round((100 * list.filter((j) => j.completed).length) / list.length) + '%'
}
export function Duel({ a, b }) {
  const A = useJob(a),
    B = useJob(b)
  const done = A?.status === 'done' && B?.status === 'done'
  const key = (i) => [i.key, i.selector, i.animal].join('|')
  return (
    <>
      <div className="row split">
        <Back where="arena" name="竞技场" />
        {done && (
          <button className="outline" onClick={() => poster(A, B)}>
            <IconPhoto size={18} />
            下载对战海报
          </button>
        )}
      </div>
      <h1 className="page-title">{done ? '对比结果' : '小队正在逐一测试'}</h1>
      <div className="twocol">
        {[A, B].map((d, i) => (
          <div className="panel sidecard" key={i}>
            <b>{i ? 'B · 挑战方' : 'A · 基准方'}</b>
            {d?.status === 'done' ? (
              <>
                <Score d={d} />
                <button className="link" onClick={() => go('report/' + d.id)}>
                  查看报告
                  <IconArrowRight size={16} />
                </button>
              </>
            ) : d?.status === 'error' ? (
              <ErrorNote d={d} />
            ) : (
              <Running d={d} />
            )}
          </div>
        ))}
      </div>
      {done && (
        <>
          {[
            'team',
            'scenarios',
            'goal',
            'count',
            'active',
            'seed',
            'personas',
            'model',
            'clicks',
            'chaosTabs',
          ].some((k) => JSON.stringify(A.config[k]) !== JSON.stringify(B.config[k])) && (
            <p className="notice">两次运行配置存在差异，请结合检测范围解读分数。</p>
          )}
          <section className="panel results">
            {[...groups, '模拟任务完成率', '单次加载', '跳过项', '综合得分'].map((n, i) => (
              <div className="resultrow" key={n}>
                <b>{n}</b>
                {[A, B].map((d) => (
                  <span key={d.id}>
                    {i < 5 ? (
                      (d.rows[i].score ?? '未测')
                    ) : i === 5 ? (
                      <Rate d={d} />
                    ) : i === 6 ? (
                      d.metrics.time + ' ms'
                    ) : i === 7 ? (
                      d.checks.filter((x) => x.status === 'skip').length
                    ) : (
                      d.score
                    )}
                  </span>
                ))}
              </div>
            ))}
          </section>
          <div className="twocol">
            {[A, B].map((d, i) => {
              const other = i ? A : B
              const unique = d.issues.filter((x) => !other.issues.some((y) => key(y) === key(x)))
              return (
                <div key={i} className="panel sidecard">
                  <h2>
                    {i ? 'B 新出现' : 'B 未复现'} · {unique.length}
                  </h2>
                  {unique.map((x, k) => (
                    <p key={k}>{x.title}</p>
                  ))}
                  <small>按检测项、动物和选择器匹配，未复现也可能是场景被跳过。</small>
                </div>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}
export function Report({ id, start, toast, busy }) {
  const d = useJob(id),
    [tab, setTab] = useState(tabs[0]),
    [pic, view] = useState(),
    [save, open] = useState(false),
    [focus, seek] = useState(0),
    [filter, setFilter] = useState('全部')
  const ref = useRef()
  const choose = (name, t = 0) => {
    seek(t)
    setTab(name)
  }
  const jump = (time) => {
    choose(tabs[1], time)
    ref.current?.scrollIntoView({ behavior: 'smooth' })
  }
  const copy = async (s) => {
    try {
      await navigator.clipboard.writeText(s)
      toast('已复制到剪贴板')
    } catch {
      download('bugzoo.md', s)
      toast('剪贴板不可用，已改为下载')
    }
  }
  const rerun = (repair) => start([d.config.url], d.config, { parent: id, repair })
  if (!phase(d))
    return (
      <>
        <div className="row split">
          <Back />
          <button
            className="outline"
            onClick={async () => {
              try {
                await api('jobs/' + id, null, 'DELETE')
                go('reports')
              } catch (e) {
                toast(e.message)
              }
            }}
          >
            停止测试
          </button>
        </div>
        <Running d={d} />
      </>
    )
  if (d.status === 'error')
    return (
      <>
        <Back />
        <ErrorNote d={d} />
        {d.config && <Primary onClick={() => rerun(false)}>再次测试</Primary>}
      </>
    )
  return (
    <>
      <div className="row split">
        <Back />
        <div className="row">
          <button className="outline" disabled={busy} onClick={() => rerun(false)}>
            <IconRefresh size={17} />
            重新测试
          </button>
          <Primary icon={<IconDownload size={18} />} onClick={() => open(true)}>
            导出
          </Primary>
        </div>
      </div>
      <section className="reporthead panel">
        <div>
          <Score d={d} />
          <div className="row meta">
            <Stamp date={d.started} />
            <span>{d.config.active ? '交互模式' : '只读模式'}</span>
            <span>{d.patched ? 'CSS 复测' : d.aiFeedback ? '模型点评' : '规则分析'}</span>
          </div>
        </div>
        <div className="dimension">
          {d.rows.map((r) => (
            <div key={r.name}>
              <strong>{r.score ?? '—'}</strong>
              <small>{r.name}</small>
            </div>
          ))}
        </div>
      </section>
      {d.parent && (
        <button className="link" onClick={() => go('duel/' + d.parent + '/' + id)}>
          与原报告对比 <IconArrowRight size={18} />
        </button>
      )}
      <div className="tabs reporttabs" ref={ref}>
        {tabs.map((t) => (
          <button key={t} className={t === tab ? 'on' : ''} onClick={() => choose(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === tabs[0] ? (
        <>
          <div className="row split filters">
            <div className="chips">
              {['全部', ...Object.values(names)].map((t) => (
                <Chip selected={filter === t} key={t} onClick={() => setFilter(t)}>
                  {t}
                </Chip>
              ))}
            </div>
            <button className="link" onClick={() => copy(summary(d))}>
              <IconCopy size={17} />
              复制给 AI 修复
            </button>
          </div>
          {!d.issues.some((i) => filter === '全部' || names[i.level] === filter) && (
            <div className="panel empty">
              <IconCircleCheck />
              当前范围内没有发现问题
            </div>
          )}
          <div className="findings">
            {d.issues.map(
              (i, k) =>
                (filter === '全部' || names[i.level] === filter) && (
                  <div key={k} className="panel finding">
                    <div>
                      <div className="row">
                        <span className={'level ' + i.level}>{names[i.level]}</span>
                        <small>
                          {animals[i.animal]?.name || '基础检测'} · {kind(i.mode)}
                          {i.also?.length ? ' 等 ' + (i.also.length + 1) + ' 个场景' : ''}
                        </small>
                      </div>
                      <h3>{i.title}</h3>
                      <p>{i.detail}</p>
                      {i.selector && <code>{i.selector}</code>}
                      <p className="muted">
                        {i.aiFix ? '模型建议' : '建议'}　{i.aiFix || i.fix}
                      </p>
                      <div className="row">
                        <button className="link" onClick={() => jump(i.time)}>
                          <IconMovie size={17} />
                          回放 {sec(i.time)}
                        </button>
                        <button className="link" onClick={() => copy(summary(d, [i]))}>
                          <IconCopy size={16} />
                          复制
                        </button>
                      </div>
                    </div>
                    {i.shot && (
                      <button className="evidence" onClick={() => view(i.shot)}>
                        <img loading="lazy" src={media(id, i.shot)} alt="放大查看证据截图" />
                      </button>
                    )}
                  </div>
                ),
            )}
          </div>
        </>
      ) : tab === tabs[1] ? (
        <Replay d={d} focus={focus} view={view} />
      ) : tab === tabs[2] ? (
        <Journeys d={d} />
      ) : tab === tabs[3] ? (
        <Heat d={d} />
      ) : tab === tabs[4] ? (
        <Roast d={d} />
      ) : tab === tabs[5] ? (
        <div className="panel detail">
          <h2>在隔离浏览器验证修复</h2>
          <p>
            自动生成的 CSS
            只处理部分布局与对比度问题。复测会在每次加载时注入样式并重新执行原配置，不会写入站点源代码。
          </p>
          {d.patch ? (
            <>
              <pre>{d.patch}</pre>
              <div className="row">
                <Primary icon={<IconWand size={19} />} disabled={busy} onClick={() => rerun(true)}>
                  应用补丁并复测
                </Primary>
                <button className="outline" onClick={() => download('bugzoo.css', d.patch)}>
                  下载 CSS
                </button>
              </div>
            </>
          ) : (
            <p className="notice">这份报告没有适合直接预览的样式补丁。</p>
          )}
          <h3>修复业务逻辑</h3>
          <p>
            将证据和建议交给有源代码访问权的编程助手。在仓库根目录执行下载的回归脚本，检查问题是否仍会出现。
          </p>
          <div className="row">
            <button className="outline" onClick={() => copy(summary(d))}>
              复制修复任务
            </button>
            <button className="outline" onClick={() => download('regression.mjs', script(d))}>
              回归脚本
            </button>
          </div>
        </div>
      ) : (
        <Log d={d} />
      )}
      {pic && (
        <Dialog className="wide" title="证据截图" close={() => view()}>
          <img className="full" src={media(id, pic)} alt="证据截图" />
          <a download href={media(id, pic)} className="link">
            下载原图
          </a>
        </Dialog>
      )}
      {save && (
        <Dialog title="导出报告" close={() => open(false)}>
          <div className="downloads">
            {[
              ['体检证书 PNG', () => poster(d)],
              ['README 徽章 SVG', () => badge(d.score)],
              [
                '报告数据 JSON',
                () => download('bugzoo.json', JSON.stringify(d, null, 2), 'application/json'),
              ],
              ['修复清单 Markdown', () => download('bugzoo.md', summary(d))],
              ['回归脚本 MJS', () => download('regression.mjs', script(d))],
              ['打印或保存 PDF', () => window.print()],
            ].map(([t, f]) => (
              <button key={t} className="outline" onClick={f}>
                <IconDownload size={18} />
                {t}
              </button>
            ))}
            {d.video && (
              <a className="outline" download href={media(id, d.video)}>
                <IconMovie size={18} />
                下载录像 WebM
              </a>
            )}
          </div>
          <p>
            导出内容可能包含页面数据，请在分享前检查。徽章为本次结果的静态快照。回归脚本在 BugZoo
            仓库根目录运行，使用脚本模式。
          </p>
        </Dialog>
      )}
    </>
  )
}
function Replay({ d, focus, view }) {
  const video = useRef(),
    [still, set] = useState(d.events.findLast((e) => e.time <= focus && e.shot)?.shot || d.cover)
  const select = (e) => {
    set(e.shot || d.cover)
    if (video.current) {
      video.current.currentTime = Math.max(0, e.time / 1000 - 0.72)
      video.current.play().catch(() => {})
    }
  }
  return (
    <div className="panel detail livegrid">
      <div>
        {d.video ? (
          <video
            src={media(d.id, d.video)}
            controls
            ref={video}
            onLoadedMetadata={(e) => {
              e.target.currentTime = Math.max(0, focus / 1000 - 0.72)
            }}
          />
        ) : (
          <button className="screen" onClick={() => view(still)}>
            <img src={media(d.id, still)} alt="步骤截图" />
          </button>
        )}
        <p>点击步骤跳转至相应时间。红圈表示实际点击位置，截图按关键步骤采集。</p>
      </div>
      <div className="timelist">
        {d.events.map((e, i) => (
          <button key={i} onClick={() => select(e)}>
            <time>{sec(e.time)}</time>
            <span>
              {e.label}
              {e.point && (
                <small>
                  ({e.point.x}, {e.point.y})
                </small>
              )}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
function Journeys({ d }) {
  const list = d.journeys
  if (!list.length)
    return (
      <div className="panel detail">
        未执行交互任务。请在测试台选择探路狐，在可重置的交互环境中设置目标。
      </div>
    )
  return (
    <div className="panel detail">
      <h2>
        模拟任务完成率 <Rate d={d} />
      </h2>
      <p>{d.config.goal}</p>
      <p className="muted">
        按实际执行的 {list.length}{' '}
        次模拟计算。没有文字断言的步骤仅检查页面是否有反馈。此数据不代表真实转化率。
      </p>
      {list.map((j) => (
        <div key={j.index} className="journey">
          <h3>
            {j.index}. {j.persona} · {j.usedModel ? '模型规划' : '脚本'} ·{' '}
            {j.completed ? '已完成' : '受阻'}
          </h3>
          {j.steps.map((s, i) => (
            <p key={i}>
              <b className={s.ok ? 'ok' : 'danger'}>
                {s.ok ? '✓' : '×'} {s.name}
              </b>
              　{s.detail}
            </p>
          ))}
        </div>
      ))}
    </div>
  )
}
function Heat({ d }) {
  const [show, toggle] = useState(true)
  return (
    <div className="panel detail">
      <h2>视觉注意力估算</h2>
      <p>
        按首屏元素面积、字号、位置、对比度和控件类型估算。红色表示预测关注较高，非真实眼动或点击数据。
      </p>
      <Switch on={show} change={toggle}>
        叠加热区
      </Switch>
      <div className="livegrid">
        <div className="heat">
          <img src={media(d.id, d.cover)} alt="首屏注意力估算" />
          {show &&
            d.heat.map((h, i) => (
              <i
                key={i}
                style={{
                  left: h.x * 100 + '%',
                  top: h.y * 100 + '%',
                  width: Math.max(9, (30 * h.w) / d.heat[0].w) + '%',
                  opacity: Math.max(0.34, h.w / d.heat[0].w),
                }}
              />
            ))}
        </div>
        <div>
          <h3>预测阅读顺序</h3>
          {d.heat.slice(0, 7).map((p, i) => (
            <p key={i}>
              {i + 1}. {p.label}
              <small>{p.s}</small>
            </p>
          ))}
        </div>
      </div>
    </div>
  )
}
function Roast({ d }) {
  const [n, set] = useState(0),
    shot = media(d.id, d.issues[n % Math.max(d.issues.length, 1)]?.shot || d.cover)
  return (
    <div className="panel detail">
      <div className="chips">
        {voices.map((v, i) => (
          <Chip key={v} selected={i === n} onClick={() => set(i)}>
            {v}
          </Chip>
        ))}
      </div>
      <div className="roast">
        <Avatar id={['fox', 'wood', 'owl', 'turtle', 'monkey'][n]} size={126} />
        <div>
          <small>
            {voices[n]} · {d.aiFeedback ? '模型短评' : '本地模板'}
          </small>
          <h2>{d.roasts[n]}</h2>
          <button className="link" onClick={() => poster(d, null, d.roasts[n], shot)}>
            <IconDownload size={18} />
            下载分享卡
          </button>
        </div>
        <img src={shot} alt="关联截图" />
      </div>
    </div>
  )
}
function Log({ d }) {
  return (
    <div className="panel detail">
      <h2>检查记录</h2>
      <p>
        规则评分，仅供排查。单次加载 {d.metrics.time} ms，识别 {d.metrics.controls}{' '}
        个控件。跳过项不代表通过。
      </p>
      <details open>
        <summary>{d.checks.length} 项检查</summary>
        {d.checks.map((c, i) => (
          <div className="logline" key={i}>
            <time>{sec(c.time)}</time>
            <b className={c.status === 'pass' ? 'ok' : c.status === 'fail' ? 'danger' : 'muted'}>
              {{ skip: '跳过', pass: '通过', fail: '发现' }[c.status]}
            </b>
            <span>
              {c.name} {c.skip}
            </span>
          </div>
        ))}
      </details>
      <details open>
        <summary>网络与控制台 · {d.logs.length}</summary>
        {d.logs.map((l, i) => (
          <div className="logline" key={i}>
            <time>{sec(l.time)}</time>
            <b>{l.type}</b>
            <span>
              {kind(l.mode)} · {l.msg}
            </span>
          </div>
        ))}
      </details>
    </div>
  )
}
