from app.state import EthanState

ALL_ACTIONS = [
    "none", "walk", "check_door",
    "pick_up_knife", "put_down_knife",
    "give_key", "attack_player", "break_down",
]


def clamp(value: int, low: int = 0, high: int = 10) -> int:
    # Keep a number inside [low, high]
    return max(low, min(high, value))


def safe_int(value) -> int:
    # The LLM sometimes sends "+1" or "1" as text, so convert carefully
    try:
        return int(value)
    except (TypeError, ValueError):
        return 0


def apply_feelings(state: EthanState, turn: dict):
    # Each change is limited to -3..+3, even if the LLM sends something bigger
    state.trust = clamp(state.trust + clamp(safe_int(turn.get("trust_change")), -3, 3))
    state.fear = clamp(state.fear + clamp(safe_int(turn.get("fear_change")), -3, 3))
    state.anger = clamp(state.anger + clamp(safe_int(turn.get("anger_change")), -3, 3))


def is_action_allowed(state: EthanState, action: str) -> bool:
    # The LLM picks the action, these rules decide if it can happen right now
    if action == "pick_up_knife":
        return state.anger >= 6 and not state.knife_in_hand
    if action == "put_down_knife":
        return state.knife_in_hand
    if action == "attack_player":
        return state.anger >= 9 and state.knife_in_hand
    if action == "give_key":
        # Path 1: full trust. Path 2: too scared to resist (but not angry)
        return state.trust >= 8 or (state.fear >= 7 and state.anger <= 3)
    if action == "break_down":
        return state.fear >= 9
    return action in ALL_ACTIONS  # none, walk, check_door are always fine


def allowed_actions(state: EthanState) -> list[str]:
    return [a for a in ALL_ACTIONS if is_action_allowed(state, a)]


def apply_action(state: EthanState, action: str) -> str:
    if not is_action_allowed(state, action):
        return "none"  # not allowed yet, ignore it

    if action == "pick_up_knife":
        state.knife_in_hand = True
    elif action == "put_down_knife":
        state.knife_in_hand = False
    elif action == "attack_player":
        state.mode = "ended"
        state.ending = "STABBED"
    elif action == "give_key":
        state.mode = "ended"
        state.ending = "ESCAPE" if state.trust >= 8 else "INTIMIDATION"
    elif action == "break_down":
        state.mode = "crisis"

    return action


def resolve_crisis(state: EthanState, saved: bool):
    # The player had one message to reach Ethan
    if saved:
        state.mode = "normal"
        state.fear = 3
        state.trust = clamp(state.trust + 4)
    else:
        state.mode = "ended"
        state.ending = "LOST"


def check_time_up(state: EthanState):
    # Out of turns and nobody has left: the player stays locked in
    if state.mode == "normal" and state.turns_left <= 0:
        state.mode = "ended"
        state.ending = "PRISONER"