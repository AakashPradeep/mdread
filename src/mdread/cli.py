"""View Markdown + Mermaid offline, or explicitly ask Copilot about one file."""
import argparse
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import webbrowser

from .renderer import build_html, read_markdown
from .qa import ask_document


def cache_directory():
    """Choose a user cache location without assuming a particular workstation."""
    if os.environ.get("MDREAD_CACHE_DIR"):
        return Path(os.environ["MDREAD_CACHE_DIR"]).expanduser().resolve()
    if sys.platform == "darwin":
        base = Path.home() / "Library" / "Caches"
    elif sys.platform == "win32":
        base = Path(os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local")
    else:
        base = Path(os.environ.get("XDG_CACHE_HOME") or Path.home() / ".cache").expanduser()
    return base / "mdread"


def main(argv=None):
    parser = argparse.ArgumentParser(prog="mdread", description=__doc__)
    parser.add_argument("file", type=Path, help="Local UTF-8 Markdown file")
    parser.add_argument("--ask", metavar="QUESTION", help="Explicit cloud Q&A through your signed-in Copilot CLI")
    parser.add_argument("--output", type=Path, help="Write a self-contained HTML file (never overwrite)")
    parser.add_argument("--no-open", action="store_true", help="Generate HTML without opening the browser")
    args = parser.parse_args(argv)
    if args.ask is not None and (args.output or args.no_open):
        parser.error("--ask cannot be combined with --output or --no-open")
    try:
        path = args.file.expanduser().resolve()
        text = read_markdown(path)
        if args.ask is not None:
            return ask_document(path, text, args.ask)
        content = build_html(path, text)
        if args.output:
            output = args.output.expanduser().absolute()
            if output.resolve() == path:
                raise ValueError("Output must not replace the source Markdown.")
            descriptor = os.open(output, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
            with os.fdopen(descriptor, "w", encoding="utf-8") as stream:
                stream.write(content)
        else:
            cache = cache_directory()
            cache.mkdir(parents=True, exist_ok=True, mode=0o700)
            descriptor, filename = tempfile.mkstemp(prefix="document-", suffix=".html", dir=cache)
            output = Path(filename)
            with os.fdopen(descriptor, "w", encoding="utf-8") as stream:
                stream.write(content)
        print(output)
        if not args.no_open:
            if not webbrowser.open(output.as_uri()):
                print("Browser did not open automatically; open the HTML path above.", file=sys.stderr)
        return 0
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        print(f"mdread: {error}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        return 130


if __name__ == "__main__":
    sys.exit(main())
