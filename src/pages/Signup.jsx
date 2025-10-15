import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext.jsx'
import { useOptions } from '../contexts/OptionsContext.jsx'

const Signup = () => {
  const navigate = useNavigate()
  const { signup, authError, setAuthError } = useAuth()
  const { getOptions } = useOptions()
  const [formValues, setFormValues] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
  })
  const [pending, setPending] = useState(false)
  const [localError, setLocalError] = useState('')
  const [success, setSuccess] = useState('')

  const emailTemplates = useMemo(() => getOptions('email_templates'), [getOptions])
  const verificationTemplate = useMemo(() => {
    if (!Array.isArray(emailTemplates) || emailTemplates.length === 0) {
      return null
    }
    return (
      emailTemplates.find((template) => template.value === 'verification_email') ??
      emailTemplates[0]
    )
  }, [emailTemplates])

  const defaultSuccessMessage =
    'Inscription réussie ! Vous allez recevoir un email de confirmation. Vous pouvez maintenant vous connecter.'

  const verificationSuccessMessage = verificationTemplate?.metadata?.body ?? defaultSuccessMessage

  const handleChange = (event) => {
    const { name, value } = event.target
    setFormValues((prev) => ({ ...prev, [name]: value }))
    setLocalError('')
    if (authError) {
      setAuthError(null)
    }
    if (success) {
      setSuccess('')
    }
  }

  const validatePassword = () => {
    if (formValues.password.length < 8) {
      setLocalError('Le mot de passe doit contenir au moins 8 caractères.')
      return false
    }
    if (formValues.password !== formValues.confirmPassword) {
      setLocalError('La confirmation du mot de passe ne correspond pas.')
      return false
    }
    return true
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!formValues.fullName || !formValues.email || !formValues.password) {
      setLocalError('Merci de remplir tous les champs obligatoires.')
      return
    }
    if (!validatePassword()) {
      return
    }

    setPending(true)
    const { error } = await signup({
      email: formValues.email,
      password: formValues.password,
      fullName: formValues.fullName,
    })
    setPending(false)

    if (error) {
      return
    }

    setSuccess(verificationSuccessMessage)
    setFormValues({ fullName: '', email: '', password: '', confirmPassword: '' })
  }

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2>Créer un compte</h2>
        <p className="auth-subtitle">Rejoignez la plateforme de gestion des extincteurs</p>
        <form onSubmit={handleSubmit} className="auth-form">
          <label htmlFor="fullName">Nom et prénom</label>
          <input
            id="fullName"
            name="fullName"
            type="text"
            placeholder="Marie Dupont"
            value={formValues.fullName}
            onChange={handleChange}
            autoComplete="name"
            required
          />

          <label htmlFor="email">Adresse email</label>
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
            autoComplete="new-password"
            minLength={8}
            required
          />

          <label htmlFor="confirmPassword">Confirmer le mot de passe</label>
          <input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            placeholder="••••••••"
            value={formValues.confirmPassword}
            onChange={handleChange}
            autoComplete="new-password"
            minLength={8}
            required
          />

          {(localError || authError) && (
            <p className="auth-error">{localError || authError}</p>
          )}

          {success && <p className="auth-success">{success}</p>}

          <button type="submit" className="primary-button" disabled={pending}>
            {pending ? 'Création...' : 'Créer mon compte'}
          </button>
        </form>

        <p className="auth-footer">
          Déjà inscrit ?{' '}
          <button type="button" className="link-button" onClick={() => navigate('/login')}>
            Se connecter
          </button>
        </p>
      </div>
    </div>
  )
}

export default Signup
