import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import '@fontsource-variable/archivo/wdth.css'
import './styles.css'
import App from './App.jsx'
import { StoreProvider } from './lib/store.jsx'
import { AuthProvider } from './lib/auth.jsx'
import { CloudProvider } from './lib/cloud.jsx'
import { AuthSheetProvider } from './components/AuthSheet.jsx'
import { ToastProvider } from './components/Toast.jsx'

registerSW({
  immediate: true,
  // an installed app can stay open for days; look for a new version whenever
  // it comes back to the front
  onRegisteredSW(_url, reg) {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg?.update().catch(() => {})
    })
  },
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <StoreProvider>
      <AuthProvider>
        <CloudProvider>
          <ToastProvider>
            <AuthSheetProvider>
              <App />
            </AuthSheetProvider>
          </ToastProvider>
        </CloudProvider>
      </AuthProvider>
    </StoreProvider>
  </StrictMode>,
)
