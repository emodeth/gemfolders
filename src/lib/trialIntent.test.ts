import {
  CHECKOUT_INTENT_KEY,
  consumeCheckoutRequest,
  consumeTrialRequest,
  requestCheckout,
  requestTrial,
  TRIAL_INTENT_KEY
} from "./trialIntent"

const store: Record<string, unknown> = {}
const HOUR = 60 * 60 * 1000

beforeEach(() => {
  delete store[TRIAL_INTENT_KEY]
  delete store[CHECKOUT_INTENT_KEY]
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

describe("trial request", () => {
  it("is consumed exactly once", async () => {
    await requestTrial(1000)
    expect(await consumeTrialRequest(1000 + HOUR)).toBe(true)
    expect(await consumeTrialRequest(1000 + HOUR)).toBe(false)
  })

  it("drops requests older than a day", async () => {
    await requestTrial(1000)
    expect(await consumeTrialRequest(1000 + 25 * HOUR)).toBe(false)
    expect(store).toEqual({})
  })

  it("does nothing when the trial was not requested", async () => {
    expect(await consumeTrialRequest()).toBe(false)
  })
})

describe("checkout request", () => {
  it("returns the plan exactly once", async () => {
    await requestCheckout("monthly", 1000)
    expect(await consumeCheckoutRequest(1000 + HOUR)).toBe("monthly")
    expect(await consumeCheckoutRequest(1000 + HOUR)).toBeNull()
  })

  it("drops stale and malformed requests", async () => {
    await requestCheckout("lifetime", 1000)
    expect(await consumeCheckoutRequest(1000 + 25 * HOUR)).toBeNull()
    store[CHECKOUT_INTENT_KEY] = { plan: "yearly", at: 1000 }
    expect(await consumeCheckoutRequest(1000)).toBeNull()
    expect(store).toEqual({})
  })
})
