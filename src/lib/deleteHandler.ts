import { getCachedChats, saveCachedChats } from "./geminiChats"
import { extractChatId as extractRowChatId, getConversationRow, getGeminiUi } from "./geminiDom"
import { deleteChat, removeBookmark } from "./storage"

const extractChatId = (jslog: string | null): string | null => {
  if (!jslog) return null
  const match = jslog.match(/\["c_([^"]+)"/)
  return match ? match[1] : null
}

// The rewritten page's confirm button does not say which chat it deletes. The
// chat is read from the menu that is open when "Delete" is chosen, and dropped
// as soon as anything but the confirm button is used. If the chat is not
// certain, nothing is removed: a leftover entry is better than a lost one.
let pendingChatId: string | null = null

/** How long a chat has to stay gone; Gemini puts it back if deleting fails. */
export const DELETE_SETTLE_MS = 5000

const getOpenMenuChatId = (): string | null => {
  const open = document.querySelectorAll(
    '[aria-haspopup="menu"][aria-expanded="true"]'
  )
  if (open.length !== 1) return null
  return extractRowChatId(getConversationRow(open[0]) ?? open[0])
}

const isChatListed = (chatId: string): boolean =>
  Array.from(document.querySelectorAll("[data-conversation-id]")).some(
    (element) =>
      element.closest('[data-test-id="conversation"]') !== null &&
      extractRowChatId(element) === chatId
  )

const removeDeletedChat = async (chatId: string): Promise<void> => {
  try {
    const updatedFolders = await deleteChat(chatId)
    await removeBookmark(chatId)

    globalThis.dispatchEvent(
      new CustomEvent("gemfolders-folders-updated", {
        detail: {
          folders: updatedFolders,
          sourceInstanceId: "delete-handler"
        }
      })
    )

    globalThis.dispatchEvent(
      new CustomEvent("gemfolders-bookmark-changed", {
        detail: {
          action: "deleted",
          chatId
        }
      })
    )

    const cached = await getCachedChats()
    const newCached = cached.filter((c) => c.id !== chatId)

    if (cached.length !== newCached.length) {
      await saveCachedChats(newCached)
    }
  } catch (error) {
    console.error("[Gemini Folders] Error syncing chat deletion:", error)
  }
}

const handleClick = (event: Event) => {
  const target = event.target as HTMLElement
  const confirmButton = target.closest('button[data-test-id="confirm-button"]')

  if (getGeminiUi() !== "new") {
    const chatId = extractChatId(confirmButton?.getAttribute("jslog") ?? null)
    if (chatId) void removeDeletedChat(chatId)
    return
  }

  const chatId = pendingChatId
  pendingChatId = null
  if (confirmButton) {
    if (!chatId) return
    setTimeout(() => {
      if (!isChatListed(chatId)) void removeDeletedChat(chatId)
    }, DELETE_SETTLE_MS)
  } else if (
    target.closest('[role="menu"]') &&
    target.closest('[data-test-id="delete-button"]')
  ) {
    pendingChatId = getOpenMenuChatId()
  }
}

export const setupDeleteHandler = () => {
  document.addEventListener("click", handleClick, { capture: true })
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape") pendingChatId = null
    },
    { capture: true }
  )
}
