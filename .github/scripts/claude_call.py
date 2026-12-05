#!/usr/bin/env python3
"""
One place for "call Claude and get plain text back", used by all worker scripts.

Newer models think by default and put a thinking block BEFORE the text, so
msg.content[0].text no longer works. This turns thinking off where the model
allows it (cheaper, same job as before) and joins only the text blocks.

When a model is retired, update the MODELS lists in the scripts. Retirement dates:
https://platform.claude.com/docs/en/about-claude/model-deprecations
"""

# Extra request settings each model needs
SETTINGS = {
    "claude-sonnet-5-5": {"thinking": {"type": "between_tools"}},
    "claude-sonnet-5":   {"thinking": {"type": "disabled"}},
    "claude-sonnet-4-6": {"thinking": {"type": "disabled"}},
    "claude-opus-5-5":   {"output_config": {"effort": "low"}},   # cannot switch thinking off
    "claude-haiku-4-5":  {},
}


def create(client, model, **kwargs):
    """messages.create with the right settings. Returns (message, text)."""
    msg = client.messages.create(model=model, **SETTINGS.get(model, {}), **kwargs)
    text = "".join(b.text for b in msg.content if getattr(b, "type", "") == "text").strip()
    if msg.stop_reason == "refusal" or not text:
        raise RuntimeError(f"model {model} returned no usable text (stop_reason={msg.stop_reason})")
    if msg.stop_reason == "max_tokens":
        print(f"[WARN] {model} hit the length limit; output may be cut off.")
    return msg, text
