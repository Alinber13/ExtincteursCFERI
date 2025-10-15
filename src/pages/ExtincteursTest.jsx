import { useEffect, useState } from 'react'
import { supabase } from '../supabaseClient'

const ExtincteursTest = () => {
  const [extincteurs, setExtincteurs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    const fetchExtincteurs = async () => {
      const { data, error: fetchError } = await supabase
        .from('extincteurs')
        .select('id, numero, type, statut, localisation')

      console.log('Extincteurs chargés:', data, fetchError)

      if (fetchError) {
        setError(fetchError.message)
      } else {
        setExtincteurs(data ?? [])
      }
      setLoading(false)
    }

    fetchExtincteurs()
  }, [])

  if (loading) return <p>Chargement…</p>
  if (error) return <p style={{ color: 'red' }}>Erreur : {error}</p>
  if (extincteurs.length === 0) return <p>Aucun extincteur trouvé.</p>

  return (
    <div>
      <h2>Extincteurs (test)</h2>
      <table border="1" cellPadding="6" style={{ borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th>ID</th>
            <th>Numéro</th>
            <th>Type</th>
            <th>Statut</th>
            <th>Localisation</th>
          </tr>
        </thead>
        <tbody>
          {extincteurs.map((extincteur) => (
            <tr key={extincteur.id}>
              <td>{extincteur.id}</td>
              <td>{extincteur.numero}</td>
              <td>{extincteur.type}</td>
              <td>{extincteur.statut}</td>
              <td>{extincteur.localisation}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default ExtincteursTest

