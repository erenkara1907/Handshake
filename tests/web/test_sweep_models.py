from datetime import UTC, datetime

import pytest
from pydantic import ValidationError

from handshake.config import ModelConfig
from handshake.web.models import Progress, SweepConfig, SweepDetail, SweepMeta, SweepStatus


def model(name: str, tokens: int = 400, provider: str = "ollama") -> ModelConfig:
    return ModelConfig(provider=provider, model=name, max_output_tokens=tokens)


def config(**overrides) -> SweepConfig:
    base = {"models": [model("a"), model("b")]}
    return SweepConfig(**{**base, **overrides})


def test_planned_is_scenarios_times_models_squared_times_repeats():
    assert config(scenarios=3, repeats=2).planned == 24


def test_accepts_exactly_six_models():
    assert len(config(models=[model(f"m{i}") for i in range(6)]).models) == 6


def test_rejects_more_than_six_models():
    with pytest.raises(ValidationError):
        config(models=[model(f"m{i}") for i in range(7)])


def test_rejects_no_models():
    with pytest.raises(ValidationError):
        config(models=[])


def test_rejects_duplicate_model_labels():
    with pytest.raises(ValidationError):
        config(models=[model("a"), model("a")])


def test_same_model_on_different_providers_is_not_a_duplicate():
    assert config(models=[model("a"), model("a", provider="groq")]).planned == 144


@pytest.mark.parametrize("bad", ["a b", "../x", "", "-x", "a" * 101, "a\n", "abc\n"])
def test_rejects_unsafe_model_id(bad):
    with pytest.raises(ValidationError):
        config(models=[model(bad)])


@pytest.mark.parametrize("good", ["llama3.1:8b", "meta/llama-3.3-70b", "a" * 100])
def test_accepts_realistic_model_ids(good):
    assert config(models=[model(good)]).models[0].model == good


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("scenarios", 0),
        ("scenarios", 51),
        ("repeats", 0),
        ("repeats", 11),
        ("concurrency", 0),
        ("concurrency", 4),
        ("seed", -1),
        ("name", "n" * 81),
    ],
)
def test_rejects_out_of_range_values(field, value):
    with pytest.raises(ValidationError):
        config(**{field: value})


@pytest.mark.parametrize(
    ("field", "value"),
    [("scenarios", 1), ("scenarios", 50), ("repeats", 10), ("concurrency", 3), ("name", "n" * 80)],
)
def test_accepts_boundary_values(field, value):
    assert getattr(config(**{field: value}), field) == value


@pytest.mark.parametrize("tokens", [99, 8001])
def test_rejects_out_of_range_max_output_tokens(tokens):
    with pytest.raises(ValidationError):
        config(models=[model("a", tokens)])


@pytest.mark.parametrize("tokens", [100, 8000])
def test_accepts_boundary_max_output_tokens(tokens):
    assert config(models=[model("a", tokens)]).models[0].max_output_tokens == tokens


def test_rejects_unknown_fields():
    with pytest.raises(ValidationError):
        config(bogus=1)


def test_defaults():
    cfg = config()
    assert (cfg.scenarios, cfg.repeats, cfg.seed, cfg.concurrency) == (12, 3, 0, 1)
    assert cfg.name is None
    assert cfg.models[0].max_output_tokens == 400


def test_config_is_frozen():
    with pytest.raises(ValidationError):
        config().scenarios = 5


def meta(**overrides) -> SweepMeta:
    now = datetime.now(UTC)
    base = {
        "id": "abcdef123456",
        "status": SweepStatus.STOPPED,
        "config": config(scenarios=3, repeats=2, name="demo"),
        "created_at": now,
        "updated_at": now,
    }
    return SweepMeta(**{**base, **overrides})


def test_meta_serializes_name_and_planned_at_top_level():
    dumped = meta().model_dump(mode="json")
    assert dumped["name"] == "demo"
    assert dumped["planned"] == 24
    assert set(dumped) == {"id", "name", "status", "created_at", "updated_at", "config", "planned"}


def test_detail_serializes_name_and_planned():
    detail = SweepDetail(**meta().model_dump(), progress=Progress(done=0, failed=0, planned=24))
    dumped = detail.model_dump(mode="json")
    assert (dumped["name"], dumped["planned"]) == ("demo", 24)


@pytest.mark.parametrize("bad", ["abcdef123456\n", "A" * 12, "", "../../etc"])
def test_meta_rejects_bad_ids(bad):
    with pytest.raises(ValidationError):
        meta(id=bad)
