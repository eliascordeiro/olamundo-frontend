import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { createQueryClient } from './queries'
import './index.css'
import './themes.css'
import { applyTheme, readTheme } from './theme'
import App from './App.jsx'
import { ToastProvider } from './components/Toast'
import './ui.css'

applyTheme(readTheme())

const queryClient = createQueryClient()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider><App /></ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
)
