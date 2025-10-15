import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import PropTypes from 'prop-types'
import { supabase, isSupabaseConfigured, SUPABASE_CONFIG_ERROR_MESSAGE } from '../supabaseClient'
import { useAuth } from './AuthContext.jsx'

const DEFAULT_MENU_ITEMS = [
  { id: 'dashboard', to: '/', label: 'Tableau de bord', roles: ['admin', 'user'], order: 1 },
  { id: 'extincteurs', to: '/extincteurs', label: 'Extincteurs', roles: ['admin', 'user'], order: 2 },
  { id: 'interventions', to: '/interventions', label: 'Interventions', roles: ['admin', 'user'], order: 3 },
  { id: 'stock', to: '/stock', label: 'Stock', roles: ['admin', 'user'], order: 4 },
  { id: 'utilisateurs', to: '/utilisateurs', label: 'Utilisateurs', roles: ['admin'], order: 5 },
  { id: 'administration', to: '/administration', label: 'Administration', roles: ['admin'], order: 6 },
]

const MenuContext = createContext()

const isUuid = (value) =>
  typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)

const normaliseRoles = (roles) => {
  if (!roles) return ['admin', 'user']
  if (Array.isArray(roles)) return roles.length ? roles : ['admin', 'user']
  if (typeof roles === 'string') {
    return roles
      .split(',')
      .map((role) => role.trim())
      .filter(Boolean)
  }
  return ['admin', 'user']
}

// eslint-disable-next-line react-refresh/only-export-components
export const normalizeMenuPath = (rawPath) => {
  if (!rawPath) return '/'
  let path = rawPath.trim()

  if (/^https?:\/\//i.test(path)) {
    try {
      const url = new URL(path)
      path = url.pathname || '/'
    } catch {
      // ignore, fallback to original string
    }
  }

  if (!path.startsWith('/')) {
    path = `/${path}`
  }

  path = path.replace(/\/+/g, '/')
  if (path.length > 1 && path.endsWith('/')) {
    path = path.slice(0, -1)
  }

  return path
}

const mapFromDatabase = (rows) =>
  rows.map((row, index) => ({
    id: row.id ?? row.path ?? `item-${index}`,
    to: normalizeMenuPath(row.path),
    label: row.label,
    roles: normaliseRoles(row.roles),
    order: row.order ?? index + 1,
  }))

export const MenuProvider = ({ children }) => {
  const { profile } = useAuth()
  const [menuItems, setMenuItems] = useState(DEFAULT_MENU_ITEMS)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const fetchMenuItems = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setError(SUPABASE_CONFIG_ERROR_MESSAGE)
      setMenuItems(DEFAULT_MENU_ITEMS)
      return { error: SUPABASE_CONFIG_ERROR_MESSAGE }
    }

    setLoading(true)
    const { data, error: fetchError } = await supabase
      .from('menu_items')
      .select('id, path, label, roles, order')
      .order('order', { ascending: true })

    if (fetchError) {
      setError(fetchError.message)
      setMenuItems(DEFAULT_MENU_ITEMS)
      setLoading(false)
      return { error: fetchError.message }
    }

    if (!data || data.length === 0) {
      setMenuItems(DEFAULT_MENU_ITEMS)
    } else {
      setMenuItems(mapFromDatabase(data))
    }
    setError(null)
    setLoading(false)
    return { data }
  }, [])

  useEffect(() => {
    fetchMenuItems()
  }, [fetchMenuItems, profile?.role])

  const upsertMenuItem = useCallback(
    async (item) => {
      if (!isSupabaseConfigured || !supabase) {
        return { error: new Error(SUPABASE_CONFIG_ERROR_MESSAGE) }
      }

      const payload = {
        path: normalizeMenuPath(item.to),
        label: item.label,
        roles: item.roles,
        order: item.order,
      }

      if (isUuid(item.id)) {
        payload.id = item.id
      }

      const query = supabase
        .from('menu_items')
        .upsert(payload, { onConflict: 'id' })
        .select('id, path, label, roles, order')
        .single()

      const { data, error: upsertError } = await query
      if (upsertError) {
        return { error: upsertError }
      }

      await fetchMenuItems()
      return { data }
    },
    [fetchMenuItems],
  )

  const deleteMenuItem = useCallback(
    async (id) => {
      if (!isSupabaseConfigured || !supabase) {
        return { error: new Error(SUPABASE_CONFIG_ERROR_MESSAGE) }
      }

      const { error: deleteError } = await supabase
        .from('menu_items')
        .delete()
        .eq('id', id)

      if (deleteError) {
        return { error: deleteError }
      }

      await fetchMenuItems()
      return { data: true }
    },
    [fetchMenuItems],
  )

  const resetMenusToDefaults = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      return { error: new Error(SUPABASE_CONFIG_ERROR_MESSAGE) }
    }

    const { error: deleteError } = await supabase
      .from('menu_items')
      .delete()
      .not('id', 'is', null)

    if (deleteError) {
      return { error: deleteError }
    }

    const payload = DEFAULT_MENU_ITEMS.map((item, index) => ({
      path: item.to,
      label: item.label,
      roles: item.roles,
      order: item.order ?? index + 1,
    }))

    if (payload.length > 0) {
      const { error: insertError } = await supabase
        .from('menu_items')
        .insert(payload)

      if (insertError) {
        return { error: insertError }
      }
    }

    await fetchMenuItems()
    return { data: true }
  }, [fetchMenuItems])

  const value = useMemo(
    () => ({
      menuItems,
      loading,
      error,
      refreshMenu: fetchMenuItems,
      upsertMenuItem,
      deleteMenuItem,
      defaultMenuItems: DEFAULT_MENU_ITEMS,
      resetMenusToDefaults,
    }),
    [deleteMenuItem, error, fetchMenuItems, loading, menuItems, resetMenusToDefaults, upsertMenuItem],
  )

  return <MenuContext.Provider value={value}>{children}</MenuContext.Provider>
}

MenuProvider.propTypes = {
  children: PropTypes.node.isRequired,
}

// eslint-disable-next-line react-refresh/only-export-components
export const useMenu = () => {
  const context = useContext(MenuContext)
  if (!context) {
    throw new Error('useMenu doit être utilisé avec MenuProvider')
  }
  return context
}

// eslint-disable-next-line react-refresh/only-export-components
export { DEFAULT_MENU_ITEMS }
