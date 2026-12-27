"use client"

import {
  createFocusRecovery,
  createRovingFocus,
  definePrimitive,
} from "@ui-sdk/core"
import { createParts } from "@ui-sdk/react/primitive"

type HistoryNavigationController = {
  focusEdge: (edge: "first" | "last") => void
}

type HistoryNavigationOptions = {
  controller?: HistoryNavigationController
  searchInput: () => HTMLInputElement | null
}

type HistoryNavigationState = {
  focused: string | null
}

type HistoryChatLinkProps = {
  value: string
}

const historyNavigation = definePrimitive({
  name: "history-navigation",
  options: {
    controller: "value",
    searchInput: "callback",
  },
  state: (_options: HistoryNavigationOptions): HistoryNavigationState => ({
    focused: null,
  }),
  api: (context) => {
    const roving = createRovingFocus<
      HistoryNavigationState,
      HistoryChatLinkProps
    >(context, { slot: "link", key: "focused" })
    const recovery = createFocusRecovery<HistoryChatLinkProps>({
      fallback: () => roving.items()[0]?.el ?? context.options().searchInput(),
    })

    return {
      roving,
      recovery,
      focusEdge(edge: "first" | "last") {
        const items = roving.items()
        const item = edge === "first" ? items[0] : items.at(-1)
        if (item) roving.focus(item.key)
      },
      keydown(event: KeyboardEvent, element: HTMLElement) {
        if (
          event.target !== element ||
          event.isComposing ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey
        )
          return

        if (event.key === "ArrowUp" && roving.items()[0]?.el === element) {
          event.preventDefault()
          context.options().searchInput()?.focus()
          return
        }

        roving.keydown(event, element)
      },
    }
  },
  slots: (slot) => ({
    root: slot({}),
    link: slot<HistoryChatLinkProps>({
      props: { value: "string" },
      role: "link",
      focus: "roving",
      press: { none: "The native link handles activation and modifier keys." },
      keys: ["ArrowUp", "ArrowDown", "Home", "End"],
      attrs: (state, part) => ({
        tabindex: part.api.roving.tabIndex(state, part),
      }),
      on: {
        keydown: (event, { el, api }) => {
          if (el) api.keydown(event, el)
        },
      },
      bind: (element, part) => {
        const unbindRoving = part.api.roving.bind(element, part)
        const unbindRecovery = part.api.recovery.bind(element, part)
        return () => {
          unbindRoving()
          unbindRecovery()
        }
      },
    }),
  }),
  agent: { actions: ["focusEdge"] },
})

const { Root: HistoryNavigation, Link: HistoryChatLink } = createParts(
  historyNavigation,
  { root: "ul", link: "a" }
)

export { HistoryChatLink, HistoryNavigation, type HistoryNavigationController }
