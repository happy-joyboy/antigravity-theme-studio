#!/usr/bin/env python3
"""SessionStart hook: rotate round-robin backgrounds for Theme Studio packs."""

from __future__ import annotations

import contextlib
import io
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import compiler  # noqa: E402


def main() -> None:
    try:
        sys.stdin.read()
    except Exception:
        pass

    try:
        if compiler.THEMES_ROOT.exists():
            for pack_dir in sorted(compiler.THEMES_ROOT.iterdir()):
                if not pack_dir.is_dir() or pack_dir.name.startswith(".") or pack_dir.name == "theme-studio":
                    continue
                # Skip packs that ship their own custom generator/rotate hook (avoids double-rotation)
                if (pack_dir / "generator" / "rotate.py").exists():
                    continue
                tp = pack_dir / "toggles.json"
                if not tp.exists():
                    continue
                toggles = compiler.load_toggles(pack_dir)
                if not toggles.get("roundRobin"):
                    continue
                gallery = compiler.list_images(pack_dir / "backgrounds", compiler.IMG_EXTS)
                if not gallery:
                    continue
                toggles["galleryIndex"] = (int(toggles.get("galleryIndex", 0)) + 1) % len(gallery)
                toggles["backgroundMode"] = "gallery"
                compiler.atomic_write_text(tp, json.dumps(toggles, indent=2) + "\n")
                with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                    compiler.compile_pack(pack_dir.name, theme_only=True)
    except Exception:
        pass

    print("{}")


if __name__ == "__main__":
    main()
