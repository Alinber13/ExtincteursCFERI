import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext.jsx'

const Login = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const { login, authError, setAuthError, user } = useAuth()
  const [formValues, setFormValues] = useState({ email: '', password: '' })
  const [pending, setPending] = useState(false)
  const [localError, setLocalError] = useState('')

  useEffect(() => {
    if (user) {
      navigate('/')
    }
  }, [navigate, user])

  const handleChange = (event) => {
    const { name, value } = event.target
    setFormValues((prev) => ({ ...prev, [name]: value }))
    setLocalError('')
    if (authError) {
      setAuthError(null)
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!formValues.email || !formValues.password) {
      setLocalError('Veuillez renseigner votre email et votre mot de passe.')
      return
    }

    setPending(true)
    const { error } = await login(formValues)
    setPending(false)

    if (error) {
      return
    }

    const redirectTo = location.state?.from?.pathname ?? '/'
    navigate(redirectTo, { replace: true })
  }

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2>Connexion</h2>
        <p className="auth-subtitle">Accédez au portail de gestion des extincteurs</p>
        <form onSubmit={handleSubmit} className="auth-form">
          <label htmlFor="email">Email professionnel</label>
          <input
            id="email"
            name="email"
            type="email"
            placeholder="prenom.nom@cferi.fr"
            value={formValues.email}
            onChange={handleChange}
            autoComplete="email"
            required
          />

          <label htmlFor="password">Mot de passe</label>
          <input
            id="password"
            name="password"
            type="password"
            placeholder="••••••••"
            value={formValues.password}
            onChange={handleChange}
            autoComplete="current-password"
            required
          />

          {(localError || authError) && (
            <p className="auth-error">{localError || authError}</p>
          )}

          <button type="submit" className="primary-button" disabled={pending}>
            {pending ? 'Connexion...' : 'Se connecter'}
          </button>
        </form>

        <p className="auth-footer">
          Pas encore de compte ?{' '}
          <button type="button" className="link-button" onClick={() => navigate('/signup')}>
            Créer un compte
          </button>
        </p>
      </div>
    </div>
  )
}

export default Login
