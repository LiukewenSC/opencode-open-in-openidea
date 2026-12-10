"use strict"

// Fake-host test for gui-experimental.cjs: loads the bundle with stubbed
// host modules, registers the menu slot, clicks it, and checks that main
// resolves the openidea shim and spawns it with --open-recent.

const assert = require("node:assert")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")

const bundlePath = path.join(__dirname, "..", "gui-experimental.cjs")
const code = fs.readFileSync(bundlePath, "utf8")

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "openidea-test-"))
const fakeExe = path.join(tmp, "openidea.exe")
fs.writeFileSync(fakeExe, "")
const shim = path.join(tmp, "openidea.cmd")
fs.writeFileSync(shim, `@echo off\r\n"${fakeExe}" --cli %*\r\n`, "utf8")

const calls = []
let spawnFails = false

const fakeChildProcess = {
  execFileSync: (command, args) => {
    assert.strictEqual(command, "where")
    assert.deepStrictEqual(args, ["openidea"])
    return shim + "\r\n"
  },
  spawn: (file, args, options) => {
    calls.push({ file, args, options })
    return {
      once(event, callback) {
        if (event === "spawn" && !spawnFails) setImmediate(callback)
        if (event === "error" && spawnFails) setImmediate(() => callback(new Error("spawn boom")))
        return this
      },
      unref() {},
    }
  },
}

let slotItem
let mainImpl
let providedId
const toasts = []

function MenuItem(props) {
  return props
}

const ctx = {
  desktop: { os: "windows" },
  toast: { show: (options) => toasts.push(options) },
  t: (key) =>
    ({
      "menu.open": "在 OpenIDEA 中打开",
      "toast.failed": "无法启动 OpenIDEA",
    })[key] ?? key,
  ui: { MenuItem },
  add: (token, item) => {
    slotItem = item
  },
  main: (token) => {
    assert.strictEqual(token.id, "@liukewen/opencode-open-in-openidea.launch")
    return { open: (input) => mainImpl.open(input) }
  },
}

const fakeRequire = (id) => {
  if (id === "solid-js/web") {
    return { createComponent: (component, props) => ({ component, props }) }
  }
  if (id === "@opencode/plugin/gui") {
    return {
      Plugin: { define: (definition) => definition },
      Slot: Symbol("Slot"),
      Ipc: {
        define: (spec) => ({ id: spec.id, spec }),
      },
    }
  }
  if (id === "effect") {
    return { Schema: { Struct: (fields) => fields, String: "string" } }
  }
  if (id === "node:child_process") return fakeChildProcess
  if (id === "node:fs") return fs
  if (id === "node:path") return path
  throw new Error("unexpected require: " + id)
}

const mod = { exports: {} }
Function("require", "module", "exports", code)(fakeRequire, mod, mod.exports)

const definition = mod.exports.default ?? mod.exports
assert.strictEqual(typeof definition.setup, "function")
assert.strictEqual(typeof definition.main, "function")
assert.deepStrictEqual(definition.os, ["windows"])
assert.strictEqual(definition.i18n["zh-CN"]["menu.open"], "在 OpenIDEA 中打开")

definition.main({
  provide: (token, impl) => {
    providedId = token.id
    mainImpl = impl
  },
})
assert.strictEqual(providedId, "@liukewen/opencode-open-in-openidea.launch")
assert.strictEqual(typeof mainImpl.open, "function")

definition.setup(ctx)
assert.ok(slotItem, "a slot was registered")
assert.strictEqual(slotItem.at, "session.location.path.menu")

const directory = "C:\\Users\\kewen\\Documents\\OpenCode\\workspace"
const element = slotItem.render({ session: { directory }, screen: {}, shown: true })
assert.strictEqual(element.component, MenuItem)
assert.strictEqual(element.props.label, "在 OpenIDEA 中打开")
assert.strictEqual(element.props.icon, "vscode")
assert.strictEqual(typeof element.props.onSelect, "function")

;(async () => {
  try {
    element.props.onSelect()
    await new Promise((resolve) => setTimeout(resolve, 30))
    assert.strictEqual(calls.length, 1)
    assert.strictEqual(calls[0].file, fakeExe)
    assert.deepStrictEqual(calls[0].args, ["--open-recent", directory])
    assert.strictEqual(calls[0].options.detached, true)
    assert.strictEqual(calls[0].options.stdio, "ignore")
    assert.strictEqual(toasts.length, 0)

    spawnFails = true
    element.props.onSelect()
    await new Promise((resolve) => setTimeout(resolve, 30))
    assert.strictEqual(toasts.length, 1)
    assert.strictEqual(toasts[0].variant, "error")
    assert.strictEqual(toasts[0].title, "无法启动 OpenIDEA")

    console.log("OK")
    console.log("slot:", slotItem.at)
    console.log("label:", element.props.label)
    console.log("spawn:", calls[0].file, JSON.stringify(calls[0].args))
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
