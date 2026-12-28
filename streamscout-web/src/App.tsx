import { useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { AuthModal } from './components/AuthModal'
import { TasteOnboarding } from './components/TasteOnboarding'
import { LIVE_TV_ENABLED, MUSIC_ENABLED, REQUIRE_LOGIN_TO_ENTER } from './config'
import { useAuth } from './context/AuthContext'
import AuthCallback from './pages/AuthCallback'
import ComingSoon from './pages/ComingSoon'
import Welcome from './pages/Welcome'
import { SplashIntro } from './components/SplashIntro'
import { CookieNotice } from './components/CookieNotice'
import { Footer } from './components/Footer'
import { MusicPlayerBar } from './components/MusicPlayerBar'
import MusicPage from './pages/Music'
import { Navbar } from './components/Navbar'
import { useUpdateCheck } from './hooks/useUpdateCheck'
import Browse from './pages/Browse'
import { LatestByLanguage, PopularByGenre } from './pages/Collection'
import Home from './pages/Home'
import Library from './pages/Library'
import LiveTV from './pages/LiveTV'
import PersonPage from './pages/Person'
import NotFound from './pages/NotFound'
import Privacy from './pages/Privacy'
import Terms from './pages/Terms'
import Profile from './pages/Profile'
import TitleDetailPage from './pages/TitleDetail'
function ScrollToTop() {
const { pathname } = useLocation()
useEffect(() => {
window.scrollTo(0, 0)
}, [pathname])
return null
}
const SITE_ORIGIN = 'https://www.streamscout.app'
/** Each page names its own address for search engines, instead of every page claiming to be the home page. */
function Canonical() {
const { pathname } = useLocation()
useEffect(() => {
const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
const href = SITE_ORIGIN + path
let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
if (!link) {
link = document.createElement('link')
link.rel = 'canonical'
document.head.appendChild(link)
}
link.href = href
document.querySelector<HTMLMetaElement>('meta[property="og:url"]')?.setAttribute('content', href)
}, [pathname])
return null
}
export default function App() {
useUpdateCheck()
const { pathname } = useLocation()
const { user, available } = useAuth()
const publicPage = /^\/(privacy|terms)\/?$/.test(pathname)
if (REQUIRE_LOGIN_TO_ENTER && available && !user && !publicPage) {
return (
<>
<SplashIntro />
<Welcome />
<CookieNotice />
<AuthModal />
</>
)
}
return (
<div className="flex min-h-screen flex-col pb-16 md:pb-0">
<SplashIntro />
<Navbar />
<ScrollToTop />
<Canonical />
<main className="flex-1">
<div key={pathname} className="animate-page">
<Routes>
<Route path="/" element={<Home />} />
<Route path="/browse" element={<Browse />} />
<Route path="/library" element={<Library />} />
{LIVE_TV_ENABLED && <Route path="/live" element={<LiveTV />} />}
<Route path="/auth/callback" element={<AuthCallback />} />
<Route path="/profile" element={<Profile />} />
{MUSIC_ENABLED && <Route path="/music" element={<MusicPage />} />}
<Route path="/coming-soon" element={<ComingSoon />} />
<Route path="/latest/:slug" element={<LatestByLanguage />} />
<Route path="/genre/:slug" element={<PopularByGenre />} />
<Route path="/privacy" element={<Privacy />} />
<Route path="/terms" element={<Terms />} />
<Route path="/title/:type/:id" element={<TitleDetailPage />} />
<Route path="/person/:id" element={<PersonPage />} />
<Route path="*" element={<NotFound />} />
</Routes>
</div>
</main>
<Footer />
{MUSIC_ENABLED && <MusicPlayerBar />}
<CookieNotice />
<AuthModal />
<TasteOnboarding />
</div>
)
}
