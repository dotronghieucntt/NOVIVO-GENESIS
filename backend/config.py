from pydantic_settings import BaseSettings
from typing import Optional


class Settings(BaseSettings):
    APP_NAME: str = "NOVIVO GENESIS"
    DEBUG: bool = False  # Set via env var DEBUG=true for development
    DATABASE_URL: str = "sqlite:///./novivo_genesis.db"

    # Security
    SECRET_KEY: str = "CHANGE_ME_IN_PRODUCTION_USE_RANDOM_32_CHARS"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours
    # Local username/password login (/api/auth/token). The UI signs in through the
    # NOVIVO SSO (api.novivo.net), so this stays OFF in production; set
    # LOCAL_PASSWORD_LOGIN_ENABLED=true in .env only for offline/dev use.
    LOCAL_PASSWORD_LOGIN_ENABLED: bool = False

    # Gemini AI
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash"

    # Anthropic (Claude) — dùng cho 3-tầng AI Review theo spec
    ANTHROPIC_API_KEY: str = ""  # load từ .env (ANTHROPIC_API_KEY) — KHÔNG hardcode key thật
    ANTHROPIC_PROVIDER: str = "direct"   # direct | genz (genz base_url = https://1gw.gwai.cloud)
    ANTHROPIC_BASE_URL: str = ""  # chỉ dùng khi provider = genz (https://1gw.gwai.cloud)

    # Telegram Bot — Thông báo cho Founder (3-tầng AI Review)
    TELEGRAM_BOT_TOKEN: str = ""
    TELEGRAM_CHAT_ID: str = ""   # Founder's personal chat ID or group ID

    # AI Code Review — 3-Tầng Tự Đánh Giá (Worker / Aggregator / Judge)
    REVIEW_WORKER_MODEL:     str = "claude-haiku-4-5"    # Tầng 1 — nhanh/rẻ (Haiku 4.5)
    REVIEW_AGGREGATOR_MODEL: str = "claude-sonnet-4-6"   # Tầng 2 — tổng hợp (Sonnet 4.6)
    REVIEW_JUDGE_MODEL:      str = "claude-opus-4-8"     # Tầng 3 — kết luận (Opus 4.8 mới nhất)
    REVIEW_CYCLE_HOURS:      int = 6                        # mỗi bao nhiêu giờ chạy 1 chu trình (UI default = 6)
    REVIEW_ENABLED:          bool = True                    # fallback — UI/DB là nguồn thật

    # Phong Ban AI — Multi-Agent Content Department
    DEPT_ENABLED:             bool = True                   # tắt/bật toàn bộ phòng ban AI
    DEPT_TREND_CHECK_HOURS:   int  = 6                      # Trend Spotter chạy mỗi X giờ ngầm

    # Web Search (Tavily)
    TAVILY_API_KEY: str = ""

    # ChromaDB
    CHROMA_PERSIST_DIR: str = "./chroma_data"
    CHROMA_COLLECTION_NAME: str = "company_knowledge"

    # Content Settings
    HISTORY_DAYS: int = 30
    MAX_DUPLICATION_RATE: float = 0.15
    DEFAULT_TOPICS_PER_DAY: int = 3

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()
