import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { AuthProvider } from "./context/AuthContext"
import PreferencesProvider from "./context/PreferencesProvider"
import './index.css'
import './styles/base/dark-theme.css'
import './styles/base/motion.css'
import './styles/mobile/foundation.css'
import './styles/mobile/dashboard.css'
import './styles/mobile/onboarding.css'
import './styles/mobile/waiting-approval.css'
import './styles/mobile/route.css'
import './styles/mobile/history.css'
import './styles/mobile/notifications.css'
import './styles/mobile/profile.css'
import './styles/mobile/route-responsive.css'
import './styles/mobile/route-actions.css'
import './styles/mobile/refinements.css'
import './styles/mobile/vendor-dashboard.css'
import './styles/mobile/vendor-profile.css'
import './styles/mobile/customer.css'
import "leaflet/dist/leaflet.css"

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <PreferencesProvider>
      <AuthProvider>
        <App />
      </AuthProvider>
    </PreferencesProvider>
  </React.StrictMode>
)
