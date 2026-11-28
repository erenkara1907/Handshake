import re
from datetime import datetime
from enum import StrEnum
from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, Field, computed_field, model_validator

from handshake.config import ModelConfig

SWEEP_ID_PATTERN = r"^[a-f0-9]{12}$"
MODEL_ID_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}$")
MAX_MODELS = 6
MIN_OUTPUT_TOKENS = 100
MAX_OUTPUT_TOKENS = 8000
MAX_NAME_LENGTH = 80


class SweepStatus(StrEnum):
    RUNNING = "running"
    STOPPED = "stopped"
    COMPLETED = "completed"
    INTERRUPTED = "interrupted"


class SweepConfig(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")

    name: str | None = Field(default=None, max_length=MAX_NAME_LENGTH)
    models: list[ModelConfig] = Field(min_length=1, max_length=MAX_MODELS)
    scenarios: int = Field(default=12, ge=1, le=50)
    repeats: int = Field(default=3, ge=1, le=10)
    seed: int = Field(default=0, ge=0)
    concurrency: int = Field(default=1, ge=1, le=3)

    @model_validator(mode="after")
    def _check_models(self) -> Self:
        labels = [m.label for m in self.models]
        if len(set(labels)) != len(labels):
            raise ValueError("model labels must be unique")
        for m in self.models:
            if not MODEL_ID_PATTERN.fullmatch(m.model):
                raise ValueError(f"unsafe model id: {m.model!r}")
            if not MIN_OUTPUT_TOKENS <= m.max_output_tokens <= MAX_OUTPUT_TOKENS:
                raise ValueError(
                    f"max_output_tokens must be {MIN_OUTPUT_TOKENS}-{MAX_OUTPUT_TOKENS}"
                )
        return self

    @property
    def planned(self) -> int:
        return self.scenarios * len(self.models) ** 2 * self.repeats


class SweepMeta(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: str = Field(pattern=SWEEP_ID_PATTERN)
    status: SweepStatus
    config: SweepConfig
    created_at: datetime
    updated_at: datetime

    @computed_field
    @property
    def name(self) -> str | None:
        return self.config.name

    @computed_field
    @property
    def planned(self) -> int:
        return self.config.planned


class Progress(BaseModel):
    model_config = ConfigDict(frozen=True)

    done: int
    failed: int
    planned: int


class Notice(BaseModel):
    model_config = ConfigDict(frozen=True)

    at: datetime
    kind: Literal["rate_limit", "run_failed"]
    message: str


class SweepDetail(SweepMeta):
    progress: Progress
    current: str | None = None
    notices: list[Notice] = Field(default_factory=list)
