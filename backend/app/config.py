from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    tmdb_api_key: str = ""
    tmdb_read_token: str = ""
    omdb_api_key: str = ""
    watchmode_api_key: str = ""
    motn_api_key: str = ""
    youtube_api_key: str = ""  # YouTube Data API v3, used only for the Music page search (Lambda environment only)
    spotify_client_id: str = ""  # Spotify Web API app (Lambda environment only)
    spotify_client_secret: str = ""  # Lambda environment only; never commit or paste in chat
    supabase_url: str = ""  # public project URL, used by the daily alert check
    supabase_key: str = ""  # public publishable key; the job is authorised by job_token instead
    job_token: str = ""  # shared secret for the alert-check database functions (Lambda environment only)
    vapid_private_key: str = ""  # web push signing key (Lambda environment only); the public half is in the website code
    vapid_subject: str = "https://streamscout.app"
    cognito_region: str = "ap-south-1"  # sign-in (AWS Cognito); ids are public, only the Lambda needs them
    cognito_pool_id: str = ""
    cognito_client_id: str = ""
    default_region: str = "IN"
    email_alerts_enabled: bool = False  # alert emails go out only when this is true (and the signing secret is set); off until SES production access
    email_from: str = "StreamScout <alerts@streamscout.app>"
    email_reply_to: str = ""
    email_config_set: str = "streamscout-default"  # SES configuration set: bounce and complaint events go to CloudWatch
    email_signing_secret: str = ""  # Lambda environment only; signs the unsubscribe links
    api_public_url: str = "https://tgxsyjqnpad6pvbj3gbdsfa3ke0whbbk.lambda-url.ap-south-1.on.aws"  # where the unsubscribe link points
    site_url: str = "https://www.streamscout.app"
    cors_origins: str = "http://localhost:5173,https://ott-finder.embarko.app"
    cors_origin_regex: str | None = None  # e.g. Amplify preview hosts, whose address changes on every build

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
