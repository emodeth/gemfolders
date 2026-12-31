import gemfoldersIcon from "data-base64:../../../assets/icon.png"
import { ChevronLeft, X } from "lucide-react"
import React, { useEffect, useRef, useState } from "react"
import toast from "react-hot-toast"

import { useAuth } from "../../context/AuthContext"
import { useModal } from "../../context/ModalContext"
import { useSettings } from "../../context/SettingsContext"
import { useSubscription } from "../../context/SubscriptionContext"
import { useTierLimits } from "../../context/TierLimitsContext"
import { track } from "../../lib/analytics"
import { limitTypeForReason, toPaywallReason } from "../../lib/analyticsSchema"
import { PAYWALL_PRIMARY_PLAN, WHATS_NEW_VERSION } from "../../lib/featureFlags"
import type { FunnelData, FunnelStep } from "../../lib/funnel"
import { CREATE_FOLDER_EVENT, limitTitle, openCheckoutTab } from "../../lib/funnel"
import { signInWithGoogle } from "../../lib/googleAuth"
import { useI18n, type TranslationKey } from "../../lib/i18n"
import { sendMagicLink } from "../../lib/magicLink"
import { TRIAL_DAYS, TRIAL_REMINDER_DAYS } from "../../lib/paywall"
import { clearSignInIntent, saveSignInIntent } from "../../lib/signInIntent"
import { FREE_TIER_LIMITS, NOT_LOGGED_IN_LIMITS } from "../../lib/tierLimits"
import { toAnchorRect } from "../../lib/utils"
import { alreadyHasPlan } from "../../types/subscription"
import GoogleIcon from "../ui/GoogleIcon"
import { highlightPro } from "./paywallUi"
import { buyPlanLabel, PlanOptions, type PlanId } from "./PlanOptions"

const FOCUS =
  "focus-visible:organizer-outline focus-visible:organizer-outline-2 focus-visible:organizer-outline-offset-2 focus-visible:organizer-outline-[var(--funnel-accent)]"
const BUTTON = `organizer-flex organizer-w-full organizer-shrink-0 organizer-items-center organizer-justify-center organizer-gap-3 organizer-rounded-xl organizer-px-4 organizer-font-semibold organizer-leading-tight organizer-transition-colors disabled:organizer-cursor-wait ${FOCUS}`
const PRIMARY = `${BUTTON} organizer-h-12 organizer-bg-primary organizer-text-[15px] organizer-text-white hover:organizer-bg-primary-hover`
// Google's button stays white in every state and theme.
const GOOGLE = `${BUTTON} organizer-h-12 organizer-border organizer-border-[#dadce0] organizer-bg-white organizer-text-[15px] organizer-text-[#1f1f1f] hover:organizer-bg-[#f1f3f4]`
const GHOST = `${BUTTON} organizer-h-[46px] organizer-border organizer-border-border-default organizer-bg-transparent organizer-text-sm organizer-text-text-primary hover:organizer-bg-bg-hover`
const LINK = `organizer-inline-flex organizer-h-11 organizer-items-center organizer-justify-center organizer-rounded-md organizer-px-3 organizer-text-sm organizer-font-medium organizer-text-text-secondary organizer-underline-offset-4 organizer-transition-colors hover:organizer-text-text-primary hover:organizer-underline ${FOCUS}`
const ROW =
  "organizer-flex organizer-min-h-0 organizer-flex-1 organizer-items-center organizer-rounded-xl organizer-bg-bg-input organizer-px-3.5"

// Solid versions of the icons the sidebar tabs use.
const ICONS = {
  folder: (
    <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
  ),
  mail: (
    <>
      <rect width="20" height="16" x="2" y="4" rx="3" />
      <path d="m3 8 9 6 9-6" fill="none" stroke="var(--bg-background)" />
    </>
  ),
  bookmark: <path d="M17 3a2 2 0 0 1 2 2v16l-7-4-7 4V5a2 2 0 0 1 2-2z" />,
  prompt: (
    <>
      <rect width="18" height="18" x="3" y="3" rx="3" />
      <path d="m9.5 14.5 5-5" stroke="var(--bg-background)" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path
        d="M2.5 12h19M12 2.5c-5 5-5 14 0 19M12 2.5c5 5 5 14 0 19"
        fill="none"
        stroke="var(--bg-background)"
        strokeWidth={1.5}
      />
    </>
  )
}
type IconName = keyof typeof ICONS

const SolidIcon: React.FC<{ name: IconName; size: number }> = ({ name, size }) => (
  <svg
    aria-hidden="true"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    className="organizer-shrink-0 organizer-text-[var(--funnel-icon)]">
    {ICONS[name]}
  </svg>
)

const Row: React.FC<{ mark: IconName | number; title: string; text: string }> = ({
  mark,
  title,
  text
}) => (
  <div className={`${ROW} organizer-gap-3.5`}>
    {typeof mark === "number" ? (
      <span
        aria-hidden="true"
        className="organizer-flex organizer-h-7 organizer-w-7 organizer-shrink-0 organizer-items-center organizer-justify-center organizer-rounded-full organizer-bg-[var(--funnel-tint)] organizer-text-[13px] organizer-font-bold organizer-text-[var(--funnel-accent)]">
        {mark}
      </span>
    ) : (
      <SolidIcon name={mark} size={28} />
    )}
    <span className="organizer-flex organizer-min-w-0 organizer-flex-col">
      <span className="organizer-text-sm organizer-font-semibold organizer-leading-5">
        {title}
      </span>
      <span className="organizer-text-[13px] organizer-leading-[18px] organizer-text-[var(--funnel-text)]">
        {text}
      </span>
    </span>
  </div>
)

/**
 * First run, trial, sign-in and purchase in one dialog. Every step fills the
 * same slots (bar, heading, body, footer), so nothing moves between steps.
 */
const FunnelModal: React.FC = () => {
  const { data, onOpen, onClose } = useModal()
  const { step, reason, intent = "trial", plan, stack = [], already } =
    data as FunnelData
  const { user, refreshSession } = useAuth()
  const { settings, updateSettings } = useSettings()
  const {
    userAccess,
    isPro,
    isTrial,
    isUnknown,
    trialAvailable,
    startTrial,
    refreshSubscription
  } = useSubscription()
  const { totalFolderCount } = useTierLimits()
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState("")
  const [planId, setPlanId] = useState<PlanId>(plan ?? PAYWALL_PRIMARY_PLAN)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)

  const buying = intent === "buy"
  const paid = isPro && !isTrial
  // Someone on the monthly plan who buys lifetime access has `paid` already.
  const purchased = alreadyHasPlan(userAccess, plan ?? planId)
  const canTry = !isUnknown && (!user || trialAvailable)
  const limits = user ? FREE_TIER_LIMITS : NOT_LOGGED_IN_LIMITS

  const go = (next: FunnelStep, more: Partial<FunnelData> = {}) =>
    onOpen("funnel", { ...data, stack: [...stack, step], step: next, ...more })
  const back = () =>
    onOpen("funnel", { ...data, step: stack.at(-1), stack: stack.slice(0, -1) })

  useEffect(() => {
    setBusy(false)
    ;(step === "email" ? emailRef : titleRef).current?.focus()

    if (step === "intro") track("welcome_page_viewed")
    if (step === "whatsNew") track("whats_new_viewed")
    if (step === "offer") track("paywall_viewed", { reason: "trial_offer" })
    if (step === "limit") {
      const paywallReason = toPaywallReason(reason)
      const limitType = limitTypeForReason(paywallReason)
      if (limitType) track("limit_hit", { limit_type: limitType })
      track("paywall_viewed", { reason: paywallReason })
    }
    if (step === "signIn") {
      track("sign_in_prompt_viewed", { reason: toPaywallReason(reason) })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step])

  // Payment happens in another tab; look again when the user comes back.
  useEffect(() => {
    if (step !== "paying") return
    if (purchased) {
      onOpen("funnel", { step: "done", intent: "buy" })
      return
    }
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshSubscription()
    }
    document.addEventListener("visibilitychange", onVisible)
    return () => document.removeEventListener("visibilitychange", onVisible)
  }, [step, purchased, onOpen, refreshSubscription])

  const markSeen = () => {
    if (settings.hasSeenOnboarding && settings.whatsNewSeen === WHATS_NEW_VERSION) return
    if (!settings.hasSeenOnboarding) track("onboarding_completed", { mode: "integrated" })
    void updateSettings({
      hasSeenOnboarding: true,
      whatsNewSeen: WHATS_NEW_VERSION
    })
  }

  const close = () => {
    markSeen()
    onClose()
  }

  // The user decided against signing in, so a link they open later must not
  // start a trial or a checkout.
  const leave = () => {
    if (!user) void clearSignInIntent()
    close()
  }

  const saveIntent = () =>
    saveSignInIntent(buying ? { kind: "buy", plan: planId } : { kind: "trial" })

  const continueWithGoogle = async () => {
    setBusy(true)
    try {
      await saveIntent()
      const { error } = await signInWithGoogle()
      if (error) throw error
      // SignInContinuation takes over as soon as the session is known.
      await refreshSession()
    } catch {
      await clearSignInIntent()
      toast.error(t("signInFailed"))
      setBusy(false)
    }
  }

  const sendLink = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      await saveIntent()
      await sendMagicLink(email.trim())
      if (step === "sent") {
        toast.success(t("magicSent"))
        setBusy(false)
      } else {
        go("sent")
      }
    } catch {
      toast.error(t("funnelSendFailed"))
      setBusy(false)
    }
  }

  const signedIn = useRef(false)
  signedIn.current = !!user
  const checkSession = async () => {
    setBusy(true)
    await refreshSession()
    // Signed in: SignInContinuation moves on. Otherwise say why nothing moved.
    setTimeout(() => {
      if (signedIn.current) return
      setBusy(false)
      toast(t("funnelNotSignedIn"), { id: "funnel-not-signed-in" })
    }, 500)
  }

  const chooseTrial = async () => {
    markSeen()
    if (!user) {
      go("signIn", { intent: "trial" })
      return
    }
    setBusy(true)
    try {
      const { granted } = await startTrial()
      if (granted) onOpen("funnel", { step: "done", intent: "trial" })
      else toast(t("trialAlreadyUsed"))
    } catch {
      toast.error(t("trialStartFailed"))
    } finally {
      setBusy(false)
    }
  }

  const buy = async () => {
    if (!user) {
      go("signIn", { intent: "buy", plan: planId })
      return
    }
    setBusy(true)
    track("plan_clicked", { plan: planId })
    if (await openCheckoutTab(planId)) {
      if (step !== "paying") onOpen("funnel", { step: "paying", intent: "buy", plan: planId })
    } else {
      toast.error(t("unexpectedError"))
    }
    setBusy(false)
  }

  const free = (
    <button type="button" data-funnel="free" className={LINK} onClick={leave}>
      {t(user || step === "limit" ? "funnelNotNow" : "funnelNoAccount")}
    </button>
  )
  const seePlans = (
    <button
      type="button"
      data-funnel="plans"
      className={GHOST}
      onClick={() => {
        markSeen()
        go("plans")
      }}>
      {t("funnelSeePlans")}
    </button>
  )
  const primary = (
    label: string,
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => void
  ) => (
    <button
      type="button"
      data-funnel="primary"
      disabled={busy}
      className={PRIMARY}
      onClick={onClick}>
      {label}
    </button>
  )
  const note = (key: TranslationKey) => (
    <p className="organizer-text-[13px] organizer-leading-[44px] organizer-text-text-secondary">
      {t(key)}
    </p>
  )

  const table = (
    <>
      <div className="organizer-flex organizer-h-5 organizer-shrink-0 organizer-items-center organizer-px-3.5 organizer-text-xs organizer-text-text-secondary">
        <span className="organizer-flex-1" />
        <span className="organizer-w-[84px] organizer-text-center">
          {t(user ? "free" : "funnelWithoutAccount")}
        </span>
        <span className="organizer-w-[84px] organizer-text-center">Pro</span>
      </div>
      {(
        [
          ["folder", "folders", limits.maxFolders],
          ["bookmark", "bookmarks", limits.maxBookmarks],
          ["prompt", "prompts", limits.maxPrompts]
        ] as const
      ).map(([icon, label, limit]) => (
        <div key={icon} className={`${ROW} organizer-text-sm`}>
          <SolidIcon name={icon} size={20} />
          <span className="organizer-ml-3 organizer-min-w-0 organizer-flex-1 organizer-truncate organizer-font-semibold">
            {t(label)}
          </span>
          <span className="organizer-w-[84px] organizer-text-center organizer-tabular-nums organizer-text-[var(--funnel-text)]">
            {limit}
          </span>
          <span className="organizer-w-[84px] organizer-text-center organizer-font-semibold organizer-text-[var(--funnel-accent)]">
            {t("unlimited")}
          </span>
        </div>
      ))}
    </>
  )
  const paySteps = (
    <>
      <Row mark={1} title={t("funnelPay1")} text={t("funnelPay1Body")} />
      <Row mark={2} title={t("funnelPay2")} text={t("funnelPay2Body")} />
      <Row mark={3} title={t("funnelPay3")} text={t("funnelPay3Body")} />
    </>
  )
  const nextAfterSignIn = t(buying ? "funnelThenCheckout" : "funnelThenTrial")

  const views: Record<
    FunnelStep,
    {
      title: string
      sub: string
      body: React.ReactNode
      primary: React.ReactNode
      second?: React.ReactNode
      /** Replaces the small way out at the bottom. */
      last?: React.ReactNode
    }
  > = {
    intro: {
      title: t("funnelIntroTitle"),
      sub: t("funnelIntroSub"),
      body: (
        <>
          <Row mark="folder" title={t("folders")} text={t("welcomeFoldersBody")} />
          <Row mark="bookmark" title={t("bookmarks")} text={t("welcomeBookmarksBody")} />
          <Row mark="prompt" title={t("prompts")} text={t("welcomePromptsBody")} />
        </>
      ),
      primary: primary(t("welcomeContinue"), () => {
        markSeen()
        go("offer")
      }),
      second: seePlans
    },
    whatsNew: {
      title: t("whatsNewTitle"),
      sub: t("whatsNewSub"),
      body: (
        <>
          <Row mark="prompt" title={t("whatsNewPrompts")} text={t("welcomePromptsBody")} />
          <Row mark="folder" title={t("whatsNewBulk")} text={t("whatsNewBulkBody")} />
          <Row
            mark="globe"
            title={t("whatsNewLanguages")}
            text="Português, Français, 日本語"
          />
        </>
      ),
      primary: canTry
        ? primary(t("welcomeContinue"), () => {
            markSeen()
            go("offer")
          })
        : primary(t("whatsNewGotIt"), close),
      second: paid || isUnknown ? undefined : seePlans,
      last: canTry ? undefined : null
    },
    offer: {
      title: t("funnelOfferTitle", { days: TRIAL_DAYS }),
      sub: t("funnelOfferSub"),
      body: table,
      primary: primary(t(busy ? "startingTrial" : "funnelStartTrial"), chooseTrial),
      second: seePlans
    },
    limit: {
      title: limitTitle(t, reason, limits),
      sub: t("funnelLimitSub"),
      body: table,
      primary: primary(
        t(busy ? "startingTrial" : "startFreeTrial", { days: TRIAL_DAYS }),
        chooseTrial
      ),
      second: seePlans
    },
    signIn: {
      title: t(buying ? "funnelSignInBuy" : "funnelSignInTrial"),
      sub: t(buying ? "funnelSignInBuySub" : "funnelSignInTrialSub"),
      body: buying ? (
        paySteps
      ) : (
        <>
          <Row mark={1} title={t("funnelDay1")} text={t("funnelDay1Body")} />
          <Row
            mark={TRIAL_DAYS - TRIAL_REMINDER_DAYS}
            title={t("funnelDayReminder", { day: TRIAL_DAYS - TRIAL_REMINDER_DAYS })}
            text={t("funnelDayReminderBody")}
          />
          <Row
            mark={TRIAL_DAYS}
            title={t("funnelDayEnd", { day: TRIAL_DAYS })}
            text={t("funnelDayEndBody")}
          />
        </>
      ),
      primary: (
        <button
          type="button"
          data-funnel="primary"
          disabled={busy}
          className={GOOGLE}
          onClick={continueWithGoogle}>
          <GoogleIcon size={18} />
          {t(busy ? "signingIn" : "funnelGoogle")}
        </button>
      ),
      second: (
        <button
          type="button"
          data-funnel="email"
          className={GHOST}
          onClick={() => go("email")}>
          {t("funnelUseEmail")}
        </button>
      )
    },
    email: {
      title: t("funnelEmailTitle"),
      sub: t(buying ? "funnelSignInBuySub" : "funnelSignInTrialSub"),
      body: (
        <form
          id="gemfolders-funnel-email"
          onSubmit={sendLink}
          className="organizer-flex organizer-h-full organizer-flex-col organizer-gap-2">
          <label
            htmlFor="gemfolders-funnel-email-input"
            className="organizer-text-sm organizer-font-semibold organizer-leading-5">
            {t("funnelEmailLabel")}
          </label>
          <input
            ref={emailRef}
            id="gemfolders-funnel-email-input"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            className="organizer-h-12 organizer-w-full organizer-shrink-0 organizer-rounded-xl organizer-border organizer-border-text-muted organizer-bg-bg-input organizer-px-3.5 organizer-text-[15px] organizer-text-text-primary organizer-outline-none placeholder:organizer-text-text-placeholder focus:organizer-border-[var(--funnel-accent)]"
          />
          <Row
            mark="mail"
            title={t("funnelNoPassword")}
            text={t("funnelNoPasswordBody")}
          />
        </form>
      ),
      primary: (
        <button
          type="submit"
          form="gemfolders-funnel-email"
          data-funnel="primary"
          disabled={busy}
          className={PRIMARY}>
          {t(busy ? "sending" : "funnelSendLink")}
        </button>
      ),
      second: (
        <button
          type="button"
          data-funnel="google"
          disabled={busy}
          className={GHOST}
          onClick={continueWithGoogle}>
          <GoogleIcon size={18} />
          {t("funnelGoogle")}
        </button>
      )
    },
    sent: {
      title: t("funnelSentTitle"),
      sub: t("funnelSentSub"),
      body: (
        <>
          <Row mark={1} title={t("funnelSent1")} text={t("funnelSent1Body")} />
          <Row mark={2} title={t("funnelSent2")} text={t("funnelSent2Body")} />
          <Row mark={3} title={t("funnelSent3")} text={nextAfterSignIn} />
        </>
      ),
      primary: primary(t(busy ? "signingIn" : "funnelClickedLink"), checkSession),
      second: (
        <button
          type="button"
          disabled={busy}
          className={GHOST}
          onClick={() => void sendLink()}>
          {t("funnelResend")}
        </button>
      )
    },
    plans: {
      title: t("funnelPlansTitle"),
      sub: t("funnelPlansSub"),
      body: <PlanOptions t={t} value={planId} onChange={setPlanId} fill />,
      primary: primary(buyPlanLabel(t, planId), buy),
      second:
        !user || trialAvailable ? (
          <button type="button" data-funnel="trial" className={GHOST} onClick={chooseTrial}>
            {t("funnelTrialFirst", { days: TRIAL_DAYS })}
          </button>
        ) : undefined
    },
    paying: {
      title: t("funnelPayingTitle"),
      sub: t("funnelPayingSub"),
      body: paySteps,
      primary: primary(t("funnelPayAgain"), buy),
      second: seePlans
    },
    done: {
      title: t(already ? "funnelAlreadyTitle" : buying ? "funnelProOpen" : "funnelTrialOn"),
      sub: already
        ? t("funnelAlreadySub")
        : buying
          ? t("funnelProOpenSub")
          : t("funnelTrialOnSub", { days: TRIAL_DAYS }),
      body: (
        <>
          <Row mark="folder" title={t("createFolder")} text={t("funnelStart1Body")} />
          <Row mark="bookmark" title={t("funnelStart2")} text={t("funnelStart2Body")} />
          <Row mark="prompt" title={t("funnelStart3")} text={t("funnelStart3Body")} />
        </>
      ),
      primary: primary(t(totalFolderCount ? "createFolder" : "funnelFirstFolder"), (e) => {
        const anchorRect = toAnchorRect(e.currentTarget)
        close()
        // The left section opens it; when that is hidden, open it right here.
        const handled = !globalThis.dispatchEvent(
          new Event(CREATE_FOLDER_EVENT, { cancelable: true })
        )
        if (!handled) onOpen("createFolder", { anchorRect })
      }),
      second: (
        <button type="button" data-funnel="free" className={GHOST} onClick={close}>
          {t("funnelToGemini")}
        </button>
      ),
      last: already ? null : note(buying ? "funnelReceipt" : "funnelNoCharge")
    }
  }
  const view = views[step]

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gemfolders-funnel-title"
      data-funnel-step={step}
      className="gemfolders-funnel organizer-flex organizer-max-h-[calc(100dvh-16px)] organizer-w-[440px] organizer-max-w-[calc(100vw-32px)] organizer-flex-col organizer-overflow-y-auto organizer-rounded-3xl organizer-border organizer-border-border-default organizer-bg-bg-background organizer-px-8 organizer-pb-7 organizer-pt-3 organizer-text-center organizer-text-text-primary organizer-shadow-2xl">
      <div className="organizer-flex organizer-h-11 organizer-shrink-0 organizer-items-center organizer-justify-between">
        {stack.length > 0 ? (
          <button
            type="button"
            data-funnel="back"
            className={`${LINK} organizer-ml-[-12px] organizer-gap-1 !organizer-pl-1.5`}
            onClick={back}>
            <ChevronLeft size={18} aria-hidden="true" />
            {t("funnelBack")}
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          aria-label={t("close")}
          onClick={close}
          className={`${LINK} organizer-mr-[-12px] organizer-w-11 !organizer-px-0`}>
          <X size={18} />
        </button>
      </div>

      <div
        data-slot="head"
        className="gemfolders-funnel-head organizer-flex organizer-h-36 organizer-shrink-0 organizer-flex-col organizer-items-center">
        <img
          src={gemfoldersIcon}
          alt=""
          draggable={false}
          className="organizer-mb-2.5 organizer-h-12 organizer-w-12 organizer-select-none"
        />
        <h1
          id="gemfolders-funnel-title"
          ref={titleRef}
          tabIndex={-1}
          className="organizer-whitespace-nowrap organizer-text-2xl organizer-font-bold organizer-leading-[30px] organizer-tracking-[-0.02em] organizer-outline-none">
          {highlightPro(view.title)}
        </h1>
        <p className="organizer-mt-1.5 organizer-max-w-[340px] organizer-text-balance organizer-text-[15px] organizer-leading-[22px] organizer-text-[var(--funnel-text)]">
          {view.sub}
        </p>
      </div>

      <div
        key={step}
        data-slot="body"
        className="gemfolders-funnel-step organizer-mb-5 organizer-mt-[18px] organizer-flex organizer-h-48 organizer-shrink-0 organizer-flex-col organizer-gap-2 organizer-text-left">
        {view.body}
      </div>

      <div
        data-slot="foot"
        className="organizer-flex organizer-h-[154px] organizer-shrink-0 organizer-flex-col organizer-items-center organizer-gap-2">
        {view.primary}
        {view.second}
        <div data-slot="last" className="organizer-mt-auto organizer-h-11">
          {view.last === undefined ? free : view.last}
        </div>
      </div>
    </div>
  )
}

export default FunnelModal
