import { useMemo, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { useMenu, normalizeMenuPath } from '../../contexts/MenuContext.jsx'

const AppLayout = () => {
  const { profile, logout } = useAuth()
  const { menuItems } = useMenu()
  const [menuOuvert, setMenuOuvert] = useState(false)

  const resolvedMenuItems = useMemo(
    () =>
      menuItems
        .map((item) => ({
          ...item,
          to: normalizeMenuPath(item.to),
        }))
        .filter((item) => item.roles.includes(profile?.role ?? 'user')),
    [menuItems, profile?.role],
  )

  const toggleMenu = () => setMenuOuvert((prev) => !prev)

  const fermerMenu = () => setMenuOuvert(false)

  return (
    <div className="app-shell">
      <header className="app-header">
        <button className="menu-toggle" type="button" onClick={toggleMenu}>
          <span className="sr-only">Ouvrir la navigation</span>
          ☰
        </button>
        <div className="app-branding">
          <h1 className="app-title">CFERI Extincteurs</h1>
          <p className="app-subtitle">Suivi et conformité en temps réel</p>
        </div>
        <div className="user-chip">
          <div className="user-initials">{profile?.full_name?.[0]?.toUpperCase() ?? 'U'}</div>
          <div>
            <p className="user-name">{profile?.full_name ?? 'Utilisateur'}</p>
            <p className="user-role">{profile?.role === 'admin' ? 'Administrateur' : 'Utilisateur'}</p>
          </div>
          <button className="link-button" type="button" onClick={logout}>
            Déconnexion
          </button>
        </div>
      </header>

      <nav className={`app-nav ${menuOuvert ? 'open' : ''}`}>
        {resolvedMenuItems.map((item) => (
          <NavLink
            key={item.id ?? item.to}
            to={item.to}
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            onClick={fermerMenu}
          >
            {item.label}
          </NavLink>
        ))}
      </nav>

      <main className="app-main">
        <Outlet />
      </main>
    </div>
  )
}

export default AppLayout
