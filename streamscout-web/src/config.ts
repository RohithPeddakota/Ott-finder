// Public, non-secret build settings (Embarko does not read .env files at build time).
export const API_BASE = 'https://tgxsyjqnpad6pvbj3gbdsfa3ke0whbbk.lambda-url.ap-south-1.on.aws/api'
// Supabase project URL and publishable (anon) key are designed to be public in the browser.
export const SUPABASE_URL = 'https://syoolmcqxwagyinkfcmf.supabase.co'
export const SUPABASE_ANON_KEY = 'sb_publishable_VDALyKzN_CXFw3n8TkKpXw_nlBRa57A'
// Mobile (SMS code) sign-in needs an SMS provider in Supabase. Turn this on once one is set up.
export const MOBILE_LOGIN = false

// Amazon Associates (India). The store ID is public by design: it appears in every affiliate link.
// Set AFFILIATE_ENABLED to false to remove all affiliate links and the disclosure line.
export const AFFILIATE_ENABLED = true
export const AMAZON_ASSOCIATE_TAG = 'streamscout74-21'
export const FIRE_TV_URL = `https://www.amazon.in/s?k=fire+tv+stick&tag=${AMAZON_ASSOCIATE_TAG}`
export const PRIME_PLANS_URL = `https://www.amazon.in/prime?tag=${AMAZON_ASSOCIATE_TAG}`

// Cloudflare Turnstile bot check on email sign-in and sign-up. The site key is public by design;
// the secret key lives only in the Supabase dashboard (Authentication > Attack Protection).
export const TURNSTILE_SITE_KEY = '0x4AAAAAAG12D-Vl6Dqo-i1r'

// Live TV is built but switched off. Set to true to show the nav link and the /live page.
export const LIVE_TV_ENABLED = false
/** Music page, movie songs and the player. Switched off for now; the code is kept so it can be turned back on. */
export const MUSIC_ENABLED = false

// When true, visitors must sign in to see the Where to watch section. Set to false to show it to everyone.
export const REQUIRE_LOGIN_FOR_AVAILABILITY = true
// When true, signed-out visitors see only a sign-in page (except Terms and Privacy). Set to false to open the site to everyone.
export const REQUIRE_LOGIN_TO_ENTER = false

// Public half of the web push key. The private half lives only in the Lambda environment.
export const VAPID_PUBLIC_KEY = 'BAyWkwf5Ms80Z1YTfJCKnRgeNrr8hzIdZEsFBLvwmGgGTKDdyS66M1CCnYNx1G4GQuSJwTf0EnjHHKAt6aoO2GE'
