import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { AuthProvider } from './contexts/AuthContext.jsx'
import { MenuProvider } from './contexts/MenuContext.jsx'
import { OptionsProvider } from './contexts/OptionsContext.jsx'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider>
      <MenuProvider>
        <OptionsProvider>
          <App />
        </OptionsProvider>
      </MenuProvider>
    </AuthProvider>
  </React.StrictMode>,
)
