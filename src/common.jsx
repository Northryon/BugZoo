import React, { useEffect, useRef } from 'react'
import {
  IconX,
  IconPawFilled,
  IconCheck,
  IconArrowRight,
  IconChevronRight,
  IconPlayerPlayFilled,
  IconWorld,
  IconClock,
  IconTrash,
  IconSearch,
} from '@tabler/icons-react'
import { animals, demo, fixed } from '../lib/team.mjs'
export async function api(p = '', body, method) {
  const key = sessionStorage.getItem('zoo-key')
  const res = await fetch('./api/' + p, {
    method: method || (body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', ...(key ? { 'x-zoo-key': key } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({ error: '连接失败，请稍后重试' }))
  if (!res.ok) throw Error(data.error || '服务暂时不可用')
  return data
}
export const go = (s = 'home') => {
  location.hash = s
}
export const media = (id, file) => './api/jobs/' + id + '/' + file
export const label = (url) =>
  url === demo
    ? '芽芽商店 · 初版'
    : url === fixed
      ? '芽芽商店 · 修复版'
      : (url || '').replace(/^https?:\/\//, '').replace(/\/$/, '')
export const statusNames = { done: '已完成', queued: '排队中', running: '检测中', error: '未完成' }
export const palette = (n) => (n >= 85 ? 'good' : n >= 60 ? 'warn' : 'bad')
export const Stamp = ({ date }) => (
  <time>
    {new Date(date).toLocaleString('zh-CN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })}
  </time>
)
export function Avatar({ id, size = 38 }) {
  return (
    <span aria-hidden className={'avatar ' + (id || 'base')} style={{ width: size, height: size }}>
      {animals[id] ? <img src={'./' + id + '.webp'} alt="" /> : <IconPawFilled size={size * 0.63} />}
    </span>
  )
}
export function Primary({
  children,
  onClick,
  disabled,
  icon = <IconPlayerPlayFilled size={17} />,
  ...rest
}) {
  return (
    <button className="primary" onClick={onClick} disabled={disabled} {...rest}>
      {icon}
      {children}
    </button>
  )
}
export function Dialog({ title, close, children, className = '' }) {
  const ref = useRef()
  useEffect(() => {
    const d = ref.current
    d.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
      d.close()
    }
  }, [])
  return (
    <dialog
      className={className}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dcontent">
        <div className="row split dtitle">
          <h2>{title}</h2>
          <button aria-label="关闭" className="icon" onClick={close}>
            <IconX />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Switch({ on, change, children, sub }) {
  return (
    <button
      type="button"
      className="switch split"
      role="switch"
      aria-checked={on}
      onClick={() => change(!on)}
    >
      <span>
        {children}
        {sub && <small>{sub}</small>}
      </span>
      <i />
    </button>
  )
}
export function Chip({ selected, onClick, children }) {
  return (
    <button
      type="button"
      className={'chip ' + (selected ? 'picked' : '')}
      aria-pressed={!!selected}
      onClick={onClick}
    >
      {selected && <IconCheck size={15} stroke={3} />}
      {children}
    </button>
  )
}
export function flip(arr, id) {
  return arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]
}
export function SiteInput({
  value,
  onChange,
  placeholder = window.innerWidth < 790
    ? '输入要测试的网址'
    : '输入要测试的网址，如 https://example.com',
  children,
  focus = false,
}) {
  return (
    <div className="siteinput">
      <IconWorld size={23} />
      <input
        aria-label={placeholder}
        autoFocus={focus}
        placeholder={placeholder}
        value={value}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        inputMode="url"
        spellCheck="false"
      />
      {children}
    </div>
  )
}
export function History({ rows, short, del, run, online }) {
  const [query, set] = React.useState('')
  const list = short
    ? rows.slice(0, 3)
    : rows.filter((x) => (label(x.url) + x.url).toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <section className="history">
      <header className="row split">
        <h2>
          {short ? (
            <>
              <IconClock />
              最近测试
            </>
          ) : (
            '测试报告'
          )}
        </h2>
        {short ? (
          <button className="link" onClick={() => go('reports')}>
            全部报告 <IconArrowRight size={17} />
          </button>
        ) : (
          <label className="search">
            <IconSearch size={18} />
            <input placeholder="搜索站点" value={query} onChange={(e) => set(e.target.value)} />
          </label>
        )}
      </header>
      <div className="panel">
        {!list.length ? (
          <div className="empty">
            <IconPawFilled size={34} />
            <div>
              <b>{query ? '暂无匹配结果' : '还没有测试记录'}</b>
              <small>{query ? '换一个网址试试' : '试跑芽芽商店，看看小队能找到哪些问题。'}</small>
            </div>
            {!query && (
              <button className="outline" onClick={() => run(demo)}>
                试跑示例 <IconArrowRight size={17} />
              </button>
            )}
          </div>
        ) : (
          list.map((j) => (
            <div className="historyrow" key={j.id}>
              <button className="reportlink" onClick={() => go('report/' + j.id)}>
                <span className={'scorebox ' + (j.status === 'done' ? palette(j.score) : '')}>
                  {j.score ?? '···'}
                </span>
                <span className="sitetitle">
                  <b>{label(j.url)}</b>
                  <small>
                    <Stamp date={j.date} /> {j.patched ? '· 补丁复测' : ''}
                  </small>
                </span>
                <span className="pack">
                  {j.team.map((i) => (
                    <Avatar key={i} id={i} size={30} />
                  ))}
                </span>
                <span className="muted">
                  {j.status === 'done' ? j.issues + ' 条发现' : statusNames[j.status]}
                </span>
                <IconChevronRight size={18} />
              </button>
              {!short && (
                <button className="icon" aria-label="删除报告" onClick={() => del(j)}>
                  <IconTrash size={18} />
                </button>
              )}
            </div>
          ))
        )}
      </div>
      {!short && (
        <p className="muted">
          报告按浏览器会话隔离。
          {online ? '云端最多保留 24 小时，全站保留最近 24 份。' : '本机最多保留最近 150 份报告。'}
          需要长期保存请及时导出。
        </p>
      )}
    </section>
  )
}
