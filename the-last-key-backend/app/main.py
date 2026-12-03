from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.llm import ask_ethan, judge_crisis
from app.prompts import CRISIS_SAVED_LINE, ENDINGS, OPENING_LINE
from app.rules import apply_action, apply_feelings, check_time_up, resolve_crisis
from app.state import EthanState, create_session, get_session

app = FastAPI(title="The Last Key")

# Allow the frontend (running on another port) to call this API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class TalkRequest(BaseModel):
    session_id: str
    message: str = Field(min_length=1, max_length=500)


def build_response(state: EthanState, reply: str, action: str = "none", thought: str = "") -> dict:
    return {
        "reply": reply,
        "action": action,
        "mode": state.mode,
        "ending": state.ending,
        "ending_text": ENDINGS.get(state.ending) if state.ending else None,
        "stats": {
            "trust": state.trust,
            "fear": state.fear,
            "anger": state.anger,
            "knife_in_hand": state.knife_in_hand,
            "turns_left": state.turns_left,
        },
        "debug_thought": thought,  # handy while testing, hide it in the real game
    }


@app.post("/start")
def start_game():
    session_id = create_session()
    state = get_session(session_id)
    state.history.append({"role": "assistant", "content": OPENING_LINE})
    return {"session_id": session_id, **build_response(state, OPENING_LINE)}


@app.post("/talk")
def talk(req: TalkRequest):
    state = get_session(req.session_id)
    if state is None:
        raise HTTPException(status_code=404, detail="Game not found. Call /start first.")
    if state.mode == "ended":
        raise HTTPException(status_code=400, detail="This game is over. Start a new one.")

    # Crisis mode: the player gets one message to save Ethan
    if state.mode == "crisis":
        saved = judge_crisis(req.message)
        resolve_crisis(state, saved)
        reply = CRISIS_SAVED_LINE if saved else ""
        state.history.append({"role": "user", "content": f'The player says: "{req.message}"'})
        if saved:
            state.history.append({"role": "assistant", "content": reply})
        return build_response(state, reply)

    # Normal turn
    turn = ask_ethan(state, req.message)
    reply = turn.get("reply", "")

    apply_feelings(state, turn)
    action = apply_action(state, turn.get("action", "none"))

    # Save this exchange so Ethan remembers it next turn
    state.history.append({"role": "user", "content": f'The player says: "{req.message}"'})
    state.history.append({"role": "assistant", "content": reply})

    state.turns_left -= 1
    check_time_up(state)

    return build_response(state, reply, action, turn.get("thought", ""))


@app.get("/")
def health():
    return {"status": "ok", "game": "The Last Key"}