import type { OpenCheckoutMessage } from "~background"

import { toPaywallReason } from "./analyticsSchema"
import type { TranslationKey } from "./i18n"
import type { CheckoutPlan } from "./signInIntent"

export type FunnelStep =
  | "intro"
  | "whatsNew"
  | "offer"
  | "limit"
  | "signIn"
  | "email"
  | "sent"
  | "plans"
  | "paying"
  | "done"

/** Modal data of the funnel dialog; the whole state lives in the modal context. */
export interface FunnelData {
  step: FunnelStep
  /** What opened it, when a limit did. */
  reason?: string
  intent?: "trial" | "buy"
  plan?: CheckoutPlan
  /** Steps "Back" returns to. */
  stack?: FunnelStep[]
  /** The account that signed in already had Pro. */
  already?: boolean
}

/**
 * The left folder section has its own modal host. Signing in continues in the
 * main one, so the funnel always opens there.
 */
export const OPEN_FUNNEL_EVENT = "gemfolders-open-funnel"
/** Asks the left folder section to open its "new folder" field. */
export const CREATE_FOLDER_EVENT = "gemfolders-create-folder"

type Translate = (
  key: TranslationKey,
  vars?: Record<string, string | number>
) => string

/** Heading of the limit step for someone without an account. */
export function limitTitle(
  t: Translate,
  rawReason: unknown,
  limits: { maxFolders: number; maxBookmarks: number; maxPrompts: number }
): string {
  switch (toPaywallReason(rawReason)) {
    case "folder_limit":
      return t("funnelLimitFolders", { count: limits.maxFolders })
    case "bookmark_limit":
      return t("funnelLimitBookmarks", { count: limits.maxBookmarks })
    case "prompt_limit":
      return t("funnelLimitPrompts", { count: limits.maxPrompts })
    case "subfolder_limit":
      return t("funnelLimitSubfolders")
    default:
      return t("funnelLimitFeature")
  }
}

/** Opens the checkout in a new tab; false when that was not possible. */
export async function openCheckoutTab(plan: CheckoutPlan): Promise<boolean> {
  try {
    const message: OpenCheckoutMessage = { type: "OPEN_CHECKOUT", plan }
    return (await chrome.runtime.sendMessage(message))?.success === true
  } catch {
    return false
  }
}
