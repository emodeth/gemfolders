// The panel's state for this browser tab. Opening a chat from the panel loads
// a new page; without this the panel would close on every chat click.
const OPEN_KEY = "gemfolders-panel-open"
const TAB_KEY = "gemfolders-panel-tab"

const read = (key: string): string | null => {
  try {
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}

const write = (key: string, value: string | null) => {
  try {
    if (value === null) sessionStorage.removeItem(key)
    else sessionStorage.setItem(key, value)
  } catch {
    // Storage blocked: the panel just starts closed on the next page.
  }
}

export const wasPanelOpen = (): boolean => read(OPEN_KEY) === "1"
export const rememberPanelOpen = (open: boolean) => write(OPEN_KEY, open ? "1" : null)

export const getRememberedTab = (): string | null => read(TAB_KEY)
export const rememberTab = (tab: string) => write(TAB_KEY, tab)

export type TreeId = "panel" | "widget"
const openFoldersKey = (tree: TreeId) => `gemfolders-open-folders-${tree}`

export const getOpenFolders = (tree: TreeId): string[] => {
  try {
    const ids: unknown = JSON.parse(read(openFoldersKey(tree)) ?? "[]")
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : []
  } catch {
    return []
  }
}
export const rememberOpenFolders = (tree: TreeId, ids: string[]) =>
  write(openFoldersKey(tree), ids.length ? JSON.stringify(ids) : null)
