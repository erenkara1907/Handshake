import asyncio

import httpx

from handshake.web.providers import fetch_models

KEY = "gsk_TESTSECRET123"
OLLAMA_URL = "http://localhost:11434/api/tags"
GROQ_URL = "https://api.groq.com/openai/v1/models"


def _client(handler) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


def _json_handler(ollama=None, groq=None, seen=None):
    def handler(request: httpx.Request) -> httpx.Response:
        if seen is not None:
            seen.append(request)
        url = str(request.url)
        if url == OLLAMA_URL and ollama is not None:
            return httpx.Response(200, json=ollama)
        if url == GROQ_URL and groq is not None:
            return httpx.Response(200, json=groq)
        raise httpx.ConnectError("down", request=request)

    return handler


async def test_ollama_down_is_reported_not_raised():
    async with _client(_json_handler()) as client:
        catalog = await fetch_models({}, client)
    assert catalog.ollama.reachable is False
    assert catalog.ollama.models == []
    assert catalog.groq.configured is False


async def test_ollama_models_sorted_and_names_kept_verbatim():
    payload = {"models": [{"name": "zeta:latest"}, {"name": "alpha:7b"}]}
    async with _client(_json_handler(ollama=payload)) as client:
        catalog = await fetch_models({}, client)
    assert catalog.ollama.reachable is True
    assert catalog.ollama.models == ["alpha:7b", "zeta:latest"]


async def test_groq_models_hidden_without_a_key_and_key_never_in_result():
    seen: list[httpx.Request] = []
    groq = {"data": [{"id": "llama-3.3-70b"}]}
    async with _client(_json_handler(groq=groq, seen=seen)) as client:
        without = await fetch_models({}, client)
        with_key = await fetch_models({"GROQ_API_KEY": KEY}, client)
    assert without.groq.configured is False
    assert without.groq.models == []
    assert all(GROQ_URL != str(r.url) for r in seen[:2])
    assert with_key.groq.configured is True
    assert with_key.groq.models == ["llama-3.3-70b"]
    assert KEY not in with_key.model_dump_json()
    groq_calls = [r for r in seen if str(r.url) == GROQ_URL]
    assert [r.headers["authorization"] for r in groq_calls] == [f"Bearer {KEY}"]


async def test_groq_non_chat_models_are_filtered():
    ids = ["whisper-large-v3", "orpheus-tts", "llama-guard-prompt-guard-2", "gpt-oss-safeguard"]
    ids += ["playai-tts", "b-model", "a-model"]
    groq = {"data": [{"id": i} for i in ids]}
    async with _client(_json_handler(groq=groq)) as client:
        catalog = await fetch_models({"GROQ_API_KEY": KEY}, client)
    assert catalog.groq.models == ["a-model", "b-model"]


async def test_bad_shapes_and_statuses_degrade_without_leaking_key():
    def handler(request: httpx.Request) -> httpx.Response:
        if str(request.url) == OLLAMA_URL:
            return httpx.Response(200, json={"models": "nope"})
        return httpx.Response(500, text=f"boom {KEY}")

    async with _client(handler) as client:
        catalog = await fetch_models({"GROQ_API_KEY": KEY}, client)
    assert catalog.ollama.reachable is False
    assert catalog.groq.configured is True
    assert catalog.groq.models == []
    assert KEY not in catalog.model_dump_json()


async def test_non_json_body_degrades():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, text="<html>")

    async with _client(handler) as client:
        catalog = await fetch_models({"GROQ_API_KEY": KEY}, client)
    assert catalog.ollama.reachable is False
    assert catalog.groq.models == []


async def test_timeout_degrades():
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("slow", request=request)

    async with _client(handler) as client:
        catalog = await fetch_models({"GROQ_API_KEY": KEY}, client)
    assert catalog.ollama.reachable is False
    assert catalog.groq.models == []


async def test_providers_fetch_concurrently():
    both_started = asyncio.Event()
    started: list[str] = []

    class Gate(httpx.AsyncBaseTransport):
        async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
            started.append(str(request.url))
            if len(started) == 2:
                both_started.set()
            await asyncio.wait_for(both_started.wait(), 0.05)
            return httpx.Response(200, json={"models": [], "data": []})

    async with httpx.AsyncClient(transport=Gate()) as client:
        catalog = await fetch_models({"GROQ_API_KEY": KEY}, client)
    assert sorted(started) == sorted([GROQ_URL, OLLAMA_URL])
    assert catalog.ollama.reachable is True


async def test_ollama_embedding_models_are_left_out():
    payload = {
        "models": [
            {"name": "llama3.2:3b", "details": {"family": "llama", "families": ["llama"]}},
            {"name": "mxbai-embed-large:latest", "details": {"family": "bert"}},
            {"name": "nomic-text:v1", "details": {"family": "nomic-bert"}},
            {"name": "all-minilm:latest", "details": {"families": ["bert"]}},
            {"name": "my-embed-thing"},
        ]
    }
    async with _client(_json_handler(ollama=payload)) as client:
        catalog = await fetch_models({}, client)
    assert catalog.ollama.models == ["llama3.2:3b"]


async def test_ollama_unknown_details_shape_keeps_the_model():
    payload = {
        "models": [
            {"name": "odd:1", "details": "not a dict"},
            {"name": "odd:2", "details": {"family": 7, "families": "bert"}},
            {"name": "odd:3", "details": {"family": ["x"], "families": [{"a": 1}, None]}},
            {"name": "plain:latest"},
        ]
    }
    async with _client(_json_handler(ollama=payload)) as client:
        catalog = await fetch_models({}, client)
    assert catalog.ollama.models == ["odd:1", "odd:2", "odd:3", "plain:latest"]


SHOW_URL = "http://localhost:11434/api/show"


def _show_handler(tags: dict, capabilities: dict, seen: list | None = None):
    """Ollama stub: /api/tags lists models, /api/show answers per model name."""

    def handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if url == OLLAMA_URL:
            return httpx.Response(200, json=tags)
        if url == SHOW_URL:
            import json

            name = json.loads(request.content)["model"]
            if seen is not None:
                seen.append(name)
            if name not in capabilities:
                raise httpx.ConnectError("down", request=request)
            return httpx.Response(200, json=capabilities[name])
        raise httpx.ConnectError("down", request=request)

    return handler


async def test_ollama_models_without_tool_support_are_left_out():
    tags = {"models": [{"name": "llama3.2:latest"}, {"name": "gemma3:4b"}]}
    caps = {
        "llama3.2:latest": {"capabilities": ["completion", "tools"]},
        "gemma3:4b": {"capabilities": ["completion", "vision"]},
    }
    async with _client(_show_handler(tags, caps)) as client:
        catalog = await fetch_models({}, client)
    assert catalog.ollama.models == ["llama3.2:latest"]


async def test_ollama_unknown_capability_answers_keep_the_model():
    tags = {"models": [{"name": "a:1"}, {"name": "b:1"}, {"name": "c:1"}, {"name": "d:1"}]}
    caps = {
        "a:1": {"capabilities": "tools"},
        "b:1": {"no": "capabilities"},
        "c:1": {"capabilities": [7, None]},
        # d:1 -> /api/show unreachable
    }
    async with _client(_show_handler(tags, caps)) as client:
        catalog = await fetch_models({}, client)
    assert catalog.ollama.models == ["a:1", "b:1", "c:1", "d:1"]


async def test_ollama_capabilities_are_asked_once_per_model_and_not_for_embeddings():
    tags = {
        "models": [
            {"name": "llama3.2:latest"},
            {"name": "mxbai-embed-large:latest", "details": {"family": "bert"}},
        ]
    }
    caps = {"llama3.2:latest": {"capabilities": ["completion", "tools"]}}
    asked: list[str] = []
    async with _client(_show_handler(tags, caps, asked)) as client:
        await fetch_models({}, client)
    assert asked == ["llama3.2:latest"]
