# mdread

A tiny **local Markdown + Mermaid reader**, not a web service.
Python opens a self-contained HTML file in your browser. The libraries are
already bundled, so **viewing works offline**. No Node runtime, API key,
server or background process is needed for normal use.

## Read a document

```bash
git clone https://github.com/AakashPradeep/mdread.git
cd mdread
./mdread README.md
./mdread ~/Documents/notes.md
./mdread "/any/path/with spaces/notes.md"
```

## Install with Homebrew

Once the public tap and release described below are published:

```bash
brew install AakashPradeep/tap/mdread
mdread ~/Documents/notes.md
```

Homebrew installs the required Python interpreter and bundled offline assets.
If you previously installed into `~/bin`, use `which -a mdread` to check which
installation your shell selects.

## Install as a Python package

Once the updated package source is pushed to the public GitHub repository,
anyone with Python 3.10+ and Git can install directly from GitHub. A virtual
environment is recommended (macOS/Linux commands shown):

```bash
python3 -m venv .venv
. .venv/bin/activate
python -m pip install git+https://github.com/AakashPradeep/mdread.git
mdread ~/Documents/notes.md
```

On Windows, activate the environment in PowerShell with
`.venv\Scripts\Activate.ps1` and use a Windows document path.

Alternatively, from a source checkout, install into a virtual environment:

```bash
python3 -m venv .venv
. .venv/bin/activate
python -m pip install .
mdread README.md
python -m mdread README.md
```

The package includes offline assets and license notices and has no Python
runtime dependencies. Python 3.10 or newer is required. Installing from GitHub
or a local checkout does not require a PyPI release. The shorter command
`pip install mdread` is available only after this project is published to PyPI;
building and checking distributions locally does not publish them.

## Install in ~/bin

The complete runtime, including offline libraries and this README, can be
copied independently of the source directory:

```bash
cd /path/to/mdread
python3 install.py
```

This creates `~/bin/mdread-lib/` and an executable entry point
`~/bin/mdread` pointing to that installed copy. Add `~/bin` to your shell's PATH if needed, for example
`export PATH="$HOME/bin:$PATH"` in your shell configuration. No shell configuration is edited by the installer.

```bash
mdread ~/Documents/notes.md
mdread ~/bin/mdread-lib/README.md
```

The installed tool works even if the original source folder is moved.
Identical reinstallations are no-ops; conflicting commands or changed runtimes
are preserved and reported. There is deliberately no force-overwrite update.
To update, preserve/review the existing runtime and entry point or install into
a separate location with `python3 install.py --bin /chosen/bin`.

## Reader controls

| Control | Action |
|---|---|
| Contents | Jump to headings; the menu button toggles the sidebar |
| Find / Cmd+K or Ctrl+K | Highlight matching document text |
| Open .md / drag-and-drop | Read another local file without a server |
| Diagram + / − / Fit | Zoom a Mermaid diagram or fit it to the available width |
| Diagram Expand / Escape | Expand the diagram and return to the document |
| Source | Toggle the original Markdown |
| Dark / Light | Change the reading theme; diagrams stay on a light canvas for legibility |
| Print / PDF | Use the browser's print/save-to-PDF dialog |

Mermaid flowcharts, sequence diagrams, pies and other diagrams supported by
the bundled Mermaid build are rendered locally. A broken diagram shows its
source and an error notice; it does not hide the rest of the document.

## Ask a question

```bash
mdread ~/Documents/guide.md --ask "What are the main steps?"
mdread ~/Documents/notes.md --ask "Which decisions are still open?"
```

**This is the only mode that sends document content/question to Copilot.**
It requires your existing signed-in Copilot CLI and an internet connection,
and consumes your normal Copilot allowance. No separate API key is required.
It is a terminal command, not an embedded chat server.

The question and document are sent together through stdin, with source line
numbers for the document. Copilot is asked to answer only from that document,
cite headings/lines and acknowledge missing
information. No model tools are offered, configured MCPs are disabled for the
run, and repository custom instructions are disabled. The CLI still uses your
account configuration and normal provider retention/telemetry behavior.
Answers can be wrong: verify important statements against the cited source.
Do not use this mode for a document you are not allowed to send to Copilot.
Each question is independent; there is no hidden document-chat history here.
The CLI may retain the run in its normal session history; “independent” does
not mean the provider/session storage is disabled.

## Export / do not open a browser

```bash
mdread notes.md --output notes.html --no-open
mdread notes.md --no-open
```

`--output` writes one standalone HTML file and refuses to overwrite an existing
file. Without it, HTML is stored in your user cache (`~/Library/Caches/mdread` on
macOS, `$XDG_CACHE_HOME/mdread` or `~/.cache/mdread` on Linux,
`%LOCALAPPDATA%/mdread` on Windows) with a private file mode. Set `MDREAD_CACHE_DIR` to choose another cache directory, or
`XDG_CACHE_HOME` to change the cache base on Linux. These files contain the full source document. They persist so the browser
can reopen them; remove specific old HTML files when no longer needed.

## Deliberate limits

- UTF-8 input, Python 3.10+, modern browser. The shell launcher and installer
  target macOS/Linux; on Windows, run `python mdread.py notes.md` directly.
- Files up to 4 MiB; Q&A up to 100,000 characters, rejected rather than silently truncated.
- No local service, auto-refresh watcher, editor, document database or vector index.
- No arbitrary document JavaScript, raw HTML forms, remote images/fonts or network fetching.
- No automatic local/remote image loading; images show an explanatory placeholder.
- Inline `data:image/...` images can render without a network request.
- Links to another `.md` ask you to select that file. Browser file permissions
  prevent unrestricted sibling-file reads; use Open/drag-and-drop.
- Ordinary external links open only when clicked. Q&A is opt-in and cloud-backed.
- GitHub-specific widgets/extensions beyond tables, fenced code and Mermaid
  are not guaranteed. Other diagram syntaxes such as PlantUML are not rendered.
- Printing uses the browser's pagination; extremely large diagrams/tables may
  need landscape paper or a lower print scale.

## Development / rebuild offline assets

Node/npm is required only for rebuilding the included offline libraries and
running browser tests. Run these commands in the **source folder**, not the
minimal installed copy:

```bash
cd /path/to/mdread
npm ci --ignore-scripts
npm run vendor
python3 -m unittest discover -s tests -p test_mdread.py -v
npm test
```

Browser tests use installed Google Chrome via Playwright on macOS, Linux or
Windows. Set `MDREAD_CHROME=/path/to/chromium` to use a specific Chromium
executable. If Chrome is unavailable, install Playwright Chromium with
`npx playwright install chromium`; the tests automatically use that fallback.
Set `MDREAD_PYTHON=/path/to/python` if Python is not available as `python3`.
Versions and license notices are preserved under `src/mdread/vendor/`; `package-lock.json`
records the development dependency tree. Third-party notices remain part of
the distributed kit.

## Build Python distributions

The source uses a `src/mdread/` package with separate CLI, renderer and Q&A
modules. Templates and offline vendor assets live inside that package.
`mdread.py` and `./mdread` remain compatibility launchers for source checkouts;
`install.py` copies an independent runtime using the same package layout.

Build and validate a wheel and source distribution in a development environment:

```bash
python3 -m venv .venv
. .venv/bin/activate
python -m pip install build twine
python -m build
python -m twine check dist/*
python tests/check_distribution.py
```

The distributions are written to `dist/`. These commands do not publish to PyPI.
The build backend requires setuptools 77+ for SPDX license metadata support.
Keep `src/mdread/LICENSE` and `src/mdread/NOTICE` identical to their root copies;
the package needs them when embedding notices in exported HTML.

## Publish a Homebrew release (maintainers)

The tap is a separate public GitHub repository,
[`AakashPradeep/homebrew-tap`](https://github.com/AakashPradeep/homebrew-tap).
Homebrew refers to it as `AakashPradeep/tap`. These commands require Git,
Homebrew and the GitHub CLI (`gh`); run `gh auth login` if needed.

First commit and push the release's runtime files under `src/mdread/`, README, LICENSE
and NOTICE to the mdread repository. Then tag that commit:

```bash
cd /path/to/mdread
git status
git tag v0.1.0
git push origin main
git push origin v0.1.0
```

The tag makes the source archive available without a separate GitHub Release.
Do not move or replace a published release tag. Download the archive and
calculate its checksum:

```bash
curl -fL \
  https://github.com/AakashPradeep/mdread/archive/refs/tags/v0.1.0.tar.gz \
  -o /tmp/mdread-v0.1.0.tar.gz
shasum -a 256 /tmp/mdread-v0.1.0.tar.gz
```

Create a separate directory alongside the mdread source checkout:

```bash
cd /path/to
mkdir -p homebrew-tap/Formula
cd homebrew-tap
```

Its layout is:

```text
homebrew-tap/
└── Formula/
    └── mdread.rb
```

Save the following as `Formula/mdread.rb`, replacing
`REPLACE_WITH_RELEASE_SHA256` with the 64-character checksum from above:

```ruby
class Mdread < Formula
  desc "Zero-server offline Markdown and Mermaid reader"
  homepage "https://github.com/AakashPradeep/mdread"
  url "https://github.com/AakashPradeep/mdread/archive/refs/tags/v0.1.0.tar.gz"
  sha256 "REPLACE_WITH_RELEASE_SHA256"
  license "Apache-2.0"

  depends_on "python@3.12"

  def install
    libexec.install "src", "README.md", "LICENSE", "NOTICE"

    (bin/"mdread").write <<~EOS
      #!/bin/bash
      export PYTHONPATH="#{libexec}/src"
      exec "#{Formula["python@3.12"].opt_bin}/python3.12" -m mdread "$@"
    EOS
  end

  test do
    (testpath/"sample.md").write "# Homebrew test\n\nOffline Markdown works.\n"
    system bin/"mdread", testpath/"sample.md",
           "--output", testpath/"sample.html", "--no-open"
    assert_path_exists testpath/"sample.html"
    assert_match "Homebrew test", (testpath/"sample.html").read
  end
end
```

Publish the new tap repository from the `homebrew-tap` directory:

```bash
git init -b main
git add Formula/mdread.rb
git commit -m "Add mdread 0.1.0 formula"
gh repo create AakashPradeep/homebrew-tap --public --source=. --remote=origin --push
```

Install and verify the published formula:

```bash
brew tap AakashPradeep/tap
brew install --build-from-source AakashPradeep/tap/mdread
brew test AakashPradeep/tap/mdread
mdread --help
```

For future releases, publish a new version tag, update the formula's archive URL
and checksum, commit and push the tap changes, and verify the new installation.
Users can then run `brew update` and `brew upgrade AakashPradeep/tap/mdread`.
See the [Homebrew tap guide](https://docs.brew.sh/How-to-Create-and-Maintain-a-Tap)
for more details.

## Validation

The Python suite checks exports, input validation, Q&A invocation and standalone
installation. Browser tests use bundled fixtures and block network requests;
they cover Markdown and Mermaid rendering, reader controls, file opening,
PDF output and untrusted HTML. They do not require documents outside this repo.
Q&A tests mock Copilot; a live account is not needed for the test suite.

## License and attribution

The original mdread code and documentation are licensed under the
[Apache License 2.0](LICENSE). See [NOTICE](NOTICE) for attribution.
Bundled libraries retain their upstream licenses; they are not relicensed as
mdread code. Complete collected notices are in
[src/mdread/vendor/THIRD-PARTY-NOTICES.txt](src/mdread/vendor/THIRD-PARTY-NOTICES.txt).
Exported HTML includes these notices, and the installer preserves them.

No Adobe copyright notice was found in the authored files or collected upstream
license files during release preparation. Mermaid's upstream bundle contains
an `@adobe/jsonschema2md` entry in its own development-dependency metadata;
that entry is not a runtime dependency or a copyright claim over mdread.
File inspection cannot establish ownership or employment-related rights in
original contributions. Contributors must have the right to submit their work.
