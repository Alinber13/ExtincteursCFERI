import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, isSupabaseConfigured, SUPABASE_CONFIG_ERROR_MESSAGE } from '../supabaseClient.js'
import { useOptions } from '../contexts/OptionsContext.jsx'

const normaliseLabelPart = (value) => {
  if (value == null) {
    return ''
  }

  if (typeof value === 'string') {
    return value.trim()
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return `${value}`
  }

  return ''
}

const formatStockLabel = (type, volume) => {
  const safeType = normaliseLabelPart(type)
  const safeVolume = normaliseLabelPart(volume)

  if (safeType && safeVolume) {
    return `${safeType} ${safeVolume}`
  }

  if (safeType) {
    return safeType
  }

  if (safeVolume) {
    return safeVolume
  }

  return 'Référence'
}

const pickCardIcon = (type) => {
  if (!type) return '🧯'
  const lowered = type.toLowerCase()

  if (lowered.includes('ep') || lowered.includes('eau')) {
    return '💧'
  }
  if (lowered.includes('poudre')) {
    return '🔥'
  }
  if (lowered.includes('co2') || lowered.includes('co₂')) {
    return '💨'
  }
  if (lowered.includes('mousse')) {
    return '🫧'
  }

  return '🧯'
}

const Dashboard = () => {
  const { getOptions } = useOptions()
  const statutOptions = getOptions('extincteur_statuses')
  const typeOptions = getOptions('extincteur_types')

  const statutMetadata = useMemo(() => {
    if (!statutOptions.length) return {}
    return statutOptions.reduce((acc, item) => {
      acc[item.value] = {
        label: item.label,
        badgeClass: item.metadata?.badgeClass ?? 'badge badge-blue',
        severity: item.metadata?.badgeClass?.includes('red') ? 'alert' : 'normal',
      }
      return acc
    }, {})
  }, [statutOptions])

  const typeLabelMap = useMemo(() => {
    if (!typeOptions.length) return {}
    return typeOptions.reduce((acc, item) => {
      acc[item.value] = item.label
      return acc
    }, {})
  }, [typeOptions])

  const [stocks, setStocks] = useState([])
  const [extincteurs, setExtincteurs] = useState([])
  const [fallbackStocks, setFallbackStocks] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [filters, setFilters] = useState({ statut: 'all', type: 'all' })

  useEffect(() => {
    const loadData = async () => {
      setLoading(true)
      setError(null)

      if (!isSupabaseConfigured || !supabase) {
        setError(SUPABASE_CONFIG_ERROR_MESSAGE)
        setStocks([])
        setExtincteurs([])
        setLoading(false)
        return
      }

      const [stocksResponse, extincteursResponse] = await Promise.all([
        supabase
          .from('stocks')
          .select('id, type, volume, quantite, stock_min, updated_at')
          .order('type', { ascending: true })
          .order('volume', { ascending: true }),
        supabase
          .from('extincteurs')
          .select('id, numero, type, capacite, statut')
          .order('numero', { ascending: true }),
      ])

      if (stocksResponse.error || extincteursResponse.error) {
        setError(stocksResponse.error?.message ?? extincteursResponse.error?.message ?? 'Erreur inconnue')
        setStocks([])
        setExtincteurs([])
        setFallbackStocks([])
        setLoading(false)
        return
      }

      const freshStocks = stocksResponse.data ?? []
      const freshExtincteurs = extincteursResponse.data ?? []

      const groupedFallback = freshExtincteurs.reduce((acc, item) => {
        const typeKey = item.type ?? 'Référence'
        const volumeKey = item.capacite ?? null
        const key = `${typeKey}__${volumeKey ?? 'na'}`
        if (!acc[key]) {
          acc[key] = {
            id: `fallback-${key}`,
            type: typeKey,
            volume: volumeKey,
            quantite: 0,
            stock_min: 0,
            isFallback: true,
          }
        }
        acc[key].quantite += 1
        return acc
      }, {})

      const fallbackList = Object.values(groupedFallback)
      const stockKeys = new Set(
        freshStocks.map((item) => `${item.type ?? 'Référence'}__${item.volume ?? 'na'}`),
      )
      const missingFallback = fallbackList.filter((item) => !stockKeys.has(`${item.type ?? 'Référence'}__${item.volume ?? 'na'}`))

      setStocks(freshStocks)
      setExtincteurs(freshExtincteurs)
      setFallbackStocks(freshStocks.length === 0 ? fallbackList : missingFallback)
      setLoading(false)
    }

    loadData()
  }, [])

  const stockCards = useMemo(() => {
    const sourceStocks = [...stocks, ...fallbackStocks]

    if (sourceStocks.length === 0) {
      const fallbackOptions = typeOptions.length
        ? typeOptions
        : [{ value: 'stock', label: 'Stock global' }]

      return fallbackOptions.map((option, index) => ({
        id: option.value ?? `placeholder-${index}`,
        label: option.label,
        available: 0,
        minimum: 0,
        icon: pickCardIcon(option.label),
        variant: 'placeholder',
        isPlaceholder: true,
      }))
    }

    return sourceStocks.map((item, index) => {
      const available = Number.isFinite(item.quantite) ? item.quantite : 0
      const minimum = Number.isFinite(item.stock_min) ? item.stock_min : 0
      const isUnderMin = minimum > 0 && available < minimum

      const baseCard = {
        id: item.id ?? `stock-${index}`,
        label: formatStockLabel(item.type, item.volume),
        available,
        minimum,
        icon: pickCardIcon(item.type),
        variant: isUnderMin ? 'warning' : 'default',
        isPlaceholder: Boolean(item.isFallback),
      }

      if (item.isFallback) {
        return { ...baseCard, variant: 'placeholder' }
      }

      return baseCard
    })
  }, [stocks, fallbackStocks, typeOptions])

  const filteredExtincteurs = useMemo(() => {
    const term = searchTerm.trim().toLowerCase()

    return extincteurs.filter((item) => {
      const matchStatut = filters.statut === 'all' || item.statut === filters.statut
      const matchType = filters.type === 'all' || item.type === filters.type

      if (!matchStatut || !matchType) {
        return false
      }

      if (!term) {
        return true
      }

      const haystack = [item.numero, item.type, item.capacite]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()

      return haystack.includes(term)
    })
  }, [extincteurs, filters.statut, filters.type, searchTerm])

  const alertCount = useMemo(
    () =>
      extincteurs.filter((item) => {
        const info = statutMetadata[item.statut]
        if (!info) {
          return false
        }
        return info.badgeClass.includes('amber') || info.badgeClass.includes('red')
      }).length,
    [extincteurs, statutMetadata],
  )

  const tabs = useMemo(
    () => [
      { id: 'stock', label: 'Stock', to: '/', active: true },
      { id: 'alertes', label: `Alertes${alertCount > 0 ? ` (${alertCount})` : ''}`, to: '/interventions' },
      { id: 'deltafeu', label: 'DELTAFEU', to: '/stock' },
      { id: 'historique', label: 'Historique', to: '/interventions' },
      { id: 'extincteurs', label: 'Extincteurs', to: '/extincteurs' },
    ],
    [alertCount],
  )

  return (
    <section className="dashboard-layout">
      <header className="section-header dashboard-hero">
        <div className="dashboard-hero-brand">
          <span className="dashboard-hero-icon" aria-hidden="true">
            🔥
          </span>
          <div>
            <h2>CFERI Gestion Extincteurs</h2>
            <p>Vue d'ensemble en temps réel du stock et des équipements</p>
          </div>
        </div>
        <div className="dashboard-hero-actions">
          <Link className="icon-button" to="/utilisateurs" aria-label="Espace utilisateur">
            👤
          </Link>
          <Link className="icon-button" to="/interventions" aria-label="Alertes et notifications">
            🔔
          </Link>
          <Link className="icon-button" to="/stock" aria-label="Export et mouvements">
            🔄
          </Link>
        </div>
      </header>

      <div className="dashboard-cards">
        {stockCards.map((card) => (
          <article
            key={card.id}
            className={`dashboard-card ${
              card.variant === 'warning' ? 'dashboard-card-warning' : ''
            } ${card.isPlaceholder ? 'dashboard-card-placeholder' : ''}`}
          >
            <span className="dashboard-card-icon" aria-hidden="true">
              {card.icon}
            </span>
            <p className="dashboard-card-label">{card.label}</p>
            <p className="dashboard-card-value">
              {card.available}
              <span className="dashboard-card-total">/{card.minimum}</span>
            </p>
          </article>
        ))}
      </div>

      <div className="dashboard-tabs">
        {tabs.map((tab) => (
          <Link key={tab.id} to={tab.to} className={`dashboard-tab ${tab.active ? 'active' : ''}`}>
            {tab.label}
          </Link>
        ))}
      </div>

      {error && <p className="auth-error">{error}</p>}

      <div className="dashboard-table">
        <div className="dashboard-table-toolbar">
          <div className="dashboard-search">
            <input
              type="search"
              placeholder="Rechercher par numéro..."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
            />
          </div>

          <div className="dashboard-filters">
            <select
              value={filters.type}
              onChange={(event) => setFilters((prev) => ({ ...prev, type: event.target.value }))}
            >
              <option value="all">Tous les types</option>
              {typeOptions.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>

            <select
              value={filters.statut}
              onChange={(event) => setFilters((prev) => ({ ...prev, statut: event.target.value }))}
            >
              <option value="all">Tous les statuts</option>
              {statutOptions.map((statut) => (
                <option key={statut.value} value={statut.value}>
                  {statut.label}
                </option>
              ))}
            </select>
          </div>

          <div className="dashboard-actions">
            <Link className="dashboard-action dashboard-action-green" to="/stock">
              Mouvement
            </Link>
            <Link className="dashboard-action dashboard-action-red" to="/interventions">
              Signaler
            </Link>
            <button type="button" className="dashboard-action dashboard-action-purple">
              Photo
            </button>
            <button type="button" className="dashboard-action dashboard-action-blue">
              Export PDF
            </button>
          </div>
        </div>

        <div className="dashboard-table-wrapper">
          {loading ? (
            <div className="dashboard-placeholder">
              <div className="loader" aria-hidden="true" />
              <p className="loading-text">Chargement des extincteurs…</p>
            </div>
          ) : filteredExtincteurs.length === 0 ? (
            <div className="dashboard-placeholder">
              <p>Aucun extincteur trouvé</p>
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th scope="col">Numéro</th>
                  <th scope="col">Statut</th>
                  <th scope="col">Type</th>
                </tr>
              </thead>
              <tbody>
                {filteredExtincteurs.map((item) => {
                  const statutInfo = statutMetadata[item.statut] ?? {
                    label: item.statut ?? 'Non défini',
                    badgeClass: 'badge badge-blue',
                  }
                  const typeLabel = typeLabelMap[item.type] ?? item.type ?? 'Inconnu'
                  const capacity = item.capacite ? ` (${item.capacite})` : ''

                  return (
                    <tr key={item.id ?? item.numero}>
                      <td>{item.numero ?? '—'}</td>
                      <td>
                        <span className={statutInfo.badgeClass}>{statutInfo.label}</span>
                      </td>
                      <td>{`${typeLabel}${capacity}`}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  )
}

export default Dashboard
