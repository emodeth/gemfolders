import type { Session, User } from "@supabase/supabase-js"
import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from "react"

import { identify, track } from "~lib/analytics"
import { signOutFromGoogle } from "~lib/googleAuth"
import { MAGIC_LINK_PENDING_KEY } from "~lib/magicLink"
import { SESSION_KEY, supabase } from "~lib/supabase"

interface AuthContextType {
  user: User | null
  session: Session | null
  isLoading: boolean
  logout: () => Promise<void>
  refreshSession: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children
}) => {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const refreshSession = useCallback(async () => {
    setIsLoading(true)
    // Gemini tabs share one session lock, and a busy tab can make this time
    // out. That says nothing about being signed in, so try once more.
    const read = () => supabase.auth.getSession()
    try {
      const { data: { session } } = await read().catch(read)
      setSession(session)
      setUser(session?.user ?? null)
    } catch (error) {
      console.error("Reading the session failed:", error)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setUser(session?.user ?? null)
      setIsLoading(false)
    })

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user) {
        identify(session.user.id)
        chrome.storage.local.get([MAGIC_LINK_PENDING_KEY], (result) => {
          if (result?.[MAGIC_LINK_PENDING_KEY]) {
            chrome.storage.local.remove(MAGIC_LINK_PENDING_KEY)
            track("signed_in", { method: "magic_link" })
          }
        })
      }
      setSession(session)
      setUser(session?.user ?? null)
      setIsLoading(false)
    })

    return () => subscription.unsubscribe()
  }, [])

  // An email link signs in on the extension's own page. Supabase only tells
  // tabs of the same origin, so pick the new session up from storage.
  const signedIn = !!user
  useEffect(() => {
    if (signedIn) return
    const onChanged = (
      changes: { [key: string]: chrome.storage.StorageChange },
      area: string
    ) => {
      if (area === "local" && changes[SESSION_KEY]?.newValue) void refreshSession()
    }
    chrome.storage.onChanged.addListener(onChanged)
    return () => chrome.storage.onChanged.removeListener(onChanged)
  }, [signedIn, refreshSession])

  const logout = async () => {
    await signOutFromGoogle()
    await supabase.auth.signOut()
    setSession(null)
    setUser(null)
  }

  const value = useMemo(
    () => ({ user, session, isLoading, logout, refreshSession }),
    [user, session, isLoading, refreshSession]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider")
  }
  return context
}
