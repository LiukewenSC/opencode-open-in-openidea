# Design

## Context

动机见 `proposal.md` 的 Why；行为契约见 `specs/open-in-openidea/spec.md`。当前实现是一个 3.9 KB 的 `gui-experimental.cjs`，依赖已被移除的 `@opencode/plugin/gui`（`Plugin.define`、`Ipc.define`、`Slot`、`session.location.path.menu`、`ctx.ui.MenuItem`、`ctx.i18n`），并在 Electron main 进程通过 Node `child_process`/`fs` 解析 `openidea.cmd` 后 spawn `openidea.exe --open-recent <directory>`。

本机 OpenCode Desktop 2.6.7 的宿主约束：

- 仅支持 Psychoscript GUI 插件：插件文件夹包含 `plugin.toml`，包导出 `./gui-experimental` 必须解析到名为 `plugin.toml` 的文件。
- 旧 slot `session.location.path.menu` 已不存在；当前可用 slot 是 `session.location.menu`，接收 `{ sessionId, directory, server, shown }`，渲染在会话位置弹出菜单的 footer 区域。
- 第三方插件使用 `ctx.GetService("Process")` 启动子进程需要声明 `capabilities = ["process"]`；Windows 上宿主统一加 `CREATE_NO_WINDOW`，`detached: true` 额外使用 `CREATE_NEW_PROCESS_GROUP` 并脱离宿主 job object 生命周期（`ProcessSpec.detached` since contract 1.15）。
- Psychoscript 没有 `node:fs`、`node:child_process`、`process` 等 Node 能力；文件读取只能通过宿主服务或受限于插件/工作区目录的 API。

本机的 `openidea.cmd` 内容为 `"C:\Java\OpenIDEA\openidea.exe" --cli %*`，因此不能直接执行 shim：shim 会附加 `--cli`，偏离旧插件直接启动 `openidea.exe --open-recent <directory>` 的行为。

## Goals / Non-Goals

**Goals:**

- 用单文件结构的 Psychoscript window half 恢复“在 OpenIDEA 中打开”入口，保持 `--open-recent <directory>` 语义与 detached 启动。
- 继续支持 PATH 上的 `openidea` shim（解析出 `.exe`）和 `%LOCALAPPDATA%\OpenIDEA\bin\openidea.cmd` 回退位置。
- 提供 en / zh / zht 本地化文案与启动失败错误 toast。
- 用不依赖真实 OpenCode 宿主的 Node 测试覆盖菜单渲染、进程解析、启动参数和错误路径。
- 包名和全局配置条目不变，发布 `0.2.0` 后可直接升级。

**Non-Goals:**

- 不引入 app half、自定义 IPC 或 `Contracts`，因为 `Process` 服务在 window half 可用。
- 不改变 OpenIDEA 自身的 “Open project in” 行为或设置。
- 不恢复入口在“路径”子菜单内的原位置（宿主未提供对应 slot）。
- 不支持 macOS/Linux，不增加用户配置的可执行文件路径选项（后续可作为增强）。
- 不引入运行时或开发依赖、打包器。

## Decisions

### 1. 单个 window half，直接使用宿主 `Process` 服务

- `gui/init.js` 只导出 `plugin.defineWindow((ctx) => { ... })`，不提供 `app.js`。
- 通过 `ctx.GetService("Process")` 调用 `RunAsync` / `Spawn`，通过 `ctx.GetService("I18n")` 与 `ctx.GetService("Toast")` 获取文案与提示；不需要 `Ipc.define` 或 `Contracts`。
- 替代方案：模仿旧插件增加 app half + `Contracts` 共享 API。该方案多一份生命周期管理和跨 half 协议，而 `Process` 明确对 window half 可用，故不采用。

### 2. 插件目录、清单与包导出

```text
gui/
  plugin.toml
  init.js         # defineWindow + AddSlot + 渲染
  launch.js       # shim 解析、进程解析与启动
  locales/en.json
  locales/zh.json
  locales/zht.json
```

`gui/plugin.toml`：

```toml
id = "open-in-openidea"
name = "Open in OpenIDEA"
version = "0.2.0"
contract = "1.15"
os = ["windows"]
capabilities = ["process"]
entry = "init.js"
description = "Adds Open in OpenIDEA to the session location menu"
```

- `id` 必须匹配宿主的 `^[a-z][a-z0-9-]{0,63}$`，不能使用 npm scoped 包名；`open-in-openidea` 与项目/功能一致且不与内置插件冲突。npm 包名保持 `@liukewen/opencode-open-in-openidea` 不变。
- `contract = "1.15"` 是满足 `ProcessSpec.detached` 的最小版本；未使用更新版本的 API。宿主 2.6.7 支持该 1.x contract。
- `package.json` 的 `exports["./gui-experimental"]` 改为 `"./gui/plugin.toml"`，`files` 删除 `gui-experimental.cjs`、加入 `gui`。删除旧 bundle 文件，不做双格式导出。
- 替代方案：把 `plugin.toml` 放在仓库根、源文件散落在根目录。集中到 `gui/` 与官方推荐目录结构一致，也避免把 `test/` 等文件暴露给宿主扫描。

### 3. 菜单行用 `session.location.menu` 槽位与原生 UI 节点

- 在 `setup` 中调用一次 `ctx.AddSlot({ id: "location-menu", at: "session.location.menu", render: (view, props) => ... })`。
- `render` 中若 `!props.directory` 返回 `null`。
- 行用 `view.Memo("open-in-openidea-row", `${I18n.Locale().id}:${props.directory}`, ...)` 包裹，内部返回：
  - `ui.row({ key: "open-in-openidea", w: "full", h: 28, px: 8, gap: 8, radius: 6, align: "center", hover: "surface-hover", press: "surface-press", onPress: () => open(Process, Toast, I18n, props.directory) }, [...])`
  - 图标使用内置 `ui.icon("arrow-up-right", { size: 14, color: "text-weak" })`（旧 `"vscode"` 图标在新 UI 图标集中不存在；暂不自带 SVG 资源）。
  - 文案使用 `ui.text(I18n.T("menu.open"), { size: 13, color: "text-chrome" })`。
- 替代方案：自定义 SVG 图标（`gui/icons/openidea.svg`）。可后续补充，本次不引入额外资源与路径约定。

### 4. 本地化文件映射

- 宿主语言 id 使用 `en`、`zh`、`zht`（内置插件如 `wsl` 同样使用 `zh.json` / `zht.json`），旧的 `zh-CN` / `zh-TW` key 不再使用。
- 文案 key：`menu.open`、`toast.failed`；缺失语言由 `I18n.T` 自动回退到 `locales/en.json`，最后由宿主键值兜底。
- 语言切换时 `I18n.Locale().id` 进入 memo version，渲染会刷新菜单文案；toast 在触发时按当前语言读取。
- 替代方案：在代码内硬编码多语言映射。`locales/*.json` 是宿主约定，能被 Settings/工具识别且省去手写切换逻辑。

### 5. `openidea` 可执行文件解析与启动

- `launch.js` 暴露可注入 `Process` 服务的函数，便于测试：
  - `parseShimExecutable(text)`：按 `"` 分割 shim 文本，trim 后取首个以 `.exe` 结尾（大小写不敏感）的 token。
  - `resolveExecutable(Process)`：
    1. `Process.RunAsync({ program: "where.exe", args: ["openidea"], timeout: 5 })`（`where` 为 Windows 内置命令，优先用 `where.exe` 避免 PATHEXT 歧义）。若 `ok`，按行扫描输出；`.exe` 直接作为候选；`.cmd`/`.bat` 通过 `Process.RunAsync({ program: "cmd.exe", args: ["/d", "/c", "type", candidate], timeout: 5 })` 读取内容并解析 `.exe`。
    2. 若未得到 exe，尝试默认 shim `%LOCALAPPDATA%\OpenIDEA\bin\openidea.cmd`：先用 `cmd.exe /d /c echo %LOCALAPPDATA%` 拿到展开后的目录，拼出 shim 路径后同样读取并解析。
    3. 仍无结果则抛出带说明的错误（包含未找到等可读原因）。
  - `launchOpenIdea(Process, Toast, I18n, directory)`：
    1. `const exe = await resolveExecutable(Process)`。
    2. `const handle = Process.Spawn({ program: exe, args: ["--open-recent", directory], detached: true })`。
    3. `handle.Exited.Once((exit) => { if (exit.error) Toast.Error(I18n.T("toast.failed"), exit.error) })` 捕获异步启动失败。
    4. `resolveExecutable` 抛出的错误由 `init.js` 的调用方捕获（或内部 catch）后 `Toast.Error(I18n.T("toast.failed"), message)`。
- 传递 `where.exe`、`cmd.exe` 的路径作为独立 argv 参数，不拼接 shell 字符串；cmd 只用于 `type`/`echo` 只读探测，宿主统一加 `CREATE_NO_WINDOW`，不会闪出控制台窗口。
- `detached: true` 依赖 contract 1.15，确保 OpenCode 退出/插件重载不会杀掉刚启动的 OpenIDEA；宿主会在退出时 flush detached spawn。
- 替代方案：
  - 直接执行 `openidea.cmd --open-recent <dir>`：被否定，因为 shim 固定附加 `--cli`，语义不同且引入一次额外 cmd 进程。
  - 直接用 Node `fs` 读取 shim：不可行，Psychoscript 无 Node 内置模块。
  - 用 PowerShell 读取/启动：更重且存在执行策略/启动延迟，cmd 内置 `type` 足够。

### 6. 测试与文档策略

- 将 `test/bundle.test.cjs` 重写为新的 fake-host 测试（继续零依赖、Node 内置断言）：
  - 用 `Function("require", "module", "exports", code)` 加载 `gui/init.js`，stub `@opencode/plugin`（`defineWindow` 直接返回 setup 函数）与 `@opencode/ui`（记录节点 props/children 的构造函数）。
  - fake `ctx` 提供 `GetService`（`I18n`、`Toast`、`Process`）、`AddSlot` 捕获 slot 注册；fake `Process` 记录 `RunAsync`/`Spawn` 调用并返回可控结果。
  - 覆盖：插件清单/包导出关键字段；slot 的 `at === "session.location.menu"`；空目录返回 `null`；各语言 `I18n.T` 文案；点击行时依次 `where.exe` → 读 shim → `Spawn(<exe>, ["--open-recent", dir], { detached: true })`；PATH 直接命中 `.exe`；默认位置回退；解析失败与 spawn 失败时 `Toast.Error` 被调用。
- `package.json` 的 `test` 脚本改为 `node --check gui/init.js && node --check gui/launch.js && node test/bundle.test.cjs`。
- 更新 `README.md`（新结构、本地验证 `opencode-desktop --plugin-dir`、信任提示、升级缓存）与 `PUBLISHING.md`（包内文件列表、版本 `0.2.0`、发布与更新步骤）。

## Risks / Trade-offs

- **入口位置变化**：只能放在 `session.location.menu` 的 footer，不再位于“路径”子菜单内 → 在 README 与发布说明中明确说明；这是宿主 slot 列表的硬限制，除非上游恢复 slot，否则无法消除。
- **`openidea.cmd` 格式变更**：解析基于 shim 中带引号的 `.exe` token → 保留默认路径回退、超时与详细错误 toast，并在测试中覆盖带空格路径与多种 shim 写法；未来可增加显式路径选项。
- **`where.exe`/`cmd.exe` 环境差异**：GUI 启动环境可能缺少某个 PATH 项 → 保留 `%LOCALAPPDATA%` 默认位置回退，失败时错误详情可诊断。
- **`cmd /c` 引号与环境变量展开**：含空格/特殊字符路径容易拼错 → 路径以独立 argv 传递，先 `echo %LOCALAPPDATA%` 再拼路径，测试覆盖带空格目录；不拼接整条 shell 命令。
- **spawn 失败是异步信号**：`Process.Spawn` 立即返回 handle，无法同步 try/catch → 订阅 `Exited.Once` 检查 `exit.error` 再弹 toast。
- **首次信任与缓存**：新插件声明 `process` 能力，宿主会按文件哈希弹出启用确认；若未更新 npm 缓存仍会加载旧 0.1.0 → 文档明确 `opencode plugin update`/清理缓存、完全重启 Desktop 并批准信任提示。
- **Capability 敏感度**：`process` 允许启动本地进程 → 仅声明 `process`，不申请 `network`、`workspace-write` 等；信任提示会列出该能力供用户确认。
- **旧客户端兼容**：0.1.0 仍留在 npm 供旧 Electron OpenCode 使用；0.2.0 仅支持新 Psychoscript 宿主，属预期 breaking change。

## Migration Plan

1. 新增 `gui/`（`plugin.toml`、`init.js`、`launch.js`、`locales/*.json`），更新 `package.json` 的 `exports`、`files`、`scripts` 与版本号 `0.2.0`，删除 `gui-experimental.cjs`。
2. 重写 `test/bundle.test.cjs`，更新 `README.md`、`PUBLISHING.md`。
3. 本地执行 `npm test` 与 `npm run pack:check`，确认打包文件包含 `package.json`、`README.md`、`LICENSE`、`gui/plugin.toml`、`gui/init.js`、`gui/launch.js`、`gui/locales/{en,zh,zht}.json`。
4. 开发验证：用 `opencode-desktop --plugin-dir <repo>\gui --plugin-index` 或全局配置指向本地目录启动，确认不再出现 legacy `.cjs` 警告，位置菜单出现入口，点击后 OpenIDEA 按 `--open-recent` 打开项目；切换语言检查文案；模拟缺失/错误 shim 检查错误 toast。
5. 按 `PUBLISHING.md` 刷新 npm 登录后发布 `0.2.0`（官方 registry、`--access public`）。
6. 本机升级：清理/更新 `~/.cache/opencode/npm/@liukewen/opencode-open-in-openidea@latest`（如 `opencode plugin update @liukewen/opencode-open-in-openidea`），完全退出并重启 OpenCode Desktop，在 Settings → Extensions → Plugins 中确认/启用新插件及 `process` 能力。
7. 回滚：回退本次提交并重新发布旧版本；仅有旧 Electron 宿主的用户可继续使用 0.1.0（新宿主无法运行 0.1.0）。
