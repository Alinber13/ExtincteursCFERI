import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import PropTypes from 'prop-types'
import { supabase, isSupabaseConfigured, SUPABASE_CONFIG_ERROR_MESSAGE } from '../supabaseClient'

const BADGE_VARIANTS = [
  { value: 'badge badge-green', label: 'Badge vert (succès)' },
  { value: 'badge badge-amber', label: 'Badge orange (attention)' },
  { value: 'badge badge-red', label: 'Badge rouge (alerte)' },
  { value: 'badge badge-blue', label: 'Badge bleu (information)' },
]

// eslint-disable-next-line react-refresh/only-export-components
export const OPTION_CATEGORIES = {
  extincteur_types: {
    label: "Types d'extincteur",
    description: 'Options proposées lors de la création ou du filtrage des extincteurs.',
    metadataFields: [],
  },
  extincteur_statuses: {
    label: "Statuts d'extincteur",
    description: 'Valeurs possibles pour le statut des extincteurs et rendu visuel associé.',
    metadataFields: [
      {
        name: 'badgeClass',
        label: 'Style de badge',
        type: 'select',
        options: BADGE_VARIANTS,
      },
    ],
  },
  intervention_types: {
    label: "Types d'intervention",
    description: 'Liste utilisée lors de la saisie et du filtrage des interventions.',
    metadataFields: [],
  },
  stock_mouvement_types: {
    label: 'Types de mouvement de stock',
    description: 'Choix disponibles lors de la création des mouvements de stock.',
    metadataFields: [
      {
        name: 'impact',
        label: 'Impact sur le stock',
        type: 'select',
        options: [
          { value: 'in', label: 'Entrée (+)' },
          { value: 'out', label: 'Sortie (−)' },
        ],
      },
    ],
  },
  email_templates: {
    label: "Emails de vérification",
    description:
      'Personnalisez les messages envoyés aux utilisateurs lors de la vérification de leur adresse email.',
    metadataFields: [
      {
        name: 'subject',
        label: "Objet de l'email",
        type: 'text',
      },
      {
        name: 'body',
        label: 'Contenu du message',
        type: 'textarea',
        rows: 6,
      },
    ],
  },
}

const DEFAULT_OPTIONS = {
  extincteur_types: [
    { value: 'CO₂', label: 'CO₂', order: 1 },
    { value: 'Poudre ABC', label: 'Poudre ABC', order: 2 },
    { value: 'Eau pulvérisée', label: 'Eau pulvérisée', order: 3 },
    { value: 'Mousse', label: 'Mousse', order: 4 },
    { value: 'Autre', label: 'Autre', order: 5 },
  ],
  extincteur_statuses: [
    { value: 'operationnel', label: 'Opérationnel', metadata: { badgeClass: 'badge badge-green' }, order: 1 },
    { value: 'a_recharger', label: 'À recharger', metadata: { badgeClass: 'badge badge-amber' }, order: 2 },
    { value: 'hors_service', label: 'Hors service', metadata: { badgeClass: 'badge badge-red' }, order: 3 },
  ],
  intervention_types: [
    { value: 'controle', label: 'Contrôle', order: 1 },
    { value: 'recharge', label: 'Recharge', order: 2 },
    { value: 'remplacement', label: 'Remplacement', order: 3 },
    { value: 'mise_au_rebut', label: 'Mise au rebut', order: 4 },
  ],
  stock_mouvement_types: [
    { value: 'entree', label: 'Entrée en stock', metadata: { impact: 'in' }, order: 1 },
    { value: 'sortie', label: 'Sortie de stock', metadata: { impact: 'out' }, order: 2 },
  ],
  email_templates: [
    {
      value: 'verification_email',
      label: 'Email de vérification',
      metadata: {
        subject: 'Confirmez votre adresse email',
        body:
          'Bonjour,\n\nMerci pour votre inscription sur la plateforme CFERI Extincteurs.\nCliquez sur le lien de vérification dans l\'email reçu pour activer votre compte.\n\nÀ très vite !',
      },
      order: 1,
    },
  ],
}

const OptionsContext = createContext()

const buildDefaultMap = () =>
  Object.fromEntries(
    Object.entries(DEFAULT_OPTIONS).map(([category, items]) => [
      category,
      items.map((item, index) => ({
        ...item,
        id: item.id ?? null,
        order: item.order ?? index + 1,
        metadata: item.metadata ?? {},
      })),
    ]),
  )

export const OptionsProvider = ({ children }) => {
  const [options, setOptions] = useState(buildDefaultMap())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const fetchOptions = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setError(SUPABASE_CONFIG_ERROR_MESSAGE)
      setOptions(buildDefaultMap())
      return { error: SUPABASE_CONFIG_ERROR_MESSAGE }
    }

    setLoading(true)
    const { data, error: fetchError } = await supabase
      .from('dropdown_options')
      .select('id, category, value, label, order, metadata')
      .order('category', { ascending: true })
      .order('order', { ascending: true })
      .order('label', { ascending: true })

    if (fetchError) {
      setError(fetchError.message)
      setOptions(buildDefaultMap())
      setLoading(false)
      return { error: fetchError.message }
    }

    const grouped = buildDefaultMap()

    if (Array.isArray(data)) {
      data.forEach((item) => {
        const categoryKey = item.category
        const entry = {
          id: item.id,
          value: item.value,
          label: item.label,
          order: item.order ?? grouped[categoryKey]?.length ?? 0,
          metadata: item.metadata ?? {},
        }
        if (grouped[categoryKey]) {
          grouped[categoryKey] = [...grouped[categoryKey], entry]
        } else {
          grouped[categoryKey] = [entry]
        }
      })

      Object.keys(grouped).forEach((categoryKey) => {
        grouped[categoryKey] = grouped[categoryKey]
          .map((item, index) => ({
            ...item,
            order: item.order ?? index + 1,
          }))
          .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      })
    }

    setOptions(grouped)
    setError(null)
    setLoading(false)
    return { data: grouped }
  }, [])

  useEffect(() => {
    fetchOptions()
  }, [fetchOptions])

  const getOptions = useCallback(
    (category) => options[category] ?? DEFAULT_OPTIONS[category] ?? [],
    [options],
  )

  const upsertOption = useCallback(
    async ({ id, category, value, label, order, metadata }) => {
      if (!isSupabaseConfigured || !supabase) {
        return { error: new Error(SUPABASE_CONFIG_ERROR_MESSAGE) }
      }

      const payload = {
        category,
        value,
        label,
        order,
        metadata: metadata && Object.keys(metadata).length > 0 ? metadata : null,
      }

      if (id) {
        payload.id = id
      }

      const { error: upsertError } = await supabase.from('dropdown_options').upsert(payload, {
        onConflict: 'id',
      })

      if (upsertError) {
        return { error: upsertError }
      }

      await fetchOptions()
      return { data: true }
    },
    [fetchOptions],
  )

  const upsertOptionsBatch = useCallback(
    async (items) => {
      if (!isSupabaseConfigured || !supabase) {
        return { error: new Error(SUPABASE_CONFIG_ERROR_MESSAGE) }
      }

      if (!Array.isArray(items) || items.length === 0) {
        return { data: true }
      }

      const payload = items.map((item) => {
        const prepared = {
          category: item.category,
          value: item.value,
          label: item.label,
          order: item.order,
          metadata:
            item.metadata && Object.keys(item.metadata).length > 0 ? item.metadata : null,
        }

        if (item.id) {
          prepared.id = item.id
        }

        return prepared
      })

      const { error: upsertError } = await supabase
        .from('dropdown_options')
        .upsert(payload, { onConflict: 'id' })

      if (upsertError) {
        return { error: upsertError }
      }

      await fetchOptions()
      return { data: true }
    },
    [fetchOptions],
  )

  const deleteOption = useCallback(
    async (id) => {
      if (!isSupabaseConfigured || !supabase) {
        return { error: new Error(SUPABASE_CONFIG_ERROR_MESSAGE) }
      }

      const { error: deleteError } = await supabase
        .from('dropdown_options')
        .delete()
        .eq('id', id)

      if (deleteError) {
        return { error: deleteError }
      }

      await fetchOptions()
      return { data: true }
    },
    [fetchOptions],
  )

  const resetCategory = useCallback(
    async (category) => {
      if (!isSupabaseConfigured || !supabase) {
        return { error: new Error(SUPABASE_CONFIG_ERROR_MESSAGE) }
      }

      const { error: deleteError } = await supabase
        .from('dropdown_options')
        .delete()
        .eq('category', category)

      if (deleteError) {
        return { error: deleteError }
      }

      const defaults = DEFAULT_OPTIONS[category]
      if (defaults && defaults.length > 0) {
        const payload = defaults.map((item, index) => ({
          category,
          value: item.value,
          label: item.label,
          order: item.order ?? index + 1,
          metadata: item.metadata ?? null,
        }))

        const { error: insertError } = await supabase.from('dropdown_options').insert(payload)
        if (insertError) {
          return { error: insertError }
        }
      }

      await fetchOptions()
      return { data: true }
    },
    [fetchOptions],
  )

  const contextValue = useMemo(
    () => ({
      options,
      loading,
      error,
      getOptions,
      refreshOptions: fetchOptions,
      upsertOption,
      upsertOptionsBatch,
      deleteOption,
      resetCategory,
      defaultOptions: DEFAULT_OPTIONS,
      categories: OPTION_CATEGORIES,
      badgeVariants: BADGE_VARIANTS,
    }),
    [deleteOption, error, fetchOptions, getOptions, loading, options, resetCategory, upsertOption, upsertOptionsBatch],
  )

  return <OptionsContext.Provider value={contextValue}>{children}</OptionsContext.Provider>
}

OptionsProvider.propTypes = {
  children: PropTypes.node.isRequired,
}

// eslint-disable-next-line react-refresh/only-export-components
export const useOptions = () => {
  const context = useContext(OptionsContext)
  if (!context) {
    throw new Error('useOptions doit être utilisé avec OptionsProvider')
  }
  return context
}
