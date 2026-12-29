import { Plus, SquareSlash } from "lucide-react"
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { useModal } from "~context/ModalContext"
import { usePrompts } from "~context/PromptContext"
import { useTierLimits } from "~context/TierLimitsContext"
import {
  findPromptInput,
  isInsidePromptInput,
  probePromptBoxAnchor,
  watchDomAnchor
} from "~lib/geminiDom"
import { useI18n } from "~lib/i18n"
import { track } from "~lib/analytics"
import { captureSelection, insertTextIntoPromptBox } from "~lib/promptInsert"
import {
  formatPromptShortcut,
  isPromptPickerShortcut,
  isSlashTrigger,
  listPromptFolders,
  moveSelection,
  promptPreview,
  searchPrompts,
  type SavedPrompt
} from "~lib/prompts"
import { cn, toAnchorRect } from "~lib/utils"

import EmptyState from "./EmptyState"
import { Button } from "./ui/Button"
import { Input } from "./ui/Input"

/** Opens the extension sidebar on a given tab. */
export const SELECT_SIDEBAR_TAB_EVENT = "gemfolders-organizer-select-tab"

type Trigger = "shortcut" | "slash"

interface PickerState {
  trigger: Trigger
  target: HTMLElement | null
  range: Range | null
  rect: DOMRect | null
}

const PANEL_GAP = 8
const PANEL_MAX_HEIGHT = 404
// Five rows of 50px with 4px between them.
const LIST_MAX_HEIGHT = 266

export const panelPosition = (rect: DOMRect | null): React.CSSProperties => {
  const viewportW = globalThis.innerWidth || 1024
  const viewportH = globalThis.innerHeight || 768
  if (!rect || rect.width === 0) {
    const width = Math.min(560, viewportW - 32)
    const top = viewportH * 0.2
    return {
      left: (viewportW - width) / 2,
      top,
      width,
      maxHeight: Math.min(PANEL_MAX_HEIGHT, viewportH - top - 2 * PANEL_GAP)
    }
  }
  const width = Math.max(320, Math.min(rect.width, 760, viewportW - 32))
  const left = Math.max(16, Math.min(rect.left, viewportW - width - 16))
  // Above the prompt box when it fits there, else on the side with more room,
  // and never taller than that side.
  const above = rect.top - 2 * PANEL_GAP
  const below = viewportH - rect.bottom - 2 * PANEL_GAP
  return above >= PANEL_MAX_HEIGHT || above >= below
    ? {
        left,
        width,
        bottom: viewportH - rect.top + PANEL_GAP,
        maxHeight: Math.min(PANEL_MAX_HEIGHT, above)
      }
    : {
        left,
        width,
        top: rect.bottom + PANEL_GAP,
        maxHeight: Math.min(PANEL_MAX_HEIGHT, below)
      }
}

/** "↑↓ navigate" → the keys as key caps, then what they do. */
const KeyHint: React.FC<{ hint: string }> = ({ hint }) => {
  const [keys, ...label] = hint.split(" ")
  return (
    <span className="organizer-flex organizer-h-10 organizer-items-center organizer-gap-1.5">
      {(keys === "↑↓" ? [...keys] : [keys]).map((key) => (
        <kbd
          key={key}
          className="organizer-min-w-[18px] organizer-rounded organizer-bg-bg-input organizer-px-1 organizer-text-center organizer-font-sans organizer-text-[11px] organizer-font-medium organizer-leading-[18px] organizer-text-[var(--funnel-text)]">
          {key}
        </kbd>
      ))}
      {label.join(" ")}
    </span>
  )
}

interface PromptPickerPanelProps {
  prompts: SavedPrompt[]
  isLoading: boolean
  results: SavedPrompt[]
  folders: string[]
  folder: string | null
  query: string
  selected: number
  style: React.CSSProperties
  searchRef?: React.Ref<HTMLInputElement>
  listRef?: React.Ref<HTMLUListElement>
  onKeyDown?: (event: React.KeyboardEvent) => void
  onQueryChange: (value: string) => void
  onFolderChange: (folder: string | null) => void
  onSelect: (index: number) => void
  onInsert: (prompt: SavedPrompt) => void
  onCreate: (event: React.MouseEvent) => void
  onManage: () => void
}

// Clicking a button must not take the focus from the search field.
const keepFocus = (event: React.MouseEvent) => event.preventDefault()

/**
 * The picker itself, built like the panel's Prompts tab; PromptPicker decides
 * when and where it opens.
 */
export const PromptPickerPanel: React.FC<PromptPickerPanelProps> = ({
  prompts,
  isLoading,
  results,
  folders,
  folder,
  query,
  selected,
  style,
  searchRef,
  listRef,
  onKeyDown,
  onQueryChange,
  onFolderChange,
  onSelect,
  onInsert,
  onCreate,
  onManage
}) => {
  const { t } = useI18n()
  const listboxId = "gemfolders-prompt-picker-list"
  const isEmpty = !isLoading && prompts.length === 0

  return (
    <div
      role="dialog"
      aria-label={t("prompts")}
      className="organizer-fixed organizer-flex organizer-flex-col organizer-overflow-hidden organizer-rounded-2xl organizer-border organizer-border-border-subtle organizer-bg-bg-background organizer-text-text-primary organizer-shadow-popover"
      style={style}
      onKeyDown={onKeyDown}>
      <div className="organizer-flex organizer-shrink-0 organizer-items-center organizer-gap-2 organizer-px-3.5 organizer-pb-2.5 organizer-pt-3.5">
        <Input
          ref={searchRef}
          type="text"
          variant="ghost"
          size="sm"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={t("searchPrompts")}
          aria-label={t("searchPrompts")}
          role="combobox"
          aria-expanded="true"
          aria-controls={listboxId}
          aria-activedescendant={results[selected] ? `gf-prompt-${results[selected].id}` : undefined}
        />
        {!isEmpty && (
          <Button
            variant="icon"
            aria-label={t("newPrompt")}
            title={t("newPrompt")}
            onMouseDown={keepFocus}
            onClick={onCreate}
            className="organizer-shrink-0 organizer-text-text-secondary hover:organizer-text-text-folder-hover">
            <Plus size={16} />
          </Button>
        )}
      </div>

      {folders.length > 0 && (
        <div className="organizer-mb-2.5 organizer-flex organizer-max-h-[60px] organizer-shrink-0 organizer-flex-wrap organizer-gap-1 organizer-overflow-y-auto organizer-px-3.5">
          {[null, ...folders].map((name) => (
            <button
              type="button"
              key={name ?? ""}
              aria-pressed={folder === name}
              onMouseDown={keepFocus}
              onClick={() => onFolderChange(folder === name ? null : name)}
              className={cn(
                "organizer-h-7 organizer-max-w-full organizer-truncate organizer-rounded-full organizer-px-3 organizer-text-xs organizer-font-medium organizer-transition-colors",
                folder === name
                  ? "organizer-bg-[var(--bg-selected)] organizer-text-text-primary"
                  : "organizer-text-text-secondary hover:organizer-text-text-primary"
              )}>
              {name ?? t("allPrompts")}
            </button>
          ))}
        </div>
      )}

      {isEmpty ? (
        <EmptyState
          className="organizer-overflow-y-auto organizer-pb-6 organizer-pt-2"
          icon={<SquareSlash size={24} />}
          title={t("noPrompts")}
          description={t("promptHelp", { shortcut: formatPromptShortcut(isMac()) })}
          action={
            <Button
              variant="primary"
              onMouseDown={keepFocus}
              onClick={onCreate}
              className="organizer-flex organizer-items-center organizer-gap-1.5">
              <Plus size={14} />
              {t("newPrompt")}
            </Button>
          }
        />
      ) : (
        // As tall as the whole list, so the search field stays put while typing.
        <div
          className="organizer-min-h-0 organizer-px-3.5"
          style={{ height: isLoading ? 104 : Math.min(LIST_MAX_HEIGHT, prompts.length * 54 - 4) }}>
          {isLoading ? (
            <div className="organizer-flex organizer-h-full organizer-items-center organizer-justify-center">
              <div className="organizer-h-6 organizer-w-6 organizer-animate-spin organizer-rounded-full organizer-border-2 organizer-border-blue-500 organizer-border-t-transparent" />
            </div>
          ) : results.length === 0 ? (
            <p className="organizer-flex organizer-h-full organizer-items-center organizer-justify-center organizer-text-sm organizer-text-text-secondary">
              {t("noResults")}
            </p>
          ) : (
            <ul
              ref={listRef}
              id={listboxId}
              role="listbox"
              aria-label={t("prompts")}
              className="organizer-flex organizer-h-full organizer-flex-col organizer-gap-1 organizer-overflow-y-auto organizer-overflow-x-hidden">
              {results.map((prompt, index) => {
                const active = index === selected
                const muted = active
                  ? "organizer-text-[var(--funnel-text)]"
                  : "organizer-text-text-muted"
                return (
                  <li
                    key={prompt.id}
                    id={`gf-prompt-${prompt.id}`}
                    role="option"
                    aria-selected={active}
                    onMouseMove={() => {
                      if (!active) onSelect(index)
                    }}
                    onMouseDown={(event) => {
                      event.preventDefault()
                      onInsert(prompt)
                    }}
                    className={cn(
                      "organizer-flex organizer-h-[50px] organizer-shrink-0 organizer-cursor-pointer organizer-items-center organizer-gap-3 organizer-rounded-lg organizer-px-3",
                      active ? "organizer-bg-[var(--bg-selected)]" : "organizer-bg-bg-input"
                    )}>
                    <SquareSlash
                      size={16}
                      className="organizer-shrink-0 organizer-text-[var(--funnel-icon)]"
                    />
                    <span className="organizer-min-w-0 organizer-flex-1">
                      <span className="organizer-flex organizer-items-baseline organizer-gap-2">
                        <span className="organizer-min-w-0 organizer-flex-1 organizer-truncate organizer-text-sm organizer-font-semibold">
                          {prompt.title}
                        </span>
                        {prompt.folder && !folder && (
                          <span
                            className={`organizer-max-w-[140px] organizer-shrink-0 organizer-truncate organizer-text-xs ${muted}`}>
                            {prompt.folder}
                          </span>
                        )}
                      </span>
                      <span className={`organizer-block organizer-truncate organizer-text-xs ${muted}`}>
                        {promptPreview(prompt.text)}
                      </span>
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}

      {!isEmpty && (
        <div className="organizer-flex organizer-h-10 organizer-shrink-0 organizer-items-center organizer-justify-between organizer-gap-4 organizer-px-4 organizer-text-xs organizer-text-text-muted">
          {/* On a narrow panel, hints that do not fit wrap out of sight. */}
          <span className="organizer-flex organizer-h-10 organizer-min-w-0 organizer-flex-wrap organizer-gap-x-3.5 organizer-overflow-hidden">
            {t("promptPickerHint")
              .split(" · ")
              .map((hint) => (
                <KeyHint key={hint} hint={hint} />
              ))}
          </span>
          <button
            type="button"
            onClick={onManage}
            className="organizer-shrink-0 organizer-font-medium organizer-text-[var(--funnel-text)] hover:organizer-text-text-primary">
            {t("managePrompts")}
          </button>
        </div>
      )}
    </div>
  )
}

const isMac = () => /Mac|iPhone|iPad/i.test(globalThis.navigator?.platform || "")

const PromptPicker: React.FC = () => {
  const { prompts, isLoading } = usePrompts()
  const { onOpen } = useModal()
  const { canCreatePrompt, showPaywall } = useTierLimits()
  const [state, setState] = useState<PickerState | null>(null)
  const [query, setQuery] = useState("")
  const [folder, setFolder] = useState<string | null>(null)
  const [selected, setSelected] = useState(0)
  const searchRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const isOpen = state !== null
  const isOpenRef = useRef(false)
  isOpenRef.current = isOpen

  const folders = useMemo(() => listPromptFolders(prompts), [prompts])
  const results = useMemo(
    () =>
      searchPrompts(
        folder
          ? prompts.filter((p) => p.folder?.toLowerCase() === folder.toLowerCase())
          : prompts,
        query
      ),
    [prompts, folder, query]
  )

  useEffect(() => watchDomAnchor("prompt_box", probePromptBoxAnchor), [])

  const open = useCallback((trigger: Trigger) => {
    const target = findPromptInput()
    setQuery("")
    setFolder(null)
    setSelected(0)
    setState({
      trigger,
      target,
      range: captureSelection(target),
      // The whole box Gemini draws, not just the text field inside it.
      rect: (target?.closest("fieldset, form") ?? target)?.getBoundingClientRect() ?? null
    })
  }, [])

  const stateRef = useRef<PickerState | null>(null)
  stateRef.current = state

  const close = useCallback((options: { restoreSlash?: boolean } = {}) => {
    const current = stateRef.current
    setState(null)
    if (!current?.target?.isConnected) return
    // Give the "/" back when the picker was opened by typing it.
    if (options.restoreSlash && current.trigger === "slash") {
      insertTextIntoPromptBox(current.target, "/", current.range)
    } else {
      current.target.focus()
    }
  }, [])

  const insert = useCallback(
    (prompt: SavedPrompt | undefined) => {
      if (!prompt || !state) return
      const target = state.target?.isConnected ? state.target : findPromptInput()
      setState(null)
      if (target) {
        insertTextIntoPromptBox(target, prompt.text, state.range)
        track("prompt_inserted")
      }
    },
    [state]
  )

  // Triggers inside Gemini's page.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isOpenRef.current) return
      if (isPromptPickerShortcut(event)) {
        event.preventDefault()
        event.stopPropagation()
        open("shortcut")
        return
      }
      if (event.key !== "/" || !isInsidePromptInput(event.target)) return
      const input = findPromptInput()
      if (input && isSlashTrigger(event, input.textContent ?? "")) {
        event.preventDefault()
        event.stopPropagation()
        open("slash")
      }
    }
    document.addEventListener("keydown", handleKeyDown, true)
    return () => document.removeEventListener("keydown", handleKeyDown, true)
  }, [open])

  useEffect(() => {
    if (isOpen) searchRef.current?.focus()
  }, [isOpen])

  useEffect(() => {
    setSelected((current) => Math.min(current, Math.max(0, results.length - 1)))
  }, [results.length])

  useEffect(() => {
    const item = listRef.current?.children[selected] as HTMLElement | undefined
    item?.scrollIntoView?.({ block: "nearest" })
  }, [selected])

  if (!state) return null

  const handleKeyDown = (event: React.KeyboardEvent) => {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault()
        setSelected((current) => moveSelection(current, 1, results.length))
        break
      case "ArrowUp":
        event.preventDefault()
        setSelected((current) => moveSelection(current, -1, results.length))
        break
      case "Enter":
        // On a focused button Enter presses that button.
        if (event.target !== searchRef.current) break
        event.preventDefault()
        insert(results[selected])
        break
      case "Escape":
        event.preventDefault()
        close({ restoreSlash: true })
        break
      default:
    }
  }

  const create = (event: React.MouseEvent) => {
    const anchorRect = toAnchorRect(event.currentTarget)
    setState(null)
    if (canCreatePrompt()) onOpen("prompt", { anchorRect })
    else showPaywall("prompt limit")
  }

  const openManager = () => {
    setState(null)
    globalThis.dispatchEvent(new CustomEvent("gemfolders-organizer-open-sidebar"))
    globalThis.dispatchEvent(
      new CustomEvent(SELECT_SIDEBAR_TAB_EVENT, { detail: { tab: "prompts" } })
    )
  }

  // Keep the page's own shortcuts from reacting while the picker is focused.
  // This has to be React's handler: a native listener on the panel would stop
  // the keys before React sees them, and arrows, Enter and Esc would be dead.
  const keepFromPage = (event: React.KeyboardEvent) => event.stopPropagation()

  return (
    <div
      className="organizer-fixed organizer-inset-0"
      style={{ zIndex: 2147483600 }}
      onKeyDown={keepFromPage}
      onKeyUp={keepFromPage}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}>
      <PromptPickerPanel
        prompts={prompts}
        results={results}
        query={query}
        selected={selected}
        isLoading={isLoading && prompts.length === 0}
        folders={folders}
        folder={folder}
        style={panelPosition(state.rect)}
        searchRef={searchRef}
        listRef={listRef}
        onKeyDown={handleKeyDown}
        onQueryChange={(value) => {
          setQuery(value)
          setSelected(0)
        }}
        onFolderChange={(name) => {
          setFolder(name)
          setSelected(0)
        }}
        onSelect={setSelected}
        onInsert={insert}
        onCreate={create}
        onManage={openManager}
      />
    </div>
  )
}

export default PromptPicker
