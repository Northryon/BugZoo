# BugZoo 动物测试小队

**先让小动物试一遍，再把网站交给用户。**

[English](README.md) · [部署说明](docs/deploy.md) · [编程助手技能](skills/bugzoo/SKILL.md)

![BugZoo 测试台](docs/dashboard.png)

## 本地启动

建议使用 Node.js 24。安装依赖和浏览器后进入工作台。

```sh
git clone https://github.com/Northryon/BugZoo.git
cd BugZoo
npm ci
npx playwright install --only-shell chromium
npm run build
npm start
```

打开 [本地工作台](http://127.0.0.1:4175)。Linux 新环境可以使用 `npx playwright install --with-deps --only-shell chromium`，再安装中文字体。请使用能运行 Chromium 沙盒的普通用户。

## 第一次体验

1. 点击「试跑示例」，六位测试员会在真实浏览器中打开内置商店。订单与支付都在模拟环境完成。
2. 在报告里看捣蛋猴点了几次帮助按钮、啄木鸟的连点发出几次写请求、探路狐在哪一步卡住。点击回放可跳到对应位置。
3. 在「修复与复测」预览自动生成的 CSS，查看对照结果。补丁只在临时浏览器生效，不能自动修复后端或修改线上源码。
4. 进入「竞技场」对比内置初版和修复版，可以下载对战海报、证书和 README 静态徽章。

![测试证据](docs/report.png)

## 六位测试员

| 角色 | 检查内容 |
| --- | --- |
| 捣蛋猴 | 随机探索、按钮无反馈、搜索无变化、刷新后保存状态消失、疑似失效链接和加载停滞 |
| 慢慢龟 | 模拟延迟、阻断图片与字体、断网恢复、接口 500、登录过期、存储异常、Cookie 限制、请求中刷新、多标签页、跨年时区 |
| 连击啄木鸟 | 对一个候选控件连续点击，记录重复的写请求 |
| 大力象 | 超长外文、表情昵称、极端金额、空列表和可能残留的样例指标 |
| 侦探猫头鹰 | 检查手机宽度、横向溢出临界区间、深色偏好、字号放大、键盘、对比度和无障碍标签 |
| 探路狐 | 按任务步骤或可选模型计划操作，支持八个角色模板及自定义角色。本地一次最多 100 次模拟访问，按顺序执行 |

任务可以写成 `搜索:种子 → 查询 → 看到 向日葵`。建议在结尾加入可观察的结果。脚本模式根据控件文字匹配，无法理解任意自然语言。角色会改变等待时间、按键、视口或浏览环境。重复脚本通过率不能代表真实用户转化率。

## 命令行

```sh
node cli.mjs demo --compare fixed
node cli.mjs demo --fix
node cli.mjs http://localhost:3000 --authorized --team owl,elephant,turtle
node cli.mjs http://localhost:3000 --authorized --active --team fox --goal "加入购物车 → 查看购物车 → 看到 小计"
node cli.mjs --help
npm test
```

请只测试获得授权的网站。默认在示例以外拦截非只读请求并跳过交互。请仅在能重置数据的测试环境开启 `--active`。命令行结果位于 `.bugzoo/run-*/`。再次执行可指定 `--config 路径/plan.json`。需要在 CI 中拦截问题或跳过项时添加 `--fail`。

## 接入方式

- 浏览器扩展可在 Chromium 扩展管理页加载 [extension](extension) 目录。速查在当前页面本地运行，完整测试需要启动本地工作台。
- [编程助手技能](skills/bugzoo/SKILL.md) 可复制到支持 SKILL.md 的工具中。设置 BUGZOO_HOME 指向仓库目录。授权编程助手修改本地项目后，可按证据定位源码、修复并重跑同一配置。
- 模型可选。复制 `.env.example` 为 `.env`，设置完整的 Chat Completions 接口地址 ZOO_AI_URL、模型名 ZOO_AI_MODEL 和密钥 ZOO_AI_KEY。重启后在闯关任务中启用。命令行使用 `node --env-file=.env cli.mjs demo --model`。模型可选动作、生成点评和修复建议，并在固定样式方案中选择补丁。接口测试使用本地模拟服务。未配置时使用规则和模板。
- 网页报告可导出截图、WebM、JSON、Markdown、PNG、SVG 和回归脚本。将回归脚本放在仓库根目录，检查目标和交互配置后运行 `node regression.mjs`。脚本会脱离模型重新执行配置。

## 测量边界

每个实测维度从 100 分起按高、中、低优先级扣 22、12、6 分，最低 0 分，综合分取已测维度均值。没有复现和跳过都不能证明问题已解决。热图依据首屏元素位置、字号、类型、面积与明暗差估算，未采集真实眼动。部分场景通过替换页面内容、拦截请求或模拟浏览器 API 实现，不能代替完整的业务与无障碍测试。

截图、日志、录像和模型输入可能含页面内容。请使用脱敏环境，避免输入密钥和真实订单。默认本机模式只监听回环地址。公开部署必须配置专用云端模式、独立低权限用户及出站隔离，参见[部署说明](docs/deploy.md)。

[MIT 许可证](LICENSE) · [插画制作记录](docs/art.md)
