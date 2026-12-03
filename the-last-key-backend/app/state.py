import uuid
from dataclasses import dataclass, field


@dataclass
class EthanState:
    # Ethan's feelings, each from 0 to 10
    trust: int = 2
    fear: int = 4
    anger: int = 1

    knife_in_hand: bool = False
    mode: str = "normal"      # "normal" | "crisis" | "ended"
    ending: str | None = None
    turns_left: int = 15

    # Chat history sent to the LLM every turn (this is Ethan's memory)
    history: list = field(default_factory=list)


# All running games are kept in memory. Restarting the server clears them.
SESSIONS: dict[str, EthanState] = {}


def create_session() -> str:
    session_id = str(uuid.uuid4())
    SESSIONS[session_id] = EthanState()
    return session_id


def get_session(session_id: str) -> EthanState | None:
    return SESSIONS.get(session_id)