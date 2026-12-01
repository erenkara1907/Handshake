import os

# litellm calls dotenv.load_dotenv() on import unless LITELLM_MODE says otherwise, and it
# finds the .env by walking up from its own install path, so an unset key could reappear
# from an unrelated .env. The CLI's explicit load_dotenv is the only .env source.
os.environ.setdefault("LITELLM_MODE", "PRODUCTION")
