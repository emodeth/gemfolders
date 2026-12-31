// What the user wants once they are signed in. It is stored because the sign-in
// link in an email can finish in another tab than the one that asked for it.
export const SIGN_IN_INTENT_KEY = "gemfolders-sign-in-intent"
// As long as the link in the email works.
const MAX_AGE_MS = 60 * 60 * 1000

export type CheckoutPlan = "lifetime" | "monthly"
export type SignInIntent =
  | { kind: "trial" }
  | { kind: "buy"; plan: CheckoutPlan }

export const saveSignInIntent = async (
  intent: SignInIntent,
  now = Date.now()
): Promise<void> => {
  await chrome.storage.local.set({ [SIGN_IN_INTENT_KEY]: { ...intent, at: now } })
}

export const clearSignInIntent = async (): Promise<void> => {
  await chrome.storage.local.remove(SIGN_IN_INTENT_KEY)
}

/** The stored intent, once; stale or malformed ones are dropped. */
export const consumeSignInIntent = async (
  now = Date.now()
): Promise<SignInIntent | null> => {
  const stored = (await chrome.storage.local.get([SIGN_IN_INTENT_KEY]))[
    SIGN_IN_INTENT_KEY
  ]
  if (stored === undefined) return null
  await clearSignInIntent()
  const { kind, plan, at } = (stored ?? {}) as Record<string, unknown>
  if (typeof at !== "number" || now - at >= MAX_AGE_MS) return null
  if (kind === "trial") return { kind }
  if (kind === "buy" && (plan === "lifetime" || plan === "monthly")) {
    return { kind, plan }
  }
  return null
}
