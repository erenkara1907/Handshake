from datetime import timedelta
from pathlib import Path

import pytest

from handshake.config import ModelConfig
from handshake.web.models import SweepConfig, SweepStatus
from handshake.web.store import SweepNotFound, SweepStore

CONFIG = SweepConfig(models=[ModelConfig(provider="ollama", model="a")], name="demo")


@pytest.fixture
def root(tmp_path: Path) -> Path:
    return tmp_path / "store"


@pytest.fixture
def store(root: Path) -> SweepStore:
    return SweepStore(root)


def test_create_get_roundtrip(store, root):
    meta = store.create(CONFIG)
    assert meta.status is SweepStatus.STOPPED
    assert meta.config == CONFIG
    assert meta.created_at.utcoffset() == timedelta(0)
    assert store.get(meta.id) == meta
    assert (root / "sweeps" / meta.id / "sweep.json").is_file()


def test_runs_path_is_not_created(store, root):
    meta = store.create(CONFIG)
    path = store.runs_path(meta.id)
    assert path == root / "sweeps" / meta.id / "runs.jsonl"
    assert not path.exists()


def test_list_newest_first(store):
    first, second, third = (store.create(CONFIG) for _ in range(3))
    assert [m.id for m in store.list()] == [third.id, second.id, first.id]


def test_list_on_missing_root_is_empty(store):
    assert store.list() == []


def test_list_skips_foreign_and_broken_directories(store, root):
    meta = store.create(CONFIG)
    (root / "sweeps" / "not-an-id").mkdir()
    (root / "sweeps" / ("a" * 12)).mkdir()
    broken = root / "sweeps" / ("b" * 12)
    broken.mkdir()
    (broken / "sweep.json").write_text("{not json")
    assert [m.id for m in store.list()] == [meta.id]


def test_save_is_atomic_leaves_no_temp_files(store, root):
    meta = store.create(CONFIG)
    updated = meta.model_copy(update={"status": SweepStatus.RUNNING})
    store.save(updated)
    assert store.get(meta.id).status is SweepStatus.RUNNING
    assert [p.name for p in (root / "sweeps" / meta.id).iterdir()] == ["sweep.json"]


def test_get_unknown_raises_sweep_not_found(store):
    with pytest.raises(SweepNotFound):
        store.get("0" * 12)


@pytest.mark.parametrize("bad_id", ["../../etc", "a/b", "A" * 12, "", "x" * 200, "abcdef123456\n"])
@pytest.mark.parametrize("method", ["get", "runs_path", "delete"])
def test_ids_that_could_escape_the_root_are_rejected(tmp_path, bad_id, method):
    root = tmp_path / "store"
    store = SweepStore(root)
    before = sorted(tmp_path.rglob("*"))
    with pytest.raises(SweepNotFound):
        getattr(store, method)(bad_id)
    assert sorted(tmp_path.rglob("*")) == before


def test_delete_does_not_touch_siblings_of_root(tmp_path):
    victim = tmp_path / "etc"
    victim.mkdir()
    (victim / "keep").write_text("x")
    store = SweepStore(tmp_path / "store")
    with pytest.raises(SweepNotFound):
        store.delete("../../etc")
    assert (victim / "keep").exists()


def test_delete_removes_the_directory(store, root):
    meta = store.create(CONFIG)
    store.runs_path(meta.id).write_text("{}\n")
    store.delete(meta.id)
    assert not (root / "sweeps" / meta.id).exists()
    with pytest.raises(SweepNotFound):
        store.get(meta.id)


def test_delete_unknown_raises(store):
    with pytest.raises(SweepNotFound):
        store.delete("0" * 12)


def test_mark_interrupted_only_touches_running(store):
    running = store.create(CONFIG)
    store.save(running.model_copy(update={"status": SweepStatus.RUNNING}))
    done = store.create(CONFIG)
    store.save(done.model_copy(update={"status": SweepStatus.COMPLETED}))
    stopped = store.create(CONFIG)
    assert store.mark_interrupted() == 1
    assert store.get(running.id).status is SweepStatus.INTERRUPTED
    assert store.get(done.id).status is SweepStatus.COMPLETED
    assert store.get(stopped.id).status is SweepStatus.STOPPED
