"use strict"

// GUI-only OpenCode Desktop plugin.
// Adds "Open in OpenIDEA" to the project menu's path submenu. It opens the
// project through OpenIDEA's own recent-project route, which follows the IDE's
// "Open project in" setting (Ask / New Tab / New Window / This Window).
//
// The host provides these modules to the bundle at runtime.
const { createComponent } = require("solid-js/web")
const { Ipc, Plugin, Slot } = require("@opencode/plugin/gui")
const { Schema } = require("effect")

// The OpenIDEA launcher on PATH (openidea.cmd). Main resolves the .cmd shim to
// the real openidea.exe before spawning it.
const APP = "openidea"

const MENU_OPEN = "menu.open"
const TOAST_FAILED = "toast.failed"

const Launch = Ipc.define({
  id: "@liukewen/opencode-open-in-openidea.launch",
  methods: {
    open: {
      input: Schema.Struct({ directory: Schema.String }),
    },
  },
})

function findExecutable() {
  const { execFileSync } = require("node:child_process")
  const fs = require("node:fs")
  const path = require("node:path")

  const candidates = []
  try {
    const where = execFileSync("where", [APP], { encoding: "utf8", windowsHide: true })
    candidates.push(...where.split(/\r?\n/).map((line) => line.trim()).filter(Boolean))
  } catch {
    // Not on PATH; the shim's default location is checked below.
  }
  if (process.env.LOCALAPPDATA) candidates.push(path.join(process.env.LOCALAPPDATA, "OpenIDEA", "bin", "openidea.cmd"))

  for (const candidate of candidates) {
    const ext = path.extname(candidate).toLowerCase()
    if (ext === ".exe" && fs.existsSync(candidate)) return candidate
    if (ext !== ".cmd" && ext !== ".bat") continue
    try {
      for (const part of fs.readFileSync(candidate, "utf8").split('"').map((value) => value.trim())) {
        if (!part.toLowerCase().includes(".exe")) continue
        if (fs.existsSync(part)) return part
      }
    } catch {
      // Try the next candidate.
    }
  }
  return null
}

function spawnOpenIdea(directory) {
  const { spawn } = require("node:child_process")
  const exe = findExecutable()
  if (!exe) throw new Error("OpenIDEA executable not found")

  // `--open-recent` is the marker of OpenIDEA's own recent-project launcher:
  // it routes the path through the UI's "Open project in" policy, which can
  // open a project tab.
  return new Promise((resolve, reject) => {
    const child = spawn(exe, ["--open-recent", directory], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    })
    child.once("error", reject)
    child.once("spawn", () => {
      child.unref()
      resolve()
    })
  })
}

const definition = Plugin.define({
  os: ["windows"],
  i18n: {
    en: {
      [MENU_OPEN]: "Open in OpenIDEA",
      [TOAST_FAILED]: "Could not start OpenIDEA",
    },
    zh: {
      [MENU_OPEN]: "在 OpenIDEA 中打开",
      [TOAST_FAILED]: "无法启动 OpenIDEA",
    },
    "zh-CN": {
      [MENU_OPEN]: "在 OpenIDEA 中打开",
      [TOAST_FAILED]: "无法启动 OpenIDEA",
    },
    "zh-TW": {
      [MENU_OPEN]: "在 OpenIDEA 中開啟",
      [TOAST_FAILED]: "無法啟動 OpenIDEA",
    },
  },
  main(ctx) {
    ctx.provide(Launch, {
      open: ({ directory }) => spawnOpenIdea(directory),
    })
  },
  setup(ctx) {
    const desktop = ctx.desktop
    if (!desktop) return

    const open = async (directory) => {
      try {
        await ctx.main(Launch).open({ directory })
      } catch (error) {
        ctx.toast.show({
          variant: "error",
          title: ctx.t(TOAST_FAILED),
          description: error instanceof Error ? error.message : String(error),
        })
      }
    }

    ctx.add(Slot, {
      at: "session.location.path.menu",
      render: (input) =>
        createComponent(ctx.ui.MenuItem, {
          label: ctx.t(MENU_OPEN),
          icon: "vscode",
          onSelect: () => void open(input.session.directory),
        }),
    })
  },
})

exports.default = definition
