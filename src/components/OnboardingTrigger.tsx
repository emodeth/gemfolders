import { useEffect, useRef } from "react"
import { useSettings } from "~context/SettingsContext"
import { useModal } from "~context/ModalContext"
import { useSubscription } from "~context/SubscriptionContext"
import { WHATS_NEW_VERSION } from "~lib/featureFlags"

/** Opens the first-run dialog, or "What's new" once for everyone else. */
const OnboardingTrigger = () => {
  const { settings, isLoading: settingsLoading } = useSettings()
  const { isLoading: accessLoading } = useSubscription()
  const { isOpen, onOpen } = useModal()
  const opened = useRef(false)
  const isOpenRef = useRef(false)
  isOpenRef.current = isOpen

  useEffect(() => {
    // Once per page: other settings can change while it is open.
    if (settingsLoading || opened.current) return

    if (!settings.hasSeenOnboarding) {
      opened.current = true
      onOpen('funnel', { step: 'intro' })
      return
    }
    if (settings.whatsNewSeen === WHATS_NEW_VERSION || accessLoading) return

    const show = () => {
      if (opened.current || document.visibilityState !== 'visible') return
      // Never on top of something the user is doing; the next visit will do.
      if (isOpenRef.current) return
      opened.current = true
      // Saved as seen once they close it or go on, not here: the page can
      // still rebuild itself while loading and take the dialog with it.
      onOpen('funnel', { step: 'whatsNew' })
    }
    show()
    document.addEventListener('visibilitychange', show)
    return () => document.removeEventListener('visibilitychange', show)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.hasSeenOnboarding, settings.whatsNewSeen, settingsLoading, accessLoading])

  return null
}

export default OnboardingTrigger
