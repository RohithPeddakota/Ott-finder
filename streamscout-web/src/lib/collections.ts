// Pages that list real titles from the site's own API: the latest releases in a language, and popular picks in a genre.
// The build script (scripts-static-pages.mjs) keeps its own copy of these two lists, so change both together.

export interface LanguagePage {
  slug: string
  code: string
  label: string
}

export interface GenrePage {
  slug: string
  label: string
  /** TMDB genre ids. A type with no id is left out of that page. */
  movie?: number
  tv?: number
}

export const LANGUAGE_PAGES: LanguagePage[] = [
  { slug: 'telugu', code: 'te', label: 'Telugu' },
  { slug: 'tamil', code: 'ta', label: 'Tamil' },
  { slug: 'hindi', code: 'hi', label: 'Hindi' },
  { slug: 'malayalam', code: 'ml', label: 'Malayalam' },
  { slug: 'kannada', code: 'kn', label: 'Kannada' },
  { slug: 'english', code: 'en', label: 'English' },
  { slug: 'bengali', code: 'bn', label: 'Bengali' },
  { slug: 'marathi', code: 'mr', label: 'Marathi' },
  { slug: 'punjabi', code: 'pa', label: 'Punjabi' },
  { slug: 'korean', code: 'ko', label: 'Korean' },
  { slug: 'japanese', code: 'ja', label: 'Japanese' },
]

export const GENRE_PAGES: GenrePage[] = [
  { slug: 'action', label: 'Action', movie: 28, tv: 10759 },
  { slug: 'comedy', label: 'Comedy', movie: 35, tv: 35 },
  { slug: 'drama', label: 'Drama', movie: 18, tv: 18 },
  { slug: 'thriller', label: 'Thriller', movie: 53 },
  { slug: 'crime', label: 'Crime', movie: 80, tv: 80 },
  { slug: 'horror', label: 'Horror', movie: 27 },
  { slug: 'romance', label: 'Romance', movie: 10749 },
  { slug: 'sci-fi', label: 'Sci-Fi', movie: 878, tv: 10765 },
  { slug: 'mystery', label: 'Mystery', movie: 9648, tv: 9648 },
  { slug: 'animation', label: 'Animation', movie: 16, tv: 16 },
  { slug: 'family', label: 'Family', movie: 10751, tv: 10751 },
]

export const languagePage = (slug: string | undefined) => LANGUAGE_PAGES.find((l) => l.slug === slug)
export const genrePage = (slug: string | undefined) => GENRE_PAGES.find((g) => g.slug === slug)
