import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/dm-sans/400.css'
import '@fontsource/dm-sans/500.css'
import '@fontsource/dm-sans/700.css'
import './styles.css'
import App from './App.jsx'
import { StoreProvider } from './lib/store.jsx'
import { SyncProvider } from './lib/sync.jsx'
import { ToastProvider } from './components/Toast.jsx'

registerSW({ immediate: true })

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <StoreProvider>
      <SyncProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </SyncProvider>
    </StoreProvider>
  </StrictMode>,
)
