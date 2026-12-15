import re

TMDB_IMG = "https://image.tmdb.org/t/p"

# Languages shown first in the UI (Indian focus). Any TMDB ISO-639-1 code is accepted by the API.
LANGUAGES = [
    {"code": "te", "name": "Telugu"},
    {"code": "ta", "name": "Tamil"},
    {"code": "hi", "name": "Hindi"},
    {"code": "ml", "name": "Malayalam"},
    {"code": "kn", "name": "Kannada"},
    {"code": "en", "name": "English"},
    {"code": "bn", "name": "Bengali"},
    {"code": "mr", "name": "Marathi"},
    {"code": "pa", "name": "Punjabi"},
    {"code": "ko", "name": "Korean"},
    {"code": "ja", "name": "Japanese"},
    {"code": "es", "name": "Spanish"},
    {"code": "fr", "name": "French"},
]
LANGUAGE_NAMES = {lang["code"]: lang["name"] for lang in LANGUAGES} | {
    "gu": "Gujarati",
    "ur": "Urdu",
    "de": "German",
    "zh": "Chinese",
    "it": "Italian",
    "pt": "Portuguese",
    "ru": "Russian",
    "th": "Thai",
    "tr": "Turkish",
}

# Provider-name normalisation so TMDB/JustWatch and Watchmode names line up.
_PROVIDER_ALIASES = {
    "netflix": "Netflix",
    "amazonprimevideo": "Amazon Prime Video",
    "primevideo": "Amazon Prime Video",
    "amazon": "Amazon Prime Video",
    "amazonvideo": "Amazon Prime Video",
    "amazonprimevideowithads": "Amazon Prime Video",
    "disneyplushotstar": "Disney+ Hotstar",
    "disneyhotstar": "Disney+ Hotstar",
    "hotstar": "Disney+ Hotstar",
    "jiohotstar": "JioHotstar",
    "zee5": "ZEE5",
    "sonyliv": "SonyLIV",
    "sonylivpremium": "SonyLIV",
    "aha": "Aha",
    "ahavideo": "Aha",
    "sunnxt": "Sun NXT",
    "appletvplus": "Apple TV+",
    "appletv": "Apple TV",
    "appletvstore": "Apple TV",
    "appleitunes": "Apple TV",
    "itunes": "Apple TV",
    "jiocinema": "JioCinema",
    "mxplayer": "MX Player",
    "etvwin": "ETV Win",
    "youtube": "YouTube",
    "googleplaymovies": "Google Play Movies",
    "lionsgateplay": "Lionsgate Play",
    "hoichoi": "Hoichoi",
    "manoramamax": "ManoramaMAX",
    "eros now": "Eros Now",
    "erosnow": "Eros Now",
}


def provider_key(name: str) -> str:
    return re.sub(r"[^a-z0-9]", "", name.lower())


def canonical_provider(name: str) -> str:
    key = provider_key(name)
    # "SonyLIV Amazon Channel", "Amazon MX Player": same platform, reached through Amazon.
    if key.endswith("amazonchannel"):
        key = key[: -len("amazonchannel")]
    if key.startswith("amazon") and key != "amazon" and "video" not in key:
        key = key[len("amazon"):]
    if key in _PROVIDER_ALIASES:
        return _PROVIDER_ALIASES[key]
    if key.startswith(("amazonprime", "amazonvideo", "primevideo")):
        return "Amazon Prime Video"
    if key.startswith(("appletv", "appleitunes")) and "plus" not in key:
        return "Apple TV"
    if key.startswith("sonyliv"):
        return "SonyLIV"
    if key.startswith("mxplayer"):
        return "MX Player"
    return name.strip()
