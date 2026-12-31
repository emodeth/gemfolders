import { useEffect, useState, type FormEvent } from "react"

import { GEMINI_URL, OpenGemini, StatusPage } from "~components/StatusPage"
import { signInWithGoogle } from "~lib/googleAuth"
import { usePageI18n, type TranslationKey } from "~lib/i18n"
import { sendMagicLink } from "~lib/magicLink"
import { clearSignInIntent, saveSignInIntent } from "~lib/signInIntent"
import { SESSION_KEY } from "~lib/supabase"
import { GOOGLE_WEB_AUTH_NOT_CONFIGURED } from "~lib/webAuthFlow"

type View = "google" | "email" | "sent" | "signed-in"

const TEXTS: Record<View, [title: TranslationKey, text: TranslationKey]> = {
  google: ["funnelSignInBuy", "funnelSignInBuySub"],
  email: ["funnelEmailTitle", "funnelNoPasswordBody"],
  sent: ["funnelSentTitle", "funnelSentSub"],
  "signed-in": ["pageSignedIn", "funnelThenCheckout"]
}

const plan =
  new URLSearchParams(globalThis.location.search).get("plan") === "monthly"
    ? "monthly"
    : "lifetime"

const GoogleLogo = () => (
  <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
    <path
      fill="#FFC107"
      d="M43.611,20.083H42V20H24v8h11.303c-1.649,4.657-6.08,8-11.303,8c-6.627,0-12-5.373-12-12c0-6.627,5.373-12,12-12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C12.955,4,4,12.955,4,24c0,11.045,8.955,20,20,20c11.045,0,20-8.955,20-20C44,22.659,43.862,21.35,43.611,20.083z"
    />
    <path
      fill="#FF3D00"
      d="M6.306,14.691l6.571,4.819C14.655,15.108,18.961,12,24,12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C16.318,4,9.656,8.337,6.306,14.691z"
    />
    <path
      fill="#4CAF50"
      d="M24,44c5.166,0,9.86-1.977,13.409-5.192l-6.19-5.238C29.211,35.091,26.715,36,24,36c-5.202,0-9.619-3.317-11.283-7.946l-6.522,5.025C9.505,39.556,16.227,44,24,44z"
    />
    <path
      fill="#1976D2"
      d="M43.611,20.083H42V20H24v8h11.303c-0.792,2.237-2.231,4.166-4.087,5.571c0.001-0.001,0.002-0.001,0.003-0.002l6.19,5.238C36.971,39.205,44,34,44,24C44,22.659,43.862,21.35,43.611,20.083z"
    />
  </svg>
)

/**
 * Opened when someone buys on the website while signed out. The plan is stored
 * as the sign-in intent, so Gemini opens the payment page after either sign-in.
 */
const LoginRequired = () => {
  const { t } = usePageI18n()
  const [view, setView] = useState<View>("google")
  const [email, setEmail] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<TranslationKey | null>(null)

  // The email link signs in on another tab, which also goes on to the payment.
  useEffect(() => {
    if (view !== "sent") return
    const onChanged = (
      changes: { [key: string]: chrome.storage.StorageChange },
      area: string
    ) => {
      if (area === "local" && changes[SESSION_KEY]?.newValue) setView("signed-in")
    }
    chrome.storage.onChanged.addListener(onChanged)
    return () => chrome.storage.onChanged.removeListener(onChanged)
  }, [view])

  const show = (next: View) => {
    setError(null)
    setView(next)
  }

  const withGoogle = async () => {
    setBusy(true)
    setError(null)
    await saveSignInIntent({ kind: "buy", plan })
    const { error: failure } = await signInWithGoogle()
    setBusy(false)
    if (!failure) {
      show("signed-in")
      setTimeout(() => globalThis.location.assign(GEMINI_URL), 1000)
      return
    }
    await clearSignInIntent()
    if (failure.message === GOOGLE_WEB_AUTH_NOT_CONFIGURED) show("email")
    else setError("signInFailed")
  }

  const withEmail = async (event?: FormEvent) => {
    event?.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await saveSignInIntent({ kind: "buy", plan })
      await sendMagicLink(email.trim())
      show("sent")
    } catch {
      // The link that was sent before still works.
      if (view !== "sent") await clearSignInIntent()
      setError("funnelSendFailed")
    } finally {
      setBusy(false)
    }
  }

  const [title, text] = TEXTS[view]

  return (
    <StatusPage view={view} title={t(title)} text={t(error ?? text)}>
      {view === "google" && (
        <button
          type="button"
          className="options-button options-button-outline"
          disabled={busy}
          onClick={withGoogle}>
          <GoogleLogo />
          {busy ? t("signingIn") : t("funnelGoogle")}
        </button>
      )}
      {view === "email" && (
        <form className="options-form" onSubmit={withEmail}>
          <input
            className="options-input"
            type="email"
            required
            autoFocus
            autoComplete="email"
            aria-label={t("funnelEmailLabel")}
            placeholder={t("funnelEmailLabel")}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <button type="submit" className="options-button" disabled={busy}>
            {busy ? t("sending") : t("funnelSendLink")}
          </button>
        </form>
      )}
      {view === "sent" && (
        <button
          type="button"
          className="options-button options-button-outline"
          disabled={busy}
          onClick={() => withEmail()}>
          {busy ? t("sending") : t("funnelResend")}
        </button>
      )}
      {view === "signed-in" && <OpenGemini />}
      <div className="options-small">
        {view === "google" && (
          <button
            type="button"
            className="options-link"
            disabled={busy}
            onClick={() => show("email")}>
            {t("funnelUseEmail")}
          </button>
        )}
        {(view === "email" || view === "sent") && (
          <button
            type="button"
            className="options-link"
            disabled={busy}
            onClick={() => show("google")}>
            {t("funnelGoogle")}
          </button>
        )}
      </div>
    </StatusPage>
  )
}

export default LoginRequired
