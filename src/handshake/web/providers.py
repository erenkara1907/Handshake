"""Model catalogs from the local Ollama daemon and the Groq API.

Every failure degrades to "unreachable / empty" so the UI can still render; the
Groq key is only ever sent as a request header and is never part of a result.
"""

import asyncio
from collections.abc import Mapping

import httpx
from pydantic import BaseModel, ConfigDict

OLLAMA_TAGS_URL = "http://localhost:11434/api/tags"
OLLAMA_SHOW_URL = "http://localhost:11434/api/show"
OLLAMA_TOOLS_CAPABILITY = "tools"
GROQ_MODELS_URL = "https://api.groq.com/openai/v1/models"
GROQ_KEY_ENV = "GROQ_API_KEY"
REQUEST_TIMEOUT_S = 3.0
NON_CHAT_MARKERS = ("whisper", "orpheus", "prompt-guard", "safeguard", "tts")
OLLAMA_EMBED_MARKER = "embed"
OLLAMA_EMBED_FAMILIES = frozenset({"bert", "nomic-bert"})


class OllamaCatalog(BaseModel):
    model_config = ConfigDict(frozen=True)

    reachable: bool
    models: list[str]


class GroqCatalog(BaseModel):
    model_config = ConfigDict(frozen=True)

    configured: bool
    models: list[str]


class ModelCatalog(BaseModel):
    model_config = ConfigDict(frozen=True)

    ollama: OllamaCatalog
    groq: GroqCatalog


async def _get_json(client: httpx.AsyncClient, url: str, headers: Mapping[str, str]) -> object:
    response = await client.get(url, headers=dict(headers), timeout=REQUEST_TIMEOUT_S)
    response.raise_for_status()
    return response.json()


def _names(payload: object, list_key: str, field: str) -> list[str]:
    items = payload.get(list_key) if isinstance(payload, dict) else None
    if not isinstance(items, list):
        raise ValueError("unexpected catalog shape")
    names = [item[field] for item in items if isinstance(item, dict)]
    if not all(isinstance(name, str) for name in names):
        raise ValueError("unexpected catalog shape")
    return sorted(names)


def _is_chat_model(model_id: str) -> bool:
    return not any(marker in model_id for marker in NON_CHAT_MARKERS)


def _ollama_embedding_names(payload: object) -> set[str]:
    """Names of embedding-only models; an entry of unknown shape is kept (not listed here)."""
    items = payload.get("models") if isinstance(payload, dict) else None
    found: set[str] = set()
    for item in items if isinstance(items, list) else []:
        name = item.get("name") if isinstance(item, dict) else None
        if not isinstance(name, str):
            continue
        details = item.get("details")
        details = details if isinstance(details, dict) else {}
        families = details.get("families")
        raw = [details.get("family"), *(families if isinstance(families, list) else [])]
        labels = {label for label in raw if isinstance(label, str)}
        if OLLAMA_EMBED_MARKER in name.lower() or labels & OLLAMA_EMBED_FAMILIES:
            found.add(name)
    return found


async def _lacks_tool_support(client: httpx.AsyncClient, name: str) -> bool:
    """True only when Ollama positively reports capabilities without "tools".

    The seller agent answers through a tool call, so such a model fails every request with a
    400. Any doubt (unreachable, odd shape, no capability list) keeps the model listed.
    """
    try:
        response = await client.post(
            OLLAMA_SHOW_URL, json={"model": name}, timeout=REQUEST_TIMEOUT_S
        )
        response.raise_for_status()
        body = response.json()
    except (httpx.HTTPError, ValueError):
        return False
    capabilities = body.get("capabilities") if isinstance(body, dict) else None
    if not isinstance(capabilities, list):
        return False
    labels = [c for c in capabilities if isinstance(c, str)]
    return bool(labels) and OLLAMA_TOOLS_CAPABILITY not in labels


async def _ollama(client: httpx.AsyncClient) -> OllamaCatalog:
    try:
        payload = await _get_json(client, OLLAMA_TAGS_URL, {})
        embedding = _ollama_embedding_names(payload)
        names = [n for n in _names(payload, "models", "name") if n not in embedding]
        without_tools = await asyncio.gather(*(_lacks_tool_support(client, n) for n in names))
        usable = [n for n, lacking in zip(names, without_tools, strict=True) if not lacking]
        return OllamaCatalog(reachable=True, models=usable)
    except (httpx.HTTPError, ValueError, KeyError):
        return OllamaCatalog(reachable=False, models=[])


async def _groq(key: str, client: httpx.AsyncClient) -> GroqCatalog:
    if not key:
        return GroqCatalog(configured=False, models=[])
    try:
        payload = await _get_json(client, GROQ_MODELS_URL, {"Authorization": f"Bearer {key}"})
        ids = _names(payload, "data", "id")
    except (httpx.HTTPError, ValueError, KeyError):
        return GroqCatalog(configured=True, models=[])
    return GroqCatalog(configured=True, models=[i for i in ids if _is_chat_model(i)])


async def fetch_models(env: Mapping[str, str], client: httpx.AsyncClient) -> ModelCatalog:
    ollama, groq = await asyncio.gather(_ollama(client), _groq(env.get(GROQ_KEY_ENV, ""), client))
    return ModelCatalog(ollama=ollama, groq=groq)
