# 发布清单：@liukewen/opencode-open-in-openidea

目标：把 Psychoscript GUI-only 插件发布到 npm，让别人能用 `opencode plugin add @liukewen/opencode-open-in-openidea` 安装。

> 状态（2026-12-25）：已迁移到 OpenCode Desktop 的 Psychoscript GUI 插件格式并发布 `0.2.0` 到 npm 官方源；本地测试、`pack --dry-run` 与真实宿主验证通过，本机插件缓存已更新到 `0.2.0`。

## 1. 这是什么类型

GUI-only OpenCode 插件：

- 没有 server part，也没有 TUI part，只导出 `./gui-experimental`，且它指向 `./gui/plugin.toml`；
- `gui/init.js` 是 window half：`plugin.defineWindow` 注册 `session.location.menu` slot，在会话位置菜单底部渲染“在 OpenIDEA 中打开”行；
- `gui/launch.js` 用宿主 `Process` 服务解析 `openidea` shim 并启动 `openidea.exe --open-recent <directory>`，在 `plugin.toml` 中声明 `capabilities = ["process"]`；
- `gui/locales/{en,zh,zht}.json` 提供菜单文案与错误 toast；
- 没有运行时依赖：`@opencode/plugin`、`@opencode/ui` 由 OpenCode Desktop 宿主提供。

需要宿主支持 Psychoscript GUI 插件（contract `1.15+`，本机 OpenCode Desktop `2.6.7` 支持）；旧版 Electron `.cjs` bundle 已被宿主忽略。

## 2. 包名与插件 id

npm 包名不变：

```text
@liukewen/opencode-open-in-openidea
```

`gui/plugin.toml` 的插件 id 必须匹配 `^[a-z][a-z0-9-]{0,63}$`，所以不再使用 scoped 包名：

```toml
id = "open-in-openidea"
version = "0.2.0"
contract = "1.15"
capabilities = ["process"]
```

以后如果改 `plugin.toml` 的 `id`，需要重启 OpenCode Desktop 并在 Settings → Extensions → Plugins 中重新确认信任；npm 包名和 `opencode.jsonc` 里的插件条目保持不变。

## 3. npm 登录（发布前必做）

> **Registry**：这台机器 npm 默认指向淘宝镜像（`https://registry.npmmirror.com`），镜像只能下载、不能发布。登录和发布都要带官方源参数。

先确认登录态：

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

`npm run pack:check` 应只包含这 9 个文件：

```text
package.json
README.md
LICENSE
gui/plugin.toml
gui/init.js
gui/launch.js
gui/locales/en.json
gui/locales/zh.json
gui/locales/zht.json
```

（`test/`、`openspec/` 和 `PUBLISHING.md` 不会进包。）

`npm test` 应通过 manifest/locales、shim 解析、`where.exe`/默认位置回退、`--open-recent` detached 启动与错误 toast 的 fake-host 测试。

再确认包名没被占用（404 = 未发布；已发布则确认线上版本仍是 0.1.0，等待本次 0.2.0 覆盖）：

```sh
npm view @liukewen/opencode-open-in-openidea version --registry https://registry.npmjs.org/
```

## 6. 发布

```sh
npm publish --registry https://registry.npmjs.org/ --access public
```

`package.json` 里的 `publishConfig.access` 已是 `public`，scoped 包首次/更新发布都带 `--access public`。

## 7. 更新本地安装/缓存（0.1.0 → 0.2.0）

本机当前全局配置里装的是 npm 版 `0.1.0`（从 `~/.cache/opencode/npm/@liukewen/opencode-open-in-openidea@latest` 加载），不是本地目录版。发布后刷新缓存：

```powershell
opencode plugin update @liukewen/opencode-open-in-openidea
```

如果 `plugin update` 没有拉到 `0.2.0`，可删除旧缓存目录后重新安装/更新：

```powershell
Remove-Item -Recurse -Force "$env:USERPROFILE\.cache\opencode\npm\@liukewen\opencode-open-in-openidea@latest"
opencode plugin update @liukewen/opencode-open-in-openidea
```

然后 **完全退出 OpenCode Desktop**（托盘 → Quit）并重新启动，不要只关闭窗口。旧版 `gui-experimental.cjs` 已删除，不要同时保留本地旧目录；历史备份目录 `~/.config/opencode/open-in-openidea.local-bak` 如仍在，仅作备份，不参与加载。

首次加载新插件时 OpenCode Desktop 会弹出信任确认，列出来源和 `process` capability：在 **Settings → Extensions → Plugins** 中确认/启用 `Open in OpenIDEA` 并批准 `process` 能力。插件文件哈希变化后会再次询问。

## 8. 发布后自检

1. 重启 OpenCode Desktop，查看日志 `~/.local/share/opencode/log/opencode.log`：不应再出现 `legacy Electron .cjs GUI bundle is no longer supported`；在 **Settings → Extensions → Plugins** 中能看到并启用新插件（必要时批准 `process` 能力）。
2. 打开任意会话的位置菜单（会话位置菜单底部插件区域），应只有一项 **在 OpenIDEA 中打开**（English: **Open in OpenIDEA**，繁體: **在 OpenIDEA 中開啟**）；切换界面语言后文案应更新。
3. 点击它，确认 OpenIDEA 按其 **Open project in** 设置打开项目：
   - `ask`：弹 OpenIDEA 对话框（New Window / This Window / New Tab）；
   - `tab`：作为项目标签页在当前窗口打开；
   - `new`：新窗口。
4. 再去 OpenIDEA 的 Jump List / Recent Projects 里确认该项目已出现（`--open-recent` 路线会记录）。
5. 错误路径：将 `PATH` 中的 `openidea` 指向不存在的程序并确保默认 shim 不可用时，点击入口应出现本地化错误 toast（`无法启动 OpenIDEA` / `Could not start OpenIDEA` / `無法啟動 OpenIDEA`），详情包含未找到原因；恢复后重试成功。

## 9. 后续版本

```sh
npm version patch   # 或 minor
npm publish --registry https://registry.npmjs.org/ --access public
git push --follow-tags
```

`package.json` 的 `keywords` 已包含 `opencode-plugin`，需要时也可在 https://www.opendock.net/zh/submit 提交包名加速收录。

## 10. 回滚

如果新版本有问题：回退本次提交并重新发布（`npm version`/`npm publish`）；只有仍在使用旧 Electron 宿主的用户可继续使用 `0.1.0`，新 Psychoscript 宿主无法运行 `0.1.0`。
