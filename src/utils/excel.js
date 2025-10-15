import * as XLSX from 'xlsx'

const EXTINCTEUR_HEADERS = [
  { key: 'numero', header: 'Numéro' },
  { key: 'type', header: 'Type' },
  { key: 'capacite', header: 'Volume (L)' },
  { key: 'localisation', header: 'Localisation' },
  { key: 'statut', header: 'Statut' },
  { key: 'date_prochain_controle', header: 'Prochain contrôle' },
  { key: 'commentaires', header: 'Commentaires' },
]

const NORMALISED_HEADER_MAP = {
  numero: ['numero', 'numéro', 'id', 'reference', 'référence'],
  type: ['type'],
  capacite: ['capacite', 'capacité', 'volume', 'volume (l)', 'volume(l)'],
  localisation: ['localisation', 'emplacement', 'site'],
  statut: ['statut', 'status'],
  date_prochain_controle: [
    'date_prochain_controle',
    'prochain controle',
    'prochain contrôle',
    'date prochain contrôle',
  ],
  commentaires: ['commentaires', 'commentaire', 'remarques', 'notes'],
}

const normaliseHeader = (value) => value?.toString().trim().toLowerCase() ?? ''

const findKeyForHeader = (header) => {
  const normalised = normaliseHeader(header)
  return Object.entries(NORMALISED_HEADER_MAP).find(([, aliases]) =>
    aliases.includes(normalised),
  )?.[0]
}

const formatDateForExcel = (value) => {
  if (!value) return ''
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('fr-FR')
}

const parseDateFromExcel = (value) => {
  if (!value) return null
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10)
  }

  const stringValue = value.toString().trim()
  if (!stringValue) return null

  // Try to parse Excel serial numbers
  if (!Number.isNaN(Number(stringValue)) && Number(stringValue) > 25569) {
    const parsedDate = XLSX.SSF.parse_date_code(Number(stringValue))
    if (parsedDate) {
      const jsDate = new Date(
        parsedDate.y,
        parsedDate.m - 1,
        parsedDate.d,
        parsedDate.H,
        parsedDate.M,
        parsedDate.S,
      )
      return jsDate.toISOString().slice(0, 10)
    }
  }

  const date = new Date(stringValue)
  if (!Number.isNaN(date.getTime())) {
    return date.toISOString().slice(0, 10)
  }

  // Try format dd/mm/yyyy
  const parts = stringValue.split(/[/-]/)
  if (parts.length === 3) {
    const [first, second, third] = parts.map((item) => Number.parseInt(item, 10))
    if (!Number.isNaN(first) && !Number.isNaN(second) && !Number.isNaN(third)) {
      const day = first > 12 ? first : second
      const month = first > 12 ? second : first
      const year = third < 100 ? 2000 + third : third
      const candidate = new Date(year, month - 1, day)
      if (!Number.isNaN(candidate.getTime())) {
        return candidate.toISOString().slice(0, 10)
      }
    }
  }

  return null
}

export const exportExtincteursToExcel = (extincteurs) => {
  const rows = extincteurs.map((item) => ({
    Numéro: item.numero ?? '',
    Type: item.type ?? '',
    'Volume (L)': item.capacite ?? '',
    Localisation: item.localisation ?? '',
    Statut: item.statut ?? '',
    'Prochain contrôle': formatDateForExcel(item.date_prochain_controle),
    Commentaires: item.commentaires ?? '',
  }))

  const worksheet = XLSX.utils.json_to_sheet(rows, { header: EXTINCTEUR_HEADERS.map((item) => item.header) })
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Extincteurs')

  const fileName = `extincteurs-${new Date().toISOString().slice(0, 10)}.xlsx`
  XLSX.writeFile(workbook, fileName)
}

export const parseExtincteursFromExcel = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onerror = () => {
      reject(new Error("Impossible de lire le fichier Excel."))
    }

    reader.onload = (event) => {
      try {
        const workbook = XLSX.read(event.target.result, { type: 'array' })
        const firstSheetName = workbook.SheetNames[0]
        if (!firstSheetName) {
          resolve([])
          return
        }
        const worksheet = workbook.Sheets[firstSheetName]
        const data = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' })

        if (data.length === 0) {
          resolve([])
          return
        }

        const headerRow = data[0]
        const columnMapping = headerRow.map((header) => findKeyForHeader(header))
        const requiredKeys = ['numero', 'type', 'localisation']

        const missingRequired = requiredKeys.filter((key) => !columnMapping.includes(key))
        if (missingRequired.length > 0) {
          reject(
            new Error(
              `Les colonnes suivantes sont obligatoires : ${missingRequired.join(', ')}. Vérifiez l’en-tête de votre fichier.`,
            ),
          )
          return
        }

        const rows = data.slice(1)
        const parsed = rows
          .map((row) => {
            const payload = {}
            columnMapping.forEach((key, index) => {
              if (!key) return
              const rawValue = row[index]
              if (key === 'date_prochain_controle') {
                payload[key] = parseDateFromExcel(rawValue)
              } else if (key === 'capacite') {
                const numericValue = Number.parseFloat(rawValue)
                payload[key] = Number.isNaN(numericValue) ? null : numericValue
              } else {
                payload[key] = rawValue?.toString?.().trim() ?? ''
              }
            })

            if (!payload.numero || !payload.type || !payload.localisation) {
              return null
            }

            if (!payload.statut) {
              payload.statut = 'operationnel'
            }

            return payload
          })
          .filter(Boolean)

        resolve(parsed)
      } catch (error) {
        reject(error)
      }
    }

    reader.readAsArrayBuffer(file)
  })
