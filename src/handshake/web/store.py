import os
import re
import shutil
import tempfile
import uuid
from datetime import UTC, datetime
from pathlib import Path

from pydantic import ValidationError

from handshake.web.models import SWEEP_ID_PATTERN, SweepConfig, SweepMeta, SweepStatus

SWEEPS_DIR = "sweeps"
META_FILE = "sweep.json"
RUNS_FILE = "runs.jsonl"
ID_LENGTH = 12
_ID_RE = re.compile(SWEEP_ID_PATTERN)


class SweepNotFound(KeyError):
    pass


class SweepStore:
    def __init__(self, root: Path) -> None:
        self._sweeps = root / SWEEPS_DIR

    def create(self, config: SweepConfig) -> SweepMeta:
        now = datetime.now(UTC)
        meta = SweepMeta(
            id=uuid.uuid4().hex[:ID_LENGTH],
            status=SweepStatus.STOPPED,
            config=config,
            created_at=now,
            updated_at=now,
        )
        self.save(meta)
        return meta

    def get(self, sweep_id: str) -> SweepMeta:
        meta_path = self._dir(sweep_id) / META_FILE
        try:
            return SweepMeta.model_validate_json(meta_path.read_text())
        except FileNotFoundError:
            raise SweepNotFound(sweep_id) from None

    def list(self) -> list[SweepMeta]:
        if not self._sweeps.is_dir():
            return []
        found: list[SweepMeta] = []
        for entry in self._sweeps.iterdir():
            if not _ID_RE.fullmatch(entry.name):
                continue
            try:
                found.append(self.get(entry.name))
            except (SweepNotFound, ValidationError, OSError):
                continue
        return sorted(found, key=lambda m: m.created_at, reverse=True)

    def save(self, meta: SweepMeta) -> None:
        directory = self._dir(meta.id)
        directory.mkdir(parents=True, exist_ok=True)
        fd, tmp_name = tempfile.mkstemp(dir=directory, suffix=".tmp")
        try:
            with os.fdopen(fd, "w") as handle:
                handle.write(meta.model_dump_json(indent=2))
            os.replace(tmp_name, directory / META_FILE)
        except BaseException:
            Path(tmp_name).unlink(missing_ok=True)
            raise

    def runs_path(self, sweep_id: str) -> Path:
        return self._existing_dir(sweep_id) / RUNS_FILE

    def delete(self, sweep_id: str) -> None:
        shutil.rmtree(self._existing_dir(sweep_id))

    def mark_interrupted(self) -> int:
        running = [m for m in self.list() if m.status is SweepStatus.RUNNING]
        for meta in running:
            self.save(
                meta.model_copy(
                    update={"status": SweepStatus.INTERRUPTED, "updated_at": datetime.now(UTC)}
                )
            )
        return len(running)

    def _dir(self, sweep_id: str) -> Path:
        if not _ID_RE.fullmatch(sweep_id):
            raise SweepNotFound(sweep_id)
        return self._sweeps / sweep_id

    def _existing_dir(self, sweep_id: str) -> Path:
        directory = self._dir(sweep_id)
        if not (directory / META_FILE).is_file():
            raise SweepNotFound(sweep_id)
        return directory
