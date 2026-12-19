import { useEffect } from 'react'
import { Link } from 'react-router-dom'

const REPO_ISSUES = 'https://github.com/RohithPeddakota/Ott-finder/issues'

export default function Terms() {
  useEffect(() => {
    document.title = 'Terms of use | StreamScout'
    return () => {
      document.title = 'StreamScout - Where to watch any movie or series'
    }
  }, [])
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-extrabold sm:text-3xl">Terms of use</h1>
      <p className="mt-1 text-sm text-muted">Last updated: 19 December 2026</p>

      <div className="mt-6 space-y-6 text-sm leading-relaxed [&_h2]:mb-1 [&_h2]:text-lg [&_h2]:font-bold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
        <section>
          <h2>About these terms</h2>
          <p>
            StreamScout is a personal project that helps you find where to watch movies and web series. By using the site or creating an account, you agree to these terms and to our{' '}
            <Link to="/privacy" className="font-semibold text-accent hover:underline">
              privacy policy
            </Link>
            . If you don&apos;t agree, please don&apos;t use the site.
          </p>
        </section>

        <section>
          <h2>Information only</h2>
          <ul>
            <li>Titles, ratings and streaming availability come from third parties (TMDB, OMDb, Watchmode, Movie of the Night and JustWatch data). They change often and can be late or wrong.</li>
            <li>Always confirm on the platform before you subscribe or buy. We are not responsible for decisions made from what the site shows.</li>
            <li>StreamScout does not host or stream any movie or series. We link to the official platforms.</li>
          </ul>
        </section>

        <section>
          <h2>Your account</h2>
          <ul>
            <li>You must give a real email address and keep your password safe. You are responsible for what happens under your account.</li>
            <li>You must be old enough to agree to these terms where you live, and at least 13.</li>
            <li>You can stop using your account at any time. You can ask us to delete it using the contact link below.</li>
          </ul>
        </section>

        <section>
          <h2>What you may not do</h2>
          <ul>
            <li>Use the site to break the law or harm other people.</li>
            <li>Scrape the site, overload it, or try to get around its limits or security.</li>
            <li>Post fake ratings or use more than one account to change a title&apos;s rating.</li>
          </ul>
        </section>

        <section>
          <h2>Ratings you submit</h2>
          <p>
            Ratings you give are shown to other people as ratings by StreamScout members, without your name. You keep ownership of them, and you give us permission to display them on the site.
          </p>
        </section>

        <section>
          <h2>Links and affiliate links</h2>
          <p>
            Some links go to other websites, and we don&apos;t control them or their rules. Some Amazon.in links are affiliate links and are marked on the page. We may earn a commission if you buy through them, at no extra cost to you.
          </p>
        </section>

        <section>
          <h2>Trademarks and data credits</h2>
          <p>
            All logos, names and trademarks belong to their owners. This product uses the TMDB API but is not endorsed or certified by TMDB.
          </p>
        </section>

        <section>
          <h2>No promises</h2>
          <p>
            The site is provided as it is, without any promise that it will always work or be accurate. We can change it, pause it or remove accounts that break these terms. To the extent the law allows, we are not liable for losses from using the site.
          </p>
        </section>

        <section>
          <h2>Changes, law and contact</h2>
          <p>
            We may update these terms and will change the date above when we do. These terms follow the laws of India. To ask a question, open an issue on our{' '}
            <a href={REPO_ISSUES} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent hover:underline">
              GitHub page
            </a>
            , without putting private details in it.
          </p>
        </section>
      </div>
    </div>
  )
}
