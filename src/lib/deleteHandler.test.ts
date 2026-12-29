import { DELETE_SETTLE_MS, setupDeleteHandler } from "./deleteHandler"
import { deleteChat, removeBookmark } from "./storage"

jest.mock("./storage", () => ({
  deleteChat: jest.fn(async () => []),
  removeBookmark: jest.fn(async () => undefined)
}))
jest.mock("./geminiChats", () => ({
  getCachedChats: jest.fn(async () => []),
  saveCachedChats: jest.fn(async () => undefined)
}))
jest.mock("~lib/analytics", () => ({ track: jest.fn() }))

const row = (id: string, pressed?: boolean) => `
  <div data-test-id="conversation" id="row-${id}">
    ${
      pressed === undefined
        ? `<a href="/app/${id}" data-conversation-id="c_${id}">Chat</a>`
        : `<button aria-pressed="${pressed}" data-conversation-id="c_${id}">Chat</button>`
    }
    <button id="menu-${id}" data-test-id="actions-menu-button" aria-haspopup="menu" aria-expanded="false"></button>
  </div>`

const byId = (id: string) => document.getElementById(id)!

// Opened from the keyboard, the menu button never gets a click.
const openMenu = (buttonId: string) => {
  byId(buttonId).setAttribute("aria-expanded", "true")
  document.body.insertAdjacentHTML(
    "beforeend",
    '<div role="menu" id="menu"><div id="rename">Rename</div><div id="delete" data-test-id="delete-button">Delete</div></div>'
  )
}
const closeMenu = (buttonId: string) => {
  byId("menu").remove()
  byId(buttonId).setAttribute("aria-expanded", "false")
}
const openDialog = () =>
  document.body.insertAdjacentHTML(
    "beforeend",
    '<div role="dialog"><button data-test-id="cancel-button" id="cancel"></button><button data-test-id="confirm-button" id="confirm"></button></div>'
  )
const chooseDelete = (id: string) => {
  openMenu(`menu-${id}`)
  byId("delete").click()
  closeMenu(`menu-${id}`)
  openDialog()
}
const settle = () => jest.advanceTimersByTimeAsync(DELETE_SETTLE_MS)
const deleted = () => jest.mocked(deleteChat).mock.calls.map(([id]) => id)

beforeAll(() => setupDeleteHandler())

beforeEach(() => {
  jest.useFakeTimers()
  jest.clearAllMocks()
  document.body.innerHTML = `<div id="gemini-full-app-root">${row("a")}${row("b")}</div>`
})

afterEach(() => {
  jest.useRealTimers()
  document.body.click()
})

describe("deleting on the rewritten page", () => {
  it("removes the chat whose menu was open, once it is gone", async () => {
    chooseDelete("b")
    byId("confirm").click()
    byId("row-b").remove()
    expect(deleted()).toEqual([])
    await settle()
    expect(deleted()).toEqual(["b"])
    expect(removeBookmark).toHaveBeenCalledWith("b")
  })

  it("ignores a menu that was opened and closed before", async () => {
    byId("menu-a").click()
    openMenu("menu-a")
    closeMenu("menu-a")
    chooseDelete("b")
    byId("confirm").click()
    byId("row-b").remove()
    await settle()
    expect(deleted()).toEqual(["b"])
  })

  it("keeps the chat when Gemini could not delete it", async () => {
    chooseDelete("a")
    byId("confirm").click()
    await settle()
    expect(deleted()).toEqual([])
  })

  it.each([
    ["Escape", () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))],
    ["Cancel", () => byId("cancel").click()],
    ["a click outside", () => document.body.click()]
  ])("forgets the chat after %s", async (_name, dismiss) => {
    chooseDelete("a")
    dismiss()
    byId("row-a").remove()
    byId("confirm").click()
    await settle()
    expect(deleted()).toEqual([])
  })

  it("does nothing when the chat is not certain", async () => {
    byId("menu-a").setAttribute("aria-expanded", "true")
    chooseDelete("b")
    byId("confirm").click()
    byId("row-b").remove()
    await settle()
    expect(deleted()).toEqual([])
  })

  it("never removes selected chats after some other confirm", async () => {
    document.body.innerHTML = `<div id="gemini-full-app-root">${row("a", true)}${row("b", true)}</div>`
    openDialog()
    byId("confirm").click()
    byId("row-a").remove()
    await settle()
    expect(deleted()).toEqual([])
  })
})

it("still reads the chat from the button on the classic page", () => {
  document.body.innerHTML =
    '<button data-test-id="confirm-button" jslog=\'1;BardVeMetadataKey:[["c_abc",null]]\'></button>'
  document.querySelector("button")!.click()
  expect(deleted()).toEqual(["abc"])
})
