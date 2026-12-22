/** @type {import('tailwindcss').Config} */
const c = (v) => `rgb(var(--c-${v}) / <alpha-value>)`
export default {
content: ['./index.html', './src/**/*.{ts,tsx}'],
theme: {
extend: {
colors: {
bg: c('bg'),
surface: c('surface'),
surface2: c('surface2'),
line: c('line'),
fg: c('fg'),
muted: c('muted'),
accent: c('accent'),
'accent-fg': c('accent-fg'),
},
fontFamily: {
sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
display: ['Sora', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
},
keyframes: {
'fade-up': { '0%': { opacity: 0, transform: 'translateY(8px)' }, '100%': { opacity: 1, transform: 'none' } },
shimmer: { '100%': { transform: 'translateX(100%)' } },
pop: { '0%': { opacity: 0, transform: 'scale(.96)' }, '100%': { opacity: 1, transform: 'none' } },
'pop-in': {
'0%': { opacity: 0, transform: 'translateY(14px) scale(.94)', filter: 'blur(8px)' },
'60%': { opacity: 1, transform: 'translateY(-2px) scale(1.012)', filter: 'blur(0)' },
'100%': { opacity: 1, transform: 'none', filter: 'none' },
},
page: { '0%': { opacity: 0, transform: 'translateY(18px) scale(.985)' }, '100%': { opacity: 1, transform: 'none' } },
'card-in': { '0%': { opacity: 0, transform: 'translateY(14px)' }, '100%': { opacity: 1, transform: 'none' } },
fadein: { '0%': { opacity: 0 }, '100%': { opacity: 1 } },
'row-in': { '0%': { opacity: 0, transform: 'translateY(18px)' }, '100%': { opacity: 1, transform: 'none' } },
'fade-only': { '0%': { opacity: 0 }, '100%': { opacity: 1 } },
'hero-fade': { '0%': { opacity: 0 }, '100%': { opacity: 1 } },
kenburns: { '0%': { transform: 'scale(1)' }, '100%': { transform: 'scale(1.12)' } },
'pop-out': {
'0%': { transform: 'scale(1)' },
'35%': { transform: 'scale(.95)' },
'100%': { transform: 'scale(1.12)', opacity: 0.0 },
},
ripple: { '0%': { transform: 'translate(-50%, -50%) scale(0)', opacity: 0.55 }, '100%': { transform: 'translate(-50%, -50%) scale(1)', opacity: 0 } },
},
animation: {
'fade-up': 'fade-up .6s cubic-bezier(.22,1,.36,1) backwards',
pop: 'pop .18s ease-out both',
'pop-in': 'pop-in .55s cubic-bezier(.2,.9,.3,1.15) backwards',
page: 'page .5s cubic-bezier(.22,1,.36,1) backwards',
'card-in': 'card-in 1.5s cubic-bezier(.22,.8,.3,1) backwards',
'row-in': 'row-in 1.5s cubic-bezier(.22,.8,.3,1) backwards',
'pop-out': 'pop-out .24s cubic-bezier(.4,0,.2,1) forwards',
ripple: 'ripple .6s ease-out forwards',
'hero-in': 'hero-fade 1.2s ease-out both, kenburns 14s linear both',
},
boxShadow: { card: '0 10px 30px -12px rgb(0 0 0 / .55)' },
},
},
plugins: [],
}
