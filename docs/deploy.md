# Hosting notes

BugZoo is a single-worker application for a trusted environment. Prefer local use. The reference deployment uses an unprivileged service on Linux behind an HTTPS reverse proxy. The website, API and media all work under a subdirectory.

1. Build with Node 24 and `npm ci && npm run build`. Install Chromium and FFmpeg with `npx playwright install --with-deps --only-shell chromium`. Verify that the service user can launch the sandboxed browser. The included [service](../deploy/bugzoo.service) uses explicit example installation paths. Adjust them for the runtime, executable and Playwright cache on your host.
2. Make the app files read-only to the service user. Provide an empty writable data directory owned by that user. Keep the environment file readable only by the administrator. Do not place it in the app tree.
3. Enable `ZOO_CLOUD=1`. Set `ZOO_PATH` to the cookie path, including the trailing slash. Use a long random `ZOO_TOKEN` generated on the host and configure `ZOO_BLOCK_IPS` with the machine's public IPv4 addresses, separated by commas. Never reuse the SSH password. Restart the service after changing environment variables. Omitting the token leaves the public demo accessible and custom targets disabled.
4. Use an independent HTTPS origin and the [example location](../deploy/nginx.conf). Keep the backend bound to loopback. Test the configuration before reloading. The reverse proxy must overwrite X-Real-IP, preserve Host and forward video Range requests. If using an existing origin, that origin's other applications share browser trust. Use a dedicated hostname before inviting untrusted operators.
5. Visitors may queue only the two intercepted fixtures. Their runs are separate by browser cookie. The operator may approve read-only public HTTPS runs on port 443. By default interactive runs outside the demo are off. Only set `ZOO_ACTIVE_ORIGINS` for exact disposable test origins, e.g. `https://qa.example`. The service rejects private/special IPv4 destinations in its HTTPS proxy, rejects hostname changes on main-frame navigation, blocks WebSockets and does not import the viewer's login. Use network-level isolation and egress controls before accepting any untrusted target. Do not host the local mode on a public interface.
6. One cloud job runs at a time, with up to four waiting. Cloud runs have a 160-second deadline, 35 saved step frames, up to 3 open tabs per scenario, 3 simulated visits per guest job or 12 for the operator. Data expires after 24 hours or falls out of the latest 24 completed runs at cleanup. The service stops accepting work if usable disk space drops below 520 MiB. Monitor available disk space, CPU, memory and Chromium security updates. The lifetime and caps are per instance, not guaranteed storage.

## Data handling

Use synthetic test accounts and disposable state. Reports may contain page text, addresses, console logs and screenshots. The UI masks some query parameters in the event log, but does not redact sensitive data in the browser viewport or submitted URL. Do not test secrets or private customer information. Read-only mode blocks non-read HTTP methods and automated clicks. It cannot prevent effects caused by an application's GET requests or its client scripts.

The model endpoint is optional and operator-configured. Only opt in if page content, goals, controls and evidence can be shared with that endpoint. Model suggestions are untrusted. Preview accepts predefined style rules, and a model cannot run a shell or arbitrary JavaScript. For source edits use the local skill with your own coding agent.

## Packaging

The deployable service uses `dist/`, `lib/`, `examples/`, `public/`, `package.json`, `server.mjs`, `node_modules/playwright-core` and `node_modules/ipaddr.js`. The development workflow uses the full lockfile. The public source tree excludes environment files, run data, credentials and Chromium binaries.
