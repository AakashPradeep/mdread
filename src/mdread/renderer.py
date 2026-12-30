"""Offline document rendering and input validation."""
import base64
import html
import json
from pathlib import Path
import re
import secrets

ROOT = Path(__file__).resolve().parent
MAX_FILE_BYTES = 4 * 1024 * 1024


def read_markdown(path):
    if not path.is_file():
        raise ValueError(f"Markdown path is not a file: {path}")
    if path.stat().st_size > MAX_FILE_BYTES:
        raise ValueError("File is too large for this lightweight reader (4 MiB maximum).")
    try:
        return path.read_text(encoding="utf-8-sig")
    except UnicodeError as error:
        raise ValueError("Markdown must be UTF-8 encoded.") from error


def inline_script(text):
    return re.sub(r"</script", r"<\\/script", text, flags=re.IGNORECASE)


def build_html(path, text):
    nonce = secrets.token_urlsafe(24)
    template = (ROOT / "templates" / "reader.html").read_text()
    payload = base64.b64encode(
        json.dumps({"name": path.name, "text": text}, ensure_ascii=False).encode("utf-8")
    ).decode("ascii")
    scripts = []
    for name in ["marked", "purify", "mermaid"]:
        file = ROOT / "vendor" / f"{name}.js"
        if not file.is_file():
            raise ValueError("Missing offline libraries. Run npm ci --ignore-scripts && npm run vendor.")
        scripts.append(f'<script nonce="{nonce}">{inline_script(file.read_text())}</script>')
    scripts.append(
        f'<script nonce="{nonce}">{inline_script((ROOT / "templates" / "reader.js").read_text())}</script>'
    )
    replacements = {
        "@@TITLE@@": html.escape(path.name),
        "@@NONCE@@": nonce,
        "@@STYLE@@": (ROOT / "templates" / "reader.css").read_text(),
        "@@DATA@@": payload,
        "@@SCRIPTS@@": "\n".join(scripts),
        "@@NOTICES@@": html.escape("\n\n".join(
            (ROOT / name).read_text(encoding="utf-8")
            for name in ["LICENSE", "NOTICE", "vendor/THIRD-PARTY-NOTICES.txt"]
        )),
    }
    for token, value in replacements.items():
        template = template.replace(token, value)
    return template


