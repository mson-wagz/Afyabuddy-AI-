import os
import time
import logging
from dotenv import load_dotenv
from google import genai
from crewai import BaseLLM

load_dotenv()

log = logging.getLogger(__name__)


class GemmaLLM(BaseLLM):
    def __init__(self):
        model = os.getenv(
            "GEMMA_MODEL",
            "gemma-4-26b-a4b-it",
        )
        super().__init__(model=model)

        api_key = os.getenv("GEMINI_API_KEY")
        if not api_key:
            raise ValueError(
                "GEMINI_API_KEY was not found in .env"
            )

        self.client = genai.Client(api_key=api_key)

        # Models to try in order. Gemma first, then Gemini models as fallbacks.
        # Verify names with: [m.name for m in self.client.models.list()]
        self.model_chain = list(dict.fromkeys(m for m in [
            model,
            os.getenv("GEMINI_MODEL", "gemini-3.8-flash"),
            "gemini-flash-latest",
            "gemini-flash-lite-latest",
        ] if m))

    def call(
        self,
        messages,
        tools=None,
        callbacks=None,
        available_functions=None,
        **kwargs,
    ) -> str:
        if isinstance(messages, str):
            prompt = messages
        else:
            parts = []
            for message in messages:
                if isinstance(message, dict):
                    role = message.get("role", "user")
                    content = message.get("content", "")
                    parts.append(f"{role}: {content}")
                else:
                    parts.append(str(message))

            prompt = "\n\n".join(parts)

        last_err = None
        for model in self.model_chain:
            for attempt in range(2):
                try:
                    response = self.client.models.generate_content(
                        model=model,
                        contents=prompt,
                    )
                    if not response.text:
                        raise ValueError(f"{model} returned an empty response.")
                    return response.text
                except Exception as e:
                    last_err = e
                    msg = str(e)
                    log.warning(
                        "LLM call failed on %s (attempt %d): %s",
                        model, attempt + 1, msg[:200],
                    )
                    if "503" in msg or "429" in msg or "UNAVAILABLE" in msg:
                        time.sleep(1.5)   # overloaded: retry once, then next model
                        continue
                    break                 # 404, empty response, etc: next model

        raise last_err

    def close(self):
        self.client.close()