import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Modal from '../components/ui/Modal.jsx'
import { supabase, isSupabaseConfigured, SUPABASE_CONFIG_ERROR_MESSAGE } from '../supabaseClient.js'
import { useOptions } from '../contexts/OptionsContext.jsx'
import { exportExtincteursToExcel, parseExtincteursFromExcel } from '../utils/excel.js'

const formatDate = (value) => {
  if (!value) return '—'
  const dateValue = value instanceof Date ? value : new Date(value)
  return Number.isNaN(dateValue.getTime()) ? '—' : dateValue.toLocaleDateString('fr-FR')
}

const normaliseNumeroValue = (value) => String(value ?? '').trim()

const extractNumericNumero = (value) => {
  const parsed = Number.parseInt(normaliseNumeroValue(value), 10)
  return Number.isFinite(parsed) ? parsed : null
}

const computeNextNumeroFromItems = (items) => {
  let maxNumero = 0
  items.forEach((item) => {
    const parsed = extractNumericNumero(item.numero)
    if (parsed != null && parsed > maxNumero) {
      maxNumero = parsed
    }
  })
  return String(maxNumero + 1)
}

const createInitialForm = (defaultStatut, numero = '') => ({
  id: null,
  numero,
  type: '',
  capacite: '',
  localisation: '',
  statut: defaultStatut,
  date_prochain_controle: '',
  commentaires: '',
})

const Extincteurs = () => {
  const { getOptions } = useOptions()
  const extincteurTypes = getOptions('extincteur_types')
  const extincteurStatuses = getOptions('extincteur_statuses')
  const defaultStatutValue = extincteurStatuses[0]?.value ?? 'operationnel'
  const [extincteurs, setExtincteurs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState('')
  const [filters, setFilters] = useState({ statut: 'all', type: 'all', localisation: 'all' })
  const [searchTerm, setSearchTerm] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [formData, setFormData] = useState(() => createInitialForm(defaultStatutValue))
  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const fileInputRef = useRef(null)

  const statutOptions = useMemo(
    () => extincteurStatuses.map((item) => ({ value: item.value, label: item.label })),
    [extincteurStatuses],
  )

  const statutLibelle = useMemo(() => {
    if (!extincteurStatuses.length) {
      return {}
    }
    return extincteurStatuses.reduce((acc, item) => {
      acc[item.value] = {
        label: item.label,
        className: item.metadata?.badgeClass ?? 'badge badge-blue',
      }
      return acc
    }, {})
  }, [extincteurStatuses])

  const loadExtincteurs = useCallback(async () => {
    setLoading(true)
    setError(null)

    if (!isSupabaseConfigured || !supabase) {
      setError(SUPABASE_CONFIG_ERROR_MESSAGE)
      setExtincteurs([])
      setLoading(false)
      return
    }

    const { data, error: fetchError } = await supabase
      .from('extincteurs')
      .select(
        'id, numero, type, capacite, localisation, statut, date_prochain_controle, commentaires, derniere_intervention',
      )
      .order('numero')

    if (fetchError) {
      setError(fetchError.message)
      setExtincteurs([])
    } else {
      setExtincteurs(data ?? [])
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    loadExtincteurs()
  }, [loadExtincteurs])

  useEffect(() => {
    if (formData.statut && !extincteurStatuses.some((item) => item.value === formData.statut)) {
      setFormData((prev) => ({ ...prev, statut: defaultStatutValue }))
    }
  }, [defaultStatutValue, extincteurStatuses, formData.statut])

  const localisationOptions = useMemo(() => {
    const values = new Set(extincteurs.map((item) => item.localisation).filter(Boolean))
    return Array.from(values)
  }, [extincteurs])

  const filteredData = useMemo(() => {
    const term = searchTerm.trim().toLowerCase()

    return extincteurs.filter((item) => {
      const matchStatut = filters.statut === 'all' || item.statut === filters.statut
      const matchType = filters.type === 'all' || item.type === filters.type
      const matchLocalisation =
        filters.localisation === 'all' || item.localisation === filters.localisation
      const baseMatch = matchStatut && matchType && matchLocalisation

      if (!baseMatch) return false
      if (!term) return true

      const haystack = [item.numero, item.type, item.localisation, item.statut]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()

      return haystack.includes(term)
    })
  }, [extincteurs, filters, searchTerm])

  const computeNextNumero = useCallback(() => computeNextNumeroFromItems(extincteurs), [extincteurs])

  const handleOpenModal = (extincteur) => {
    if (extincteur && extincteur.id) {
      setFormData({ ...createInitialForm(defaultStatutValue), ...extincteur })
    } else {
      setFormData(createInitialForm(defaultStatutValue, computeNextNumero()))
    }
    setModalOpen(true)
    setSuccess('')
    setError(null)
  }

  const handleCloseModal = () => {
    setModalOpen(false)
    setFormData(createInitialForm(defaultStatutValue))
  }

  const handleChange = (event) => {
    const { name, value } = event.target
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()

    if (!formData.numero || !formData.type || !formData.localisation) {
      setError('Merci de compléter les champs obligatoires (numéro, type, localisation).')
      return
    }

    setSaving(true)
    setError(null)
    setSuccess('')

    if (!isSupabaseConfigured || !supabase) {
      setError(SUPABASE_CONFIG_ERROR_MESSAGE)
      setSaving(false)
      return
    }

    let numeroToSave = normaliseNumeroValue(formData.numero)

    if (!formData.id) {
      numeroToSave = computeNextNumero()
    }

    if (!numeroToSave) {
      setError('Impossible de déterminer un numéro valide pour cet extincteur.')
      setSaving(false)
      return
    }

    const hasDuplicateNumero = extincteurs.some(
      (item) => normaliseNumeroValue(item.numero) === numeroToSave && item.id !== formData.id,
    )

    if (hasDuplicateNumero) {
      setError('Ce numéro est déjà utilisé par un autre extincteur.')
      setSaving(false)
      return
    }

    const payload = {
      numero: numeroToSave,
      type: formData.type,
      capacite: formData.capacite ? Number(formData.capacite) : null,
      localisation: formData.localisation,
      statut: formData.statut,
      date_prochain_controle: formData.date_prochain_controle || null,
      commentaires: formData.commentaires,
    }

    let response

    if (formData.id) {
      response = await supabase
        .from('extincteurs')
        .update({ ...payload, updated_at: new Date().toISOString() })
        .eq('id', formData.id)
        .select()
        .single()
    } else {
      response = await supabase
        .from('extincteurs')
        .insert({ ...payload, statut: payload.statut ?? 'operationnel' })
        .select()
        .single()
    }

    const { error: saveError } = response

    if (saveError) {
      setError(saveError.message)
      setSaving(false)
      return
    }

    setSaving(false)
    handleCloseModal()
    setSuccess('Enregistrement réalisé avec succès.')
    await loadExtincteurs()
  }

  const handleDeleteExtincteur = async (extincteur) => {
    if (!extincteur?.id) {
      return
    }

    const confirmationMessage = extincteur.numero
      ? `Supprimer l'extincteur ${extincteur.numero} ? Cette action est irréversible.`
      : "Supprimer cet extincteur ? Cette action est irréversible."

    const confirmed = window.confirm(confirmationMessage)
    if (!confirmed) {
      return
    }

    setError(null)
    setSuccess('')

    if (!isSupabaseConfigured || !supabase) {
      setError(SUPABASE_CONFIG_ERROR_MESSAGE)
      return
    }

    setDeletingId(extincteur.id)

    const { error: deleteError } = await supabase.from('extincteurs').delete().eq('id', extincteur.id)

    if (deleteError) {
      setError(deleteError.message)
      setDeletingId(null)
      return
    }

    setDeletingId(null)
    setSuccess('Extincteur supprimé avec succès.')
    await loadExtincteurs()
  }

  const handleResetFilters = () => {
    setFilters({ statut: 'all', type: 'all', localisation: 'all' })
    setSearchTerm('')
  }

  const handleExportExtincteurs = async () => {
    setError(null)
    setSuccess('')
    if (!isSupabaseConfigured || !supabase) {
      setError(SUPABASE_CONFIG_ERROR_MESSAGE)
      return
    }

    setExporting(true)
    try {
      const { data, error: fetchError } = await supabase
        .from('extincteurs')
        .select('numero, type, capacite, localisation, statut, date_prochain_controle, commentaires')
        .order('numero')

      if (fetchError) {
        throw fetchError
      }

      const rows = data ?? []
      if (rows.length === 0) {
        setSuccess("Aucun extincteur à exporter.")
        return
      }

      exportExtincteursToExcel(rows)
      setSuccess(`Export effectué (${rows.length} extincteurs).`)
    } catch (exportError) {
      setError(exportError?.message ?? "Impossible d'exporter les extincteurs.")
    } finally {
      setExporting(false)
    }
  }

  const handleImportFromFile = async (file) => {
      setError(null)
      setSuccess('')

      if (!isSupabaseConfigured || !supabase) {
        setError(SUPABASE_CONFIG_ERROR_MESSAGE)
        return
      }

      setImporting(true)

      try {
        const parsed = await parseExtincteursFromExcel(file)
        if (!parsed.length) {
          setSuccess('Aucune donnée à importer détectée dans le fichier.')
          return
        }

        const chunkSize = 100
        for (let index = 0; index < parsed.length; index += chunkSize) {
          const batch = parsed.slice(index, index + chunkSize).map((item) => ({
            numero: item.numero,
            type: item.type,
            capacite: item.capacite ?? null,
            localisation: item.localisation,
            statut: item.statut ?? 'operationnel',
            date_prochain_controle: item.date_prochain_controle ?? null,
            commentaires: item.commentaires ?? null,
            updated_at: new Date().toISOString(),
          }))

          const { error: upsertError } = await supabase
            .from('extincteurs')
            .upsert(batch, { onConflict: 'numero' })

          if (upsertError) {
            throw upsertError
          }
        }

        setSuccess(`Import terminé (${parsed.length} extincteurs traités).`)
        await loadExtincteurs()
      } catch (importError) {
        setError(importError?.message ?? "Impossible d'importer ce fichier.")
      } finally {
        setImporting(false)
      }
    }

  return (
    <section className="page-section">
      <header className="section-header">
        <div>
          <h2>Extincteurs</h2>
          <p>Gestion du parc et suivi des statuts</p>
        </div>
      </header>

      {error && !modalOpen && <p className="auth-error">{error}</p>}
      {success && <p className="auth-success">{success}</p>}

      <input
        type="file"
        ref={fileInputRef}
        accept=".xlsx,.xls,.xlsm"
        style={{ display: 'none' }}
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) {
            handleImportFromFile(file)
          }
          event.target.value = ''
        }}
      />

      <div className="table-toolbar" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
        <div className="table-search" style={{ minWidth: '220px' }}>
          <input
            type="search"
            placeholder="Rechercher par numéro, type ou localisation"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
          />
        </div>
        <div className="table-actions" style={{ gap: '0.75rem', flexWrap: 'wrap' }}>
          <select
            className="select-field"
            value={filters.statut}
            onChange={(event) => setFilters((prev) => ({ ...prev, statut: event.target.value }))}
          >
            <option value="all">Tous les statuts</option>
            {statutOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <select
            className="select-field"
            value={filters.type}
            onChange={(event) => setFilters((prev) => ({ ...prev, type: event.target.value }))}
          >
            <option value="all">Tous les types</option>
            {extincteurTypes.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>

          <select
            className="select-field"
            value={filters.localisation}
            onChange={(event) =>
              setFilters((prev) => ({ ...prev, localisation: event.target.value }))
            }
          >
            <option value="all">Toutes les localisations</option>
            {localisationOptions.map((localisation) => (
              <option key={localisation} value={localisation}>
                {localisation}
              </option>
            ))}
          </select>

          <button type="button" className="secondary-button" onClick={handleResetFilters}>
            Réinitialiser
          </button>

          <button
            type="button"
            className="secondary-button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
          >
            {importing ? 'Import en cours…' : 'Importer (.xlsx)'}
          </button>

          <button
            type="button"
            className="secondary-button"
            onClick={handleExportExtincteurs}
            disabled={exporting}
          >
            {exporting ? 'Export en cours…' : 'Exporter (.xlsx)'}
          </button>

          <button type="button" className="primary-button" onClick={() => handleOpenModal()}>
            Nouvel extincteur
          </button>
        </div>
      </div>

      <div className="table-container">
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Numéro</th>
                <th>Type</th>
                <th>Volume (L)</th>
                <th>Statut</th>
                <th>Localisation</th>
                <th>Prochain contrôle</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '2rem 1rem' }}>
                    Chargement en cours...
                  </td>
                </tr>
              ) : filteredData.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '2rem 1rem' }}>
                    Aucun extincteur ne correspond à vos filtres.
                  </td>
                </tr>
              ) : (
                filteredData.map((extincteur) => (
                  <tr key={extincteur.id}>
                    <td>{extincteur.numero}</td>
                    <td>{extincteur.type}</td>
                    <td>{extincteur.capacite ?? '—'}</td>
                    <td>
                      <span
                        className={
                          statutLibelle[extincteur.statut]?.className ?? 'badge badge-blue'
                        }
                      >
                        {statutLibelle[extincteur.statut]?.label ?? extincteur.statut}
                      </span>
                    </td>
                    <td>{extincteur.localisation}</td>
                    <td>{formatDate(extincteur.date_prochain_controle)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => handleOpenModal(extincteur)}
                        >
                          Modifier
                        </button>
                        <button
                          type="button"
                          className="link-button link-danger"
                          onClick={() => handleDeleteExtincteur(extincteur)}
                          disabled={deletingId === extincteur.id}
                        >
                          {deletingId === extincteur.id ? 'Suppression…' : 'Supprimer'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        title={formData.id ? 'Modifier un extincteur' : 'Ajouter un extincteur'}
        open={modalOpen}
        onClose={handleCloseModal}
      >
        {error && modalOpen && <p className="auth-error">{error}</p>}
        <form className="form-grid form-grid-2" onSubmit={handleSubmit}>
          <div>
            <label htmlFor="numero">Numéro*</label>
            <input
              id="numero"
              name="numero"
              type="text"
              value={formData.numero}
              onChange={handleChange}
              readOnly={!formData.id}
              required
            />
          </div>

          <div>
            <label htmlFor="type">Type*</label>
            <select id="type" name="type" value={formData.type} onChange={handleChange} required>
              <option value="">Sélectionner</option>
                {extincteurTypes.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label htmlFor="capacite">Volume (L)</label>
            <input
              id="capacite"
              name="capacite"
              type="number"
              min="0"
              step="0.5"
              value={formData.capacite}
              onChange={handleChange}
            />
          </div>

          <div>
            <label htmlFor="localisation">Localisation*</label>
            <input
              id="localisation"
              name="localisation"
              type="text"
              value={formData.localisation}
              onChange={handleChange}
              required
            />
          </div>

          <div>
            <label htmlFor="statut">Statut</label>
            <select id="statut" name="statut" value={formData.statut} onChange={handleChange}>
              {statutOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="date_prochain_controle">Prochain contrôle</label>
            <input
              id="date_prochain_controle"
              name="date_prochain_controle"
              type="date"
              value={formData.date_prochain_controle ?? ''}
              onChange={handleChange}
            />
          </div>

          <div style={{ gridColumn: '1 / -1' }}>
            <label htmlFor="commentaires">Commentaires</label>
            <textarea
              id="commentaires"
              name="commentaires"
              rows={3}
              value={formData.commentaires ?? ''}
              onChange={handleChange}
              placeholder="Informations complémentaires (maintenance, site, etc.)"
            />
          </div>

          <div className="form-actions" style={{ gridColumn: '1 / -1' }}>
            <button type="button" className="secondary-button" onClick={handleCloseModal}>
              Annuler
            </button>
            <button type="submit" className="primary-button" disabled={saving}>
              {saving ? 'Enregistrement...' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </Modal>
    </section>
  )
}

export default Extincteurs
