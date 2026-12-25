# Proposal

## Why

OpenCode Desktop 2.6.7 已迁移到 Rune / Psychoscript 插件宿主，不再加载旧版 Electron 的 `./gui-experimental` CommonJS bundle（`@opencode/plugin/gui`）。当前发布的 `@liukewen/opencode-open-in-openidea@0.1.0` 依赖已被移除的 `Plugin.define`、`Ipc.define`、`Slot`、`session.location.path.menu` 等 API，OpenCode 启动时只会记录 `legacy Electron .cjs GUI bundle is no longer supported` 警告，项目菜单中的“在 OpenIDEA 中打开”因此消失。需要把插件迁移到受支持的 Psychoscript GUI 插件格式，恢复从 OpenCode Desktop 打开当前项目到 OpenIDEA 的能力。

## What Changes

- **BREAKING**：移除 `gui-experimental.cjs` 及其旧版 Electron GUI 插件实现，改用 Psychoscript GUI 插件目录（`gui/plugin.toml` + window half 入口），并将 `package.json` 的 `./gui-experimental` 导出指向 `./gui/plugin.toml`。
- 在新的 `session.location.menu` slot 中渲染“在 OpenIDEA 中打开”菜单行；旧宿主中的 `session.location.path.menu` 已不存在，因此该行显示在会话位置菜单底部的插件区域，而不是原“路径”子菜单内。
- 通过宿主 `Process` 服务（`capabilities = ["process"]`）解析 `openidea` 命令 shim 指向的 `openidea.exe`，并以 `--open-recent <directory>`、detached 方式启动 OpenIDEA，保留其 “Open project in” 设置行为（新窗口 / 新标签页 / 询问等）。
- 使用插件自带 locale 文件（英语、简体中文、繁体中文）提供菜单文案和启动失败时的错误 toast；首次加载新插件时由宿主按 `process` capability 请求用户显式启用。
- 更新测试、README 与发布说明，覆盖新插件结构、行为及 npm 发布/升级步骤。

## Capabilities

### New Capabilities

- `open-in-openidea`: 在 OpenCode Desktop 的会话位置菜单中提供“在 OpenIDEA 中打开”动作，使用当前会话目录经 OpenIDEA 最近项目入口打开项目，并在无法启动时显示本地化错误提示。

### Modified Capabilities

## Impact

- 代码：删除 `gui-experimental.cjs`，新增 `gui/`（`plugin.toml`、入口脚本、启动逻辑、locale 文件），重写 `test/bundle.test.cjs`，更新 `package.json`、`README.md`、`PUBLISHING.md`。
- 依赖/运行时：需要 OpenCode Desktop 支持 Psychoscript GUI 插件（当前本机 2.6.7；插件目标 contract 1.15，用到 `ProcessSpec.detached`），不再依赖 `@opencode/plugin/gui`、`solid-js/web`、`effect`。
- 配置/发布：npm 包名与 `opencode.jsonc` 中的插件条目不变，但需发布新版本（0.2.0）并更新本机缓存；首次运行新插件需在 OpenCode Desktop 中确认 `process` capability 的信任提示。
- 行为范围：不改变 OpenIDEA 自身的 “Open project in” 行为；不引入 app half / IPC；不恢复旧版路径子菜单内的精确位置（宿主已移除该 slot）。
