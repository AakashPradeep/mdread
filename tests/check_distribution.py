"""Install the built wheel outside the checkout and exercise its offline CLI."""
import os
from pathlib import Path
import subprocess
import tempfile
import venv
import zipfile


ROOT = Path(__file__).resolve().parents[1]


def main():
    wheels = list((ROOT / "dist").glob("mdread-*.whl"))
    if len(wheels) != 1:
        raise RuntimeError("Expected exactly one mdread wheel in dist/; clean stale builds first.")
    with zipfile.ZipFile(wheels[0]) as archive:
        for source in (ROOT / "src/mdread").rglob("*"):
            if source.is_file() and "__pycache__" not in source.parts:
                name = source.relative_to(ROOT / "src").as_posix()
                assert archive.read(name) == source.read_bytes(), name
    for name in ["LICENSE", "NOTICE"]:
        assert (ROOT / name).read_bytes() == (ROOT / "src/mdread" / name).read_bytes()
    with tempfile.TemporaryDirectory(prefix="mdread-wheel-") as temp:
        directory = Path(temp)
        environment = directory / "venv"
        venv.EnvBuilder(with_pip=True).create(environment)
        binary = environment / ("Scripts" if os.name == "nt" else "bin")
        python = binary / ("python.exe" if os.name == "nt" else "python")
        command = binary / ("mdread.exe" if os.name == "nt" else "mdread")
        env = dict(os.environ)
        env.pop("PYTHONPATH", None)
        env.pop("PYTHONHOME", None)
        subprocess.run([str(python), "-m", "pip", "install", "--no-index", "--no-deps",
                        str(wheels[0])], cwd=directory, env=env, check=True)
        source = directory / "sample.md"
        source.write_text("# Installed wheel\n\n```mermaid\ngraph LR\nA-->B\n```\n", encoding="utf-8")
        for index, entry in enumerate([[str(command)], [str(python), "-m", "mdread"]]):
            output = directory / f"sample-{index}.html"
            subprocess.run(entry + [str(source), "--output", str(output), "--no-open"],
                           cwd=directory, env=env, check=True)
            content = output.read_text(encoding="utf-8")
            assert "document-data" in content
            assert "Copyright 2026 Aakash Pradeep" in content
            assert "Knut Sveidqvist" in content
            assert "@@SCRIPTS@@" not in content
    print("Wheel contents, console script, module entry point and offline export verified.")


if __name__ == "__main__":
    main()
