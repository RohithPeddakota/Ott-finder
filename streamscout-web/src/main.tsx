import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AlertsProvider } from './context/AlertsContext'
import { AuthProvider } from './context/AuthContext'
import { LibraryProvider } from './context/LibraryContext'
import { AudioPlayerProvider } from './context/AudioPlayerContext'
import { MusicPlayerProvider } from './context/MusicPlayerContext'
import { TasteProvider } from './context/TasteContext'
import { RegionProvider } from './context/RegionContext'
import { ThemeProvider } from './context/ThemeContext'
import { ToastProvider } from './context/ToastContext'
import './index.css'
const queryClient = new QueryClient({
defaultOptions: {
queries: {
refetchOnWindowFocus: false,
refetchOnReconnect: true,
retry: 3,
retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
},
},
})
ReactDOM.createRoot(document.getElementById('root')!).render(
<React.StrictMode>
<QueryClientProvider client={queryClient}>
<ThemeProvider>
<RegionProvider>
<ToastProvider>
<AuthProvider>
<LibraryProvider>
<TasteProvider>
<MusicPlayerProvider>
<AudioPlayerProvider>
<AlertsProvider>
<BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
<App />
</BrowserRouter>
</AlertsProvider>
</AudioPlayerProvider>
</MusicPlayerProvider>
</TasteProvider>
</LibraryProvider>
</AuthProvider>
</ToastProvider>
</RegionProvider>
</ThemeProvider>
</QueryClientProvider>
</React.StrictMode>,
)
