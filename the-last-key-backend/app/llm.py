import json
import os

from dotenv import load_dotenv
from openai import OpenAI

from app.prompts import CRISIS_JUDGE_PROMPT, build_ethan_prompt
from app.rules import allowed_actions
from app.state import EthanState
from app.tools import ETHAN_TOOL

load_dotenv()

client = OpenAI(
    api_key=os.getenv("LLM_API_KEY"),
    base_url=os.getenv("LLM_BASE_URL"),  # works with OpenAI, Groq, OpenRouter...
)
MODEL = os.getenv("LLM_MODEL", "llama-3.3-70b-versatile")


def ask_ethan(state: EthanState, player_message: str) -> dict:
    system_prompt = build_ethan_prompt(state, allowed_actions(state))

    messages = [{"role": "system", "content": system_prompt}]
    messages += state.history  # previous conversation = Ethan's memory
    messages.append({"role": "user", "content": f'The player says: "{player_message}"'})

    response = client.chat.completions.create(
        model=MODEL,
        messages=messages,
        tools=[ETHAN_TOOL],
        # Force the model to always call ethan_turn
        tool_choice={"type": "function", "function": {"name": "ethan_turn"}},
        temperature=0.8,  # a bit of randomness keeps Ethan unpredictable
    )

    message = response.choices[0].message
    if message.tool_calls:
        try:
            return json.loads(message.tool_calls[0].function.arguments)
        except json.JSONDecodeError:
            pass

    # Fallback if the model didn't call the tool properly
    return {"reply": message.content or "*Ethan stares at you in silence.*", "action": "none"}


def judge_crisis(player_message: str) -> bool:
    response = client.chat.completions.create(
        model=MODEL,
        messages=[
            {"role": "system", "content": CRISIS_JUDGE_PROMPT},
            {"role": "user", "content": f'Player\'s message: "{player_message}"'},
        ],
        temperature=0,  # the judge should be consistent, not creative
    )
    answer = (response.choices[0].message.content or "").strip().upper()
    return answer.startswith("YES")