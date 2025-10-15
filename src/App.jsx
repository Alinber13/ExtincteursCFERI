import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './components/layout/AppLayout.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Extincteurs from './pages/Extincteurs.jsx'
import Interventions from './pages/Interventions.jsx'
import Stock from './pages/Stock.jsx'
import Utilisateurs from './pages/Utilisateurs.jsx'
import Administration from './pages/Administration.jsx'
import ExtincteursTest from './pages/ExtincteursTest.jsx'
import Login from './pages/Login.jsx'
import Signup from './pages/Signup.jsx'
import { useAuth } from './contexts/AuthContext.jsx'

const App = () => {
  const { user } = useAuth()

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={user ? <Navigate to="/" replace /> : <Login />}
        />
        <Route
          path="/signup"
          element={user ? <Navigate to="/" replace /> : <Signup />}
        />

        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="/extincteurs" element={<Extincteurs />} />
          <Route path="/interventions" element={<Interventions />} />
          <Route path="/stock" element={<Stock />} />
          <Route
            path="/extincteurs-test"
            element={
              <ProtectedRoute requiredRole="admin">
                <ExtincteursTest />
              </ProtectedRoute>
            }
          />
          <Route
            path="/administration"
            element={
              <ProtectedRoute requiredRole="admin">
                <Administration />
              </ProtectedRoute>
            }
          />
          <Route
            path="/utilisateurs"
            element={
              <ProtectedRoute requiredRole="admin">
                <Utilisateurs />
              </ProtectedRoute>
            }
          />
        </Route>

        <Route
          path="*"
          element={<Navigate to={user ? '/' : '/login'} replace />}
        />
      </Routes>
    </BrowserRouter>
  )
}

export default App
