import { useEffect, useRef, useState } from "react"
import toast from "react-hot-toast"

import { useAuth } from "~context/AuthContext"
import { useModal } from "~context/ModalContext"
import { useSubscription } from "~context/SubscriptionContext"
import { track } from "~lib/analytics"
import { openCheckoutTab, type FunnelData } from "~lib/funnel"
import { useI18n } from "~lib/i18n"
import { consumeSignInIntent } from "~lib/signInIntent"
import { alreadyHasPlan } from "~types/subscription"

const SIGN_IN_STEPS = new Set(["signIn", "email", "sent"])

const useVisible = () => {
  const [visible, setVisible] = useState(document.visibilityState === "visible")
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible")
    document.addEventListener("visibilitychange", update)
    return () => document.removeEventListener("visibilitychange", update)
  }, [])
  return visible
}

/**
 * Once the user is signed in, does what they signed in for: starts the trial
 * or opens the checkout, without asking again. Mounted in every Gemini tab,
 * because an email link can finish in a different one.
 */
const SignInContinuation = () => {
  const { user } = useAuth()
  const { userAccess, isPro, isUnknown, isLoading, startTrial } = useSubscription()
  const { type, isOpen, data, onOpen, onClose } = useModal()
  const { t } = useI18n()
  const visible = useVisible()
  const working = useRef(false)

  const inFunnel = isOpen && type === "funnel"
  const waiting = inFunnel && SIGN_IN_STEPS.has((data as FunnelData).step)
  const ready = !!user && !isLoading && visible && (!isOpen || inFunnel)

  useEffect(() => {
    if (!ready || working.current) return
    working.current = true
    const open = (next: FunnelData) => onOpen("funnel", next)

    const run = async () => {
      const intent = await consumeSignInIntent()
      if (!intent) {
        // Another tab already continued.
        if (waiting) onClose()
        return
      }
      const already =
        intent.kind === "buy" ? alreadyHasPlan(userAccess, intent.plan) : isPro
      if (already) {
        open({ step: "done", intent: intent.kind, already: true })
      } else if (intent.kind === "buy" && isUnknown) {
        // They may have paid already; let them decide.
        open({ step: "plans", ...toFunnel(intent) })
      } else if (intent.kind === "buy") {
        track("plan_clicked", { plan: intent.plan })
        if (await openCheckoutTab(intent.plan)) {
          open({ step: "paying", ...toFunnel(intent) })
        } else {
          open({ step: "plans", ...toFunnel(intent) })
        }
      } else {
        try {
          const { granted } = await startTrial()
          if (granted) {
            open({ step: "done", intent: "trial" })
          } else {
            toast(t("trialAlreadyUsed"))
            open({ step: "plans" })
          }
        } catch {
          toast.error(t("trialStartFailed"))
          open({ step: "offer" })
        }
      }
    }

    run()
      .catch(() => {
        // Storage is unavailable after an extension update; nothing to do.
      })
      .finally(() => {
        working.current = false
      })
    // Only signing in or coming back to the tab should trigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, user?.id])

  return null
}

const toFunnel = ({ plan }: { plan: FunnelData["plan"] }) => ({
  intent: "buy" as const,
  plan
})

export default SignInContinuation
