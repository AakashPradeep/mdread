#!/usr/bin/env python3
"""Install an independent offline runtime in ~/bin without replacing other tools."""

import argparse
import os
from pathlib import Path
import shutil
import sys
import tempfile


ROOT = Path(__file__).resolve().parent
RUNTIME = ["mdread", "mdread.py", "README.md", "LICENSE", "NOTICE"]


def install(binary_directory):
    binary_directory = binary_directory.expanduser().resolve()
    runtime = binary_directory / "mdread-lib"
    launcher = binary_directory / "mdread"
    sources = {name: ROOT / name for name in RUNTIME}
    sources.update({file.relative_to(ROOT).as_posix(): file
                    for file in (ROOT / "src" / "mdread").rglob("*")
                    if file.is_file() and "__pycache__" not in file.parts})
    for source in sources.values():
        if not source.is_file() or source.is_symlink():
            raise ValueError(f"Missing/unsupported runtime file: {source.name}")
    if launcher.exists() or launcher.is_symlink():
        if not launcher.is_symlink() or launcher.resolve() != runtime / "mdread":
            raise ValueError(f"Existing command preserved: {launcher}")
    if runtime.exists() or runtime.is_symlink():
        if runtime.is_symlink() or not runtime.is_dir():
            raise ValueError(f"Existing runtime preserved: {runtime}")
        files = {file.relative_to(runtime).as_posix() for file in runtime.rglob("*") if file.is_file() and "__pycache__" not in file.parts}
        if files != set(sources) or any(
            (runtime / name).is_symlink() or (runtime / name).read_bytes() != source.read_bytes()
            for name, source in sources.items()
        ):
            raise ValueError(f"Runtime differs; preserve/review it before updating: {runtime}")
    else:
        binary_directory.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(prefix=".mdread-install-", dir=binary_directory) as temp:
            stage = Path(temp) / "mdread-lib"
            stage.mkdir(mode=0o700)
            for name, source in sources.items():
                target = stage / name
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source, target)
                target.chmod(0o700 if name == "mdread" else 0o600)
            stage.rename(runtime)
    if not launcher.is_symlink():
        launcher.symlink_to(runtime / "mdread")
    print(f"Installed command: {launcher}")
    print(f"Independent runtime and README: {runtime}")
    if str(binary_directory) not in os.environ.get("PATH", "").split(os.pathsep):
        print(f"Add {binary_directory} to PATH in your shell to use mdread from anywhere.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bin", type=Path, default=Path.home() / "bin")
    args = parser.parse_args()
    try:
        install(args.bin)
    except (OSError, ValueError) as error:
        print(f"mdread install: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
