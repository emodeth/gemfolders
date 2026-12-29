import { getCachedChats, saveCachedChats } from "./geminiChats"
import { extractChatId as extractRowChatId, getConversationRow, getGeminiUi } from "./geminiDom"
import { deleteChat, removeBookmark } from "./storage"

const extractChatId = (jslog: string | null): string | null => {
  if (!jslog) return null
  const match = jslog.match(/\["c_([^"]+)"/)
  return match ? match[1] : null
}

// The rewritten page's confirm button does not say which chat it deletes, so
// remember the chats when "Delete" is chosen: the one whose menu is open or,
// while selecting several chats, the selected rows.
let menuChatId: string | null = null
let chatsToDelete: string[] = []

const rememberChatsToDelete = (target: HTMLElement) => {
  const menuButton = target.closest(
    '[data-test-id="actions-menu-button"], [data-test-id="conversation-actions-menu-icon-button"]'
  )
  if (menuButton) {
    menuChatId = extractRowChatId(getConversationRow(menuButton) ?? menuButton)
    chatsToDelete = []
    return
  }

  const deleteButton = target.closest('[data-test-id="delete-button"]')
  if (deleteButton) {
    chatsToDelete =
      deleteButton.closest('[role="menu"]') && menuChatId ? [menuChatId] : []
    return
  }

  if (target.closest('[data-test-id="cancel-button"]')) chatsToDelete = []
}

const getSelectedChatIds = (): string[] =>
  Array.from(
    document.querySelectorAll(
      '[data-test-id="conversation"] [aria-pressed="true"][data-conversation-id]'
    )
  )
    .map((row) => extractRowChatId(row))
    .filter((id): id is string => Boolean(id))

export const setupDeleteHandler = () => {
  document.addEventListener(
    "click",
    async (e) => {
      const target = e.target as HTMLElement
      rememberChatsToDelete(target)
      const confirmButton = target.closest(
        'button[data-test-id="confirm-button"]'
      )

      if (confirmButton) {
        const jslog = confirmButton.getAttribute("jslog")
        const fromButton = extractChatId(jslog)
        const chatIds = fromButton
          ? [fromButton]
          : getGeminiUi() === "new"
            ? chatsToDelete.length > 0
              ? chatsToDelete
              : getSelectedChatIds()
            : []
        chatsToDelete = []

        for (const chatId of chatIds) {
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
            console.error(
              "[Gemini Folders] Error syncing chat deletion:",
              error
            )
          }
        }
      }
    },
    { capture: true }
  )
}
