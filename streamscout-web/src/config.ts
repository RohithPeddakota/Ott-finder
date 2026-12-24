// Public, non-secret build settings (Embarko does not read .env files at build time).
export const API_BASE = 'https://tgxsyjqnpad6pvbj3gbdsfa3ke0whbbk.lambda-url.ap-south-1.on.aws/api'
// Sign-in is AWS Cognito (Mumbai). These ids are public by design; they appear in every sign-in request.
export const COGNITO_REGION = 'ap-south-1'
export const COGNITO_CLIENT_ID = '7t0jhs6fi39a24n80k2cnjkbck'
export const COGNITO_DOMAIN = 'streamscout-829947.auth.ap-south-1.amazoncognito.com'

// Amazon Associates (India). The store ID is public by design: it appears in every affiliate link.
// Set AFFILIATE_ENABLED to false to remove all affiliate links and the disclosure line.
export const AFFILIATE_ENABLED = true
export const AMAZON_ASSOCIATE_TAG = 'streamscout74-21'
export const FIRE_TV_URL = `https://www.amazon.in/s?k=fire+tv+stick&tag=${AMAZON_ASSOCIATE_TAG}`
export const PRIME_PLANS_URL = `https://www.amazon.in/prime?tag=${AMAZON_ASSOCIATE_TAG}`

// Cloudflare Turnstile bot check on email sign-up. The site key is public by design;
// the secret key lives only in the Lambda environment of the sign-up check function.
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
