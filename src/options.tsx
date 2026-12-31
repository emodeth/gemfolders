import { useEffect, useState } from "react"
import { GEMINI_URL, OpenGemini, StatusPage } from "~components/StatusPage"
import { track } from "~lib/analytics"
import { usePageI18n, type TranslationKey } from "~lib/i18n"
import { supabase } from "~lib/supabase"
import { buildCheckoutUrl, POLAR_CHECKOUT_LINKS } from "~types/subscription"

const SIGN_IN_TIMEOUT_MS = 15000
const UPGRADE_HASH = "#upgrade"

type View = "signing-in" | "signed-in" | "idle" | "failed"

// This page doubles as the sign-in callback. Chrome also opens it from
// "Extension options", where no sign-in is in progress, so only show the
// waiting state when the URL actually carries auth parameters.
// Read once at module load: Supabase strips the tokens from the URL after it
// has processed them, which can happen before the first render.
const HAS_AUTH_PARAMS = /(access_token|refresh_token|code|token_hash|error)=/.test(
  `${globalThis.location.hash}${globalThis.location.search}`
)

// An expired or used link comes back with an error, so there is nothing to wait for.
const HAS_AUTH_ERROR = /[#?&]error=/.test(
  `${globalThis.location.hash}${globalThis.location.search}`
)

const TEXTS: Record<View, [title: TranslationKey | null, text: TranslationKey]> = {
  "signing-in": ["pageSigningIn", "pageSigningInBody"],
  "signed-in": ["pageSignedIn", "pageSignedInBody"],
  idle: [null, "pageSettingsBody"],
  failed: ["pageSignInFailed", "pageSignInFailedBody"]
}

const isUpgradeHash = () => globalThis.location.hash === UPGRADE_HASH

type CheckoutUser = { id?: string | null; email?: string | null }

// Upgrade view (options.html#upgrade). Firefox has no externally_connectable,
// so the website can't start a checkout through the extension there. This
// page is the in-extension entry point instead: it is linked from the idle
// options view (about:addons > Gemfolders > Options) and works in every
// browser.
const UpgradeView = () => {
  const { t } = usePageI18n()
  const [user, setUser] = useState<CheckoutUser | null | undefined>(undefined)

  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (active) setUser(data.session?.user ?? null)
    })
    return () => {
      active = false
    }
  }, [])

  const openCheckout = (plan: "monthly" | "lifetime") => {
    if (!user) return
    track("plan_clicked", { plan })
    globalThis.open(
      buildCheckoutUrl(POLAR_CHECKOUT_LINKS[plan], user),
      "_blank",
      "noopener"
    )
  }

  if (user === undefined) return <StatusPage title={t("upgradeTitle")} />
  if (!user) {
    return (
      <StatusPage title={t("upgradeTitle")} text={t("upgradeSignInFirst")}>
        <OpenGemini />
      </StatusPage>
    )
  }

  return (
    <StatusPage title={t("upgradeTitle")} text={t("upgradeSubtitle")}>
      <button
        type="button"
        className="options-button"
        onClick={() => openCheckout("lifetime")}>
        {t("upgradeLifetime")}
      </button>
      <button
        type="button"
        className="options-button options-button-outline"
        onClick={() => openCheckout("monthly")}>
        {t("upgradeMonthly")}
      </button>
    </StatusPage>
  )
}

const IndexOptions = () => {
  const { t } = usePageI18n()
  const [showUpgrade, setShowUpgrade] = useState(
    () => !HAS_AUTH_PARAMS && isUpgradeHash()
  )
  const [view, setView] = useState<View>(() =>
    HAS_AUTH_ERROR ? "failed" : HAS_AUTH_PARAMS ? "signing-in" : "idle"
  )

  useEffect(() => {
    const onHashChange = () => setShowUpgrade(isUpgradeHash())
    globalThis.addEventListener("hashchange", onHashChange)
    return () => globalThis.removeEventListener("hashchange", onHashChange)
  }, [])

  useEffect(() => {
    let redirectTimer: ReturnType<typeof setTimeout> | undefined

    const timeout = setTimeout(() => {
      setView((current) => (current === "signing-in" ? "failed" : current))
    }, SIGN_IN_TIMEOUT_MS)

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) {
        setView((current) => {
          if (current !== "signing-in") return current
          redirectTimer = setTimeout(() => {
            globalThis.location.href = GEMINI_URL
          }, 1000)
          return "signed-in"
        })
      } else if (event === "SIGNED_OUT") {
        setView((current) => (current === "signing-in" ? "failed" : current))
      }
    })

    return () => {
      clearTimeout(timeout)
      if (redirectTimer) clearTimeout(redirectTimer)
      data.subscription.unsubscribe()
    }
  }, [])

  if (showUpgrade) return <UpgradeView />

  const [title, text] = TEXTS[view]

  return (
    <StatusPage view={view} title={title ? t(title) : "Gemfolders"} text={t(text)}>
      {view !== "signing-in" && <OpenGemini />}
      {view === "idle" && (
        <a className="options-button options-button-outline" href={UPGRADE_HASH}>
          {t("upgradeLink")}
        </a>
      )}
    </StatusPage>
  )
}

export default IndexOptions
