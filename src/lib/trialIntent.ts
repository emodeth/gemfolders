// The welcome page can't sign in, start a trial or sell a plan itself. It
// leaves a note, and the Gemini tab continues once onboarding is done.
export const TRIAL_INTENT_KEY = "gemfolders-trial-intent"
const MAX_AGE_MS = 24 * 60 * 60 * 1000

export const requestTrial = async (now = Date.now()): Promise<void> => {
  await chrome.storage.local.set({ [TRIAL_INTENT_KEY]: now })
}

/** True once per request; stale requests are dropped. */
export const consumeTrialRequest = async (now = Date.now()): Promise<boolean> => {
  const stored = (await chrome.storage.local.get([TRIAL_INTENT_KEY]))[TRIAL_INTENT_KEY]
  if (typeof stored !== "number") return false
  await chrome.storage.local.remove(TRIAL_INTENT_KEY)
  return now - stored < MAX_AGE_MS
}

export const CHECKOUT_INTENT_KEY = "gemfolders-checkout-intent"
export type CheckoutPlan = "lifetime" | "monthly"

export const requestCheckout = async (plan: CheckoutPlan, now = Date.now()): Promise<void> => {
  await chrome.storage.local.set({ [CHECKOUT_INTENT_KEY]: { plan, at: now } })
}

/** The requested plan, once per request; stale or malformed requests are dropped. */
export const consumeCheckoutRequest = async (now = Date.now()): Promise<CheckoutPlan | null> => {
  const stored = (await chrome.storage.local.get([CHECKOUT_INTENT_KEY]))[CHECKOUT_INTENT_KEY]
  if (stored === undefined) return null
  await chrome.storage.local.remove(CHECKOUT_INTENT_KEY)
  const { plan, at } = (stored ?? {}) as { plan?: unknown; at?: unknown }
  if (plan !== "lifetime" && plan !== "monthly") return null
  return typeof at === "number" && now - at < MAX_AGE_MS ? plan : null
}
