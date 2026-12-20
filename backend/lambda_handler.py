import asyncio

from mangum import Mangum

from app.main import app

_web = Mangum(app, lifespan="auto")


def _loop() -> asyncio.AbstractEventLoop:
    # asyncio.run() closes the loop and clears it, which breaks Mangum on the next call in a warm
    # container. Keep one loop alive and use it for both the scheduled job and web requests.
    try:
        loop = asyncio.get_event_loop_policy().get_event_loop()
        if loop.is_closed():
            raise RuntimeError
    except RuntimeError:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
    return loop


def handler(event, context):
    # EventBridge sends {"source": "streamscout.alert-check"}; everything else is a web request.
    loop = _loop()
    if isinstance(event, dict) and event.get("source") == "streamscout.alert-check":
        from app.alerts import run_standalone

        return loop.run_until_complete(run_standalone())
    return _web(event, context)
