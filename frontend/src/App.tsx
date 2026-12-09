import { Suspense, lazy, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { AuthModal } from './components/AuthModal'
import { Footer } from './components/Footer'
import { Navbar } from './components/Navbar'

const Home = lazy(() => import('./pages/Home'))
const Browse = lazy(() => import('./pages/Browse'))
const Library = lazy(() => import('./pages/Library'))
const TitleDetailPage = lazy(() => import('./pages/TitleDetail'))
const NotFound = lazy(() => import('./pages/NotFound'))

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => window.scrollTo(0, 0), [pathname])
  return null
}

export default function App() {
  return (
    <div className="flex min-h-screen flex-col pb-16 md:pb-0">
      <Navbar />
      <ScrollToTop />
      <main className="flex-1">
        <Suspense fallback={<div className="mx-auto max-w-7xl p-6"><div className="skeleton h-64" aria-busy="true" /></div>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/browse" element={<Browse />} />
            <Route path="/library" element={<Library />} />
            <Route path="/title/:type/:id" element={<TitleDetailPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
      <AuthModal />
    </div>
  )
}
