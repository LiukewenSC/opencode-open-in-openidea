"use strict"

const plugin = require("@opencode/plugin")
const ui = require("@opencode/ui")
const { launchOpenIdea } = require("./launch")

module.exports = plugin.defineWindow((ctx) => {
  const I18n = ctx.GetService("I18n")
  const Toast = ctx.GetService("Toast")
  const Process = ctx.GetService("Process")

  ctx.AddSlot({
    id: "location-menu",
    at: "session.location.menu",
    render: (view, props) => {
      if (!props || !props.directory) return null
      const directory = props.directory
      const locale = I18n.Locale().id
      return view.Memo("open-in-openidea-row", `${locale}:${directory}`, () =>
        ui.row(
          {
            key: "open-in-openidea",
            w: "full",
            h: 28,
            px: 8,
            gap: 8,
            radius: 6,
            align: "center",
            hover: "surface-hover",
            press: "surface-press",
            onPress: () => launchOpenIdea(Process, Toast, I18n, directory),
          },
          [
            ui.icon("arrow-up-right", { size: 14, color: "text-weak" }),
            ui.text(I18n.T("menu.open"), { size: 13, color: "text-chrome" }),
          ]
        )
      )
    },
  })
})
