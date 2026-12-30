"""قراءة config.yaml و .env."""
import os
from dataclasses import dataclass
from pathlib import Path

import yaml
from dotenv import load_dotenv

from .local_config import merge, read_local

ROOT = Path(__file__).resolve().parent.parent
REQUIRED = ("keywords", "search_queries", "min_score", "max_notifications",
            "max_age_days", "youtube", "search_engine", "scoring", "requests", "intents", "services")


class ConfigError(Exception):
    pass


@dataclass(frozen=True)
class Secrets:
    youtube_api_key: str = ""
    telegram_bot_token: str = ""
    telegram_chat_id: str = ""
    telegram_api_id: str = ""
    telegram_api_hash: str = ""
    telegram_owner_chat_id: str = ""


def load_config(path: Path = ROOT / "config.yaml") -> dict:
    """الإعدادات الأساسية، وفوقها تعديلات هذا الجهاز من data/config.local.yaml."""
    try:
        config = yaml.safe_load(path.read_text(encoding="utf-8"))
        if isinstance(config, dict):
            config = merge(config, read_local(path))
    except (OSError, yaml.YAMLError) as exc:
        raise ConfigError(f"تعذرت قراءة {path}: {exc}") from exc
    if not isinstance(config, dict):
        raise ConfigError(f"{path} فارغ أو غير صالح")
    missing = [key for key in REQUIRED if config.get(key) is None]
    if missing:
        raise ConfigError(f"مفاتيح ناقصة في {path.name}: {', '.join(missing)}")
    return config


def load_secrets() -> Secrets:
    load_dotenv(ROOT / ".env")
    return Secrets(
        youtube_api_key=os.getenv("YOUTUBE_API_KEY", "").strip(),
        telegram_bot_token=os.getenv("TELEGRAM_BOT_TOKEN", "").strip(),
        telegram_chat_id=os.getenv("TELEGRAM_CHAT_ID", "").strip(),
        telegram_api_id=os.getenv("TELEGRAM_API_ID", "").strip(),
        telegram_api_hash=os.getenv("TELEGRAM_API_HASH", "").strip(),
        telegram_owner_chat_id=os.getenv("TELEGRAM_OWNER_CHAT_ID", "").strip(),
    )
