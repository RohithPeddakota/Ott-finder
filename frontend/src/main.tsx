import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './context/AuthContext'
import { LibraryProvider } from './context/LibraryContext'
import { RegionProvider } from './context/RegionContext'
import { ThemeProvider } from './context/ThemeContext'
import { ToastProvider } from './context/ToastContext'
import './index.css'

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } },
})

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <RegionProvider>
          <ToastProvider>
            <AuthProvider>
              <LibraryProvider>
                <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
                  <App />
                </BrowserRouter>
              </LibraryProvider>
            </AuthProvider>
          </ToastProvider>
        </RegionProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </React.StrictMode>,
)
