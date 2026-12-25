"use strict"

function parseShimExecutable(text) {
  if (typeof text !== "string") return null
  for (const part of text.split('"')) {
    const candidate = part.trim()
    if (candidate.toLowerCase().endsWith(".exe")) return candidate
  }
  return null
}

function joinWindows(dir, ...parts) {
  return dir.replace(/[\\/]+$/, "") + "\\" + parts.join("\\")
}

async function readShimExecutable(Process, shimPath) {
  const out = await Process.RunAsync({
    program: "cmd.exe",
    args: ["/d", "/c", "type", shimPath],
    timeout: 5,
  })
  if (!out || !out.ok) return null
  return parseShimExecutable(out.stdout)
}

async function resolveExecutable(Process) {
  const where = await Process.RunAsync({
    program: "where.exe",
    args: ["openidea"],
    timeout: 5,
  })
  if (where && where.ok) {
    const candidates = String(where.stdout || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
    for (const candidate of candidates) {
      const lower = candidate.toLowerCase()
      if (lower.endsWith(".exe")) return candidate
      if (lower.endsWith(".cmd") || lower.endsWith(".bat")) {
        const exe = await readShimExecutable(Process, candidate)
        if (exe) return exe
      }
    }
  }

  const local = await Process.RunAsync({
    program: "cmd.exe",
    args: ["/d", "/c", "echo", "%LOCALAPPDATA%"],
    timeout: 5,
  })
  if (local && local.ok) {
    const base = String(local.stdout || "").trim()
    if (base) {
      const shim = joinWindows(base, "OpenIDEA", "bin", "openidea.cmd")
      const exe = await readShimExecutable(Process, shim)
      if (exe) return exe
    }
  }

  throw new Error("OpenIDEA executable not found (checked PATH and default install location)")
}

async function launchOpenIdea(Process, Toast, I18n, directory) {
  try {
    const exe = await resolveExecutable(Process)
    const handle = Process.Spawn({
      program: exe,
      args: ["--open-recent", directory],
      detached: true,
    })
    handle.Exited.Once((exit) => {
      if (exit && exit.error) {
        Toast.Error(I18n.T("toast.failed"), exit.error)
      }
    })
  } catch (error) {
    const message = error && error.message ? error.message : String(error)
    Toast.Error(I18n.T("toast.failed"), message)
  }
}

module.exports = { parseShimExecutable, resolveExecutable, launchOpenIdea }
