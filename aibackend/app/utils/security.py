from fastapi import Header, HTTPException, status

from app.config.settings import settings


async def verify_api_key(x_api_key: str = Header(default="")) -> None:
    # Keep auth optional in local dev, strict in environments where AI_BACKEND_API_KEY is set.
    if settings.api_key and x_api_key != settings.api_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid API key",
        )
