import { useCallback, useEffect, useMemo, useState } from 'react'
import Modal from '../components/ui/Modal.jsx'
import { supabase, isSupabaseConfigured, SUPABASE_CONFIG_ERROR_MESSAGE } from '../supabaseClient.js'
import { useOptions } from '../contexts/OptionsContext.jsx'

const buildInitialFormData = (defaultMouvementType) => ({
  type: '',
  volume: '',
  stock_min: 0,
  mouvement_type: defaultMouvementType,
  quantite: 1,
  commentaire: '',
})

const Stock = () => {
  const { getOptions } = useOptions()
  const mouvementOptions = getOptions('stock_mouvement_types')
  const mouvementMap = useMemo(
    () =>
      mouvementOptions.reduce((acc, item) => {
        acc[item.value] = item
        return acc
      }, {}),
    [mouvementOptions],
  )
  const defaultEntryOption = mouvementOptions.find((option) => option.metadata?.impact === 'in')
  const defaultMouvementType = defaultEntryOption?.value ?? mouvementOptions[0]?.value ?? 'entree'
  const [stocks, setStocks] = useState([])
  const [fallbackStocks, setFallbackStocks] = useState([])
  const [mouvements, setMouvements] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [createArticle, setCreateArticle] = useState(false)
  const [pending, setPending] = useState(false)
  const [formData, setFormData] = useState(() => buildInitialFormData(defaultMouvementType))
  const [movementSelections, setMovementSelections] = useState([])
  const [selectionBuffer, setSelectionBuffer] = useState('')

  const stocksMap = useMemo(
    () =>
      stocks.reduce((acc, item) => {
        acc[item.id] = item
        return acc
      }, {}),
    [stocks],
  )

  const loadFallbackFromExtincteurs = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setFallbackStocks([])
      return
    }

    const { data, error: extincteursError } = await supabase
      .from('extincteurs')
      .select('id, type, capacite')

    if (extincteursError) {
      setFallbackStocks([])
      return
    }

    if (!data || data.length === 0) {
      setFallbackStocks([])
      return
    }

    const grouped = data.reduce((acc, item) => {
      const type = item.type ?? 'Référence'
      const volume = item.capacite ?? null
      const key = `${type}__${volume ?? 'na'}`
      if (!acc[key]) {
        acc[key] = {
          id: `fallback-${key}`,
          type,
          volume,
          quantite: 0,
          stock_min: 0,
          isFallback: true,
        }
      }
      acc[key].quantite += 1
      return acc
    }, {})

    setFallbackStocks(Object.values(grouped))
  }, [])

  const loadStocks = useCallback(async () => {
    setError(null)
    if (!isSupabaseConfigured || !supabase) {
      setError(SUPABASE_CONFIG_ERROR_MESSAGE)
      setStocks([])
      setFallbackStocks([])
      return
    }
    const { data, error: fetchError } = await supabase
      .from('stocks')
      .select('id, type, volume, quantite, stock_min, updated_at')
      .order('type')

    if (fetchError) {
      setError(fetchError.message)
      setStocks([])
      setFallbackStocks([])
      return
    }

    setStocks(data ?? [])
    if (!data || data.length === 0) {
      await loadFallbackFromExtincteurs()
    } else {
      setFallbackStocks([])
    }
  }, [loadFallbackFromExtincteurs])

  const loadMouvements = useCallback(async () => {
    setLoading(true)
    if (!isSupabaseConfigured || !supabase) {
      setError(SUPABASE_CONFIG_ERROR_MESSAGE)
      setMouvements([])
      setLoading(false)
      return
    }
    const { data, error: fetchError } = await supabase
      .from('stock_mouvements')
      .select('id, created_at, mouvement_type, quantite, commentaire, stock:stocks(id, type, volume)')
      .order('created_at', { ascending: false })
      .limit(50)

    if (fetchError) {
      setError(fetchError.message)
      setMouvements([])
    } else {
      setMouvements(data ?? [])
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    loadStocks()
    loadMouvements()
  }, [loadMouvements, loadStocks])

  useEffect(() => {
    if (formData.mouvement_type && !mouvementMap[formData.mouvement_type]) {
      setFormData((prev) => ({ ...prev, mouvement_type: defaultMouvementType }))
    }
  }, [defaultMouvementType, formData.mouvement_type, mouvementMap])

  useEffect(() => {
    if (createArticle) {
      setMovementSelections([])
      setSelectionBuffer('')
    }
  }, [createArticle])

  const needsAttention = useMemo(
    () => stocks.filter((item) => (item.quantite ?? 0) < (item.stock_min ?? 0)),
    [stocks],
  )

  const handleOpenModal = (stockId = '', fallbackArticle = null) => {
    const baseForm = buildInitialFormData(defaultMouvementType)
    if (fallbackArticle) {
      setFormData({
        ...baseForm,
        type: fallbackArticle.type ?? '',
        volume: fallbackArticle.volume ?? '',
        stock_min: fallbackArticle.stock_min ?? 0,
        quantite: fallbackArticle.quantite ?? 1,
      })
      setCreateArticle(true)
      setMovementSelections([])
    } else {
      setFormData(baseForm)
      setMovementSelections(stockId ? [{ stock_id: stockId, quantite: 1 }] : [])
      setCreateArticle(false)
    }
    setSelectionBuffer('')
    setModalOpen(true)
    setSuccess('')
    setError(null)
  }

  const handleCloseModal = () => {
    setModalOpen(false)
    setMovementSelections([])
    setSelectionBuffer('')
    setCreateArticle(false)
    setFormData(buildInitialFormData(defaultMouvementType))
  }

  const handleChange = (event) => {
    const { name, value, type } = event.target
    const parsedValue = type === 'number' ? Number(value) : value
    setFormData((prev) => ({ ...prev, [name]: parsedValue }))
  }

  const handleAddSelection = () => {
    if (!selectionBuffer) {
      return
    }
    if (movementSelections.some((item) => item.stock_id === selectionBuffer)) {
      setSelectionBuffer('')
      return
    }

    const stockExists = stocks.some((item) => item.id === selectionBuffer)
    if (!stockExists) {
      setSelectionBuffer('')
      return
    }

    setMovementSelections((prev) => [...prev, { stock_id: selectionBuffer, quantite: 1 }])
    setSelectionBuffer('')
  }

  const handleSelectionQuantityChange = (stockId, value) => {
    const parsed = Number(value)
    setMovementSelections((prev) =>
      prev.map((item) =>
        item.stock_id === stockId ? { ...item, quantite: Number.isNaN(parsed) ? 0 : parsed } : item,
      ),
    )
  }

  const handleRemoveSelection = (stockId) => {
    setMovementSelections((prev) => prev.filter((item) => item.stock_id !== stockId))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError(null)

    if (createArticle) {
      if (!formData.type || !formData.volume) {
        setError('Merci de renseigner le type et le volume pour la nouvelle référence.')
        return
      }
      if (!formData.quantite || formData.quantite < 0) {
        setError('La quantité initiale doit être positive.')
        return
      }

      setPending(true)
      if (!isSupabaseConfigured || !supabase) {
        setPending(false)
        setError(SUPABASE_CONFIG_ERROR_MESSAGE)
        return
      }
      const { data, error: insertError } = await supabase
        .from('stocks')
        .insert({
          type: formData.type,
          volume: formData.volume,
          quantite: formData.quantite,
          stock_min: formData.stock_min ?? 0,
        })
        .select()
        .single()

      if (insertError) {
        setPending(false)
        setError(insertError.message)
        return
      }

      if (formData.quantite > 0) {
        await supabase.from('stock_mouvements').insert({
          stock_id: data.id,
          mouvement_type: defaultMouvementType,
          quantite: formData.quantite,
          commentaire: formData.commentaire ? `Stock initial : ${formData.commentaire}` : 'Stock initial',
        })
      }

      setPending(false)
      setSuccess('Nouvelle référence créée.')
      handleCloseModal()
      await Promise.all([loadStocks(), loadMouvements()])
      return
    }

    if (movementSelections.length === 0) {
      setError('Merci de sélectionner au moins un article à mouvementer.')
      return
    }

    const mouvementDefinition = mouvementMap[formData.mouvement_type]
    const isSortie = mouvementDefinition?.metadata?.impact === 'out'

    for (const selection of movementSelections) {
      if (!selection.quantite || selection.quantite <= 0) {
        setError('Chaque article sélectionné doit avoir une quantité positive.')
        return
      }

      const stock = stocksMap[selection.stock_id]
      if (!stock) {
        setError('Référence introuvable.')
        return
      }

      if (isSortie && selection.quantite > (stock.quantite ?? 0)) {
        setError('La quantité demandée est supérieure au stock disponible pour au moins une référence.')
        return
      }
    }

    setPending(true)

    if (!isSupabaseConfigured || !supabase) {
      setPending(false)
      setError(SUPABASE_CONFIG_ERROR_MESSAGE)
      return
    }

    for (const selection of movementSelections) {
      const stock = stocksMap[selection.stock_id]
      if (!stock) {
        continue
      }
      const available = stock.quantite ?? 0
      const nouvelleQuantite = isSortie ? available - selection.quantite : available + selection.quantite

      const { error: updateError } = await supabase
        .from('stocks')
        .update({ quantite: nouvelleQuantite, updated_at: new Date().toISOString() })
        .eq('id', selection.stock_id)

      if (updateError) {
        setPending(false)
        setError(updateError.message)
        return
      }

      const { error: mouvementError } = await supabase.from('stock_mouvements').insert({
        stock_id: selection.stock_id,
        mouvement_type: formData.mouvement_type,
        quantite: selection.quantite,
        commentaire: formData.commentaire || null,
      })

      if (mouvementError) {
        setPending(false)
        setError(mouvementError.message)
        return
      }
    }

    setPending(false)
    setSuccess('Mouvements enregistrés et stock mis à jour.')
    handleCloseModal()
    await Promise.all([loadStocks(), loadMouvements()])
  }

  const availableForSelection = useMemo(
    () =>
      stocks.filter((item) => !movementSelections.some((selection) => selection.stock_id === item.id)),
    [movementSelections, stocks],
  )

  const usingFallbackStocks = stocks.length === 0 && fallbackStocks.length > 0
  const tableStocks = stocks.length > 0 ? stocks : fallbackStocks

  const movementSummary = useMemo(() => {
    if (createArticle || movementSelections.length === 0) {
      return null
    }

    const mouvementDefinition = mouvementMap[formData.mouvement_type]
    const isSortie = mouvementDefinition?.metadata?.impact === 'out'
    const totalQuantite = movementSelections.reduce(
      (acc, item) => acc + (Number.isFinite(item.quantite) ? item.quantite : 0),
      0,
    )
    const commentaire = formData.commentaire?.trim() ?? ''
    const commentairePreview =
      commentaire.length > 160 ? `${commentaire.slice(0, 157).trimEnd()}…` : commentaire

    return {
      label: mouvementDefinition?.label ?? 'Mouvement',
      direction: isSortie ? 'sortie' : 'entree',
      totalReferences: movementSelections.length,
      totalQuantite,
      commentairePreview,
    }
  }, [createArticle, formData.commentaire, formData.mouvement_type, mouvementMap, movementSelections])

  return (
    <section className="page-section">
      <header className="section-header">
        <div>
          <h2>Stock</h2>
          <p>Vision des consommables et alertes de seuil</p>
        </div>
      </header>

      {error && !modalOpen && <p className="auth-error">{error}</p>}
      {success && <p className="auth-success">{success}</p>}

      {usingFallbackStocks && (
        <div className="card" style={{ border: '1px solid #3b82f6', background: '#dbeafe' }}>
          <strong>Données indicatives :</strong>
          <p style={{ margin: '0.35rem 0 0' }}>
            Aucun article de stock n’est enregistré. Les quantités ci-dessous proviennent des
            extincteurs existants. Utilisez « Mouvement / nouvel article » pour créer des
            références utilisables dans le stock.
          </p>
        </div>
      )}

      {needsAttention.length > 0 && !usingFallbackStocks && (
        <div className="card" style={{ border: '1px solid #f97316', background: '#fff7ed' }}>
          <strong>Alerte stock :</strong>
          <ul>
            {needsAttention.map((item) => (
              <li key={item.id}>
                {item.type} {item.volume ? `${item.volume}L` : ''} — disponible {item.quantite} / minimum {item.stock_min}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="table-toolbar" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="primary-button" onClick={() => handleOpenModal()}>
          Mouvement / nouvel article
        </button>
      </div>

      <div className="table-container">
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Type</th>
                <th>Volume (L)</th>
                <th>Quantité</th>
                <th>Stock minimum</th>
                <th>Statut</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '2rem 1rem' }}>
                    Chargement du stock...
                  </td>
                </tr>
              ) : tableStocks.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '2rem 1rem' }}>
                    Aucun enregistrement de stock.
                  </td>
                </tr>
              ) : (
                tableStocks.map((item) => {
                  const critique = (item.quantite ?? 0) < (item.stock_min ?? 0)
                  return (
                    <tr key={item.id}>
                      <td>{item.type}</td>
                      <td>{item.volume ?? '—'}</td>
                      <td>{item.quantite ?? 0}</td>
                      <td>{item.stock_min ?? 0}</td>
                      <td>
                        <span className={critique ? 'badge badge-red' : 'badge badge-green'}>
                          {critique ? 'Alerte stock' : 'Stock OK'}
                        </span>
                      </td>
                      <td>
                        {item.isFallback ? (
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => handleOpenModal('', item)}
                          >
                            Créer la référence
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="primary-button"
                            onClick={() => handleOpenModal(item.id)}
                          >
                            Mouvement
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <h3>Derniers mouvements</h3>
      <div className="table-container">
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Référence</th>
                <th>Type</th>
                <th>Quantité</th>
                <th>Commentaire</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '2rem 1rem' }}>
                    Chargement des mouvements...
                  </td>
                </tr>
              ) : mouvements.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '2rem 1rem' }}>
                    Aucun mouvement enregistré.
                  </td>
                </tr>
              ) : (
                mouvements.map((mouvement) => {
                  const definition = mouvementMap[mouvement.mouvement_type]
                  const isSortie = definition?.metadata?.impact === 'out'
                  const badgeClass = isSortie ? 'badge badge-amber' : 'badge badge-green'
                  return (
                    <tr key={mouvement.id}>
                      <td>{new Date(mouvement.created_at).toLocaleString('fr-FR')}</td>
                      <td>
                        {`${mouvement.stock?.type ?? ''} ${
                          mouvement.stock?.volume ? `${mouvement.stock.volume}L` : ''
                        }`.trim() || '—'}
                      </td>
                      <td>
                        <span className={badgeClass}>{definition?.label ?? mouvement.mouvement_type}</span>
                      </td>
                      <td>{mouvement.quantite}</td>
                      <td>{mouvement.commentaire ?? '—'}</td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal title="Mouvement de stock" open={modalOpen} onClose={handleCloseModal}>
        {error && modalOpen && <p className="auth-error">{error}</p>}
        <form className="form-grid" onSubmit={handleSubmit}>
          <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={createArticle}
              onChange={(event) => setCreateArticle(event.target.checked)}
            />
            Créer une nouvelle référence de stock
          </label>

          {createArticle ? (
            <>
              <div>
                <label htmlFor="type">Type*</label>
                <input
                  id="type"
                  name="type"
                  type="text"
                  value={formData.type}
                  onChange={handleChange}
                  required
                />
              </div>

              <div>
                <label htmlFor="volume">Volume (L)*</label>
                <input
                  id="volume"
                  name="volume"
                  type="number"
                  min="0"
                  step="0.5"
                  value={formData.volume}
                  onChange={handleChange}
                  required
                />
              </div>

              <div>
                <label htmlFor="stock_min">Stock minimum</label>
                <input
                  id="stock_min"
                  name="stock_min"
                  type="number"
                  min="0"
                  value={formData.stock_min}
                  onChange={handleChange}
                />
              </div>

              <div>
                <label htmlFor="quantite">Quantité initiale</label>
                <input
                  id="quantite"
                  name="quantite"
                  type="number"
                  min="0"
                  value={formData.quantite}
                  onChange={handleChange}
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label htmlFor="selectionBuffer">Ajouter un article</label>
                <div className="stock-selection-row">
                  <select
                    id="selectionBuffer"
                    name="selectionBuffer"
                    value={selectionBuffer}
                    onChange={(event) => setSelectionBuffer(event.target.value)}
                  >
                    <option value="">Sélectionner un article</option>
                    {availableForSelection.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.type} {item.volume ? `${item.volume}L` : ''} · stock {item.quantite}
                      </option>
                    ))}
                  </select>
                  <button type="button" className="secondary-button" onClick={handleAddSelection}>
                    Ajouter
                  </button>
                </div>
                <p className="field-hint">Vous pouvez ajouter plusieurs références à ce mouvement.</p>
              </div>

              {movementSelections.length === 0 ? (
                <p className="field-hint">Sélectionnez au moins un article pour enregistrer le mouvement.</p>
              ) : (
                <div className="movement-selection-list">
                  {movementSelections.map((selection) => {
                    const stock = stocksMap[selection.stock_id]
                    const available = stock?.quantite ?? 0
                    const isSortie = mouvementMap[formData.mouvement_type]?.metadata?.impact === 'out'
                    const overLimit = isSortie && selection.quantite > available

                    return (
                      <div key={selection.stock_id} className="movement-selection-item">
                        <div className="movement-selection-details">
                          <strong>
                            {stock?.type} {stock?.volume ? `${stock.volume}L` : ''}
                          </strong>
                          <span>Stock disponible : {available}</span>
                        </div>
                        <div className="movement-selection-actions">
                          <input
                            type="number"
                            min="1"
                            max={isSortie ? available : undefined}
                            value={selection.quantite}
                            onChange={(event) =>
                              handleSelectionQuantityChange(selection.stock_id, event.target.value)
                            }
                          />
                          <button
                            type="button"
                            className="movement-selection-remove"
                            onClick={() => handleRemoveSelection(selection.stock_id)}
                          >
                            Retirer
                          </button>
                        </div>
                        {overLimit && (
                          <p className="field-error-text">
                            Quantité supérieure au stock disponible pour cette référence.
                          </p>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}

              <div>
                <label htmlFor="mouvement_type">Type de mouvement</label>
                <select
                  id="mouvement_type"
                  name="mouvement_type"
                  value={formData.mouvement_type}
                  onChange={handleChange}
                >
                  {mouvementOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div>
            <label htmlFor="commentaire">Commentaire</label>
            <textarea
              id="commentaire"
              name="commentaire"
              rows={3}
              placeholder="Précisions sur le mouvement"
              value={formData.commentaire}
              onChange={handleChange}
            />
          </div>

          {movementSummary && (
            <div className={`movement-summary movement-summary-${movementSummary.direction}`}>
              <div className="movement-summary-header">
                <span className="movement-summary-title">{movementSummary.label}</span>
                <span className="movement-summary-subtitle">
                  {movementSummary.totalReferences} référence
                  {movementSummary.totalReferences > 1 ? 's' : ''}
                </span>
              </div>
              <div className="movement-summary-metric">
                <span className="movement-summary-quantity">
                  {movementSummary.direction === 'sortie' ? '-' : '+'}
                  {movementSummary.totalQuantite}
                </span>
                <span className="movement-summary-caption">Quantité totale</span>
              </div>
              {movementSummary.commentairePreview && (
                <p className="movement-summary-comment">
                  Commentaire : {movementSummary.commentairePreview}
                </p>
              )}
            </div>
          )}

          <div className="form-actions">
            <button type="button" className="secondary-button" onClick={handleCloseModal}>
              Annuler
            </button>
            <button type="submit" className="primary-button" disabled={pending}>
              {pending ? 'Enregistrement...' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </Modal>
    </section>
  )
}

export default Stock
