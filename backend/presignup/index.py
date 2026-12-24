"""Cognito "pre sign-up" check: a new e-mail sign-up must carry a Cloudflare Turnstile token that Cloudflare confirms is real.
Google sign-ins skip it (Google has already checked the person). The secret is the TURNSTILE_SECRET environment variable."""

import json
import os
import urllib.parse
import urllib.request


def lambda_handler(event, context):
    if event.get("triggerSource") != "PreSignUp_SignUp":
        return event
    secret = os.environ.get("TURNSTILE_SECRET", "")
    token = (event.get("request", {}).get("clientMetadata") or {}).get("turnstile", "")
    if not secret or not token:
        raise Exception("Please complete the security check and try again.")
    data = urllib.parse.urlencode({"secret": secret, "response": token}).encode()
    try:
        with urllib.request.urlopen(urllib.request.Request("https://challenges.cloudflare.com/turnstile/v0/siteverify", data=data), timeout=8) as r:
            ok = json.load(r).get("success") is True
    except Exception:
        ok = False
    if not ok:
        raise Exception("The security check failed. Refresh the page and try again.")
    return event
