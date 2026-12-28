import icon from "data-base64:../../assets/icon.png"
import { ExternalLink } from "lucide-react"
import type { ReactNode } from "react"

import { usePageI18n } from "~lib/i18n"

import "./StatusPage.css"

export const GEMINI_URL = "https://gemini.google.com"

const BADGES: Record<string, ReactNode> = {
  "signing-in": <path d="M12 3a9 9 0 1 1-9 9" />,
  "signed-in": <path d="M5 12.5l4.5 4.5L19 7.5" />,
  failed: <path d="M12 6v7M12 17.6v.1" />
}

/** Same look as the website's 404 and payment pages. Nothing moves between states. */
export const StatusPage = ({
  title,
  text,
  view,
  children
}: {
  title: string
  text?: string
  view?: string
  children?: ReactNode
}) => (
  <main className="options-page" data-view={view}>
    <div className="options-icon">
      <img src={icon} alt="Gemfolders" />
      {view && BADGES[view] && (
        <span className="options-badge" aria-hidden="true">
          <svg viewBox="0 0 24 24">{BADGES[view]}</svg>
        </span>
      )}
    </div>
    <div role="status">
      <h1 className="options-title">{title}</h1>
      <p className="options-text">{text}</p>
    </div>
    <div className="options-actions">{children}</div>
  </main>
)

export const OpenGemini = () => {
  const { t } = usePageI18n()
  return (
    <a className="options-button" href={GEMINI_URL}>
      {t("welcomeOpenGemini")}
      <ExternalLink size={16} aria-hidden="true" />
    </a>
  )
}
