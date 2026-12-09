"""Typed errors that are turned into a uniform JSON error body by main.py."""


class ApiError(Exception):
    def __init__(
        self,
        code: str,
        message: str,
        status: int = 502,
        provider: str | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status
        self.provider = provider


class NotConfigured(ApiError):
    def __init__(self, provider: str, message: str | None = None) -> None:
        super().__init__(
            code=f"{provider.lower()}_not_configured",
            message=message or f"{provider} API key is not configured on the server.",
            status=503,
            provider=provider,
        )


class NotFound(ApiError):
    def __init__(self, message: str = "Not found") -> None:
        super().__init__("not_found", message, 404)
