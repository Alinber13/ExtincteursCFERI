import { useCallback, useEffect, useMemo, useState } from 'react'
import { useMenu } from '../contexts/MenuContext.jsx'
import { useOptions } from '../contexts/OptionsContext.jsx'

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const isUuid = (value) => typeof value === 'string' && uuidRegex.test(value)

const emptyRow = (index) => ({
  localId: `new-${Date.now()}-${index}`,
  id: null,
  to: '',
  label: '',
  roles: ['user'],
  order: index + 1,
})

const mapMenuItemsToRows = (items) =>
  items.map((item, index) => ({
    ...item,
    localId: item.id ?? `${item.to}-${index}`,
    order: item.order ?? index + 1,
  }))

const normalisePath = (path) => {
  if (!path) return ''
  return path.startsWith('/') ? path : `/${path}`
}

const ensureInteger = (value) => {
  const parsed = Number.parseInt(value, 10)
  return Number.isNaN(parsed) ? null : parsed
}

const Administration = () => {
  const {
    menuItems,
    loading: menuLoading,
    error: menuError,
    upsertMenuItem,
    deleteMenuItem,
    refreshMenu,
    defaultMenuItems,
    resetMenusToDefaults,
  } = useMenu()

  const {
    options: optionMap,
    categories: optionCategories,
    loading: optionsLoading,
    error: optionsError,
    getOptions: getDropdownOptions,
    upsertOption,
    upsertOptionsBatch,
    deleteOption: deleteDropdownOption,
    resetCategory: resetDropdownCategory,
    refreshOptions,
    defaultOptions: defaultDropdownOptions,
  } = useOptions()

  const [rows, setRows] = useState(() => mapMenuItemsToRows(menuItems))
  const [savingId, setSavingId] = useState(null)
  const [menuFormError, setMenuFormError] = useState(null)
  const [menuSuccess, setMenuSuccess] = useState(null)
  const [bulkSaving, setBulkSaving] = useState(false)

  const categoryKeys = useMemo(() => Object.keys(optionCategories ?? {}), [optionCategories])
  const initialCategory = categoryKeys[0] ?? ''
  const [selectedCategory, setSelectedCategory] = useState(initialCategory)
  const [optionRows, setOptionRows] = useState([])
  const [optionSavingId, setOptionSavingId] = useState(null)
  const [optionFormError, setOptionFormError] = useState(null)
  const [optionSuccess, setOptionSuccess] = useState(null)
  const [optionBulkSaving, setOptionBulkSaving] = useState(false)

  useEffect(() => {
    setRows(mapMenuItemsToRows(menuItems))
  }, [menuItems])

  useEffect(() => {
    if (!selectedCategory && categoryKeys.length > 0) {
      setSelectedCategory(categoryKeys[0])
    } else if (selectedCategory && !categoryKeys.includes(selectedCategory) && categoryKeys.length > 0) {
      setSelectedCategory(categoryKeys[0])
    }
  }, [categoryKeys, selectedCategory])

  useEffect(() => {
    if (!selectedCategory) {
      setOptionRows([])
      return
    }

    const list = getDropdownOptions(selectedCategory)
    setOptionRows(
      list.map((item, index) => ({
        ...item,
        localId: item.id ?? `${selectedCategory}-${index}`,
        category: selectedCategory,
        order: item.order ?? index + 1,
        metadata: item.metadata ?? {},
      })),
    )
  }, [getDropdownOptions, optionMap, selectedCategory])

  const roleOptions = useMemo(() => ['admin', 'user'], [])
  const hasUnsavedChanges = useMemo(() => {
    if (rows.length !== menuItems.length) return true

    const sanitiseEntry = (entry, index) => ({
      id: isUuid(entry?.id) ? entry.id : null,
      label: (entry?.label ?? '').trim(),
      to: normalisePath(entry?.to ?? entry?.path ?? ''),
      order: ensureInteger(entry?.order ?? index + 1),
      roles: Array.isArray(entry?.roles) ? [...entry.roles].sort() : [],
    })

    const normalisedRows = rows.map(sanitiseEntry)
    const normalisedMenu = menuItems.map(sanitiseEntry)

    return normalisedRows.some((row, index) => {
      const reference = normalisedMenu[index]
      if (!reference) return true

      const rolesChanged = row.roles.join(',') !== reference.roles.join(',')

      return (
        row.id !== reference.id ||
        row.label !== reference.label ||
        row.to !== reference.to ||
        row.order !== reference.order ||
        rolesChanged
      )
    })
  }, [menuItems, rows])
  const optionCategoryConfig = useMemo(
    () => (selectedCategory ? optionCategories[selectedCategory] : null),
    [optionCategories, selectedCategory],
  )
  const metadataFields = optionCategoryConfig?.metadataFields ?? []
  const hasOptionUnsavedChanges = useMemo(() => {
    if (!selectedCategory) return false

    const currentList = getDropdownOptions(selectedCategory)
    const metadataKeySet = new Set(metadataFields.map((field) => field.name))
    const allItems = [...currentList, ...optionRows]

    allItems.forEach((item) => {
      if (item?.metadata && typeof item.metadata === 'object') {
        Object.keys(item.metadata).forEach((key) => metadataKeySet.add(key))
      }
    })

    const metadataKeys = Array.from(metadataKeySet)

    const normalise = (item, index) => {
      const metadata = item?.metadata && typeof item.metadata === 'object' ? item.metadata : {}
      const normalisedMetadata = metadataKeys.reduce((acc, key) => {
        const raw = metadata[key]
        if (typeof raw === 'string') {
          acc[key] = raw.trim()
        } else if (raw === undefined || raw === null) {
          acc[key] = ''
        } else {
          acc[key] = raw
        }
        return acc
      }, {})

      return {
        id: isUuid(item?.id) ? item.id : null,
        value: (item?.value ?? '').trim(),
        label: (item?.label ?? '').trim(),
        order: ensureInteger(item?.order ?? index + 1),
        metadata: normalisedMetadata,
      }
    }

    const sortItems = (items) =>
      [...items].sort((a, b) => {
        const orderDiff = (a.order ?? 0) - (b.order ?? 0)
        if (orderDiff !== 0) return orderDiff
        return (a.value ?? '').localeCompare(b.value ?? '')
      })

    const normalisedCurrent = sortItems(currentList.map(normalise))
    const normalisedEdited = sortItems(optionRows.map(normalise))

    if (normalisedCurrent.length !== normalisedEdited.length) {
      return true
    }

    return normalisedEdited.some((item, index) => {
      const reference = normalisedCurrent[index]
      if (!reference) return true

      if (
        item.id !== reference.id ||
        item.value !== reference.value ||
        item.label !== reference.label ||
        item.order !== reference.order
      ) {
        return true
      }

      return JSON.stringify(item.metadata) !== JSON.stringify(reference.metadata)
    })
  }, [getDropdownOptions, metadataFields, optionRows, selectedCategory])

  const selectedDefaultOptions = useMemo(
    () => (selectedCategory ? defaultDropdownOptions[selectedCategory] ?? [] : []),
    [defaultDropdownOptions, selectedCategory],
  )
  const optionsBusy = optionsLoading || optionSavingId !== null || optionBulkSaving

  const updateRow = useCallback((localId, updates) => {
    setRows((previous) =>
      previous.map((row) => (row.localId === localId ? { ...row, ...updates } : row)),
    )
  }, [])

  const handleFieldChange = useCallback(
    (localId, field, value) => {
      if (field === 'to') {
        updateRow(localId, { [field]: normalisePath(value) })
        return
      }

      if (field === 'order') {
        updateRow(localId, { [field]: value.replace(/[^0-9]/g, '') })
        return
      }

      updateRow(localId, { [field]: value })
    },
    [updateRow],
  )

  const handleRoleToggle = useCallback(
    (localId, role) => {
      setRows((previous) =>
        previous.map((row) => {
          if (row.localId !== localId) return row
          const hasRole = row.roles.includes(role)
          const nextRoles = hasRole
            ? row.roles.filter((current) => current !== role)
            : [...row.roles, role]
          return {
            ...row,
            roles: nextRoles.length === 0 ? ['user'] : nextRoles,
          }
        }),
      )
    },
    [],
  )

  const handleAddRow = () => {
    setRows((previous) => [...previous, emptyRow(previous.length)])
  }

  const validateRow = (row) => {
    if (!row.label || row.label.trim() === '') {
      return 'Le libellé est obligatoire.'
    }
    if (!row.to || row.to.trim() === '') {
      return 'Le chemin est obligatoire.'
    }
    if (!row.roles || row.roles.length === 0) {
      return 'Sélectionnez au moins un rôle.'
    }
    if (!row.to.startsWith('/')) {
      return 'Le chemin doit commencer par « / ».'
    }
    return null
  }

  const handleSaveRow = async (row) => {
    const validationError = validateRow(row)
      if (validationError) {
        setMenuFormError(validationError)
        setMenuSuccess(null)
        return
      }

      setSavingId(row.localId)
      setMenuFormError(null)
      setMenuSuccess(null)

    const orderValue = ensureInteger(row.order)

    const { error: upsertError } = await upsertMenuItem({
      id: isUuid(row.id) ? row.id : null,
      to: row.to,
      label: row.label.trim(),
      roles: row.roles,
      order: orderValue,
    })

    setSavingId(null)

    if (upsertError) {
      setMenuFormError(upsertError.message ?? 'Échec de la sauvegarde du menu.')
      return
    }

    setMenuSuccess('Menu mis à jour avec succès.')
  }

  const handleDeleteRow = async (row) => {
    if (row.id && isUuid(row.id)) {
      const confirmation = window.confirm(
        'Êtes-vous sûr de vouloir supprimer cette entrée de menu ? Cette action est irréversible.',
      )
      if (!confirmation) {
        return
      }

      const { error: deleteError } = await deleteMenuItem(row.id)
      if (deleteError) {
        setMenuFormError(deleteError.message ?? 'Impossible de supprimer le menu.')
        return
      }
      setMenuSuccess('Entrée de menu supprimée.')
      return
    }

    setRows((previous) => previous.filter((current) => current.localId !== row.localId))
  }

  const handleRefresh = async () => {
    setMenuFormError(null)
    setMenuSuccess(null)
    const { error: refreshError } = await refreshMenu()
    if (refreshError) {
      setMenuFormError(refreshError)
    }
  }

  const handleSaveAllRows = useCallback(async () => {
    if (rows.length === 0) return

    for (const row of rows) {
      const validationError = validateRow(row)
      if (validationError) {
        setMenuFormError(validationError)
        setMenuSuccess(null)
        return
      }
    }

    setSavingId(null)
    setBulkSaving(true)
    setMenuFormError(null)
    setMenuSuccess(null)

    try {
      for (const row of rows) {
        const orderValue = ensureInteger(row.order)

        const { error: upsertError } = await upsertMenuItem({
          id: isUuid(row.id) ? row.id : null,
          to: row.to,
          label: row.label.trim(),
          roles: row.roles,
          order: orderValue,
        })

        if (upsertError) {
          const message =
            upsertError.message ?? `Échec de la sauvegarde du menu « ${row.label || row.to} ».`
          throw new Error(message)
        }
      }

      setMenuSuccess('Menus mis à jour avec succès.')
    } catch (error) {
      setMenuFormError(error.message ?? 'Échec de la sauvegarde des menus.')
    } finally {
      setBulkSaving(false)
    }
  }, [rows, upsertMenuItem])

  const handleResetDefaults = async () => {
    const confirmation = window.confirm(
      'Réinitialiser les menus supprimera la configuration actuelle et restaurera les valeurs par défaut. Continuer ?',
    )
    if (!confirmation) {
      return
    }

    setMenuFormError(null)
    setMenuSuccess(null)
    const { error: resetError } = await resetMenusToDefaults()
    if (resetError) {
      setMenuFormError(resetError.message ?? 'Impossible de réinitialiser les menus.')
      return
    }
    setMenuSuccess('Menus restaurés avec les valeurs par défaut.')
  }

  const updateOptionRow = useCallback((localId, updates) => {
    setOptionRows((previous) =>
      previous.map((row) => (row.localId === localId ? { ...row, ...updates } : row)),
    )
  }, [])

  const handleOptionFieldChange = useCallback(
    (localId, field, value) => {
      if (field === 'order') {
        updateOptionRow(localId, { [field]: value.replace(/[^0-9]/g, '') })
        return
      }
      updateOptionRow(localId, { [field]: value })
    },
    [updateOptionRow],
  )

  const handleOptionMetadataChange = useCallback(
    (localId, field, value) => {
      setOptionRows((previous) =>
        previous.map((row) =>
          row.localId === localId
            ? { ...row, metadata: { ...(row.metadata ?? {}), [field]: value } }
            : row,
        ),
      )
    },
    [],
  )

  const handleAddOptionRow = () => {
    if (!selectedCategory) return
    const metadata = metadataFields.reduce((acc, field) => {
      if (field.type === 'select') {
        acc[field.name] = field.options?.[0]?.value ?? ''
      } else {
        acc[field.name] = ''
      }
      return acc
    }, {})

    setOptionRows((previous) => [
      ...previous,
      {
        localId: `option-${Date.now()}-${previous.length}`,
        id: null,
        category: selectedCategory,
        value: '',
        label: '',
        order: previous.length + 1,
        metadata,
      },
    ])
  }

  const validateOptionRow = (row) => {
    if (!row.label || row.label.trim() === '') {
      return 'Le libellé est obligatoire.'
    }
    if (!row.value || row.value.trim() === '') {
      return 'La valeur enregistrée est obligatoire.'
    }
    return null
  }

  const handleSaveOptionRow = async (row) => {
    if (!selectedCategory) return
    const validationError = validateOptionRow(row)
    if (validationError) {
      setOptionFormError(validationError)
      setOptionSuccess(null)
      return
    }

    setOptionSavingId(row.localId)
    setOptionFormError(null)
    setOptionSuccess(null)

    const orderValue = ensureInteger(row.order)

    const { error: upsertError } = await upsertOption({
      id: row.id,
      category: selectedCategory,
      value: row.value.trim(),
      label: row.label.trim(),
      order: orderValue,
      metadata: row.metadata,
    })

    setOptionSavingId(null)

    if (upsertError) {
      setOptionFormError(upsertError.message ?? 'Impossible de sauvegarder la valeur.')
      return
    }

    setOptionSuccess('Liste mise à jour avec succès.')
  }

  const handleDeleteOptionRow = async (row) => {
    if (row.id) {
      const confirmation = window.confirm('Supprimer cette valeur de la liste ?')
      if (!confirmation) return
      const { error: deleteError } = await deleteDropdownOption(row.id)
      if (deleteError) {
        setOptionFormError(deleteError.message ?? 'Impossible de supprimer la valeur.')
        return
      }
      setOptionSuccess('Valeur supprimée.')
      return
    }

    setOptionRows((previous) => previous.filter((item) => item.localId !== row.localId))
  }

  const handleRefreshOptions = async () => {
    setOptionFormError(null)
    setOptionSuccess(null)
    const { error: refreshError } = await refreshOptions()
    if (refreshError) {
      setOptionFormError(refreshError)
    }
  }

  const handleResetCategoryOptions = async () => {
    if (!selectedCategory) return
    const confirmation = window.confirm(
      'Restaurer cette liste remplacera toutes les valeurs actuelles par les valeurs par défaut. Continuer ?',
    )
    if (!confirmation) return

    setOptionFormError(null)
    setOptionSuccess(null)
    const { error: resetError } = await resetDropdownCategory(selectedCategory)
    if (resetError) {
      setOptionFormError(resetError.message ?? 'Impossible de réinitialiser la liste.')
      return
    }
    setOptionSuccess('Liste restaurée avec les valeurs par défaut.')
  }

  const handleSaveAllOptionRows = async () => {
    if (!selectedCategory || optionRows.length === 0) return

    const sanitisedRows = optionRows.map((row, index) => {
      const metadataSource =
        row.metadata && typeof row.metadata === 'object' ? row.metadata : {}
      const metadata = Object.entries(metadataSource).reduce((acc, [key, rawValue]) => {
        if (rawValue === undefined || rawValue === null) {
          return acc
        }
        const value = typeof rawValue === 'string' ? rawValue.trim() : rawValue
        if (value === '') {
          return acc
        }
        acc[key] = value
        return acc
      }, {})

      return {
        id: row.id,
        category: row.category ?? selectedCategory,
        value: (row.value ?? '').trim(),
        label: (row.label ?? '').trim(),
        order: ensureInteger(row.order ?? index + 1),
        metadata,
      }
    })

    for (const row of sanitisedRows) {
      const validationError = validateOptionRow(row)
      if (validationError) {
        setOptionFormError(validationError)
        setOptionSuccess(null)
        return
      }
    }

    setOptionBulkSaving(true)
    setOptionFormError(null)
    setOptionSuccess(null)

    try {
      const { error: upsertError } = await upsertOptionsBatch(sanitisedRows)

      if (upsertError) {
        setOptionFormError(upsertError.message ?? 'Impossible de sauvegarder la liste.')
        return
      }

      setOptionSuccess('Toutes les valeurs ont été enregistrées.')
    } catch (error) {
      setOptionFormError(error.message ?? 'Impossible de sauvegarder la liste.')
    } finally {
      setOptionBulkSaving(false)
    }
  }

  return (
    <section className="page-section">
      <header className="section-header">
        <div>
          <h2>Administration des menus</h2>
          <p>Modifiez les libellés, les chemins et les rôles autorisés pour chaque entrée du menu.</p>
        </div>
        <div className="table-actions">
          <button type="button" className="secondary-button" onClick={handleRefresh} disabled={menuLoading}>
            Recharger
          </button>
          <button type="button" className="secondary-button" onClick={handleResetDefaults} disabled={menuLoading}>
            Restaurer les valeurs par défaut
          </button>
          <button
            type="button"
            className="primary-button"
            onClick={handleSaveAllRows}
            disabled={!hasUnsavedChanges || menuLoading || bulkSaving || savingId !== null}
          >
            {bulkSaving ? 'Enregistrement...' : 'Sauvegarder'}
          </button>
          <button type="button" className="primary-button" onClick={handleAddRow}>
            Ajouter une entrée
          </button>
        </div>
      </header>

      {menuError && <p className="auth-error">{menuError}</p>}

      {menuFormError && <p className="auth-error">{menuFormError}</p>}

      {menuSuccess && <p className="auth-success">{menuSuccess}</p>}

      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Libellé</th>
              <th>Chemin</th>
              <th>Rôles autorisés</th>
              <th>Ordre</th>
              <th className="table-actions" aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.localId}>
                <td>
                  <input
                    type="text"
                    value={row.label}
                    onChange={(event) => handleFieldChange(row.localId, 'label', event.target.value)}
                    placeholder="Libellé du menu"
                  />
                </td>
                <td>
                  <input
                    type="text"
                    value={row.to}
                    onChange={(event) => handleFieldChange(row.localId, 'to', event.target.value)}
                    placeholder="/chemin"
                  />
                </td>
                <td>
                  <div className="role-checkbox-group">
                    {roleOptions.map((role) => (
                      <label key={`${row.localId}-${role}`} className="role-checkbox">
                        <input
                          type="checkbox"
                          checked={row.roles.includes(role)}
                          onChange={() => handleRoleToggle(row.localId, role)}
                        />
                        <span>{role === 'admin' ? 'Administrateur' : 'Utilisateur'}</span>
                      </label>
                    ))}
                  </div>
                </td>
                <td className="order-cell">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={row.order ?? ''}
                    onChange={(event) => handleFieldChange(row.localId, 'order', event.target.value)}
                    placeholder="1"
                  />
                </td>
                <td className="table-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => handleSaveRow(row)}
                    disabled={savingId === row.localId || menuLoading || bulkSaving}
                  >
                    {savingId === row.localId ? 'Enregistrement...' : 'Sauvegarder'}
                  </button>
                  <button
                    type="button"
                    className="link-button link-danger"
                    onClick={() => handleDeleteRow(row)}
                    disabled={savingId === row.localId || menuLoading}
                  >
                    Supprimer
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan="5" className="empty-state">
                  Aucun menu configuré. Ajoutez une entrée ou restaurez les valeurs par défaut.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <section className="card">
        <h3>Menus par défaut</h3>
        <p>
          Les menus ci-dessous sont utilisés lorsqu’aucune configuration personnalisée n’est trouvée :
        </p>
        <ul className="default-menu-list">
          {defaultMenuItems.map((item) => (
            <li key={item.id}>
              <code>{item.to}</code> — {item.label} ({item.roles.join(', ')})
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <header className="section-header">
          <div>
            <h3>Listes déroulantes</h3>
            <p>Personnalisez les options proposées dans les formulaires de l’application.</p>
          </div>
        </header>

        <div className="options-toolbar">
          <div className="options-selector">
            <label htmlFor="options-category">Liste à modifier</label>
            <select
              id="options-category"
              value={selectedCategory}
              onChange={(event) => setSelectedCategory(event.target.value)}
              className="select-field"
            >
              {categoryKeys.map((key) => (
                <option key={key} value={key}>
                  {optionCategories[key]?.label ?? key}
                </option>
              ))}
            </select>
            {optionCategoryConfig?.description && (
              <p className="options-description">{optionCategoryConfig.description}</p>
            )}
          </div>

          <div className="table-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={handleRefreshOptions}
              disabled={optionsBusy}
            >
              Recharger
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={handleResetCategoryOptions}
              disabled={optionsBusy || !selectedCategory}
            >
              Restaurer la liste
            </button>
            <button
              type="button"
              className="primary-button"
              onClick={handleSaveAllOptionRows}
              disabled={!selectedCategory || !hasOptionUnsavedChanges || optionsBusy}
            >
              {optionBulkSaving ? 'Enregistrement...' : 'Valider et enregistrer'}
            </button>
            <button
              type="button"
              className="primary-button"
              onClick={handleAddOptionRow}
              disabled={!selectedCategory || optionsBusy}
            >
              Ajouter une valeur
            </button>
          </div>
        </div>

        {optionsError && <p className="auth-error">{optionsError}</p>}
        {optionFormError && <p className="auth-error">{optionFormError}</p>}
        {optionSuccess && <p className="auth-success">{optionSuccess}</p>}

        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Libellé affiché</th>
                <th>Valeur enregistrée</th>
                {metadataFields.map((field) => (
                  <th key={`${field.name}-header`}>{field.label}</th>
                ))}
                <th>Ordre</th>
                <th className="table-actions" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {optionRows.map((row) => (
                <tr key={row.localId}>
                  <td>
                    <input
                      type="text"
                      value={row.label}
                      onChange={(event) => handleOptionFieldChange(row.localId, 'label', event.target.value)}
                      placeholder="Libellé affiché"
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      value={row.value}
                      onChange={(event) => handleOptionFieldChange(row.localId, 'value', event.target.value)}
                      placeholder="Valeur stockée"
                    />
                  </td>
                  {metadataFields.map((field) => (
                    <td key={`${row.localId}-${field.name}`}>
                      {field.type === 'select' ? (
                        <select
                          className="select-field"
                          value={row.metadata?.[field.name] ?? ''}
                          onChange={(event) =>
                            handleOptionMetadataChange(row.localId, field.name, event.target.value)
                          }
                        >
                          {field.options?.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      ) : field.type === 'textarea' ? (
                        <textarea
                          className="textarea-field"
                          rows={field.rows ?? 4}
                          value={row.metadata?.[field.name] ?? ''}
                          onChange={(event) =>
                            handleOptionMetadataChange(row.localId, field.name, event.target.value)
                          }
                        />
                      ) : (
                        <input
                          type="text"
                          value={row.metadata?.[field.name] ?? ''}
                          onChange={(event) =>
                            handleOptionMetadataChange(row.localId, field.name, event.target.value)
                          }
                        />
                      )}
                    </td>
                  ))}
                  <td className="order-cell">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={row.order ?? ''}
                      onChange={(event) => handleOptionFieldChange(row.localId, 'order', event.target.value)}
                      placeholder="1"
                    />
                  </td>
                  <td className="table-actions">
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => handleSaveOptionRow(row)}
                      disabled={optionsBusy}
                    >
                      {optionSavingId === row.localId ? 'Enregistrement...' : 'Sauvegarder'}
                    </button>
                    <button
                      type="button"
                      className="link-button link-danger"
                      onClick={() => handleDeleteOptionRow(row)}
                      disabled={optionsBusy}
                    >
                      Supprimer
                    </button>
                  </td>
                </tr>
              ))}
              {optionRows.length === 0 && (
                <tr>
                  <td colSpan={metadataFields.length + 4} className="empty-state">
                    Aucune valeur configurée pour cette liste. Ajoutez une entrée ou restaurez les valeurs par défaut.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="card-muted">
          <h4>Valeurs par défaut</h4>
          {selectedDefaultOptions.length === 0 ? (
            <p>Aucune valeur par défaut enregistrée pour cette liste.</p>
          ) : (
            <ul className="default-menu-list">
              {selectedDefaultOptions.map((item, index) => {
                const metadataSummary = metadataFields
                  .map((field) => {
                    const rawValue = item.metadata?.[field.name]
                    if (!rawValue) return null
                    const option = field.options?.find((opt) => opt.value === rawValue)
                    const renderedValue = option ? option.label : rawValue
                    const formattedValue = String(renderedValue).trim().replace(/\s+/g, ' ')
                    const truncatedValue =
                      formattedValue.length > 80
                        ? `${formattedValue.slice(0, 77)}…`
                        : formattedValue
                    return `${field.label}: ${truncatedValue}`
                  })
                  .filter(Boolean)
                  .join(', ')

                return (
                  <li key={`${item.value}-${index}`}>
                    <code>{item.value}</code> — {item.label}
                    {metadataSummary ? ` (${metadataSummary})` : ''}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </section>
    </section>
  )
}

export default Administration
