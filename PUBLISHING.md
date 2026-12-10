# 发布清单：@liukewen/opencode-open-in-openidea

目标：把 GUI-only 插件发布到 npm，让别人能用 `opencode plugin add @liukewen/opencode-open-in-openidea` 安装。

> 状态（2026-12-10）：发布包已备好并通过本地测试/`pack --dry-run`，**还没有发布**。本机 npm token 已失效（`npm whoami --registry https://registry.npmjs.org/` 返回 401），发布前先刷新登录（见 §3）。

## 1. 这是什么类型

GUI-only OpenCode 插件：

- 没有 server part，也没有 TUI part，只导出 `./gui-experimental`；
- bundle 里同时有窗口侧 `setup`（往项目菜单的路径子菜单加一项）和主进程侧 `main`（经 IPC 真正启动 `openidea.exe`）；
- 没有运行时依赖：`solid-js/web`、`@opencode/plugin/gui`、`effect`、Node 内置模块都由宿主提供。

## 2. 包名与插件 id

用的是和 `@liukewen/opencode-serverchan` 一致的 scoped 命名：

```text
@liukewen/opencode-open-in-openidea
```

GUI-only 包的插件 id = 包名，所以代码里的 IPC id 已经同步改成：

```js
id: "@liukewen/opencode-open-in-openidea.launch"
```

以后如果再改包名，必须同时改这个 id，否则 `ctx.provide` / `ctx.main` 会校验失败。

## 3. npm 登录（发布前必做）

> **Registry**：这台机器 npm 默认指向淘宝镜像（`https://registry.npmmirror.com`），镜像只能下载、不能发布。登录和发布都要带官方源参数。

先确认登录态（当前是 401，需要刷新）：

```sh
npm whoami --registry https://registry.npmjs.org/
```

可选做法（和 serverchan 发布时踩过的坑一致）：

- **Granular Token（推荐）**：https://www.npmjs.com/settings/liukewen/tokens → Generate New Token → Granular Access Token，Permissions 选 **Read and write**，勾选 **Bypass two-factor authentication (2FA)**，然后写进用户级 `.npmrc`（不要写进项目目录）：
  ```sh
  npm config set //registry.npmjs.org/:_authToken=<token> --location=user
  ```
- **或 `npm login --registry https://registry.npmjs.org/`**，但如果账号 2FA 是 Security key（WebAuthn），CLI 发布会直接 403，需要 OTP/TOTP 或上面的 bypass token。

token 等同密码，用完可在同一页面 revoke。

## 4. GitHub 仓库

`package.json` 里已经填好：

```json
"repository": { "type": "git", "url": "git+https://github.com/LiukewenSC/opencode-open-in-openidea.git" },
"homepage": "https://github.com/LiukewenSC/opencode-open-in-openidea#readme",
"bugs": { "url": "https://github.com/LiukewenSC/opencode-open-in-openidea/issues" }
```

确认 GitHub 上已创建 public 仓库 `LiukewenSC/opencode-open-in-openidea`。本地仓库已用 SHA-256 初始化并有初始提交，创建远端后：

```sh
cd <你的项目路径>\opencode-open-in-openidea
git remote add origin https://github.com/LiukewenSC/opencode-open-in-openidea.git
git push -u origin main
```

> GitHub 新仓库可能是 SHA-256 对象格式，本地也按 SHA-256 初始化（`git init --object-format=sha256`），避免 hash algorithm 冲突。

## 5. 发布前自检

```sh
npm test
npm run pack:check
```

`npm run pack:check` 应只包含这 4 个文件：

```text
package.json
gui-experimental.cjs
README.md
LICENSE
```

（`test/` 和 `PUBLISHING.md` 不会进包。）

再确认包名没被占用（404 = 未发布）：

```sh
npm view @liukewen/opencode-open-in-openidea version --registry https://registry.npmjs.org/
```

## 6. 发布

```sh
npm publish --registry https://registry.npmjs.org/ --access public
```

`package.json` 里的 `publishConfig.access` 已是 `public`，scoped 包首次发布也需要 `--access public`，上面命令已带上。

## 7. 用发布版替换本地插件

现在装着的是本地目录版（`~/.config/opencode/plugins/open-in-openidea`，全局配置里是 `"./plugins/open-in-openidea"`）。发布后切到 npm 版——**不要两个同时装**，否则菜单里会出现两项（两版 id 不同）：

```powershell
Rename-Item "$env:USERPROFILE\.config\opencode\plugins\open-in-openidea" "open-in-openidea.local-bak"
opencode plugin add @liukewen/opencode-open-in-openidea
```

同时把 `~/.config/opencode/opencode.jsonc` 里那行 `"./plugins/open-in-openidea"` 删掉（`plugin add` 会登记 npm 版），然后在 **Settings → Extensions → Plugins** 里确认 `open-in-openidea` 处于启用状态；因为这次带 `main`/IPC 变更，菜单没刷出来时完整退出并重启 OpenCode Desktop，不要只做窗口 reload。

## 8. 发布后自检

1. 重启 OpenCode Desktop，打开任意项目菜单 → 路径子菜单，应只有一项 **在 OpenIDEA 中打开**；
2. 点它，确认 OpenIDEA 按其 **Open project in** 设置打开项目：
   - `ask`：弹 OpenIDEA 对话框（New Window / This Window / New Tab）；
   - `tab`：作为项目标签页在当前窗口打开；
   - `new`：新窗口。
3. 再去 OpenIDEA 的 Jump List / Recent Projects 里确认该项目已出现（`--open-recent` 路线会记录）。

## 9. 后续版本

```sh
npm version patch   # 或 minor
npm publish --registry https://registry.npmjs.org/ --access public
git push --follow-tags
```

`package.json` 的 `keywords` 已包含 `opencode-plugin`，需要时也可在 https://www.opendock.net/zh/submit 提交包名加速收录。
