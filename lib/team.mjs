export const team = [
  [
    'monkey',
    '捣蛋猴',
    '随机探索',
    '寻找死按钮、空链接、卡住的加载状态和无效搜索。',
    '随机点按',
    '会故意走错路，看到没反应的按钮就记下来。',
  ],
  [
    'turtle',
    '慢慢龟',
    '弱网挑战',
    '模拟延迟、断网、资源失败、服务异常与会话过期。',
    '网络异常',
    '走得慢，也要在出错时找到一条回来的路。',
  ],
  [
    'wood',
    '连击啄木鸟',
    '高频点击',
    '连续触发同一控件，在浏览器内记录请求和重复反馈。',
    '重复操作',
    '没等到响应就再点一次，最怕多出两份订单。',
  ],
  [
    'elephant',
    '大力象',
    '极限数据',
    '用长昵称、超长译文、大数值与空列表挤压页面。',
    '内容压力',
    '把行李箱装得满满当当，也会带来一张空清单。',
  ],
  [
    'owl',
    '侦探猫头鹰',
    '视觉检查',
    '检查小屏、深色、字体放大、对比度、焦点与无障碍标签。',
    '界面体验',
    '戴上放大镜，在暗处也不放过一行小字。',
  ],
  [
    'fox',
    '探路狐',
    '任务闯关',
    '按目标逐步操作，记录阻塞点、完成情况和用户路径。',
    '用户旅程',
    '第一次来访，只根据眼前看到的线索找路。',
  ],
].map(([id, name, tag, desc, kind, story]) => ({ id, name, tag, desc, kind, story }))
export const all = team.map((x) => x.id)
export const animals = Object.fromEntries(team.map((x) => [x.id, x]))
export const scenarios = {
  slow: '慢速网络',
  broken: '图片与字体失败',
  offline: '断网与恢复',
  error: '接口 500',
  expired: '登录过期',
  storage: '存储已满',
  cookies: '禁用 Cookie',
  reload: '请求中刷新',
  tabs: '多标签页',
  year: '跨年与时区',
  empty: '空列表',
  numbers: '超大数值',
  german: '德语长文案',
  emoji: '长昵称与表情',
  small: '小屏边界',
  dark: '深色模式',
  zoom: '200% 字号',
  keyboard: '键盘操作',
}
export const demo = 'https://zoo.test/garden'
export const fixed = 'https://zoo.test/garden-v2'
export const task = '加入购物车 → 使用优惠券 → 模拟结算 → 看到 订单已确认'
export const modes = [
  '第一次来访',
  '急性子',
  '年长访客',
  '键盘用户',
  '海外访客',
  '慢网用户',
  '挑剔设计师',
  '随机探索',
]
export const groups = ['功能交互', '布局体验', '无障碍', '异常恢复', '加载表现']
export const voices = ['毒舌产品经理', '暴躁程序员', '挑剔设计师', '初次访客', '务实投资人']
export const defaults = {
  url: '',
  team: all,
  goal: '',
  scenarios: Object.keys(scenarios),
  personas: [modes[0]],
  count: 1,
  clicks: 5,
  active: false,
  model: false,
  video: true,
  chaosTabs: 3,
  custom: '',
  customMode: modes[0],
  seed: 41,
}
export const isDemo = (url) => [demo, fixed].includes(url)
export const grade = (n) => (n >= 90 ? 'A' : n >= 75 ? 'B' : n >= 60 ? 'C' : 'D')
export function normalize(raw, { online = false, owner = true, activeHosts = [], ai = false } = {}) {
  const o = { ...defaults, ...raw }
  const u = new URL(o.url)
  if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password || u.href.length > 1024)
    throw Error('请填写有效的 HTTP 或 HTTPS 网址')
  o.url = u.href
  const fixture = isDemo(o.url)
  if (online && !fixture && !owner) throw Error('自定义站点需要先在设置中输入工作台密钥')
  if (online && !fixture && (u.protocol !== 'https:' || u.port))
    throw Error('云端仅支持标准 HTTPS 站点，本机项目请运行本地版')
  if (!fixture && !o.approved) throw Error('请先确认你有权限测试该网站')
  const interactive = fixture || Boolean(o.active && (!online || activeHosts.includes(u.origin)))
  if (o.active && !interactive) throw Error('该站点尚未加入测试环境白名单，请使用只读模式')
  const filter = (arr, ids) => ids.filter((id) => Array.isArray(arr) && arr.includes(id))
  const chosen = filter(o.team, all)
  if (!chosen.length) throw Error('请至少选择一位测试员')
  const clamp = (v, max) => Math.max(1, Math.min(max, Math.trunc(Number(v)) || 1))
  const str = (v, l) => (typeof v === 'string' ? v.trim().slice(0, l) : '')
  const custom = str(o.custom, 80)
  const personas = filter(o.personas, modes)
  if (custom) personas.push(custom)
  if (!personas.length) personas.push(modes[0])
  return {
    url: o.url,
    team: chosen,
    scenarios: filter(o.scenarios, Object.keys(scenarios)),
    goal: str(o.goal, 260) || (fixture ? task : ''),
    personas,
    custom,
    customMode: modes.includes(o.customMode) ? o.customMode : modes[0],
    count: clamp(Math.max(personas.length, o.count || 1), online ? (owner ? 12 : 3) : 100),
    clicks: clamp(o.clicks, 20),
    chaosTabs: clamp(o.chaosTabs, online ? 3 : 10),
    active: interactive,
    approved: true,
    model: Boolean(ai && owner && o.model),
    video: o.video !== false,
    seed: clamp(o.seed, 99999),
  }
}
