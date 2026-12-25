# Tasks

## 1. 插件骨架与打包配置

- [x] 1.1 创建 `gui/plugin.toml`，填写 `id = "open-in-openidea"`、`name`、`version = "0.2.0"`、`contract = "1.15"`、`os = ["windows"]`、`capabilities = ["process"]`、`entry = "init.js"`；用 Node 脚本校验字段齐全且 `id` 匹配 `^[a-z][a-z0-9-]{0,63}$`、`contract` 为 `MAJOR.MINOR` 格式
- [x] 1.2 创建 `gui/locales/en.json`、`gui/locales/zh.json`、`gui/locales/zht.json`，包含 `menu.open` 与 `toast.failed` 文案；校验三个 JSON 均可解析并包含全部必需 key
- [x] 1.3 更新 `package.json`：版本号改为 `0.2.0`，`exports["./gui-experimental"]` 改为 `"./gui/plugin.toml"`，`files` 移除 `gui-experimental.cjs` 并加入 `gui`，`test` 脚本改为 `node test/bundle.test.cjs`；删除 `gui-experimental.cjs`，运行 `npm run pack:check` 确认不含旧 `.cjs` 且包含 `gui/plugin.toml` 与 `gui/locales/*.json`
- [x] 1.4 创建 `test/bundle.test.cjs` 的清单与 locale 断言（清单必需字段、`package.json` 导出指向 `./gui/plugin.toml`、三套 locale 文案与 fallback 预期），运行 `npm test` 通过

## 2. 启动与可执行文件解析

- [x] 2.1 实现 `gui/launch.js` 的 `parseShimExecutable(text)`，按引号分割并取首个 `.exe` token；在 `test/bundle.test.cjs` 增加真实 `openidea.cmd` 内容、含空格路径、无 `.exe` 内容的断言并运行通过
- [x] 2.2 在 `gui/launch.js` 实现 `resolveExecutable(Process)`：通过 `Process.RunAsync({ program: "where.exe", args: ["openidea"], timeout: 5 })` 探测，`.exe` 直接使用，`.cmd`/`.bat` 通过 `cmd.exe /d /c type <shim>` 读取并解析，PATH 未命中时通过 `cmd.exe /d /c echo %LOCALAPPDATA%` 定位默认 `%LOCALAPPDATA%\OpenIDEA\bin\openidea.cmd`，全部失败抛出说明性错误；用 fake `Process` 测试覆盖 PATH 命中 `.exe`、命中 shim、默认位置回退、完全找不到四种情况并运行通过
- [x] 2.3 在 `gui/launch.js` 实现 `launchOpenIdea(Process, Toast, I18n, directory)`：解析 exe 后调用 `Process.Spawn({ program: exe, args: ["--open-recent", directory], detached: true })`，订阅 `handle.Exited.Once` 在 `exit.error` 时调用 `Toast.Error(I18n.T("toast.failed"), exit.error)`，解析失败时同样显示错误 toast；测试断言启动参数、`detached: true`、解析失败与 spawn 失败 toast，运行通过

## 3. 窗口侧菜单与渲染

- [x] 3.1 实现 `gui/init.js`：`plugin.defineWindow((ctx) => ...)` 获取 `I18n`、`Toast`、`Process`，调用 `ctx.AddSlot({ id: "location-menu", at: "session.location.menu", render })`；`render` 在 `props.directory` 缺失或为空时返回 `null`，否则用 `view.Memo` 返回带 hover/press 与 `onPress` 的 `ui.row`，内含 `ui.icon("arrow-up-right")` 和 `ui.text(I18n.T("menu.open"))`，点击后调用 `launchOpenIdea`
- [x] 3.2 在 `test/bundle.test.cjs` 增加 fake Rune host（stub `@opencode/plugin`、`@opencode/ui`、`ctx.GetService`）测试：验证 slot 注册在 `session.location.menu`、空目录不渲染、en/zh/zht 菜单文案、点击后完整调用 `where.exe` → 读取 shim → `Process.Spawn` 且参数为 `--open-recent <directory>`、错误路径弹出本地化 toast；将 `package.json` 的 `test` 脚本更新为 `node --check gui/init.js && node --check gui/launch.js && node test/bundle.test.cjs`，运行 `npm test` 通过
- [x] 3.3 更新 `README.md`：记录新目录结构、安装/升级与缓存更新步骤（`opencode plugin update` 或清理缓存、完全重启 Desktop）、首次启用与 `process` 能力信任提示、入口位于会话位置菜单底部说明、本地开发验证命令（`opencode-desktop --plugin-dir` / `--plugin-index`）和卸载方式；按 README 中的 `npm test` 命令验证通过

## 4. 发布说明

- [x] 4.1 更新 `PUBLISHING.md`：版本号 `0.2.0`、预期发布文件清单（`package.json`、`README.md`、`LICENSE`、`gui/plugin.toml`、`gui/init.js`、`gui/launch.js`、`gui/locales/{en,zh,zht}.json`）、发布前自检（`npm test`、`npm run pack:check`）、发布后切换安装/更新缓存与信任提示自检步骤；运行 `npm run pack:check` 核对输出与文档清单一致

## 5. 集成验证

- [x] 5.1 运行 `npm test` 与 `npm run pack:check`，确认所有测试通过且打包输出仅包含预期发布文件（不含 `test/`、`openspec/`、`PUBLISHING.md`）
- [x] 5.2 使用 `opencode-desktop --plugin-dir <repo>\gui --plugin-index`（或指向本地插件目录的配置）启动验证：日志无 legacy Electron `.cjs` 警告、会话位置菜单底部出现本地化入口、点击后 OpenIDEA 以最近项目方式打开当前目录、切换语言文案更新、坏 shim/缺失路径显示错误 toast；记录验证结果

## Workflow follow-up

- 刷新 npm 登录后按 `PUBLISHING.md` 将 `0.2.0` 发布到官方 registry。
- 在本机执行 `opencode plugin update @liukewen/opencode-open-in-openidea`（或清理旧缓存）并完全重启 OpenCode Desktop，在 Settings → Extensions → Plugins 中批准 `process` 能力信任提示后验证真实 npm 版本。
- 满足项目评审要求后归档该 change。
