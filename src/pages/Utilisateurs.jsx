import { useCallback, useEffect, useState } from 'react'
import { supabase, isSupabaseConfigured, SUPABASE_CONFIG_ERROR_MESSAGE } from '../supabaseClient.js'

const roleOptions = [
  { value: 'admin', label: 'Administrateur' },
  { value: 'user', label: 'Utilisateur' },
]

const Utilisateurs = () => {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState('')
  const [pendingUser, setPendingUser] = useState(null)

  const loadUsers = useCallback(async () => {
    setLoading(true)
    setError(null)
    if (!isSupabaseConfigured || !supabase) {
      setError(SUPABASE_CONFIG_ERROR_MESSAGE)
      setUsers([])
      setLoading(false)
      return
    }
    const { data, error: fetchError } = await supabase
      .from('profiles')
      .select('id, email, full_name, role, created_at')
      .order('created_at', { ascending: false })

    if (fetchError) {
      setError(fetchError.message)
      setUsers([])
    } else {
      setUsers(data ?? [])
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    loadUsers()
  }, [loadUsers])

  const handleRoleChange = useCallback(
    async (userId, role) => {
      setPendingUser(userId)
      setError(null)
      setSuccess('')
      if (!isSupabaseConfigured || !supabase) {
        setError(SUPABASE_CONFIG_ERROR_MESSAGE)
        setPendingUser(null)
        return
      }
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ role })
        .eq('id', userId)
      if (updateError) {
        setError(updateError.message)
        setPendingUser(null)
        return
      }
      setSuccess('Rôle mis à jour.')
      setPendingUser(null)
      await loadUsers()
    },
    [loadUsers],
  )

  const handleDelete = useCallback(
    async (userId) => {
      const confirmation = window.confirm('Confirmer la suppression de cet utilisateur ?')
      if (!confirmation) return
      setPendingUser(userId)
      setError(null)
      setSuccess('')
      if (!isSupabaseConfigured || !supabase) {
        setError(SUPABASE_CONFIG_ERROR_MESSAGE)
        setPendingUser(null)
        return
      }

      // Suppression du profil. La suppression définitive du compte Auth requiert une fonction serveur Supabase.
      const { error: deleteError } = await supabase.from('profiles').delete().eq('id', userId)
      if (deleteError) {
        setError(deleteError.message)
        setPendingUser(null)
        return
      }

      setSuccess('Profil supprimé. Supprimez également le compte Auth via une fonction administrateur.')
      setPendingUser(null)
      await loadUsers()
    },
    [loadUsers],
  )

  return (
    <section className="page-section">
      <header className="section-header">
        <div>
          <h2>Utilisateurs</h2>
          <p>Gestion des rôles et accès à la plateforme</p>
        </div>
      </header>

      {error && <p className="auth-error">{error}</p>}
      {success && <p className="auth-success">{success}</p>}

      <div className="table-container">
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Nom complet</th>
                <th>Email</th>
                <th>Rôle</th>
                <th>Inscription</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '2rem 1rem' }}>
                    Chargement des utilisateurs...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '2rem 1rem' }}>
                    Aucun utilisateur à afficher.
                  </td>
                </tr>
              ) : (
                users.map((user) => (
                  <tr key={user.id}>
                    <td>{user.full_name ?? '—'}</td>
                    <td>{user.email}</td>
                    <td>
                      <select
                        className="select-field"
                        value={user.role}
                        onChange={(event) => handleRoleChange(user.id, event.target.value)}
                        disabled={pendingUser === user.id}
                      >
                        {roleOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{new Date(user.created_at).toLocaleDateString('fr-FR')}</td>
                    <td>
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => handleDelete(user.id)}
                        disabled={pendingUser === user.id}
                      >
                        Supprimer
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}

export default Utilisateurs
