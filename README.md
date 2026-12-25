# Open in OpenIDEA for OpenCode Desktop

`@liukewen/opencode-open-in-openidea` is a GUI-only Psychoscript plugin for OpenCode Desktop. It adds **Open in OpenIDEA** / **在 OpenIDEA 中打开** to the session location menu — at the bottom of the menu, below the built-in items.

The menu entry opens the project through OpenIDEA's own recent-project route, which follows **Settings › Appearance & Behavior › System Settings › Project › Open project in** in OpenIDEA:

- `ask` — OpenIDEA shows its own dialog (New Window / This Window / New Tab);
- `tab` — opens a project tab in the current window;
- `new` — opens a new window;
- `same` — replaces the current window's project.

With the default `ask`, pick **New Tab** and tick *Don't ask again* once; after that this menu entry opens tabs directly. To make it a tab immediately, set **Open project in** to **New Tab** in OpenIDEA.

## Install

```sh
opencode plugin add @liukewen/opencode-open-in-openidea
```

Or add it to the `plugins` array in your global `~/.config/opencode/opencode.jsonc`:

```jsonc
{
  "plugins": ["@liukewen/opencode-open-in-openidea"]
}
```

Configure it in the **global** `opencode.json(c)` so the desktop app picks up its GUI part in every window.

> Requires a version of OpenCode Desktop with Psychoscript GUI plugin support (contract `1.15+`, e.g. `2.6.x`). Version `0.2.0+` replaces the legacy Electron `.cjs` GUI bundle used by `0.1.0`.

On first load, OpenCode Desktop asks **Enable plugin "Open in OpenIDEA"?** and lists its source and the `process` capability. Approve it in **Settings › Extensions › Plugins**; the plugin needs `process` to launch `openidea.exe`. The approval is tied to a hash of the plugin files, so changing the plugin files asks again.

## Upgrading from 0.1.0

Version `0.1.0` exported a legacy Electron `gui-experimental.cjs` bundle that current OpenCode Desktop ignores (it logs `legacy Electron .cjs GUI bundle is no longer supported`). Update the package and refresh your local cache:

```sh
opencode plugin update @liukewen/opencode-open-in-openidea
```

Then fully quit OpenCode Desktop (tray → Quit) and start it again. Open **Settings › Extensions › Plugins**, approve/enable **Open in OpenIDEA** and its `process` capability, and check that the session location menu now shows the entry. If `plugin update` does not pick up `0.2.0`, remove and re-add the package or delete `~/.cache/opencode/npm/@liukewen/opencode-open-in-openidea@latest` before restarting.

## Requirements

- Windows
- OpenCode Desktop with Psychoscript GUI plugin support (contract `1.15+`)
- OpenIDEA with its shell command installed (`openidea` on `PATH`, usually `%LOCALAPPDATA%\OpenIDEA\bin\openidea.cmd`). If it is not on `PATH`, install it from OpenIDEA's menu: **Tools › Install 'openidea' Command**.

## How it works

The package exports `./gui-experimental` → `./gui/plugin.toml`, a Psychoscript GUI part. `gui/init.js` registers a `session.location.menu` slot with `plugin.defineWindow` and renders a localized row using `ui.row`, `ui.icon` and `ui.text`. On press, `gui/launch.js` uses the host `Process` service (declared via `capabilities = ["process"]` in `plugin.toml`):

1. looks up `openidea` with `where.exe`;
2. if it is a `.cmd` / `.bat` shim, reads the shim and extracts the quoted `.exe` path;
3. falls back to `%LOCALAPPDATA%\OpenIDEA\bin\openidea.cmd` if `PATH` has no match;
4. spawns `openidea.exe --open-recent <directory>` with `detached: true`, so the process follows OpenIDEA's “Open project in” setting and survives OpenCode exiting.

If the executable cannot be resolved or fails to start, a localized error toast is shown. The menu label and error messages are provided in `gui/locales/en.json`, `zh.json` and `zht.json`.

The plugin has no runtime dependencies: `@opencode/plugin` and `@opencode/ui` are provided by the OpenCode Desktop host at runtime.

## Development

```sh
npm test
npm run pack:check
```

`npm test` syntax-checks `gui/init.js` and `gui/launch.js` and runs the fake-host test (`test/bundle.test.cjs`), covering the manifest/locales, shim parsing, executable resolution, `--open-recent` spawning, the menu slot and error toasts.

While developing against a local checkout:

- Run the plugin folder for one launch without approval: `opencode-desktop --plugin-dir <repo>\gui --plugin-index`. Add `--plugin-hot` to reload on file changes.
- UI/launch changes can also be tested from **Settings › Extensions › Plugins → Reload** for this plugin.
- `plugin.toml` changes (capabilities, entry) need a full quit and restart.

## Remove

```sh
opencode plugin remove @liukewen/opencode-open-in-openidea
```

Or delete its entry from `~/.config/opencode/opencode.jsonc`.

## Files

- `gui/plugin.toml` — Psychoscript GUI manifest (`id`, contract, capabilities, entry)
- `gui/init.js` — window half: registers the `session.location.menu` slot and renders the menu row
- `gui/launch.js` — `openidea` shim resolution and detached `--open-recent` launch
- `gui/locales/{en,zh,zht}.json` — localized menu and error messages
- `package.json` — names the plugin and points `./gui-experimental` at `gui/plugin.toml`
- `test/bundle.test.cjs` — fake-host test (not shipped in the npm package)

## License

MIT
