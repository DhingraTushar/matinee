import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import '@fontsource-variable/bodoni-moda/opsz.css'
import '@fontsource/dm-sans/400.css'
import '@fontsource/dm-sans/500.css'
import '@fontsource/dm-sans/700.css'
import './styles.css'
import App from './App.jsx'
import { StoreProvider } from './lib/store.jsx'
import { AuthProvider } from './lib/auth.jsx'
import { CloudProvider } from './lib/cloud.jsx'
import { AuthSheetProvider } from './components/AuthSheet.jsx'
import { ToastProvider } from './components/Toast.jsx'

registerSW({ immediate: true })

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
