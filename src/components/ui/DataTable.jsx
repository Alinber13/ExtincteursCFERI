import PropTypes from 'prop-types'
import { useEffect, useMemo, useState } from 'react'

const getValue = (row, accessor) => {
  if (!accessor) return undefined
  if (typeof accessor === 'function') return accessor(row)
  return row?.[accessor]
}

const formatSortable = (value) => {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return value.getTime()
  if (typeof value === 'number') return value
  if (typeof value === 'boolean') return value ? 1 : 0
  return String(value).toLowerCase()
}

const DataTable = ({
  columns,
  data,
  globalFilterFields,
  searchPlaceholder,
  pageSize,
  emptyMessage,
  renderToolbarActions,
  defaultSort,
}) => {
  const effectivePageSize = Number.isFinite(pageSize) && pageSize > 0 ? pageSize : 10
  const [searchTerm, setSearchTerm] = useState('')
  const [page, setPage] = useState(1)
  const [sortConfig, setSortConfig] = useState(defaultSort ?? null)

  useEffect(() => {
    setPage(1)
  }, [searchTerm, data])

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages)
    }
  }, [page, totalPages])

  useEffect(() => {
    if (defaultSort) {
      setSortConfig(defaultSort)
    }
  }, [defaultSort])

  const filteredData = useMemo(() => {
    if (!searchTerm.trim()) return data

    const term = searchTerm.trim().toLowerCase()

    return data.filter((row) =>
      (globalFilterFields ?? [])
        .map((fieldAccessor) => getValue(row, fieldAccessor))
        .filter((value) => value !== undefined && value !== null)
        .some((value) => String(value).toLowerCase().includes(term)),
    )
  }, [data, globalFilterFields, searchTerm])

  const sortedData = useMemo(() => {
    if (!sortConfig) return filteredData
    const column = columns.find((col) => col.id === sortConfig.id)
    if (!column) return filteredData
    const direction = sortConfig.direction === 'desc' ? -1 : 1

    return [...filteredData].sort((a, b) => {
      const aValue = formatSortable(getValue(a, column.sortValue ?? column.accessor))
      const bValue = formatSortable(getValue(b, column.sortValue ?? column.accessor))

      if (aValue < bValue) return -1 * direction
      if (aValue > bValue) return 1 * direction
      return 0
    })
  }, [columns, filteredData, sortConfig])

  const totalPages = Math.max(1, Math.ceil(sortedData.length / effectivePageSize))
  const safePage = Math.min(page, totalPages)
  const pageData = sortedData.slice((safePage - 1) * effectivePageSize, safePage * effectivePageSize)

  const toggleSort = (columnId, sortable) => {
    if (!sortable) return
    setSortConfig((current) => {
      if (current?.id !== columnId) {
        return { id: columnId, direction: 'asc' }
      }
      if (current.direction === 'asc') {
        return { id: columnId, direction: 'desc' }
      }
      return null
    })
  }

  const sortIndicator = (columnId) => {
    if (sortConfig?.id !== columnId) return '↕'
    return sortConfig.direction === 'asc' ? '↑' : '↓'
  }

  return (
    <div className="table-container">
      <div className="table-toolbar">
        <div className="table-search">
          <input
            type="search"
            placeholder={searchPlaceholder}
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
          />
        </div>
        <div className="table-actions">
          {renderToolbarActions?.({ searchTerm, resetSearch: () => setSearchTerm('') })}
        </div>
      </div>

      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.id} scope="col">
                  {column.sortable ? (
                    <button type="button" onClick={() => toggleSort(column.id, column.sortable)}>
                      {column.header}
                      <span aria-hidden="true">{sortIndicator(column.id)}</span>
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageData.length === 0 ? (
              <tr>
                <td colSpan={columns.length} style={{ textAlign: 'center', padding: '2rem 1rem' }}>
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              pageData.map((row) => (
                <tr key={row.id ?? JSON.stringify(row)}>
                  {columns.map((column) => (
                    <td key={`${column.id}-${row.id ?? JSON.stringify(row)}`}>
                      {column.cell ? column.cell(row) : String(getValue(row, column.accessor) ?? '—')}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="pagination">
        <button type="button" disabled={safePage === 1} onClick={() => setPage((prev) => Math.max(1, prev - 1))}>
          Précédent
        </button>
        <span>
          Page {safePage} / {totalPages}
        </span>
        <button
          type="button"
          disabled={safePage === totalPages}
          onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
        >
          Suivant
        </button>
      </div>
    </div>
  )
}

DataTable.propTypes = {
  columns: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      header: PropTypes.node.isRequired,
      accessor: PropTypes.oneOfType([PropTypes.string, PropTypes.func]),
      cell: PropTypes.func,
      sortable: PropTypes.bool,
      sortValue: PropTypes.oneOfType([PropTypes.string, PropTypes.func]),
    }),
  ).isRequired,
  data: PropTypes.arrayOf(PropTypes.object).isRequired,
  globalFilterFields: PropTypes.arrayOf(PropTypes.oneOfType([PropTypes.string, PropTypes.func])),
  searchPlaceholder: PropTypes.string,
  pageSize: PropTypes.number,
  emptyMessage: PropTypes.string,
  renderToolbarActions: PropTypes.func,
  defaultSort: PropTypes.shape({
    id: PropTypes.string.isRequired,
    direction: PropTypes.oneOf(['asc', 'desc']).isRequired,
  }),
}

DataTable.defaultProps = {
  globalFilterFields: [],
  searchPlaceholder: 'Rechercher...',
  pageSize: 10,
  emptyMessage: 'Aucune donnée disponible.',
  renderToolbarActions: undefined,
  defaultSort: null,
}

export default DataTable
