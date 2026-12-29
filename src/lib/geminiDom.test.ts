import { track } from "~lib/analytics"

import { DOM_SELECTOR_KEYS, sanitizeProps } from "./analyticsSchema"
import {
  DOM_ANCHOR_TIMEOUT_MS,
  extractChatId,
  extractChatTitle,
  findConversationActionsContainer,
  findFolderWidgetInjectionPoint,
  findNativeMenuPanel,
  GEMINI_SELECTORS,
  probeConversationListAnchor,
  probeFolderWidgetAnchor,
  probeSidebarActionsAnchor,
  queryConversationElements,
  resetDomInjectionReports,
  watchDomAnchor
} from "./geminiDom"

jest.mock("~lib/analytics", () => ({ track: jest.fn() }))

describe("findFolderWidgetInjectionPoint", () => {
  afterEach(() => {
    document.body.replaceChildren()
  })

  it("uses the start of recents as the stable sidebar boundary", () => {
    document.body.innerHTML = `
      <side-navigation>
        <expandable-section data-test-id="notebooks-expandable-section" storagekey="notebooks">
          <a href="/notebook/one">Notebook</a>
        </expandable-section>
        <div class="section-divider"></div>
        <expandable-section id="recents" data-test-id="chats-expandable-section" storagekey="chats">
          <div data-test-id="expandable-section-content">
            <div class="expandable-section-content-inner">
              <div class="chat-history">
                <div class="chat-history-list"></div>
              </div>
            </div>
          </div>
        </expandable-section>
      </side-navigation>
    `

    const recents = document.getElementById("recents")
    expect(findFolderWidgetInjectionPoint()).toEqual({
      element: recents,
      position: "before"
    })
  })

  it("finds recents in the side-navigation-v2 layout", () => {
    document.body.innerHTML = `
      <side-navigation-v2>
        <bard-sidenav-container>
          <bard-sidenav role="region">
            <side-navigation-content>
              <div data-test-id="overflow-container">
                <div class="top-action-list">
                  <mat-nav-list role="navigation">
                    <gem-nav-list-item data-test-id="reset-button">
                      <a href="/app">New chat</a>
                    </gem-nav-list-item>
                  </mat-nav-list>
                </div>
                <infinite-scroller>
                  <mat-nav-list role="navigation">
                    <gem-nav-list-item><a href="/images">Images</a></gem-nav-list-item>
                  </mat-nav-list>
                  <div id="recents" class="chat-history">
                    <div class="chat-history-list">
                      <a data-test-id="conversation" href="/app/abc123">Chat</a>
                    </div>
                  </div>
                </infinite-scroller>
              </div>
            </side-navigation-content>
          </bard-sidenav>
          <bard-sidenav-content></bard-sidenav-content>
        </bard-sidenav-container>
      </side-navigation-v2>
    `

    const recents = document.getElementById("recents")
    expect(findFolderWidgetInjectionPoint()).toEqual({
      element: recents,
      position: "before"
    })
    expect(queryConversationElements()).toHaveLength(1)
  })

  it("falls back to the last notebook item instead of the sidebar layout", () => {
    document.body.innerHTML = `
      <side-navigation>
        <div class="sidebar-layout">
          <section class="notebook-area">
            <gem-nav-list-item id="notebook-one">
              <a href="/notebook/one">Notebook one</a>
            </gem-nav-list-item>
            <gem-nav-list-item id="notebook-two">
              <a href="/notebook/two">Notebook two</a>
            </gem-nav-list-item>
          </section>
          <footer class="account-footer">Account</footer>
        </div>
      </side-navigation>
    `

    const lastNotebook = document.getElementById("notebook-two")
    expect(findFolderWidgetInjectionPoint()).toEqual({
      element: lastNotebook,
      position: "after"
    })
  })

  it("waits when only a transient Gems control has rendered", () => {
    document.body.innerHTML = `
      <side-navigation>
        <div data-test-id="gems-chip">Gems</div>
      </side-navigation>
    `

    expect(findFolderWidgetInjectionPoint()).toBeNull()
  })
})

describe("DOM breakage alarm", () => {
  const trackMock = track as jest.MockedFunction<typeof track>
  const healthySidebar = `
    <side-navigation>
      <expandable-section id="recents" data-test-id="chats-expandable-section" storagekey="chats">
        <div class="chat-history-list"></div>
      </expandable-section>
    </side-navigation>
  `

  let sidebarWidth = 288

  beforeEach(() => {
    jest.useFakeTimers()
    trackMock.mockClear()
    sidebarWidth = 288
    jest
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockImplementation(() => ({ width: sidebarWidth, height: 800 }) as DOMRect)
    resetDomInjectionReports()
  })

  afterEach(() => {
    jest.restoreAllMocks()
    window.history.replaceState(null, "", "/")
    jest.useRealTimers()
    document.body.replaceChildren()
  })

  const failureEvents = () =>
    trackMock.mock.calls.filter(([event]) => event === "dom_injection_failed")

  it("reports a broken anchor exactly once, even when checked repeatedly", () => {
    document.body.innerHTML = `<div class="some-new-gemini-layout"></div>`

    watchDomAnchor("folder_widget", probeFolderWidgetAnchor)
    watchDomAnchor("folder_widget", probeFolderWidgetAnchor)
    jest.advanceTimersByTime(DOM_ANCHOR_TIMEOUT_MS + 1)
    watchDomAnchor("folder_widget", probeFolderWidgetAnchor)
    jest.advanceTimersByTime(DOM_ANCHOR_TIMEOUT_MS * 3)

    expect(failureEvents()).toEqual([
      [
        "dom_injection_failed",
        { component: "folder_widget", selector_key: "SIDE_NAV", gemini_ui: "classic" }
      ]
    ])
  })

  it("still reports the rewritten Gemini page, and names it", () => {
    document.body.innerHTML = `<div id="gemini-full-app-root"><nav></nav></div>`

    watchDomAnchor("folder_widget", probeFolderWidgetAnchor)
    jest.advanceTimersByTime(DOM_ANCHOR_TIMEOUT_MS)

    expect(failureEvents()[0]?.[1]).toMatchObject({ gemini_ui: "new" })
  })

  it("does not report before the timeout has elapsed", () => {
    document.body.innerHTML = `<div></div>`

    watchDomAnchor("conversation_list", probeConversationListAnchor)
    jest.advanceTimersByTime(DOM_ANCHOR_TIMEOUT_MS - 1)

    expect(failureEvents()).toHaveLength(0)
  })

  it("names the missing inner anchor when the sidebar exists", () => {
    document.body.innerHTML = `<side-navigation><div></div></side-navigation>`

    watchDomAnchor("conversation_list", probeConversationListAnchor)
    jest.advanceTimersByTime(DOM_ANCHOR_TIMEOUT_MS)

    expect(failureEvents()).toEqual([
      [
        "dom_injection_failed",
        { component: "conversation_list", selector_key: "CONVERSATIONS_LIST", gemini_ui: "classic" }
      ]
    ])
  })

  it("stays quiet in a narrow window, where the sidebar may not exist", () => {
    jest.replaceProperty(window, "innerWidth", 620)
    document.body.innerHTML = `<div></div>`

    watchDomAnchor("folder_widget", probeFolderWidgetAnchor)
    watchDomAnchor("conversation_list", probeConversationListAnchor)
    jest.advanceTimersByTime(DOM_ANCHOR_TIMEOUT_MS * 2)

    expect(failureEvents()).toHaveLength(0)
  })

  it("stays quiet while the sidebar is closed", () => {
    document.body.innerHTML = `<side-navigation-content></side-navigation-content>`
    sidebarWidth = 0

    watchDomAnchor("folder_widget", probeFolderWidgetAnchor)
    watchDomAnchor("conversation_list", probeConversationListAnchor)
    jest.advanceTimersByTime(DOM_ANCHOR_TIMEOUT_MS * 2)

    expect(failureEvents()).toHaveLength(0)
  })

  it("stays quiet on shared chats, which have no chat list", () => {
    window.history.replaceState(null, "", "/share/abc123")
    document.body.innerHTML = `<side-navigation-v2></side-navigation-v2>`

    watchDomAnchor("folder_widget", probeFolderWidgetAnchor)
    watchDomAnchor("conversation_list", probeConversationListAnchor)
    jest.advanceTimersByTime(DOM_ANCHOR_TIMEOUT_MS * 2)

    expect(failureEvents()).toHaveLength(0)
  })

  it("stays quiet in a background tab", () => {
    jest.spyOn(document, "visibilityState", "get").mockReturnValue("hidden")
    document.body.innerHTML = `<div></div>`

    watchDomAnchor("folder_widget", probeFolderWidgetAnchor)
    jest.advanceTimersByTime(DOM_ANCHOR_TIMEOUT_MS * 2)

    expect(failureEvents()).toHaveLength(0)
  })

  it("reports a tab opened in the background once it has been looked at", () => {
    const state = jest.spyOn(document, "visibilityState", "get").mockReturnValue("hidden")
    document.body.innerHTML = `<div></div>`
    watchDomAnchor("folder_widget", probeFolderWidgetAnchor)
    jest.advanceTimersByTime(DOM_ANCHOR_TIMEOUT_MS * 3 - 1)

    state.mockReturnValue("visible")
    jest.advanceTimersByTime(1)
    expect(failureEvents()).toHaveLength(0)
    jest.advanceTimersByTime(DOM_ANCHOR_TIMEOUT_MS)
    expect(failureEvents()).toHaveLength(1)
  })

  it("sends nothing when the anchor is present", () => {
    document.body.innerHTML = healthySidebar

    watchDomAnchor("folder_widget", probeFolderWidgetAnchor)
    watchDomAnchor("conversation_list", probeConversationListAnchor)
    watchDomAnchor("sidebar_actions", probeSidebarActionsAnchor)
    jest.advanceTimersByTime(DOM_ANCHOR_TIMEOUT_MS * 2)

    expect(failureEvents()).toHaveLength(0)
  })

  it("sends nothing when the anchor appears late but within the window", () => {
    document.body.innerHTML = `<div></div>`

    watchDomAnchor("folder_widget", probeFolderWidgetAnchor)
    jest.advanceTimersByTime(DOM_ANCHOR_TIMEOUT_MS / 2)
    document.body.innerHTML = healthySidebar
    jest.advanceTimersByTime(DOM_ANCHOR_TIMEOUT_MS)

    expect(failureEvents()).toHaveLength(0)
  })

  it("reports chat rows that lost their actions container", () => {
    document.body.innerHTML = `
      <side-navigation>
        <div class="chat-history-list">
          <div data-test-id="conversation"><a href="/app/abc">Private title</a></div>
        </div>
      </side-navigation>
    `
    watchDomAnchor("sidebar_actions", probeSidebarActionsAnchor)
    jest.advanceTimersByTime(DOM_ANCHOR_TIMEOUT_MS)

    expect(failureEvents()).toEqual([
      [
        "dom_injection_failed",
        { component: "sidebar_actions", selector_key: "CHAT_ACTIONS_MENU", gemini_ui: "classic" }
      ]
    ])
    expect(JSON.stringify(trackMock.mock.calls)).not.toContain("Private title")
  })

  it("never lets a throwing probe crash the watcher", () => {
    const probe = jest.fn((): null => {
      throw new Error("boom")
    })

    expect(() => {
      watchDomAnchor("prompt_box", probe)
      jest.advanceTimersByTime(DOM_ANCHOR_TIMEOUT_MS * 2)
    }).not.toThrow()
    expect(failureEvents()).toHaveLength(0)
  })

  it("only uses selector keys that survive sanitizeProps", () => {
    for (const key of Object.keys(GEMINI_SELECTORS)) {
      expect(DOM_SELECTOR_KEYS).toContain(key)
      expect(sanitizeProps({ selector_key: key })).toEqual({ selector_key: key })
    }
  })
})

describe("Gemini's rewritten page", () => {
  const row = (id: string, title: string) => `
    <div data-test-id="conversation">
      <a href="/app/${id}" data-conversation-id="c_${id}">
        <span data-test-id="conversation-title"><bdi>${title}</bdi></span>
      </a>
      <div><button data-test-id="actions-menu-button" aria-haspopup="menu"></button></div>
    </div>`
  const section = (id: string, content: string) => `
    <div id="${id}" style="display: grid"><div><section>
      <button aria-expanded="true"></button><div>${content}</div>
    </section></div></div>`
  const page = (chats: string) => {
    document.body.innerHTML = `
      <div id="gemini-full-app-root"><aside data-test-id="side-nav"><nav>
        <div>${section("notebooks", '<a href="/notebook/one">Notebook</a>')}${section("chats", chats)}</div>
      </nav></aside></div>`
  }

  afterEach(() => {
    document.body.replaceChildren()
  })

  it("puts folders before the chats section, with or without chats", () => {
    for (const chats of [row("abc", "Trip plan"), ""]) {
      page(chats)
      expect(findFolderWidgetInjectionPoint()).toEqual({
        element: document.getElementById("chats"),
        position: "before"
      })
      expect(probeFolderWidgetAnchor()).toBeNull()
    }
  })

  it("reads the id, title and menu button of a chat row", () => {
    page(row("abc", "Trip plan"))
    const [chat, ...rest] = queryConversationElements()
    expect(rest).toHaveLength(0)
    expect(extractChatId(chat)).toBe("abc")
    expect(extractChatTitle(chat)).toBe("Trip plan")
    expect(findConversationActionsContainer(chat)?.dataset.testId).toBe(
      "actions-menu-button"
    )
  })

  it("reads the id of a row that is a button while selecting chats", () => {
    page(
      '<div data-test-id="conversation"><button aria-pressed="true" data-conversation-id="c_abc">Trip plan</button></div>'
    )
    expect(extractChatId(queryConversationElements()[0])).toBe("abc")
  })

  it("recognises the open chat menu", () => {
    page(row("abc", "Trip plan"))
    expect(findNativeMenuPanel()).toBeNull()
    const menu = document.createElement("div")
    menu.setAttribute("role", "menu")
    menu.getBoundingClientRect = () => ({ width: 200, height: 200 }) as DOMRect
    document.body.append(menu)
    expect(findNativeMenuPanel()).toBe(menu)
  })
})
