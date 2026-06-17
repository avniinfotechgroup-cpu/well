import os
from pathlib import Path


class Settings:
    def __init__(self) -> None:
        project_root = Path(__file__).resolve().parents[3]

        self.host = os.getenv("AI_BACKEND_HOST", "0.0.0.0")
        self.port = int(os.getenv("AI_BACKEND_PORT", "8000"))
        self.log_level = os.getenv("AI_BACKEND_LOG_LEVEL", "info")
        self.api_key = os.getenv("AI_BACKEND_API_KEY", "")
        self.python_executable = os.getenv("AI_ANALYZER_PYTHON", "python")

        default_script = project_root / "well_analyzer.py"
        self.analyzer_script_path = Path(
            os.getenv("AI_ANALYZER_SCRIPT_PATH", str(default_script))
        )
        self.analyzer_timeout_sec = int(os.getenv("AI_ANALYZER_TIMEOUT_SEC", "90"))
        self.use_mock = os.getenv("AI_BACKEND_USE_MOCK", "false").lower() == "true"


settings = Settings()
