from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlmodel import Session

from .config import Settings
from .db import create_db_engine, upgrade_db
from .models import User
from .routers import auth, events, health, invite, kitchen, media, planner, recipes, space
from .security import DownloadTicketStore, LoginRateLimiter, generate_id, hash_password, iso_now
from .seed import ensure_kitchen_initialized, seed_planner_for_user
from .services import needs_bootstrap


def _bootstrap_env_admin_if_configured(session: Session, cfg: Settings) -> None:
    if not needs_bootstrap(session):
        return
    username = cfg.admin_username.strip()
    password = cfg.admin_password.strip()
    if not username or not password:
        return

    now = iso_now()
    salt, pwd_hash = hash_password(password)
    owner = User(
        id=generate_id("usr"),
        username=username,
        role="owner",
        password_salt=salt,
        password_hash=pwd_hash,
        planner_initialized=False,
        created_at=now,
        updated_at=now,
    )
    session.add(owner)
    session.commit()
    session.refresh(owner)

    if cfg.seed_demo:
        seed_planner_for_user(session, owner)
    else:
        owner.planner_initialized = True
        session.add(owner)
        session.commit()


def create_app(
    settings: Settings | None = None,
    *,
    run_migrations: bool = True,
) -> FastAPI:
    cfg = settings or Settings()
    if run_migrations:
        upgrade_db(cfg.database_url)

    engine = create_db_engine(cfg.database_url)
    cfg.resolved_media_dir.mkdir(parents=True, exist_ok=True)
    limiter = LoginRateLimiter()
    ticket_store = DownloadTicketStore()

    with Session(engine) as session:
        ensure_kitchen_initialized(session, cfg)
        _bootstrap_env_admin_if_configured(session, cfg)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        yield
        engine.dispose()

    app = FastAPI(
        title="Theo API",
        version="1.0.0",
        docs_url="/api/docs",
        redoc_url="/api/redoc",
        openapi_url="/api/openapi.json",
        lifespan=lifespan,
    )
    app.state.settings = cfg
    app.state.engine = engine
    app.state.rate_limiter = limiter
    app.state.ticket_store = ticket_store

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"],
        allow_headers=["Content-Type", "Authorization", "x-client-uid"],
    )

    @app.middleware("http")
    async def api_guards(request: Request, call_next):
        content_len = request.headers.get("content-length")
        if content_len:
            try:
                if int(content_len) > cfg.max_body_bytes:
                    return JSONResponse(
                        status_code=413,
                        content={"ok": False, "message": "请求体过大"},
                    )
            except ValueError:
                pass

        response = await call_next(request)
        path = request.url.path
        # Preserve immutable HTTP caching on /api/media/ and OpenAPI assets
        if (
            not path.startswith(("/api/docs", "/api/redoc", "/api/openapi.json", "/api/media/"))
            and "cache-control" not in response.headers
        ):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.exception_handler(HTTPException)
    async def http_exception_handler(_request: Request, exc: HTTPException):
        if isinstance(exc.detail, dict):
            return JSONResponse(status_code=exc.status_code, content=exc.detail)
        return JSONResponse(
            status_code=exc.status_code,
            content={"ok": False, "message": str(exc.detail)},
        )

    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(space.router)
    app.include_router(media.router)
    app.include_router(planner.router)
    app.include_router(recipes.router)
    app.include_router(events.router)
    app.include_router(kitchen.router)
    app.include_router(invite.router)

    return app
