import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import Modal from '../components/ui/Modal.jsx'
import { supabase, isSupabaseConfigured, SUPABASE_CONFIG_ERROR_MESSAGE } from '../supabaseClient.js'
import { useOptions } from '../contexts/OptionsContext.jsx'

const formatDate = (value) => {
  if (!value) return '—'
  const dateValue = value instanceof Date ? value : new Date(value)
  return Number.isNaN(dateValue.getTime()) ? '—' : dateValue.toLocaleDateString('fr-FR')
}

const getTodayIso = () => new Date().toISOString().slice(0, 10)

const buildInitialFormData = (defaultType) => ({
  date_intervention: getTodayIso(),
  type_operation: defaultType,
  technicien: '',
  observations: '',
})

const Interventions = () => {
  const location = useLocation()
  const { getOptions } = useOptions()
  const interventionTypes = getOptions('intervention_types')
  const defaultInterventionType = interventionTypes[0]?.value ?? 'controle'
  const [interventions, setInterventions] = useState([])
  const [extincteurs, setExtincteurs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [filters, setFilters] = useState({ type: 'all', extincteurId: 'all' })
  const [formData, setFormData] = useState(() => buildInitialFormData(defaultInterventionType))
  const [selectedExtincteurs, setSelectedExtincteurs] = useState([])
  const [extincteurSelectionBuffer, setExtincteurSelectionBuffer] = useState('')

  const queryParams = useMemo(() => new URLSearchParams(location.search), [location.search])

  useEffect(() => {
    const extincteurParam = queryParams.get('extincteur')
    if (extincteurParam) {
      setFilters((prev) => ({ ...prev, extincteurId: extincteurParam }))
      setSelectedExtincteurs([extincteurParam])
    }
  }, [queryParams])

  useEffect(() => {
    if (
      formData.type_operation &&
      !interventionTypes.some((item) => item.value === formData.type_operation)
    ) {
      setFormData((prev) => ({ ...prev, type_operation: defaultInterventionType }))
    }
  }, [defaultInterventionType, formData.type_operation, interventionTypes])

  const loadExtincteurs = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setError(SUPABASE_CONFIG_ERROR_MESSAGE)
      setExtincteurs([])
      return
    }
    const { data, error: fetchError } = await supabase
      .from('extincteurs')
      .select('id, numero, localisation')
      .order('numero')
    if (fetchError) {
      setError(fetchError.message)
      setExtincteurs([])
      return
    }
    setExtincteurs(data ?? [])
  }, [])

  const loadInterventions = useCallback(async () => {
    setLoading(true)
    setError(null)
    if (!isSupabaseConfigured || !supabase) {
      setError(SUPABASE_CONFIG_ERROR_MESSAGE)
      setInterventions([])
      setLoading(false)
      return
    }
    const { data, error: fetchError } = await supabase
      .from('interventions')
      .select(
        'id, date_intervention, type_operation, observations, technicien, created_at, extincteur:extincteurs(id, numero, localisation)',
      )
      .order('date_intervention', { ascending: false })

    if (fetchError) {
      setError(fetchError.message)
      setInterventions([])
    } else {
      setInterventions(data ?? [])
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    loadExtincteurs()
    loadInterventions()
  }, [loadExtincteurs, loadInterventions])

  const filteredData = useMemo(() => {
    return interventions.filter((item) => {
      const matchType = filters.type === 'all' || item.type_operation === filters.type
      const matchExtincteur =
        filters.extincteurId === 'all' || item.extincteur?.id === filters.extincteurId
      return matchType && matchExtincteur
    })
  }, [filters.extincteurId, filters.type, interventions])

  const extincteursMap = useMemo(
    () =>
      extincteurs.reduce((acc, item) => {
        acc[item.id] = item
        return acc
      }, {}),
    [extincteurs],
  )

  useEffect(() => {
    setSelectedExtincteurs((prev) => prev.filter((id) => extincteursMap[id]))
  }, [extincteursMap])

  const availableExtincteurs = useMemo(
    () => extincteurs.filter((item) => !selectedExtincteurs.includes(item.id)),
    [extincteurs, selectedExtincteurs],
  )

  const handleOpenModal = () => {
    setModalOpen(true)
    setSuccess('')
    setError(null)
    setExtincteurSelectionBuffer('')
    if (selectedExtincteurs.length === 0 && filters.extincteurId !== 'all') {
      setSelectedExtincteurs([filters.extincteurId])
    }
  }

  const handleCloseModal = () => {
    setModalOpen(false)
    setFormData(buildInitialFormData(defaultInterventionType))
    setSelectedExtincteurs([])
    setExtincteurSelectionBuffer('')
  }

  const handleChange = (event) => {
    const { name, value } = event.target
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  const handleAddExtincteur = () => {
    if (!extincteurSelectionBuffer) {
      return
    }
    if (selectedExtincteurs.includes(extincteurSelectionBuffer)) {
      setExtincteurSelectionBuffer('')
      return
    }
    setSelectedExtincteurs((prev) => [...prev, extincteurSelectionBuffer])
    setExtincteurSelectionBuffer('')
  }

  const handleRemoveExtincteur = (extincteurId) => {
    setSelectedExtincteurs((prev) => prev.filter((id) => id !== extincteurId))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!selectedExtincteurs.length || !formData.date_intervention) {
      setError('Merci de sélectionner au moins un extincteur et une date.')
      return
    }
    setPending(true)
    setError(null)

    if (!isSupabaseConfigured || !supabase) {
      setPending(false)
      setError(SUPABASE_CONFIG_ERROR_MESSAGE)
      return
    }

    const payload = selectedExtincteurs.map((extincteurId) => ({
      extincteur_id: extincteurId,
      date_intervention: formData.date_intervention,
      type_operation: formData.type_operation,
      technicien: formData.technicien || null,
      observations: formData.observations || null,
    }))

    const { error: insertError } = await supabase.from('interventions').insert(payload)

    if (insertError) {
      setPending(false)
      setError(insertError.message)
      return
    }

    setPending(false)
    setSuccess(
      payload.length > 1
        ? `${payload.length} interventions enregistrées.`
        : 'Nouvelle intervention enregistrée.',
    )
    handleCloseModal()
    await loadInterventions()
  }

  return (
    <section className="page-section">
      <header className="section-header">
        <div>
          <h2>Interventions</h2>
          <p>Historique des contrôles et opérations</p>
        </div>
      </header>

      {error && !modalOpen && <p className="auth-error">{error}</p>}
      {success && <p className="auth-success">{success}</p>}

      <div className="table-toolbar" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
        <div className="table-actions" style={{ gap: '0.75rem', flexWrap: 'wrap' }}>
          <select
            className="select-field"
            value={filters.type}
            onChange={(event) => setFilters((prev) => ({ ...prev, type: event.target.value }))}
          >
            <option value="all">Tous les types</option>
            {interventionTypes.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>

          <select
            className="select-field"
            value={filters.extincteurId}
            onChange={(event) => setFilters((prev) => ({ ...prev, extincteurId: event.target.value }))}
          >
            <option value="all">Tous les extincteurs</option>
            {extincteurs.map((extincteur) => (
              <option key={extincteur.id} value={extincteur.id}>
                {extincteur.numero} · {extincteur.localisation}
              </option>
            ))}
          </select>

          <button type="button" className="secondary-button" onClick={() => setFilters({ type: 'all', extincteurId: 'all' })}>
            Réinitialiser
          </button>

          <button type="button" className="primary-button" onClick={handleOpenModal}>
            Nouvelle intervention
          </button>
        </div>
      </div>

      <div className="table-container">
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Extincteur</th>
                <th>Localisation</th>
                <th>Technicien</th>
                <th>Observations</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '2rem 1rem' }}>
                    Chargement des interventions...
                  </td>
                </tr>
              ) : filteredData.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '2rem 1rem' }}>
                    Aucune intervention enregistrée.
                  </td>
                </tr>
              ) : (
                filteredData.map((intervention) => (
                  <tr key={intervention.id}>
                    <td>{formatDate(intervention.date_intervention)}</td>
                    <td>
                      {
                        interventionTypes.find((type) => type.value === intervention.type_operation)
                          ?.label ?? intervention.type_operation
                      }
                    </td>
                    <td>{intervention.extincteur?.numero ?? '—'}</td>
                    <td>{intervention.extincteur?.localisation ?? '—'}</td>
                    <td>{intervention.technicien ?? '—'}</td>
                    <td>{intervention.observations ?? '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        title="Nouvelle intervention"
        open={modalOpen}
        onClose={handleCloseModal}
        footer={
          <div className="form-actions">
            <button type="button" className="secondary-button" onClick={handleCloseModal}>
              Annuler
            </button>
            <button type="submit" className="primary-button" form="intervention-form" disabled={pending}>
              {pending ? 'Enregistrement...' : 'Enregistrer'}
            </button>
          </div>
        }
      >
        {error && modalOpen && <p className="auth-error">{error}</p>}
        <form id="intervention-form" className="form-grid" onSubmit={handleSubmit}>
          <div>
            <label htmlFor="extincteur-selection">Extincteurs*</label>
            <div className="intervention-selection-row">
              <select
                id="extincteur-selection"
                name="extincteur-selection"
                value={extincteurSelectionBuffer}
                onChange={(event) => setExtincteurSelectionBuffer(event.target.value)}
              >
                <option value="">Sélectionner un extincteur</option>
                {availableExtincteurs.map((extincteur) => (
                  <option key={extincteur.id} value={extincteur.id}>
                    {extincteur.numero} · {extincteur.localisation}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="secondary-button"
                onClick={handleAddExtincteur}
                disabled={!extincteurSelectionBuffer}
              >
                Ajouter
              </button>
            </div>
            <p className="field-hint">
              {availableExtincteurs.length === 0
                ? 'Tous les extincteurs disponibles sont déjà sélectionnés.'
                : 'Vous pouvez ajouter plusieurs extincteurs à cette intervention.'}
            </p>
          </div>

          {selectedExtincteurs.length === 0 ? (
            <p className="field-hint">Sélectionnez au moins un extincteur pour enregistrer.</p>
          ) : (
            <div className="intervention-selection-list">
              {selectedExtincteurs.map((extincteurId) => {
                const extincteur = extincteursMap[extincteurId]
                return (
                  <div key={extincteurId} className="intervention-selection-item">
                    <div className="intervention-selection-details">
                      <strong>{extincteur?.numero ?? 'Extincteur'}</strong>
                      <span>{extincteur?.localisation ?? 'Localisation non renseignée'}</span>
                    </div>
                    <button
                      type="button"
                      className="intervention-selection-remove"
                      onClick={() => handleRemoveExtincteur(extincteurId)}
                    >
                      Retirer
                    </button>
                  </div>
                )
              })}
            </div>
          )}

          <div>
            <label htmlFor="date_intervention">Date*</label>
            <input
              id="date_intervention"
              name="date_intervention"
              type="date"
              value={formData.date_intervention}
              onChange={handleChange}
              required
            />
          </div>

          <div>
            <label htmlFor="type_operation">Type d’intervention</label>
            <select
              id="type_operation"
              name="type_operation"
              value={formData.type_operation}
              onChange={handleChange}
            >
                {interventionTypes.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label htmlFor="technicien">Technicien</label>
            <input
              id="technicien"
              name="technicien"
              type="text"
              placeholder="Nom du technicien"
              value={formData.technicien}
              onChange={handleChange}
            />
          </div>

          <div>
            <label htmlFor="observations">Observations</label>
            <textarea
              id="observations"
              name="observations"
              rows={3}
              placeholder="Commentaires, anomalies, pièces remplacées..."
              value={formData.observations}
              onChange={handleChange}
            />
          </div>
        </form>
      </Modal>
    </section>
  )
}

export default Interventions
