from app.rules import ALL_ACTIONS

# One tool that the LLM must call every turn.
# It returns Ethan's reply, how his feelings change, and what he does.
ETHAN_TOOL = {
    "type": "function",
    "function": {
        "name": "ethan_turn",
        "description": "Ethan's response to the player's latest message.",
        "parameters": {
            "type": "object",
            "properties": {
                "reply": {
                    "type": "string",
                    "description": "What Ethan says out loud (1-3 sentences).",
                },
                "trust_change": {"type": "integer", "minimum": -3, "maximum": 3},
                "fear_change": {"type": "integer", "minimum": -3, "maximum": 3},
                "anger_change": {"type": "integer", "minimum": -3, "maximum": 3},
                "thought": {
                    "type": "string",
                    "description": "Ethan's private thought about the player (not shown in game).",
                },
                "action": {"type": "string", "enum": ALL_ACTIONS},
            },
            "required": ["reply", "trust_change", "fear_change", "anger_change", "thought", "action"],
        },
    },
}