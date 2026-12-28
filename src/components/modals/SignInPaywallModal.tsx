import { ArrowRight, X } from "lucide-react"
import React, { useState } from "react"
import toast from "react-hot-toast"

import { useAuth } from "../../context/AuthContext"
import { useModal } from "../../context/ModalContext"
import {
  FREE_TIER_LIMITS,
  NOT_LOGGED_IN_LIMITS
} from "../../context/TierLimitsContext"
import { signInWithGoogle } from "../../lib/googleAuth"
import { useI18n } from "../../lib/i18n"
import { TRIAL_DAYS } from "../../lib/paywall"
import { usePaywallTracking } from "../../lib/usePaywallTracking"
import { SELECT_SIDEBAR_TAB_EVENT } from "../PromptPicker"
import GoogleIcon from "../ui/GoogleIcon"
import { CheckDot, highlightPro } from "./paywallUi"

const SignInPaywallModal: React.FC = () => {
  const { onClose, onOpen, data } = useModal()
  usePaywallTracking("sign_in", data?.reason)
  const isTrialFlow = data?.afterSignIn === "trial_offer"
  const isCheckoutFlow = data?.afterSignIn === "checkout"
  const isProFlow = isTrialFlow || isCheckoutFlow
  const { refreshSession } = useAuth()
  const { t } = useI18n()
  const [isLoading, setIsLoading] = useState(false)

  const handleGoogleSignIn = async () => {
    setIsLoading(true)
    try {
      const { error } = await signInWithGoogle()
      if (error) {
        toast.error(t("signInFailed"))
      } else {
        await refreshSession()
        toast.success(t("signInSuccess"), { duration: 1000 })
        if (isTrialFlow) {
          // Back to the paywall so the user can start the trial they came for.
          onOpen("paywall", { reason: "trial_offer" })
        } else if (isCheckoutFlow) {
          onOpen("paywall", { reason: data?.reason, plan: data?.plan })
        } else {
          onClose()
        }
      }
    } catch (error) {
      toast.error(t("unexpectedError"))
      console.error("Google sign-in error:", error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleEmailSignIn = () => {
    onClose()
    globalThis.dispatchEvent(new Event("gemfolders-organizer-open-sidebar"))
    globalThis.dispatchEvent(
      new CustomEvent(SELECT_SIDEBAR_TAB_EVENT, { detail: { tab: "account" } })
    )
  }

  const limits = [
    {
      label: t("bookmarks"),
      current: NOT_LOGGED_IN_LIMITS.maxBookmarks,
      upgraded: isProFlow ? t("unlimited") : FREE_TIER_LIMITS.maxBookmarks
    },
    {
      label: t("folders"),
      current: NOT_LOGGED_IN_LIMITS.maxFolders,
      upgraded: isProFlow ? t("unlimited") : FREE_TIER_LIMITS.maxFolders
    },
    {
      label: t("subfolderDepth"),
      current: NOT_LOGGED_IN_LIMITS.maxSubfolderDepth,
      upgraded: isProFlow ? t("unlimited") : FREE_TIER_LIMITS.maxSubfolderDepth
    }
  ]

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gemfolders-sign-in-title"
      className="organizer-relative organizer-w-[420px] organizer-max-w-[calc(100vw-32px)] organizer-overflow-hidden organizer-rounded-2xl organizer-border organizer-border-border-default organizer-bg-bg-background organizer-text-text-primary organizer-shadow-2xl">
      <div className="organizer-flex organizer-items-center organizer-justify-between organizer-pb-1 organizer-pl-6 organizer-pr-4 organizer-pt-4">
        <h2
          id="gemfolders-sign-in-title"
          className="organizer-text-balance organizer-text-[15px] organizer-font-semibold">
          {t("signInForMore")}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("close")}
          className="organizer-flex organizer-h-10 organizer-w-10 organizer-items-center organizer-justify-center organizer-rounded-full organizer-text-text-secondary organizer-transition-[background-color,color,transform] organizer-duration-200 hover:organizer-bg-bg-surface-hover hover:organizer-text-text-primary active:organizer-scale-[0.96]">
          <X size={20} />
        </button>
      </div>

      <div className="organizer-mb-4 organizer-px-6 organizer-text-center">
        <div className="organizer-mb-1 organizer-text-sm organizer-text-text-secondary">
          {isProFlow ? t("trialSignInFirst") : t("limitReached")}
        </div>
        {isProFlow ? (
          <h1 className="organizer-text-balance organizer-text-xl organizer-font-bold">
            {highlightPro(
              isTrialFlow
                ? t("trialSignInHeadline", { days: TRIAL_DAYS })
                : t("checkoutSignInHeadline")
            )}
          </h1>
        ) : (
          <h1 className="organizer-text-balance organizer-text-xl organizer-font-bold">
            {t("signInUpgradePrefix")}
            <span className="organizer-bg-gradient-to-r organizer-from-[var(--color-primary)] organizer-to-blue-400 organizer-bg-clip-text organizer-text-transparent">
              {t("signInUpgradeHighlight")}
            </span>
            {t("signInUpgradeSuffix")}
          </h1>
        )}
      </div>

      <div className="organizer-mb-4 organizer-space-y-2 organizer-px-6">
        {limits.map((item) => (
          <div
            key={item.label}
            className="organizer-flex organizer-items-center organizer-justify-between organizer-rounded-md organizer-bg-bg-surface-hover organizer-px-4 organizer-py-3 organizer-shadow-sm">
            <span className="organizer-text-sm organizer-font-medium">
              {item.label}
            </span>
            <div className="organizer-flex organizer-items-center organizer-gap-2 organizer-tabular-nums">
              <span className="organizer-text-sm organizer-text-text-secondary">
                {item.current}
              </span>
              <ArrowRight
                aria-hidden="true"
                size={14}
                className="organizer-text-[var(--color-primary)]"
              />
              <span className="organizer-text-sm organizer-font-bold organizer-text-[var(--color-primary)]">
                {item.upgraded}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="organizer-px-6 organizer-pb-5">
        <div className="organizer-mb-4 organizer-flex organizer-items-center organizer-gap-2">
          <CheckDot />
          <span className="organizer-text-pretty organizer-text-xs organizer-text-text-secondary">
            {isProFlow ? (
              t(isTrialFlow ? "trialNoCharge" : "checkoutSignInNote")
            ) : (
              <>
                {t("instantUnlockPrefix")}
                <span className="organizer-font-bold organizer-text-text-primary">
                  {t("completelyFree")}
                </span>
                {t("sentencePeriod")}
              </>
            )}
          </span>
        </div>

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={isLoading}
          className="organizer-flex organizer-min-h-11 organizer-w-full organizer-items-center organizer-justify-center organizer-gap-2 organizer-rounded-md organizer-bg-bg-button-surface organizer-px-4 organizer-py-2.5 organizer-text-sm organizer-font-medium organizer-text-text-primary organizer-shadow-sm organizer-transition-[background-color,box-shadow,opacity,transform] organizer-duration-200 hover:organizer-bg-bg-surface-hover hover:organizer-shadow-md active:organizer-scale-[0.96] disabled:organizer-cursor-not-allowed disabled:organizer-opacity-50 disabled:active:organizer-scale-100">
          <GoogleIcon size={18} />
          <span>{isLoading ? t("signingIn") : t("signInGoogle")}</span>
        </button>
        <button
          type="button"
          onClick={handleEmailSignIn}
          className="organizer-mt-2 organizer-min-h-9 organizer-w-full organizer-rounded-md organizer-text-[13px] organizer-font-medium organizer-text-text-secondary organizer-transition-colors hover:organizer-bg-bg-surface-hover hover:organizer-text-text-primary">
          {t("useEmailInstead")}
        </button>
      </div>
    </div>
  )
}

export default SignInPaywallModal
