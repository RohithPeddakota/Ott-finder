import asyncio

from mangum import Mangum

from app.main import app

_web = Mangum(app, lifespan="auto")


def handler(event, context):
    # The daily schedule (EventBridge) sends {"source": "streamscout.alert-check"}; everything else is a web request.
    if isinstance(event, dict) and event.get("source") == "streamscout.alert-check":
        from app.alerts import run_standalone

        return asyncio.run(run_standalone())
    return _web(event, context)
