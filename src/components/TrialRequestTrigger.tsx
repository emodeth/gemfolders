import { useEffect } from "react"

import { useAuth } from "~context/AuthContext"
import { useModal } from "~context/ModalContext"
import { useSettings } from "~context/SettingsContext"
import { useSubscription } from "~context/SubscriptionContext"
import { consumeCheckoutRequest, consumeTrialRequest } from "~lib/trialIntent"

/** Continues the trial or purchase the user chose on the welcome page. */
const TrialRequestTrigger = () => {
  const { settings, isLoading: settingsLoading } = useSettings()
  const { isPro, isLoading: subscriptionLoading } = useSubscription()
  const { user, isLoading: authLoading } = useAuth()
  const { isOpen, onOpen } = useModal()

  // Wait until the onboarding dialog is answered and closed.
  const ready =
    !settingsLoading && !authLoading && !subscriptionLoading && settings.hasSeenOnboarding && !isOpen

  useEffect(() => {
    if (!ready) return
    Promise.all([consumeCheckoutRequest(), consumeTrialRequest()])
      .then(([plan, trialRequested]) => {
        if (isPro) return
        if (plan) {
          const data = { reason: "upgrade_click", plan }
          if (user) onOpen("paywall", data)
          else onOpen("signInPaywall", { ...data, afterSignIn: "checkout" })
        } else if (trialRequested) {
          onOpen("paywall", { reason: "trial_offer" })
        }
      })
      .catch(() => {
        // Storage is unavailable after an extension update; nothing to open.
      })
  }, [ready, isPro, user, onOpen])

  return null
}

export default TrialRequestTrigger
