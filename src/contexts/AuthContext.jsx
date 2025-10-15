import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import PropTypes from 'prop-types'
import { supabase, isSupabaseConfigured, SUPABASE_CONFIG_ERROR_MESSAGE } from '../supabaseClient'

const AuthContext = createContext()

export const AuthProvider = ({ children }) => {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState(null)

  const loadProfile = useCallback(async (userId) => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthError(SUPABASE_CONFIG_ERROR_MESSAGE)
      setProfile(null)
      return null
    }

    if (!userId) {
      setProfile(null)
      return null
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('id, email, full_name, role, created_at')
      .eq('id', userId)
      .maybeSingle()

    if (error) {
      setAuthError(error.message)
      setProfile(null)
      return null
    }

    setProfile(data)
    return data
  }, [setAuthError, setProfile])

  useEffect(() => {
    let mounted = true

    const markAsLoaded = () => {
      if (mounted) {
        setLoading(false)
        // eslint-disable-next-line no-console
        console.debug('[Auth] Loading state ended')
      }
    }

    if (!isSupabaseConfigured || !supabase) {
      // eslint-disable-next-line no-console
      console.debug('[Auth] Supabase non configuré')
      setAuthError(SUPABASE_CONFIG_ERROR_MESSAGE)
      markAsLoaded()
      return undefined
    }

    const init = async () => {
      try {
        const { data, error: sessionError } = await supabase.auth.getSession()
        if (sessionError) {
          throw sessionError
        }

        if (!mounted) return

        const resolvedSession = data.session ?? null
        // eslint-disable-next-line no-console
        console.debug('[Auth] Session result', resolvedSession)

        setSession(resolvedSession)
        markAsLoaded()

        if (resolvedSession?.user) {
          loadProfile(resolvedSession.user.id).catch((profileError) => {
            // eslint-disable-next-line no-console
            console.debug('[Auth] Profile load error', profileError)
            if (!mounted) return
            setAuthError(profileError?.message ?? 'Profil utilisateur indisponible.')
          })
        } else {
          setProfile(null)
        }
      } catch (initError) {
        if (!mounted) return
        // eslint-disable-next-line no-console
        console.debug('[Auth] Session error', initError)
        setAuthError(initError.message ?? 'Erreur de récupération de session Supabase.')
        setSession(null)
        setProfile(null)
        markAsLoaded()
      }
    }

    init()

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, newSession) => {
      if (!mounted) return
      // eslint-disable-next-line no-console
      console.debug('[Auth] onAuthStateChange', newSession)
      setSession(newSession)
      if (newSession?.user) {
        loadProfile(newSession.user.id).catch((profileError) => {
          // eslint-disable-next-line no-console
          console.debug('[Auth] Profile load error', profileError)
          if (!mounted) return
          setAuthError(profileError?.message ?? 'Profil utilisateur indisponible.')
        })
      } else {
        setProfile(null)
      }
      markAsLoaded()
    })

    return () => {
      mounted = false
      listener.subscription.unsubscribe()
    }
  }, [isSupabaseConfigured, loadProfile, setAuthError, setLoading, supabase])

  const login = useCallback(
    async ({ email, password }) => {
      setAuthError(null)
      if (!isSupabaseConfigured || !supabase) {
        const error = new Error(SUPABASE_CONFIG_ERROR_MESSAGE)
        setAuthError(SUPABASE_CONFIG_ERROR_MESSAGE)
        return { error }
      }
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) {
        setAuthError(error.message)
        return { error }
      }
      setSession(data.session)
      if (data.session?.user) {
        await loadProfile(data.session.user.id)
      }
      return { data }
    },
    [loadProfile, setAuthError],
  )

  const signup = useCallback(
    async ({ email, password, fullName }) => {
      setAuthError(null)
      if (!isSupabaseConfigured || !supabase) {
        const error = new Error(SUPABASE_CONFIG_ERROR_MESSAGE)
        setAuthError(SUPABASE_CONFIG_ERROR_MESSAGE)
        return { error }
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName },
        },
      })

      if (error) {
        setAuthError(error.message)
        return { error }
      }

      const userId = data.user?.id

      if (userId && data.session) {
        await loadProfile(userId)
      }

      return { data }
    },
    [loadProfile, setAuthError],
  )

  const logout = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      return
    }
    await supabase.auth.signOut()
    setSession(null)
    setProfile(null)
  }, [setProfile])

  const refreshProfile = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthError(SUPABASE_CONFIG_ERROR_MESSAGE)
      return null
    }
    if (!session?.user?.id) return null
    return loadProfile(session.user.id)
  }, [loadProfile, session?.user?.id, setAuthError])

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        loading,
        authError,
        login,
        signup,
        logout,
        refreshProfile,
        setAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

AuthProvider.propTypes = {
  children: PropTypes.node.isRequired,
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth doit être utilisé à l’intérieur de AuthProvider')
  }
  return context
}
