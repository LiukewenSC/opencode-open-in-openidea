"use strict"

const assert = require("node:assert")
const fs = require("node:fs")
const path = require("node:path")

const root = path.join(__dirname, "..")
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8")

function tomlValue(source, key) {
  const match = source.match(new RegExp("^" + key + "\\s*=\\s*(.+)$", "m"))
  assert.ok(match, "missing plugin.toml key: " + key)
  return JSON.parse(match[1].trim())
}

// --- Manifest and package metadata ---
const pkg = JSON.parse(read("package.json"))
assert.strictEqual(pkg.version, "0.2.0")
assert.strictEqual(pkg.exports["./gui-experimental"], "./gui/plugin.toml")
assert.ok(pkg.files.includes("gui"))
assert.ok(!pkg.files.includes("gui-experimental.cjs"))
assert.ok(!fs.existsSync(path.join(root, "gui-experimental.cjs")), "legacy bundle is removed")

const manifest = read("gui/plugin.toml")
assert.match(tomlValue(manifest, "id"), /^[a-z][a-z0-9-]{0,63}$/)
assert.strictEqual(tomlValue(manifest, "id"), "open-in-openidea")
assert.strictEqual(tomlValue(manifest, "name"), "Open in OpenIDEA")
assert.strictEqual(tomlValue(manifest, "version"), "0.2.0")
assert.match(tomlValue(manifest, "contract"), /^\d+\.\d+$/)
assert.strictEqual(tomlValue(manifest, "contract"), "1.15")
assert.deepStrictEqual(tomlValue(manifest, "os"), ["windows"])
assert.deepStrictEqual(tomlValue(manifest, "capabilities"), ["process"])
assert.strictEqual(tomlValue(manifest, "entry"), "init.js")
assert.ok(tomlValue(manifest, "description").length > 0)

// --- Locales ---
const localeKeys = ["menu.open", "toast.failed"]
const locales = {}
for (const lang of ["en", "zh", "zht"]) {
  const data = JSON.parse(read(`gui/locales/${lang}.json`))
  for (const key of localeKeys) {
    assert.strictEqual(typeof data[key], "string", `${lang}.${key} must be a string`)
    assert.ok(data[key].length > 0, `${lang}.${key} must not be empty`)
  }
  locales[lang] = data
}
assert.strictEqual(locales.en["menu.open"], "Open in OpenIDEA")
assert.strictEqual(locales.en["toast.failed"], "Could not start OpenIDEA")
assert.strictEqual(locales.zh["menu.open"], "在 OpenIDEA 中打开")
assert.strictEqual(locales.zh["toast.failed"], "无法启动 OpenIDEA")
assert.strictEqual(locales.zht["menu.open"], "在 OpenIDEA 中開啟")
assert.strictEqual(locales.zht["toast.failed"], "無法啟動 OpenIDEA")

// --- parseShimExecutable ---
const launch = require("../gui/launch.js")

const realShim = [
  "@echo off",
  "rem OpenIDEA command launcher v1",
  "setlocal DisableDelayedExpansion",
  'for /f "tokens=2 delims=:" %%c in (\'"%SystemRoot%\\System32\\chcp.com"\') do set "_openidea_codepage=%%c"',
  '"%SystemRoot%\\System32\\chcp.com" 65001 >nul',
  '"C:\\Java\\OpenIDEA\\openidea.exe" --cli %*',
  'set "_openidea_exit=%errorlevel%"',
  '"%SystemRoot%\\System32\\chcp.com" %_openidea_codepage% >nul',
  "exit /b %_openidea_exit%",
  "",
].join("\r\n")

assert.strictEqual(launch.parseShimExecutable(realShim), "C:\\Java\\OpenIDEA\\openidea.exe")
assert.strictEqual(
  launch.parseShimExecutable('@echo off\r\n"C:\\Program Files\\OpenIDEA\\bin\\openidea.exe" --cli %*\r\n'),
  "C:\\Program Files\\OpenIDEA\\bin\\openidea.exe"
)
assert.strictEqual(launch.parseShimExecutable('"C:\\Tools\\openidea.com" --cli %*'), null)
assert.strictEqual(launch.parseShimExecutable(""), null)

// --- Fake host helpers ---
function fakeProcess(handler) {
  const runs = []
  const spawns = []
  const handles = []
  return {
    runs,
    spawns,
    handles,
    Process: {
      RunAsync: async (spec) => {
        runs.push(spec)
        const result = handler ? handler(spec) : null
        if (result instanceof Error) throw result
        return result || { ok: false, stdout: "", stderr: "", timedOut: false }
      },
      Spawn: (spec) => {
        spawns.push(spec)
        const callbacks = []
        const handle = {
          Exited: {
            Once(callback) {
              callbacks.push(callback)
              return { Connected: true, Disconnect() {} }
            },
          },
          exit(exit) {
            for (const callback of callbacks) callback(exit)
          },
        }
        handles.push(handle)
        return handle
      },
    },
  }
}

const ok = (stdout) => ({ ok: true, code: 0, stdout, stderr: "", timedOut: false })
const fail = (error) => ({ ok: false, stdout: "", stderr: "", error, timedOut: false })

const uiStub = {
  row: (props, children) => ({ type: "row", props, children }),
  icon: (name, props) => ({ type: "icon", name, props }),
  text: (content, props) => ({ type: "text", content, props }),
}

function loadPluginModule(rel) {
  const code = read(rel)
  const mod = { exports: {} }
  const localRequire = (id) => {
    if (id === "@opencode/plugin") return { defineWindow: (setup) => setup }
    if (id === "@opencode/ui") return uiStub
    if (id === "./launch") return launch
    throw new Error("unexpected require: " + id)
  }
  Function("require", "module", "exports", code)(localRequire, mod, mod.exports)
  return mod.exports
}

function makeHost(options = {}) {
  const lang = options.lang || "zh"
  const fake = fakeProcess(options.processHandler)
  const slots = []
  const toasts = []
  const memoCalls = []
  const I18n = {
    Locale: () => ({ id: lang, tag: lang, name: lang, direction: "ltr" }),
    T: (key) => {
      const catalog = locales[lang] || locales.en
      return Object.prototype.hasOwnProperty.call(catalog, key) ? catalog[key] : key
    },
  }
  const Toast = { Error: (title, description) => toasts.push({ title, description }) }
  const services = { I18n, Toast, Process: fake.Process }
  const ctx = {
    GetService(name) {
      if (!services[name]) throw new Error("unknown service: " + name)
      return services[name]
    },
    AddSlot(spec) {
      slots.push(spec)
      return {}
    },
  }
  const setup = loadPluginModule("gui/init.js")
  assert.strictEqual(typeof setup, "function")
  setup(ctx)
  const view = {
    Memo(key, version, build) {
      memoCalls.push({ key, version })
      return build()
    },
  }
  return { lang, fake, slots, toasts, memoCalls, view, I18n }
}

;(async () => {
  // resolveExecutable: PATH hits .exe directly
  {
    const fake = fakeProcess((spec) => {
      if (spec.program === "where.exe") return ok("C:\\Tools\\OpenIDEA\\openidea.exe\r\n")
    })
    assert.strictEqual(await launch.resolveExecutable(fake.Process), "C:\\Tools\\OpenIDEA\\openidea.exe")
    assert.deepStrictEqual(fake.runs, [{ program: "where.exe", args: ["openidea"], timeout: 5 }])
  }

  // resolveExecutable: PATH hits a .cmd shim
  {
    const shimPath = "C:\\Users\\kewen\\AppData\\Local\\OpenIDEA\\bin\\openidea.cmd"
    const fake = fakeProcess((spec) => {
      if (spec.program === "where.exe") return ok(shimPath + "\r\n")
      if (spec.program === "cmd.exe" && spec.args[2] === "type") return ok(realShim)
    })
    assert.strictEqual(await launch.resolveExecutable(fake.Process), "C:\\Java\\OpenIDEA\\openidea.exe")
    assert.deepStrictEqual(fake.runs, [
      { program: "where.exe", args: ["openidea"], timeout: 5 },
      { program: "cmd.exe", args: ["/d", "/c", "type", shimPath], timeout: 5 },
    ])
  }

  // resolveExecutable: PATH misses, falls back to %LOCALAPPDATA%
  {
    const local = "C:\\Users\\Alice Smith\\AppData\\Local"
    const expectedShim = local + "\\OpenIDEA\\bin\\openidea.cmd"
    const fake = fakeProcess((spec) => {
      if (spec.program === "where.exe") return fail("not found")
      if (spec.program === "cmd.exe" && spec.args[2] === "echo") return ok(local + "\r\n")
      if (spec.program === "cmd.exe" && spec.args[2] === "type") {
        assert.strictEqual(spec.args[3], expectedShim)
        return ok(realShim)
      }
    })
    assert.strictEqual(await launch.resolveExecutable(fake.Process), "C:\\Java\\OpenIDEA\\openidea.exe")
    assert.deepStrictEqual(fake.runs, [
      { program: "where.exe", args: ["openidea"], timeout: 5 },
      { program: "cmd.exe", args: ["/d", "/c", "echo", "%LOCALAPPDATA%"], timeout: 5 },
      { program: "cmd.exe", args: ["/d", "/c", "type", expectedShim], timeout: 5 },
    ])
  }

  // resolveExecutable: nothing found
  {
    const fake = fakeProcess((spec) => {
      if (spec.program === "where.exe") return fail("not found")
      if (spec.program === "cmd.exe" && spec.args[2] === "echo") return ok("C:\\Users\\kewen\\AppData\\Local\r\n")
      if (spec.program === "cmd.exe" && spec.args[2] === "type") return fail("not found")
    })
    await assert.rejects(() => launch.resolveExecutable(fake.Process), /OpenIDEA executable not found/)
  }

  // launchOpenIdea: success and async spawn error
  {
    const fake = fakeProcess((spec) => {
      if (spec.program === "where.exe") return ok("C:\\Tools\\OpenIDEA\\openidea.exe\r\n")
    })
    const toasts = []
    const Toast = { Error: (title, description) => toasts.push({ title, description }) }
    const I18n = { T: (key) => key }
    const dir = "C:\\Users\\kewen\\Documents\\OpenCode\\workspace"
    await launch.launchOpenIdea(fake.Process, Toast, I18n, dir)
    assert.deepStrictEqual(fake.spawns, [
      { program: "C:\\Tools\\OpenIDEA\\openidea.exe", args: ["--open-recent", dir], detached: true },
    ])
    assert.strictEqual(toasts.length, 0)
    fake.handles[0].exit({ code: 1, error: "spawn boom", timedOut: false, killed: false })
    assert.deepStrictEqual(toasts, [{ title: "toast.failed", description: "spawn boom" }])
  }

  // launchOpenIdea: resolution failure shows localized toast and spawns nothing
  {
    const fake = fakeProcess((spec) => {
      if (spec.program === "where.exe") return fail("not found")
      if (spec.program === "cmd.exe" && spec.args[2] === "echo") return ok("C:\\Local\r\n")
      return fail("not found")
    })
    const toasts = []
    const Toast = { Error: (title, description) => toasts.push({ title, description }) }
    const I18n = { T: (key) => (key === "toast.failed" ? locales.zh["toast.failed"] : key) }
    await launch.launchOpenIdea(fake.Process, Toast, I18n, "C:\\work")
    assert.strictEqual(fake.spawns.length, 0)
    assert.strictEqual(toasts.length, 1)
    assert.strictEqual(toasts[0].title, "无法启动 OpenIDEA")
    assert.match(toasts[0].description, /OpenIDEA executable not found/)
  }

  // init.js: slot registration, empty directory, localized labels, fallback
  {
    const host = makeHost({ lang: "zh" })
    assert.strictEqual(host.slots.length, 1)
    const slot = host.slots[0]
    assert.strictEqual(slot.id, "location-menu")
    assert.strictEqual(slot.at, "session.location.menu")
    assert.strictEqual(typeof slot.render, "function")

    assert.strictEqual(slot.render(host.view, {}), null)
    assert.strictEqual(slot.render(host.view, { directory: "" }), null)

    const directory = "C:\\Users\\kewen\\Documents\\OpenCode\\workspace"
    const row = slot.render(host.view, { directory, shown: true })
    assert.strictEqual(row.type, "row")
    assert.strictEqual(row.props.key, "open-in-openidea")
    assert.strictEqual(row.props.w, "full")
    assert.strictEqual(row.props.hover, "surface-hover")
    assert.strictEqual(row.props.press, "surface-press")
    assert.strictEqual(typeof row.props.onPress, "function")
    assert.strictEqual(row.children[0].type, "icon")
    assert.strictEqual(row.children[0].name, "arrow-up-right")
    assert.strictEqual(row.children[1].type, "text")
    assert.strictEqual(row.children[1].content, "在 OpenIDEA 中打开")
    assert.strictEqual(host.memoCalls.length, 1)
    assert.strictEqual(host.memoCalls[0].key, "open-in-openidea-row")
    assert.strictEqual(host.memoCalls[0].version, "zh:" + directory)

    const labels = {
      en: "Open in OpenIDEA",
      zh: "在 OpenIDEA 中打开",
      zht: "在 OpenIDEA 中開啟",
      fr: "Open in OpenIDEA",
    }
    for (const [lang, label] of Object.entries(labels)) {
      const h = makeHost({ lang })
      const r = h.slots[0].render(h.view, { directory: "C:\\work" })
      assert.strictEqual(r.children[1].content, label, "label for " + lang)
    }
  }

  // init.js: full click flow through where.exe -> shim read -> detached spawn
  {
    const shimPath = "C:\\Users\\kewen\\AppData\\Local\\OpenIDEA\\bin\\openidea.cmd"
    const host = makeHost({
      lang: "zh",
      processHandler: (spec) => {
        if (spec.program === "where.exe") return ok(shimPath + "\r\n")
        if (spec.program === "cmd.exe" && spec.args[2] === "type") return ok(realShim)
      },
    })
    const directory = "C:\\Users\\kewen\\Documents\\OpenCode\\workspace"
    const row = host.slots[0].render(host.view, { directory, shown: true })
    await row.props.onPress()
    assert.deepStrictEqual(host.fake.runs, [
      { program: "where.exe", args: ["openidea"], timeout: 5 },
      { program: "cmd.exe", args: ["/d", "/c", "type", shimPath], timeout: 5 },
    ])
    assert.deepStrictEqual(host.fake.spawns, [
      { program: "C:\\Java\\OpenIDEA\\openidea.exe", args: ["--open-recent", directory], detached: true },
    ])
    assert.strictEqual(host.toasts.length, 0)
    host.fake.handles[0].exit({ code: 1, error: "spawn boom", timedOut: false, killed: false })
    assert.deepStrictEqual(host.toasts, [{ title: "无法启动 OpenIDEA", description: "spawn boom" }])
  }

  // init.js: resolution failure shows localized error toast
  {
    const host = makeHost({
      lang: "zht",
      processHandler: (spec) => {
        if (spec.program === "where.exe") return fail("not found")
        if (spec.program === "cmd.exe" && spec.args[2] === "echo") return ok("C:\\Local\r\n")
        return fail("not found")
      },
    })
    const row = host.slots[0].render(host.view, { directory: "C:\\work", shown: true })
    await row.props.onPress()
    assert.strictEqual(host.fake.spawns.length, 0)
    assert.strictEqual(host.toasts.length, 1)
    assert.strictEqual(host.toasts[0].title, "無法啟動 OpenIDEA")
    assert.match(host.toasts[0].description, /OpenIDEA executable not found/)
  }

  console.log("manifest + locales + shim parser + resolver + launcher + gui host OK")
})().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
