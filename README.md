# BugZoo

**Release the animals before you release your app.**

Six animal testers drive a real browser, record what breaks, and give you the evidence to reproduce it. Run locally without an AI account. Connect a model if you want goal planning and tailored feedback.

[简体中文](README.zh-CN.md) · [Run locally](#quick-start) · [CLI](#command-line) · [Hosting](docs/deploy.md) · [Agent skill](skills/bugzoo/SKILL.md)

![BugZoo dashboard, with six selectable animal testers](docs/dashboard.png)

## Try a bug you can see

Click **试跑示例** in the Chinese-language dashboard. Monkey tries the shop's Help button, Woodpecker clicks Add rapidly, and Fox attempts a simulated checkout. Replay the session and jump to the coupon step. The button looks ready, but the cart never gets the discount.

Now open **竞技场**. Run the original and repaired shops with the same settings. Compare the screenshots, request counts and completed steps. Both shops are local fixtures served by Playwright. They never charge a card or send an order.

## Quick start

Use Node.js 22.13+ (24 recommended), npm, and a desktop browser.

```sh
git clone https://github.com/Northryon/BugZoo.git
cd BugZoo
npm ci
npx playwright install --only-shell chromium
npm run build
npm start
```

Visit [127.0.0.1:4175](http://127.0.0.1:4175). On a fresh Linux host, install the required browser libraries with `npx playwright install --with-deps --only-shell chromium` and a CJK font for the fixtures. Run with a non-root account and Chromium sandbox support. On an existing Chrome installation, set `ZOO_CHANNEL=chrome` and install the video encoder with `npx playwright install ffmpeg`.

## Meet the team

| Tester | What it looks for |
| --- | --- |
| <img src="public/monkey.webp" width="52" alt="Monkey"> Monkey | Dead controls, unresponsive searches, empty links, persistent spinners and saves that disappear on reload |
| <img src="public/turtle.webp" width="52" alt="Turtle"> Turtle | Latency, broken assets, failure recovery, 401/500 responses, storage limits, cookie assumptions, multiple tabs and time changes |
| <img src="public/wood.webp" width="52" alt="Woodpecker"> Woodpecker | Duplicate writes from rapid clicks on a chosen control |
| <img src="public/elephant.webp" width="52" alt="Elephant"> Elephant | Layout pressure from translated strings, long names, emoji, large numbers and empty data |
| <img src="public/owl.webp" width="52" alt="Owl"> Owl | Mobile layout boundaries, contrast, keyboard focus, dark mode, enlarged text and missing accessible names |
| <img src="public/fox.webp" width="52" alt="Fox"> Fox | Task blockers across eight behavior profiles, plus a custom persona with a selected behavior template |

### What you get

- Recorded WebM, timestamped actions, click positions, screenshots, selected browser errors and request statuses.
- Issue cards with selectors when available, observations, suggested remedies, and a copyable coding-agent brief.
- A first-screen attention estimate based on DOM geometry, type and contrast. It is a visual heuristic. No real gaze data is collected.
- Five ways to roast a finding, a comparison poster, score certificate, static SVG badge, JSON, Markdown and a repeatable Node script.
- CSS patch preview with a second browser run. No remote source file is changed. The local [skill](skills/bugzoo/SKILL.md) can guide a coding assistant through a source-level repair and retest.

![BugZoo findings and evidence](docs/report.png)

## Command line

```sh
node cli.mjs demo --compare fixed
node cli.mjs demo --fix
node cli.mjs http://localhost:3000 --authorized --team owl,elephant,turtle
node cli.mjs http://localhost:3000 --authorized --active --team fox --goal "Add → Cart → expect:Subtotal"
node cli.mjs --help
npm test
```

Use `--active` only with disposable staging data and permission to interact. Use `--fail` in CI to exit with code 1 on findings or skips in the final run. CLI artifacts are under `.bugzoo/run-*/`. The web dashboard has separate session-scoped storage. Reuse a plan with `--config path/to/plan.json`. The downloaded regression script should run in this repository root after reviewing the target and interaction settings.

### Optional integrations

- **AI** — copy `.env.example` to `.env`. Supply a complete chat-completions endpoint in `ZOO_AI_URL`, its `ZOO_AI_MODEL`, and `ZOO_AI_KEY`. Restart, enable model mode for the task, or run `node --env-file=.env cli.mjs demo --model`. The model sees task text, selected visible controls, page text and evidence. Without it, the runner matches labels, follows arrow-separated steps, and writes feedback using templates. Tests use a mock model endpoint.
- **Browser extension** — load the [extension](extension) directory as an unpacked Chromium extension. Click its icon for an on-device check. The optional handoff sends the origin and path to your local workbench, with query and fragment removed.
- **Coding agent** — copy [skills/bugzoo](skills/bugzoo) to your agent's skill directory and set `BUGZOO_HOME` to this checkout. Keep real credentials out of recordings.

### Reading results

Each tested dimension starts at 100. High, medium and low priority findings deduct 22, 12 and 6, down to zero. The overall score averages measured dimensions. Similar observations may be grouped. Some scenarios alter only the DOM or mock network responses. A skipped check is unknown. Treat results as investigation leads. The score is not a conformance certificate and a simulated journey's completion rate cannot predict customer conversion.

The default runner blocks non-read requests and skips automated interactions outside the fixtures. Test only authorized, non-sensitive targets. See [hosting and data handling](docs/deploy.md) before exposing a worker to the network.

## Contributing

Keep browser checks reproducible. Add a failing fixture, a repaired one and a test expressing the difference. Run `npm test` and `npm run build`. Do not attach private captures or keys to public issues.

[MIT](LICENSE) · [Artwork](docs/art.md) · [Nunito](docs/Nunito-LICENSE.txt) · [Tabler Icons](docs/Tabler-LICENSE.txt)
