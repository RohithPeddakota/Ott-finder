import { MUSIC_ENABLED } from '../config'
import { useEffect } from 'react'

const REPO_ISSUES = 'https://github.com/RohithPeddakota/Ott-finder/issues'

export default function Privacy() {
  useEffect(() => {
    document.title = 'Privacy policy | StreamScout'
    return () => {
      document.title = 'StreamScout - Where to watch any movie or series'
    }
  }, [])
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-extrabold sm:text-3xl">Privacy policy</h1>
      <p className="mt-1 text-sm text-muted">Last updated: 22 December 2026</p>

      <div className="mt-6 space-y-7 text-sm leading-relaxed [&_h2]:mb-1.5 [&_h2]:text-lg [&_h2]:font-bold [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
        <section>
          <p>
            StreamScout (<span className="whitespace-nowrap">streamscout.app</span>) helps you find where to watch movies and web series in India and other countries. It is a personal project run by Rohith Peddakota in Vizianagaram, Andhra Pradesh, India. This page explains what information the site handles and why.
          </p>
          <p className="mt-2 font-semibold">The short version</p>
          <ul className="mt-1">
            <li>You can search and browse without an account. Nothing is tied to you then.</li>
            <li>If you sign in, we keep your lists, ratings and alert choices so they follow you between devices.</li>
            <li>We do not sell your data, and we do not use your account data for anything except running StreamScout. StreamScout may show Google AdSense ads in the future; see Cookies below.</li>
          </ul>
        </section>

        <section>
          <h2>What we collect and why</h2>
          <ul>
            <li>
              <b>Your account.</b> When you sign in with Google or an email address, we receive your email address and, from Google, the name and profile picture you share. We use them to sign you in and to show your name and picture on your profile. Sign-in is handled by Amazon Web Services (Amazon Cognito). If you switch on Email me alerts in your profile settings, we also use your email address to send you those alerts: an email when a title on your watchlist starts streaming, at most one email a day with new OTT titles and the languages you picked, and, when nothing is new, title suggestions based on the titles you saved, at most every third day. They are off until you switch them on, every email has an unsubscribe link, and you can switch them off again at any time. The emails are sent through Amazon Simple Email Service (Amazon SES).
            </li>
            <li>
              <b>Your lists and ratings.</b> The titles on your watchlist, favourites and recently viewed list, and the ratings you give. We keep them so they are there when you come back.
            </li>
            <li>
              <b>Release alerts.</b> The titles you follow (adding a title to your watchlist follows it) and your alert choices: the daily new-on-OTT digest, day-before and after-release reminders, and favourite languages. We use them to decide which notifications to send you.
            </li>
            <li>
              <b>Your taste.</b> The content languages and favourite actors and actresses you choose, if you choose any. We use them only to arrange your home page. You can change them any time in Profile, Settings, and they are deleted with your account.
            </li>
            <li>
              <b>Notifications.</b> The alerts we send you appear in the bell in the top bar until you dismiss them.
            </li>
            <li>
              <b>Phone alerts.</b> If you turn them on, your browser gives us a private address for sending notifications to that device, with the keys needed to encrypt them. We use it only to deliver your alerts. Turn alerts off in the bell, or sign out, and it is removed.
            </li>
            <li>
              <b>Searches.</b> The words you search for and the time. They are not linked to you or your account. We use them to show trending searches.
            </li>
            <li>
              <b>Technical logs.</b> Our hosting services may keep logs such as IP address, browser type and the pages requested, for security and troubleshooting.
            </li>
          </ul>
        </section>

        <section>
          <h2>Google sign-in</h2>
          <p>
            If you use Sign in with Google, we receive only your basic profile: your name, email address and profile picture. We use them to create and run your StreamScout account and, only if you switch on Email me alerts, to send you those emails. We use them for nothing else. We do not read your Gmail, Drive, contacts or any other Google data. We do not sell or share Google user data, we do not use it for advertising, and no person at StreamScout reads it except to fix a problem you ask us to look at. StreamScout&apos;s use of information received from Google follows the{' '}
            <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer" className="font-semibold text-accent hover:underline">
              Google API Services User Data Policy
            </a>
            , including its Limited Use requirements.
          </p>
        </section>

        <section>
          <h2>Trailers</h2>
          <p>
            Trailers are played by YouTube&apos;s embedded player. A trailer loads only when you hover a poster on a computer, or press and hold it on a phone, and only if the Poster trailers setting in Profile is on. When it loads, YouTube can see your IP address and may set its own cookies, under{' '}
            <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className="font-semibold text-accent hover:underline">
              Google&apos;s privacy policy
            </a>
            . In Profile, Settings you can turn trailers off, limit them to Wi-Fi, and choose a lower video quality to use less mobile data.
          </p>
          {MUSIC_ENABLED && (
          <p>
            Songs are played by YouTube&apos;s embedded player. A song loads only after you press play, and then YouTube can see your IP address and may set its own cookies, under Google&apos;s privacy policy. When you search for music, your search words are sent to YouTube through our server, which does not tell YouTube who you are. We do not host any audio.
          </p>
          )}
        </section>

        <section>
          <h2>Cookies and local storage</h2>
          <p>StreamScout stores a few small items in your browser. They only make the site work the way you set it up:</p>
          <ul>
            <li>
              <b>Sign-in session</b>, so you stay signed in.
            </li>
            <li>
              <b>Your settings:</b> theme, region, animations on or off, voice search language, profile picture, and your trailer settings.
            </li>
            <li>
              <b>Small notes</b> such as that you closed the cookie notice or have already seen the opening screen.
            </li>
            <li>
              <b>Bot check:</b> when you create an account with an email address, Cloudflare Turnstile runs a check to block bots and may set its own cookies for that.
            </li>
          </ul>
          <p className="mt-2">
            Google AdSense: StreamScout is connected to Google AdSense so it can show ads in the future. Google and its partners may use cookies and your IP address to serve and measure ads. You can manage ad personalisation at google.com/settings/ads. We do not use advertising cookies ourselves, and we never give Google your account details. You can clear these items in your browser settings. You will be signed out and your settings will reset.
          </p>
        </section>

        <section>
          <h2>Services that handle data for us</h2>
          <ul>
            <li>
              <b>Amazon Web Services</b> stores accounts (Amazon Cognito) and saved data (Amazon DynamoDB), runs StreamScout&apos;s server, and sends alert emails you have switched on (Amazon SES). They are in Mumbai, India.
            </li>
            <li>
              <b>Amazon Web Services</b> hosts the website and the server that answers its requests, in India (Mumbai).
            </li>
            <li>
              <b>Cloudflare Turnstile</b> checks that new email sign-ups come from people, not bots.
            </li>
            <li>
              <b>TMDB, OMDb, Watchmode and Movie of the Night</b> supply the movie data, ratings and where-to-watch information. They do not receive your account details. Your browser loads posters from TMDB, so TMDB can see your IP address.
            </li>
            <li>
              <b>Google Fonts</b> supplies the site&apos;s fonts, so Google can see your IP address.
            </li>
            <li>
              <b>Voice search</b> uses your browser&apos;s speech recognition. Depending on your browser, your audio may be processed by the browser maker, for example Google in Chrome. We do not receive or store the audio, only the text it turns into.
            </li>
            <li>
              <b>Amazon.in links.</b> Some links are affiliate links and are marked on the page. If you click one, Amazon&apos;s own rules apply on its site, and we may earn a commission if you buy.
            </li>
          </ul>
          <p className="mt-2">This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
        </section>

        <section>
          <h2>How long we keep it</h2>
          <p>
            We keep your account information, lists, ratings, taste picks and alert choices until you remove them or delete your account. Search words are kept without any link to you. You can remove saved titles and ratings from your Library whenever you like, and dismiss notifications from the bell.
          </p>
        </section>

        <section>
          <h2>Your choices</h2>
          <ul>
            <li>Use the site without signing in, and nothing is tied to you.</li>
            <li>Change or turn off alerts, trailers and animations in Profile, Settings.</li>
            <li>Ask us what we hold about you, ask us to correct it, or delete your account yourself in Profile, Account, Delete account. That removes your account and everything tied to it straight away.</li>
          </ul>
        </section>

        <section>
          <h2>Keeping data safe</h2>
          <p>
            Data travels over encrypted connections, and each person can read and change only their own saved data. No online service is perfectly secure, so please use a strong password if you sign in with email.
          </p>
        </section>

        <section>
          <h2>Children</h2>
          <p>StreamScout is not meant for children under 13, and we do not knowingly collect their data.</p>
        </section>

        <section>
          <h2>Changes and contact</h2>
          <p>
            If this policy changes, the date at the top changes too. To ask a question, request a copy of your data or ask us to delete it, email{' '}
            <a href="mailto:prohith446@gmail.com" className="font-semibold text-accent hover:underline">
              prohith446@gmail.com
            </a>
            . You can also open an issue on our{' '}
            <a href={REPO_ISSUES} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent hover:underline">
              GitHub page
            </a>
            , but please don&apos;t put private details in a public issue.
          </p>
        </section>
      </div>
    </div>
  )
}
