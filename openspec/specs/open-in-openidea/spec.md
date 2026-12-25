# open-in-openidea Specification

## Purpose

在 OpenCode Desktop 的会话位置菜单中提供“在 OpenIDEA 中打开”入口，使用当前会话项目目录经 OpenIDEA 最近项目入口打开项目，并在无法启动时向用户显示清晰的本地化错误提示。

## Requirements

### Requirement: 在会话位置菜单中显示入口
插件 SHALL 在当前会话存在非空项目目录时，于 `session.location.menu` 槽位渲染“在 OpenIDEA 中打开”菜单行；当前会话目录缺失或为空时 MUST 不渲染该入口。

#### Scenario: 会话目录可用时显示入口
- **WHEN** 用户打开某个会话的位置菜单，且该会话具有非空项目目录
- **THEN** 菜单中出现一个可点击的“在 OpenIDEA 中打开”菜单行

#### Scenario: 会话目录缺失时隐藏入口
- **WHEN** 会话位置菜单渲染时没有提供会话目录或目录为空字符串
- **THEN** 插件不渲染任何菜单行

### Requirement: 菜单与错误提示本地化
菜单行文案和启动失败提示 SHALL 支持英语、简体中文和繁体中文，并跟随 OpenCode 当前界面语言切换；当前界面语言没有对应文案时 MUST 回退到英语。

#### Scenario: 简体中文界面
- **WHEN** OpenCode 界面语言为简体中文
- **THEN** 菜单行显示“在 OpenIDEA 中打开”，启动失败提示标题显示“无法启动 OpenIDEA”

#### Scenario: 繁体中文界面
- **WHEN** OpenCode 界面语言为繁体中文
- **THEN** 菜单行显示“在 OpenIDEA 中開啟”，启动失败提示标题显示“無法啟動 OpenIDEA”

#### Scenario: 未提供文案的语言回退英语
- **WHEN** OpenCode 界面语言不是英语、简体中文或繁体中文
- **THEN** 菜单行与错误提示使用英语文案“Open in OpenIDEA”和“Could not start OpenIDEA”

### Requirement: 通过最近项目入口启动 OpenIDEA
用户触发入口时，插件 SHALL 以 `--open-recent <directory>` 参数直接启动 OpenIDEA 可执行文件，并且启动的进程 MUST 脱离 OpenCode 的退出生命周期。

#### Scenario: 点击入口启动当前项目
- **WHEN** 用户点击某个会话位置菜单中的“在 OpenIDEA 中打开”入口
- **THEN** 插件使用该会话的目录作为参数，执行 `<openidea.exe> --open-recent <directory>`

#### Scenario: OpenCode 退出不终止 OpenIDEA
- **WHEN** OpenIDEA 启动后 OpenCode Desktop 立即退出、重载插件或关闭窗口
- **THEN** 已启动的 OpenIDEA 进程继续运行，不被宿主终止

### Requirement: 解析 openidea 命令定位可执行文件
插件 SHALL 能从 PATH 中的 `openidea` 命令（包括引用 `.exe` 的 `.cmd` 或 `.bat` shim）解析实际可执行文件路径；PATH 未命中时 MUST 回退尝试默认安装位置 `%LOCALAPPDATA%\OpenIDEA\bin\openidea.cmd`。

#### Scenario: PATH 中为 shim 文件
- **WHEN** `openidea` 在 PATH 上只对应一个 `.cmd` 或 `.bat` shim，且 shim 内容引用了某个 `.exe` 路径
- **THEN** 插件解析出该 `.exe` 路径并直接启动它，不执行 shim 自带的 `--cli` 参数

#### Scenario: PATH 中直接为可执行文件
- **WHEN** `openidea` 在 PATH 上直接对应一个 `.exe` 文件
- **THEN** 插件直接使用该 `.exe` 路径启动 OpenIDEA

#### Scenario: PATH 未命中时回退默认位置
- **WHEN** `where openidea` 未找到任何命令，但默认位置 `%LOCALAPPDATA%\OpenIDEA\bin\openidea.cmd` 存在且引用有效 `.exe`
- **THEN** 插件从默认位置的 shim 解析 `.exe` 并启动 OpenIDEA

### Requirement: 启动失败时展示错误提示
无法解析 OpenIDEA 可执行文件或启动进程失败时，插件 MUST 向用户显示当前界面语言的错误 toast，包含本地化标题和具体错误详情。

#### Scenario: 找不到可执行文件
- **WHEN** 用户点击入口，但 PATH 与默认位置都无法解析出可用的 OpenIDEA 可执行文件
- **THEN** 插件不启动任何进程，并显示标题为本地化“无法启动 OpenIDEA”的错误 toast，详情说明未找到可执行文件

#### Scenario: 进程启动失败
- **WHEN** 插件已解析出可执行文件并尝试启动，但宿主报告进程无法启动的错误
- **THEN** 插件显示标题为本地化“无法启动 OpenIDEA”的错误 toast，详情包含宿主返回的错误信息

### Requirement: 以 Psychoscript GUI 插件契约加载
插件包 SHALL 通过 `./gui-experimental` 导出指向 `plugin.toml` 的 Psychoscript GUI 部件加载，声明 `process` 能力并仅在 Windows 平台启用，不再依赖旧版 Electron `.cjs` bundle。

#### Scenario: OpenCode Desktop 加载新插件
- **WHEN** OpenCode Desktop 从配置中加载该插件包
- **THEN** 宿主解析 `./gui-experimental` 到 `gui/plugin.toml` 并注册 GUI 贡献，不再输出 legacy Electron `.cjs` bundle 不支持警告

#### Scenario: 非 Windows 平台不启用
- **WHEN** 在 macOS 或 Linux 上加载该插件包
- **THEN** 由于插件清单声明仅支持 Windows，GUI 部件不会激活
