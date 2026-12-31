import { X } from "lucide-react"
import React, { useEffect, useState } from "react"
import toast from "react-hot-toast"

import { useModal } from "../context/ModalContext"
import { useSubscription } from "../context/SubscriptionContext"
import { track } from "../lib/analytics"
import { useI18n } from "../lib/i18n"
import { getTrialPhase } from "../lib/paywall"

// Both keys store trial_used_at values (timestamps), never user identifiers.
const BANNER_DISMISSED_KEY = "gemfolders-trial-reminder-dismissed"
const ENDED_NOTIFIED_KEY = "gemfolders-trial-ended-notified"
// Don't announce trials that ended long before this device first saw it.
const ENDED_NOTICE_WINDOW_MS = 14 * 24 * 60 * 60 * 1000

/** Re-renders periodically so time-based trial phases stay current. */
const useNow = (intervalMs: number) => {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

/** Dismissible banner at the bottom of the panel in the last 2 days of the trial. */
export const TrialEndingBanner: React.FC = () => {
  const { userAccess } = useSubscription()
  const { onOpen } = useModal()
  const { t } = useI18n()
  const now = useNow(60 * 60 * 1000)
  const [dismissedFor, setDismissedFor] = useState<string | null | undefined>(
    undefined
  )

  useEffect(() => {
    chrome.storage.local.get([BANNER_DISMISSED_KEY], (result) => {
      setDismissedFor(result?.[BANNER_DISMISSED_KEY] ?? null)
    })
  }, [])

  const trialId = userAccess?.trial_used_at ?? null
  const phase = getTrialPhase(userAccess, now)
  if (
    phase.phase !== "ending_soon" ||
    !trialId ||
    dismissedFor === undefined ||
    dismissedFor === trialId
  ) {
    return null
  }

  const dismiss = () => {
    setDismissedFor(trialId)
    chrome.storage.local.set({ [BANNER_DISMISSED_KEY]: trialId })
  }

  const upgrade = () => {
    track("paywall_viewed", { reason: "upgrade_click" })
    onOpen("funnel", { step: "plans", intent: "buy" })
  }

  return (
    <div
      role="status"
      data-trial-banner
      className="organizer-mt-3 organizer-flex organizer-shrink-0 organizer-flex-col organizer-gap-2.5 organizer-rounded-lg organizer-bg-bg-surface-hover organizer-px-3 organizer-pb-3 organizer-pt-2.5 organizer-text-text-primary">
      <div>
        <div className="organizer-flex organizer-items-start organizer-justify-between organizer-gap-2">
          <div className="organizer-text-[13px] organizer-font-medium organizer-leading-[22px]">
            {phase.daysLeft === 1
              ? t("trialEndsInOne")
              : t("trialEndsInOther", { count: phase.daysLeft })}
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label={t("dismiss")}
            className="organizer--mr-1 organizer-flex organizer-h-[22px] organizer-w-[22px] organizer-shrink-0 organizer-items-center organizer-justify-center organizer-rounded-full organizer-text-text-secondary hover:organizer-bg-bg-surface hover:organizer-text-text-primary">
            <X size={14} aria-hidden="true" />
          </button>
        </div>
        <div className="organizer-text-xs organizer-text-text-secondary">
          {t("trialEndingBody")}
        </div>
      </div>
      <button
        type="button"
        data-trial-upgrade
        onClick={upgrade}
        className="organizer-flex organizer-h-9 organizer-w-full organizer-items-center organizer-justify-center organizer-rounded-lg organizer-bg-primary organizer-text-[13px] organizer-font-semibold organizer-text-white organizer-transition-colors hover:organizer-bg-primary-hover">
        {t("upgradeLink")}
      </button>
    </div>
  )
}

/**
 * Shows one toast and tracks `trial_ended` when a trial expires without a
 * paid upgrade. A stored flag makes sure it never repeats for that trial.
 */
export const TrialEndedNotifier: React.FC = () => {
  const { userAccess, isLoading } = useSubscription()
  const { t } = useI18n()
  const now = useNow(5 * 60 * 1000)

  const trialId = userAccess?.trial_used_at ?? null
  const phase = getTrialPhase(userAccess, now)
  const shouldNotify =
    !isLoading &&
    !!trialId &&
    phase.phase === "ended" &&
    now.getTime() - phase.endsAt.getTime() < ENDED_NOTICE_WINDOW_MS

  useEffect(() => {
    if (!shouldNotify || !trialId) return
    let cancelled = false
    chrome.storage.local.get([ENDED_NOTIFIED_KEY], (result) => {
      if (cancelled) return
      const notified: string[] = Array.isArray(result?.[ENDED_NOTIFIED_KEY])
        ? result[ENDED_NOTIFIED_KEY]
        : []
      if (notified.includes(trialId)) return
      chrome.storage.local.set({
        [ENDED_NOTIFIED_KEY]: [...notified, trialId].slice(-5)
      })
      track("trial_ended")
      toast(t("trialEndedToast"), { duration: 8000 })
    })
    return () => {
      cancelled = true
    }
  }, [shouldNotify, trialId, t])

  return null
}
