import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

import { getAuthToken, resetGuestSessionId, setAuthToken, trenchApi, type AuthUser } from '../api/trenchApi'
import { DEFAULT_AVATAR_ID } from '../data/avatars'

const AUTH_USER_KEY = 'trenchfun:auth_user_v1'

function readSavedUser(): AuthUser | null {
  if (typeof window === 'undefined') return null
  if (!getAuthToken()) return null
  try {
    const raw = window.localStorage.getItem(AUTH_USER_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<AuthUser>
    if (typeof parsed.id === 'string' && typeof parsed.username === 'string') {
      return {
        id: parsed.id,
        username: parsed.username,
        avatar: typeof parsed.avatar === 'string' && parsed.avatar ? parsed.avatar : DEFAULT_AVATAR_ID,
        createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : '',
      }
    }
  } catch {
    // Ignore corrupt local user cache
  }
  return null
}

function saveUser(user: AuthUser | null) {
  if (typeof window === 'undefined') return
  try {
    if (user) {
      window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user))
    } else {
      window.localStorage.removeItem(AUTH_USER_KEY)
    }
  } catch {
    // Ignore storage errors
  }
}

type AuthContextValue = {
  user: AuthUser | null
  initializing: boolean
  signup: (username: string, password: string, avatar?: string) => Promise<{ user: AuthUser; recoveryCode?: string }>
  login: (username: string, password: string) => Promise<AuthUser>
  resetPassword: (
    username: string,
    recoveryCode: string,
    newPassword: string,
  ) => Promise<{ user: AuthUser; recoveryCode?: string }>
  regenerateRecoveryCode: () => Promise<string>
  updateAvatar: (avatar: string) => Promise<AuthUser>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => readSavedUser())
  const [initializing, setInitializing] = useState(() => Boolean(getAuthToken()))
  const authGenRef = useRef(0)

  useEffect(() => {
    const token = getAuthToken()
    if (!token) {
      setInitializing(false)
      return
    }
    let active = true
    const startGen = authGenRef.current
    trenchApi
      .getMe()
      .then(({ user: freshUser, unauthorized }) => {
        if (!active || authGenRef.current !== startGen || getAuthToken() !== token) return
        if (unauthorized) {
          setAuthToken(null)
          saveUser(null)
          setUser(null)
        } else if (freshUser) {
          saveUser(freshUser)
          setUser(freshUser)
        }
      })
      .catch(() => {
        // Keep cached user across temporary offline/server wakeups
      })
      .finally(() => {
        if (active) setInitializing(false)
      })
    return () => {
      active = false
    }
  }, [])

  const signup = useCallback(async (username: string, password: string, avatar?: string) => {
    const res = await trenchApi.signup(username, password, avatar)
    authGenRef.current += 1
    resetGuestSessionId()
    setAuthToken(res.token)
    saveUser(res.user)
    setUser(res.user)
    return { user: res.user, recoveryCode: res.recoveryCode }
  }, [])

  const login = useCallback(async (username: string, password: string) => {
    const res = await trenchApi.login(username, password)
    authGenRef.current += 1
    setAuthToken(res.token)
    saveUser(res.user)
    setUser(res.user)
    return res.user
  }, [])

  const resetPassword = useCallback(async (username: string, recoveryCode: string, newPassword: string) => {
    const res = await trenchApi.resetPassword(username, recoveryCode, newPassword)
    authGenRef.current += 1
    setAuthToken(res.token)
    saveUser(res.user)
    setUser(res.user)
    return { user: res.user, recoveryCode: res.recoveryCode }
  }, [])

  const regenerateRecoveryCode = useCallback(async () => {
    const res = await trenchApi.regenerateRecoveryCode()
    return res.recoveryCode
  }, [])

  const updateAvatar = useCallback(async (avatar: string) => {
    const updated = await trenchApi.updateAvatar(avatar)
    authGenRef.current += 1
    saveUser(updated)
    setUser(updated)
    return updated
  }, [])

  const logout = useCallback(() => {
    authGenRef.current += 1
    void trenchApi.logout()
    resetGuestSessionId()
    setAuthToken(null)
    saveUser(null)
    setUser(null)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      initializing,
      signup,
      login,
      resetPassword,
      regenerateRecoveryCode,
      updateAvatar,
      logout,
    }),
    [user, initializing, signup, login, resetPassword, regenerateRecoveryCode, updateAvatar, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
