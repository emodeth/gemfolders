import {
  identifyUser,
  initAnalyticsBackground,
  trackBackground
} from "~lib/analyticsBackground"
import { detectBrowser, supportsChromeAuthToken } from "~lib/browser"
import { ACTIVE_DISCOUNT_CODE } from "~lib/featureFlags"
import { handleInstalled, refreshUninstallUrl } from "~lib/installFlow"
import { saveSignInIntent } from "~lib/signInIntent"
import { supabase } from "~lib/supabase"
import {
  buildGoogleAuthUrl,
  createState,
  GOOGLE_WEB_AUTH_NOT_CONFIGURED,
  parseAuthRedirect
} from "~lib/webAuthFlow"
import {
  alreadyHasPlan,
  buildCheckoutUrl,
  POLAR_CHECKOUT_LINKS
} from "~types/subscription"

export type GoogleAuthMessage = {
  type: "GOOGLE_SIGN_IN"
}

export type OpenCheckoutMessage = {
  type: "OPEN_CHECKOUT"
  plan: "lifetime" | "monthly"
}

export type GoogleAuthResponse = {
  success: boolean
  error?: string
  email?: string
}

const SUPABASE_URL = process.env.PLASMO_PUBLIC_SUPABASE_URL
const GOOGLE_AUTH_FUNCTION_URL = `${SUPABASE_URL}/functions/v1/google-auth`
// "Web application" OAuth client used by launchWebAuthFlow on Edge/Firefox.
// The Chrome-type client in manifest.oauth2 only works with getAuthToken.
const GOOGLE_WEB_CLIENT_ID = process.env.PLASMO_PUBLIC_GOOGLE_WEB_CLIENT_ID || ""

initAnalyticsBackground()

chrome.runtime.onInstalled.addListener((details) => {
  void handleInstalled(details)
})

// Refresh the uninstall URL on every service-worker start so the
// days-since-install value stays roughly current.
void refreshUninstallUrl()

// Sign in With Google

chrome.runtime.onMessage.addListener(
  (message: GoogleAuthMessage | OpenCheckoutMessage, _sender, sendResponse) => {
    if (message.type === "OPEN_CHECKOUT") {
      openCheckout(message.plan)
        .then((opened) => sendResponse({ success: opened }))
        .catch(() => sendResponse({ success: false }))
      return true
    }
    if (message.type === "GOOGLE_SIGN_IN") {
      handleGoogleSignIn()
        .then((result) => {
          sendResponse(result)
        })
        .catch((error) => {
          sendResponse({ success: false, error: error.message })
        })
      return true
    }
  }
)

/**
 * Opens the Polar checkout for the signed-in user. Done here because the page
 * may no longer open tabs once the click is a whole sign-in ago.
 */
async function openCheckout(plan: "lifetime" | "monthly"): Promise<boolean> {
  const { data } = await supabase.auth.getSession()
  const user = data.session?.user
  if (!user?.email) return false
  await chrome.tabs.create({
    url: buildCheckoutUrl(POLAR_CHECKOUT_LINKS[plan], user, ACTIVE_DISCOUNT_CODE)
  })
  return true
}

/**
 * True when the signed-in user has this plan, or when that could not be read:
 * they may have paid already, so the checkout must not open right away.
 */
async function mayHavePlan(plan: "lifetime" | "monthly"): Promise<boolean> {
  const { data } = await supabase.auth.getSession()
  const userId = data.session?.user?.id
  if (!userId) return false
  const { data: access, error } = await supabase
    .from("user_access")
    .select("access_status, current_period_end")
    .eq("user_id", userId)
    .maybeSingle()
  return error !== null || alreadyHasPlan(access, plan)
}

async function handleGoogleSignIn(): Promise<GoogleAuthResponse> {
  try {
    const useChromeToken =
      supportsChromeAuthToken(detectBrowser()) &&
      typeof chrome.identity?.getAuthToken === "function"

    if (!useChromeToken && !GOOGLE_WEB_CLIENT_ID) {
      return { success: false, error: GOOGLE_WEB_AUTH_NOT_CONFIGURED }
    }

    const accessToken = useChromeToken
      ? await getAuthToken()
      : await getWebAuthFlowToken()

    if (!accessToken) {
      return {
        success: false,
        error: "Failed to get Google authentication token"
      }
    }

    const response = await fetch(GOOGLE_AUTH_FUNCTION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ access_token: accessToken })
    })

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      return {
        success: false,
        error: errorData.error || "Failed to authenticate with Google"
      }
    }

    const { token_hash, type, email } = await response.json()

    if (!token_hash) {
      return {
        success: false,
        error: "Failed to get authentication token"
      }
    }

    const { error: verifyError } = await supabase.auth.verifyOtp({
      token_hash,
      type: type || "magiclink"
    })

    if (verifyError) {
      console.error("Verify OTP error:", verifyError)
      return {
        success: false,
        error: verifyError.message
      }
    }

    const { data: signedIn } = await supabase.auth.getSession()
    if (signedIn.session?.user) {
      await identifyUser(signedIn.session.user.id)
      await trackBackground("signed_in", { method: "google" })
    }

    return {
      success: true,
      email
    }
  } catch (error) {
    console.error("Google sign-in error:", error)
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Unknown error during Google sign-in"
    }
  }
}

function getAuthToken(): Promise<string | null> {
  return new Promise((resolve) => {
    chrome.identity.getAuthToken({ interactive: true }, (token) => {
      if (chrome.runtime.lastError) {
        console.error("Chrome identity error:", chrome.runtime.lastError)
        resolve(null)
        return
      }
      resolve(token || null)
    })
  })
}

type IdentityApi = Pick<
  typeof chrome.identity,
  "launchWebAuthFlow" | "getRedirectURL"
>

// Firefox exposes the promise-based API on `browser`; Chrome/Edge MV3 return
// a promise from chrome.identity.launchWebAuthFlow when no callback is given.
const identityApi = (): IdentityApi | undefined =>
  (globalThis as { browser?: { identity?: IdentityApi } }).browser?.identity ??
  chrome.identity

async function getWebAuthFlowToken(): Promise<string | null> {
  const identity = identityApi()
  if (!identity?.launchWebAuthFlow || !identity.getRedirectURL) return null
  const state = createState()
  const url = buildGoogleAuthUrl({
    clientId: GOOGLE_WEB_CLIENT_ID,
    // Edge: https://<extension-id>.chromiumapp.org/
    // Firefox: https://<hash>.extensions.allizom.org/
    redirectUri: identity.getRedirectURL(),
    state
  })
  try {
    const redirectUrl = await identity.launchWebAuthFlow({
      url,
      interactive: true
    })
    const result = parseAuthRedirect(redirectUrl, state)
    if (result.error) {
      console.error("Web auth flow error:", result.error)
      return null
    }
    return result.accessToken
  } catch (error) {
    // Includes the user closing the popup.
    console.error(
      "Web auth flow failed:",
      error instanceof Error ? error.message : error
    )
    return null
  }
}

// Gemfolders website payment redirection

chrome.runtime.onMessageExternal.addListener(
  (request, _sender, sendResponse) => {
    if (request.action === "TRIGGER_PURCHASE") {
      ;(async () => {
        try {
          // Yearly was retired; old website buttons fall back to lifetime.
          const plan = request.plan === "Monthly" ? "monthly" : "lifetime"
          if (await mayHavePlan(plan)) {
            // Gemini opens, looks again, and says that they already have Pro,
            // shows the plans or goes on to the checkout (SignInContinuation).
            await saveSignInIntent({ kind: "buy", plan })
            await chrome.tabs.create({ url: "https://gemini.google.com/app" })
            sendResponse({ success: true, message: "Opened Gemini" })
          } else if (await openCheckout(plan)) {
            sendResponse({ success: true, message: "Redirecting to payment" })
          } else {
            chrome.tabs.create({
              url: chrome.runtime.getURL(`tabs/login-required.html?plan=${plan}`)
            })
            sendResponse({
              success: false,
              message: "User not logged in, opened login page"
            })
          }
        } catch (e) {
          console.error("Error in external message handler:", e)
          sendResponse({ success: false, error: "Internal error" })
        }
      })()
    }
    // Return true to indicate we wish to send a response asynchronously
    return true
  }
)
