import { useEffect, useRef } from "react"
import { useSettings } from "~context/SettingsContext"
import { useModal } from "~context/ModalContext"

const OnboardingTrigger = () => {
  const { settings, isLoading: settingsLoading } = useSettings()
  const { onOpen } = useModal()
  const opened = useRef(false)

  useEffect(() => {
    if (settingsLoading) return
    // Once per page: other settings can change while it is open.
    if (!settings.hasSeenOnboarding && !opened.current) {
      opened.current = true
      onOpen('funnel', { step: 'intro' })
    }
  }, [settings.hasSeenOnboarding, settingsLoading, onOpen])

  return null
}

export default OnboardingTrigger
