"""Sign-in checks. The website sends the person's Cognito ID token as `Authorization: Bearer ...`; this module verifies its signature
against the user pool's public keys and turns it into the account key used by the data layer (the verified, lower-cased e-mail)."""

import json
from dataclasses import dataclass
from functools import lru_cache
from typing import Any, Callable

import jwt
from jwt import PyJWKClient

from .config import Settings
from .errors import ApiError


@dataclass(frozen=True)
class User:
    uid: str  # verified e-mail, lower-cased: the same person gets the same data through Google or e-mail sign-in
    email: str
    name: str | None


Verifier = Callable[[str], dict[str, Any]]


@lru_cache
def _jwks(url: str) -> PyJWKClient:
    return PyJWKClient(url, cache_keys=True, lifespan=3600)


def make_verifier(settings: Settings) -> Verifier:
    issuer = f"https://cognito-idp.{settings.cognito_region}.amazonaws.com/{settings.cognito_pool_id}"

    def verify(token: str) -> dict[str, Any]:
        key = _jwks(f"{issuer}/.well-known/jwks.json").get_signing_key_from_jwt(token).key
        claims = jwt.decode(token, key, algorithms=["RS256"], audience=settings.cognito_client_id, issuer=issuer, options={"require": ["exp", "iss", "aud"]})
        if claims.get("token_use") != "id":
            raise jwt.InvalidTokenError("not an id token")
        return claims

    return verify


def _federated_google(claims: dict[str, Any]) -> bool:
    ids = claims.get("identities")
    if isinstance(ids, str):
        try:
            ids = json.loads(ids)
        except ValueError:
            ids = []
    return any(isinstance(i, dict) and str(i.get("providerName", "")).lower() == "google" for i in ids or [])


def user_from_claims(claims: dict[str, Any]) -> User:
    email = str(claims.get("email", "")).strip().lower()
    verified = claims.get("email_verified") in (True, "true")
    if not email or not (verified or _federated_google(claims)):
        raise ApiError("unauthorized", "Verify your e-mail address to use your account.", 401)
    return User(uid=email, email=email, name=claims.get("name"))
