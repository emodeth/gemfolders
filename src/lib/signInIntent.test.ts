import {
  clearSignInIntent,
  consumeSignInIntent,
  saveSignInIntent,
  SIGN_IN_INTENT_KEY
} from "./signInIntent"

const store: Record<string, unknown> = {}
const HOUR = 60 * 60 * 1000

beforeEach(() => {
  delete store[SIGN_IN_INTENT_KEY]
  ;(globalThis as any).chrome = {
    storage: {
      local: {
        set: async (items: object) => void Object.assign(store, items),
        get: async (keys: string[]) =>
          Object.fromEntries(keys.filter((k) => k in store).map((k) => [k, store[k]])),
        remove: async (key: string) => void delete store[key]
      }
    }
  }
})

describe("sign-in intent", () => {
  it("is consumed exactly once", async () => {
    await saveSignInIntent({ kind: "trial" }, 1000)
    expect(await consumeSignInIntent(1000 + HOUR / 2)).toEqual({ kind: "trial" })
    expect(await consumeSignInIntent(1000 + HOUR / 2)).toBeNull()
  })

  it("keeps the chosen plan, and the last choice wins", async () => {
    await saveSignInIntent({ kind: "trial" }, 1000)
    await saveSignInIntent({ kind: "buy", plan: "monthly" }, 1000)
    expect(await consumeSignInIntent(1000)).toEqual({ kind: "buy", plan: "monthly" })
  })

  it("is gone after the user continues without an account", async () => {
    await saveSignInIntent({ kind: "trial" })
    await clearSignInIntent()
    expect(await consumeSignInIntent()).toBeNull()
  })

  it("drops stale and malformed intents", async () => {
    await saveSignInIntent({ kind: "trial" }, 1000)
    expect(await consumeSignInIntent(1000 + HOUR)).toBeNull()
    store[SIGN_IN_INTENT_KEY] = { kind: "buy", plan: "yearly", at: 1000 }
    expect(await consumeSignInIntent(1000)).toBeNull()
    store[SIGN_IN_INTENT_KEY] = null
    expect(await consumeSignInIntent(1000)).toBeNull()
    expect(store).toEqual({})
  })
})
