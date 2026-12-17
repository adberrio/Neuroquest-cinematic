"""Copy just the static runtime and its notices to a fresh directory."""

import argparse
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FILES = (".nojekyll", "index.html", "cardboard.html", "cinematic.html", "credits.html", "BRAIN_MODEL_LICENSE.md")
FOLDERS = ("styles", "src", "data", "assets", "vendor", "LICENSES")


def export(target):
    target = target.resolve()
    for name in FOLDERS:
        if target.is_relative_to(ROOT / name):
            raise SystemExit(f"Choose a directory outside {name}.")
    if target.exists() and (not target.is_dir() or any(target.iterdir())):
        raise SystemExit(f"Choose a new or empty output directory. {target} is in use.")
    target.mkdir(parents=True, exist_ok=True)
    for name in FILES:
        shutil.copyfile(ROOT / name, target / name)
    for name in FOLDERS:
        for file in (ROOT / name).rglob("*"):
            if file.is_symlink():
                raise SystemExit(f"Refusing to export a symlink. Check {file}.")
            if not file.is_file() or file.name.startswith("."):
                continue
            output = target / file.relative_to(ROOT)
            output.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(file, output)
    files = [path for path in target.rglob("*") if path.is_file()]
    print(f"Exported {len(files)} files ({sum(f.stat().st_size for f in files):,} bytes) to {target}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", nargs="?", type=Path, default=ROOT / "dist")
    export(parser.parse_args().target)
