import { detectBrowser } from "./browser"
import { supabase } from "./supabase"

export const MAGIC_LINK_PENDING_KEY = "gf_magic_link_pending"

/** Emails a sign-in link. Throws when Supabase refuses to send it. */
export async function sendMagicLink(email: string): Promise<void> {
  // Chrome keeps using the project's Site URL unchanged. Edge and Firefox
  // have a different extension origin (Firefox's is random per install),
  // so send the link back to this build's own options page. The URL must
  // be allowed in Supabase Auth > URL Configuration > Redirect URLs.
  const { error } = await supabase.auth.signInWithOtp({
    email,
    ...(detectBrowser() === "chrome"
      ? {}
      : { options: { emailRedirectTo: chrome.runtime.getURL("options.html") } })
  })
  if (error) throw error
  chrome.storage.local.set({ [MAGIC_LINK_PENDING_KEY]: Date.now() })
}
