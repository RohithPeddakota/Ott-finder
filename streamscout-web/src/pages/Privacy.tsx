import { useEffect } from 'react'

const REPO_ISSUES = 'https://github.com/RohithPeddakota/Ott-finder/issues'

export default function Privacy() {
  useEffect(() => {
    document.title = 'Privacy policy and cookies | StreamScout'
    return () => {
      document.title = 'StreamScout - Where to watch any movie or series'
    }
  }, [])
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-extrabold sm:text-3xl">Privacy policy and cookies</h1>
      <p className="mt-1 text-sm text-muted">Last updated: 21 December 2026</p>

      <div className="mt-6 space-y-6 text-sm leading-relaxed [&_h2]:mb-1 [&_h2]:text-lg [&_h2]:font-bold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
        <section>
          <h2>What StreamScout is</h2>
          <p>
            StreamScout is a personal project that shows where to watch movies and web series, with ratings. You can use all of the search and browse features without an account.
          </p>
        </section>

        <section>
          <h2>What we collect</h2>
          <ul>
            <li>
              <b>If you sign in:</b> your email address, and the name and picture your Google or X account shares with us. Sign-in is handled by Supabase.
            </li>
            <li>
              <b>If you save titles or rate them:</b> the titles on your watchlist, favourites and recently viewed list, and the ratings you give. These are tied to your account.
            </li>
            <li>
              <b>If you turn on phone alerts:</b> an address your browser gives us for sending you notifications, saved with your account. You can turn it off at any time in the notification bell, and signing out removes it.
            </li>
            <li>
              <b>Release alerts:</b> the titles you follow and your alert choices (daily digest, day-before and after-release reminders, and favourite languages), saved with your account. You can change them in Profile, Settings.
            </li>
            <li>
              <b>When you search:</b> the search words and the time. They are not linked to you or your account. We use them to show trending searches.
            </li>
            <li>
              <b>Server logs:</b> the hosting services we use (AWS and Supabase) may keep technical logs such as IP address, browser type and the pages requested, for security and troubleshooting.
            </li>
          </ul>
          <p className="mt-2">We do not sell your data and we do not show advertising.</p>
        </section>

        <section>
          <h2>Cookies and local storage</h2>
          <p>StreamScout stores a few small items in your browser. They only make the site work the way you set it up:</p>
          <ul>
            <li>
              <b>Sign-in session</b> (Supabase), so you stay signed in.
            </li>
            <li>
              <b>Preferences:</b> theme (dark or light), region, animation setting, voice search language and your chosen profile picture.
            </li>
            <li>
              <b>Notice choice:</b> a note that you closed the cookie notice.
            </li>
            <li>
              <b>Sign-in check:</b> when you sign in with email, Cloudflare Turnstile runs a check to block bots. It may set its own cookies for that.
            </li>
          </ul>
          <p className="mt-2">
            We do not use advertising or tracking cookies. You can clear these items at any time in your browser settings. You will be signed out and your preferences will reset.
          </p>
        </section>

        <section>
          <h2>Other services</h2>
          <ul>
            <li>
              <b>Data and images:</b> TMDB, OMDb, Watchmode and Movie of the Night supply the movie data, ratings and availability. Your browser loads posters from TMDB, so TMDB can see your IP address.
            </li>
            <li>
              <b>Fonts:</b> the site loads its fonts from Google Fonts, so Google can see your IP address.
            </li>
            <li>
              <b>Voice search:</b> uses your browser&apos;s speech recognition. Depending on your browser, your audio may be processed by the browser maker (for example Google in Chrome). We do not receive or store the audio, only the text it turns into.
            </li>
            <li>
              <b>Amazon links:</b> some links to Amazon.in are affiliate links, marked on the page. If you click one, Amazon&apos;s own cookie and privacy rules apply on their site, and we may earn a commission if you buy.
            </li>
          </ul>
        </section>

        <section>
          <h2>Your choices</h2>
          <ul>
            <li>Use the site without signing in, and nothing is tied to you.</li>
            <li>Remove saved titles or ratings from your Library whenever you like.</li>
            <li>Ask us to delete your account and the data tied to it, using the contact link below.</li>
          </ul>
        </section>

        <section>
          <h2>Children</h2>
          <p>StreamScout is not meant for children under 13, and we do not knowingly collect their data.</p>
        </section>

        <section>
          <h2>Changes and contact</h2>
          <p>
            If this policy changes, the date at the top changes too. To ask a question or request deletion of your data, open an issue on our{' '}
            <a href={REPO_ISSUES} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent hover:underline">
              GitHub page
            </a>
            . Please don&apos;t put private details in a public issue. Say you want to talk about your data and we will arrange a private way to reply.
          </p>
        </section>
      </div>
    </div>
  )
}
