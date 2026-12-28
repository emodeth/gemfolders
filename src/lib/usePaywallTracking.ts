import { useEffect } from "react"

import { track } from "./analytics"
import { limitTypeForReason, toPaywallReason } from "./analyticsSchema"

/** Tracks a paywall view once per mount, plus limit_hit when a limit caused it. */
export function usePaywallTracking(rawReason: unknown) {
  useEffect(() => {
    const reason = toPaywallReason(rawReason)
    const limitType = limitTypeForReason(reason)
    if (limitType) track("limit_hit", { limit_type: limitType })
    track("paywall_viewed", { reason })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
