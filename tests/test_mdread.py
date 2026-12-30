import sys
from pathlib import Path
import tempfile
import unittest
import subprocess
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))


class ReaderTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from mdread import cli, qa, renderer
        cls.reader = cli
        cls.qa = qa
        cls.renderer = renderer

    def test_cache_directory_respects_platform_and_overrides(self):
        with tempfile.TemporaryDirectory() as temp:
            home = Path(temp)
            with patch.object(self.reader.Path, "home", return_value=home):
                with patch.dict(self.reader.os.environ, {}, clear=True):
                    for platform, expected in [
                        ("darwin", home / "Library/Caches/mdread"),
                        ("linux", home / ".cache/mdread"),
                        ("win32", home / "AppData/Local/mdread"),
                    ]:
                        with self.subTest(platform=platform), patch.object(self.reader.sys, "platform", platform):
                            self.assertEqual(self.reader.cache_directory(), expected)
                with patch.dict(self.reader.os.environ, {"XDG_CACHE_HOME": temp}, clear=True):
                    with patch.object(self.reader.sys, "platform", "linux"):
                        self.assertEqual(self.reader.cache_directory(), home / "mdread")
                with patch.dict(self.reader.os.environ, {"MDREAD_CACHE_DIR": temp}, clear=True):
                    self.assertEqual(self.reader.cache_directory(), home.resolve())

    def test_document_is_embedded_as_data_not_executable_html(self):
        text = "# Unicode café\n<script>alert('bad')</script>\n```mermaid\ngraph LR\nA-->B\n```"
        html = self.reader.build_html(Path("a note.md"), text)
        self.assertNotIn("<script>alert('bad')</script>", html)
        self.assertIn("Content-Security-Policy", html)
        self.assertIn("connect-src 'none'", html)
        self.assertIn("id=\"document-data\"", html)
        self.assertNotIn("https://cdn.", html)
        self.assertIn('id="third-party-notices"', html)
        self.assertIn("Copyright 2026 Aakash Pradeep", html)
        self.assertIn("Knut Sveidqvist", html)
        self.assertNotIn("@@NOTICES@@", html)

    def test_missing_file_has_clear_error(self):
        with self.assertRaisesRegex(ValueError, "not a file"):
            self.reader.read_markdown(Path("/nonexistent/mdread/document.md"))

    def test_invalid_utf8_has_clear_error(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "bad.md"
            path.write_bytes(b"\xff")
            with self.assertRaisesRegex(ValueError, "UTF-8"):
                self.reader.read_markdown(path)

    def test_question_context_contains_line_numbers(self):
        prompt = self.qa.document_context(Path("doc.md"), "# Heading\nSome fact.")
        self.assertIn("L1: # Heading", prompt)
        self.assertIn("L2: Some fact.", prompt)

    def test_qa_is_not_a_shell_and_document_is_passed_via_stdin(self):
        from types import SimpleNamespace

        calls = []

        def fake_run(command, **kwargs):
            calls.append((command, kwargs))
            if command[1:3] == ["mcp", "list"]:
                return SimpleNamespace(returncode=0, stdout='{"mcpServers":{"example":{}}}', stderr="")
            return SimpleNamespace(returncode=0)

        with patch.object(self.qa.shutil, "which", return_value="/usr/bin/copilot"):
            with patch.object(self.qa.subprocess, "run", side_effect=fake_run):
                result = self.qa.ask_document(Path("note.md"), "A fact.", "Explain; $(do-not-run)")
        command, kwargs = calls[-1]
        self.assertEqual(result, 0)
        self.assertNotIn("shell", kwargs)
        self.assertIn("L1: A fact.", kwargs["input"])
        self.assertIn("Explain; $(do-not-run)", kwargs["input"])
        self.assertNotIn("A fact.", " ".join(command))
        self.assertNotIn("--prompt", command)
        self.assertIn("--available-tools", command)
        self.assertIn("--disable-mcp-server", command)
        self.assertIn("example", command)

    def test_large_qa_input_is_rejected_not_silently_truncated(self):
        with self.assertRaisesRegex(ValueError, "too large"):
            self.qa.ask_document(Path("large.md"), "x" * (self.qa.MAX_ASK_CHARS + 1), "Why?")

    def test_export_refuses_to_overwrite_and_preserves_input(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "notes.md"
            path.write_text("# Keep this")
            output = Path(temp) / "notes.html"
            output.write_text("existing output")
            self.assertEqual(self.reader.main([str(path), "--output", str(output), "--no-open"]), 1)
            self.assertEqual(output.read_text(), "existing output")
            self.assertEqual(path.read_text(), "# Keep this")

    def test_launcher_resolves_its_own_symlink(self):
        with tempfile.TemporaryDirectory() as temp:
            launcher = Path(temp) / "mdread"
            launcher.symlink_to(ROOT / "mdread")
            result = subprocess.run(["sh", str(launcher), "--help"], capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("--ask", result.stdout)

    def test_installed_copy_runs_and_reinstall_is_idempotent(self):
        import sys

        with tempfile.TemporaryDirectory() as temp:
            target = Path(temp) / "bin"
            command = [sys.executable, str(ROOT / "install.py"), "--bin", str(target)]
            for _ in range(2):
                result = subprocess.run(command, capture_output=True, text=True)
                self.assertEqual(result.returncode, 0, result.stderr)
            self.assertTrue((target / "mdread").is_symlink())
            result = subprocess.run([str(target / "mdread"), "--help"], capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("--ask", result.stdout)
            source = Path(temp) / "space in filename.md"
            source.write_text("# Installed reader\n")
            output = Path(temp) / "standalone.html"
            result = subprocess.run(
                [str(target / "mdread"), str(source), "--output", str(output), "--no-open"],
                capture_output=True, text=True,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("document-data", output.read_text())
            self.assertTrue((target / "mdread-lib/README.md").is_file())
            for name in ["LICENSE", "NOTICE", "src/mdread/vendor/THIRD-PARTY-NOTICES.txt"]:
                self.assertEqual((target / "mdread-lib" / name).read_bytes(), (ROOT / name).read_bytes())
            result = subprocess.run(command, capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)

    def test_install_preserves_an_existing_command(self):
        import sys

        with tempfile.TemporaryDirectory() as temp:
            target = Path(temp)
            (target / "mdread").write_text("keep my existing command")
            result = subprocess.run(
                [sys.executable, str(ROOT / "install.py"), "--bin", str(target)],
                capture_output=True, text=True,
            )
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual((target / "mdread").read_text(), "keep my existing command")
            self.assertFalse((target / "mdread-lib").exists())


if __name__ == "__main__":
    unittest.main()
