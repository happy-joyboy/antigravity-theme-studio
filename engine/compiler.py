#!/usr/bin/env python3
"""Universal compiler and validator for Antigravity Theme Studio packs."""

from __future__ import annotations

import base64
import hashlib
import json
import os
import random
import shutil
import subprocess
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

THEMES_ROOT = Path(os.environ.get("THEMES_ROOT", str(Path.home() / "themes")))
STUDIO_ROOT = Path(os.environ.get("THEME_STUDIO_ROOT", str(Path(__file__).resolve().parent.parent)))
STUDIO_DIST = STUDIO_ROOT / "studio" / "dist"
PLUGINS_DIR = Path.home() / ".gemini" / "config" / "plugins"
STUDIO_PLUGIN_DIR = PLUGINS_DIR / "theme-studio"
NODE_BIN = "/home/luffy/.local/bin/node"

IMG_EXTS = {".png", ".jpg", ".jpeg", ".webp"}
MASCOT_EXTS = {".png", ".webp"}

DEFAULT_TOGGLES = {
    "activeVariant": "default",
    "effectOverlay": "rain45",
    "rainSpeed": "medium",
    "rainDensity": "medium",
    "rainOpacity": 0.45,
    "crtScanlines": True,
    "mascotEnabled": False,
    "mascotFile": "",
    "mascotPosition": "right",
    "mascotOffsetX": 24,
    "mascotOffsetY": 160,
    "mascotScale": 1.0,
    "chatBackdrop": "apartment",
    "homeWallpaper": "official",
    "homeOpacity": 0.88,
    "backgroundMode": "variant",
    "galleryIndex": 0,
    "roundRobin": False,
    "homeBannerText": "",
}

SPEED_MAP = {
    "slow": (10.5, 16.0, 23.0),
    "medium": (6.2, 9.8, 14.2),
    "fast": (3.6, 5.7, 8.5),
}

DENSITY_MAP = {
    "light": (8, 12, 14),
    "medium": (18, 26, 32),
    "heavy": (32, 46, 58),
}


def hex_to_rgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    h = h[:6]
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def relative_luminance(h: str) -> float:
    def chan(v: int) -> float:
        s = v / 255.0
        return s / 12.92 if s <= 0.03928 else ((s + 0.055) / 1.055) ** 2.4

    r, g, b = hex_to_rgb(h)
    return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b)


def contrast_ratio(c1: str, c2: str) -> float:
    l1 = relative_luminance(c1)
    l2 = relative_luminance(c2)
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


def compute_contrast_report(palette: dict) -> dict:
    s = palette["seeds"]
    syn = palette.get("syntax", {})
    bg = s["background"]
    card = s["card"]
    return {
        "bodyBg": round(contrast_ratio(s["foreground"], bg), 2),
        "bodyCard": round(contrast_ratio(s["foreground"], card), 2),
        "primaryBtn": round(contrast_ratio(s["primaryForeground"], s["primary"]), 2),
        "codeBg": round(contrast_ratio(s["codeForeground"], bg), 2),
        "linkBg": round(contrast_ratio(s["link"], bg), 2),
        "commentBg": round(contrast_ratio(syn.get("comment", s["foreground"]), bg), 2),
    }


def atomic_write_text(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.parent / f".{path.name}.tmp"
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)


def sync_regular_file(src: Path, dst: Path) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    if dst.is_symlink():
        dst.unlink()
    tmp = dst.parent / f".{dst.name}.tmp"
    shutil.copy2(src, tmp)
    os.replace(tmp, dst)


def validate_svg(path: Path) -> None:
    size = path.stat().st_size
    if size > 512 * 1024:
        raise ValueError(f"SVG exceeds 512 KiB limit: {path} ({size} bytes)")
    text = path.read_text(encoding="utf-8")
    if "<!DOCTYPE" in text.upper():
        raise ValueError(f"SVG must not contain DOCTYPE: {path}")
    root = ET.fromstring(text)
    if root.tag != "{http://www.w3.org/2000/svg}svg":
        raise ValueError(f"Invalid SVG root namespace: {path}")


def write_hashed_svg(assets_dir: Path, prefix: str, content: str) -> str:
    digest = hashlib.sha256(content.encode("utf-8")).hexdigest()[:8]
    fname = f"{prefix}-{digest}.svg"
    out = assets_dir / fname
    tmp = assets_dir / f".{fname}.tmp"
    tmp.write_text(content, encoding="utf-8")
    try:
        validate_svg(tmp)
    except Exception:
        tmp.unlink(missing_ok=True)
        raise
    os.replace(tmp, out)
    return fname


def cleanup_stale(assets_dir: Path, pattern: str, keep_name: str | None) -> None:
    for old in assets_dir.glob(pattern):
        if keep_name is None or old.name != keep_name:
            try:
                old.unlink()
            except FileNotFoundError:
                pass


def load_toggles(pack_dir: Path) -> dict:
    data = dict(DEFAULT_TOGGLES)
    tp = pack_dir / "toggles.json"
    if tp.exists():
        loaded = json.loads(tp.read_text(encoding="utf-8"))
        if isinstance(loaded, dict):
            data.update(loaded)
    if data["effectOverlay"] not in ("none", "rain45", "snow", "dust"):
        data["effectOverlay"] = "rain45"
    data["rainSpeed"] = data["rainSpeed"] if data["rainSpeed"] in SPEED_MAP else "medium"
    data["rainDensity"] = data["rainDensity"] if data["rainDensity"] in DENSITY_MAP else "medium"
    data["rainOpacity"] = max(0.1, min(0.9, float(data.get("rainOpacity", 0.45))))
    data["crtScanlines"] = bool(data.get("crtScanlines", True))
    data["mascotEnabled"] = bool(data.get("mascotEnabled", False))
    data["mascotPosition"] = "left" if data.get("mascotPosition") == "left" else "right"
    data["mascotOffsetX"] = max(0, min(240, int(round(float(data.get("mascotOffsetX", 24))))))
    data["mascotOffsetY"] = max(0, min(500, int(round(float(data.get("mascotOffsetY", 160))))))
    data["mascotScale"] = max(0.5, min(1.5, float(data.get("mascotScale", 1.0))))
    data["chatBackdrop"] = "none" if data.get("chatBackdrop") == "none" else "apartment"
    data["homeWallpaper"] = (
        data["homeWallpaper"] if data.get("homeWallpaper") in ("official", "ascii", "none") else "official"
    )
    data["homeOpacity"] = max(0.1, min(1.0, float(data.get("homeOpacity", 0.88))))
    data["backgroundMode"] = "gallery" if data.get("backgroundMode") == "gallery" else "variant"
    data["galleryIndex"] = max(0, int(data.get("galleryIndex", 0)))
    data["roundRobin"] = bool(data.get("roundRobin", False))
    data["homeBannerText"] = str(data.get("homeBannerText", "") or "")[:64]
    return data


def list_images(folder: Path, exts: set[str]) -> list[Path]:
    if not folder.exists():
        return []
    return sorted(p for p in folder.iterdir() if p.is_file() and p.suffix.lower() in exts)


def compress_backdrop_uri(pack_dir: Path, src: Path) -> str | None:
    cache_dir = pack_dir / "backgrounds" / ".cache"
    try:
        cache_dir.mkdir(parents=True, exist_ok=True)
        stat = src.stat()
        key = hashlib.sha256(f"{src.name}:{stat.st_size}:{stat.st_mtime_ns}".encode("utf-8")).hexdigest()[:12]
        cached = cache_dir / f"{key}.jpg"
        if not cached.exists():
            subprocess.check_call(
                [
                    "ffmpeg", "-y", "-v", "error",
                    "-i", str(src),
                    "-vf", "scale=960:-1",
                    "-q:v", "8",
                    "-frames:v", "1",
                    str(cached),
                ],
                timeout=10,
            )
        b64 = base64.b64encode(cached.read_bytes()).decode("ascii")
        return f"data:image/jpeg;base64,{b64}"
    except Exception:
        return None


def _tile_defs_and_uses(
    tile_id: str,
    seed: int,
    count: int,
    glyphs: list[str],
    fill: str,
    font_size: int,
    opacity_range: tuple[float, float],
    tile_size: int = 800,
) -> tuple[str, str]:
    rng = random.Random(seed)
    items = []
    for _ in range(count):
        x = rng.uniform(0, tile_size)
        y = rng.uniform(0, tile_size)
        g = rng.choice(glyphs).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        op = rng.uniform(*opacity_range)
        items.append(f'<text x="{x:.0f}" y="{y:.0f}" fill-opacity="{op:.2f}">{g}</text>')
    def_svg = (
        f'<g id="{tile_id}" fill="{fill}" '
        f'font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" '
        f'font-size="{font_size}">{"".join(items)}</g>'
    )
    uses = "".join(
        f'<use href="#{tile_id}" x="{gx * tile_size}" y="{gy * tile_size}"/>'
        for gx in (0, 1, 2)
        for gy in (-1, 0, 1)
    )
    return def_svg, uses


def build_effect_svg(
    toggles: dict,
    palette: dict,
    is_home: bool = False,
    backdrop_uri: str | None = None,
) -> str:
    seeds = palette["seeds"]
    bg = seeds["background"]
    primary = seeds["primary"]
    link = seeds["link"]
    accent = seeds["warning"]
    is_light = palette.get("mode", "dark").lower() == "light"
    effect = toggles["effectOverlay"]
    dur_fast, dur_mid, dur_slow = SPEED_MAP[toggles["rainSpeed"]]
    cnt_fg, cnt_mid, cnt_bg = DENSITY_MAP[toggles["rainDensity"]]
    op = min(0.9, toggles["rainOpacity"] + (0.15 if is_home else 0.0))

    rs = palette.get("rainStyle", {})
    fg_fill = rs.get("fgFill", link)
    mid_fill = rs.get("midFill", primary)
    bg_fill = rs.get("bgFill", "#64748b" if is_light else "#93c5fd")
    backdrop_op = rs.get("backdropOpacity", 0.18 if is_light else 0.26)
    scan_op = rs.get("scanlineOpacity", 0.18 if is_light else 0.48)
    scan_color = "#1c2422" if is_light else "#000000"

    banner = str(toggles.get("homeBannerText", "") or "").strip()
    banner_line = (
        banner.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        if banner
        else rs.get("vhsLine1", f"{palette.get('label', 'THEME').upper()}")
    )

    defs_extra = ""
    layers_svg = ""
    keyframes = ""
    if effect == "rain45":
        fg_d, fg_u = _tile_defs_and_uses("tFg", 1998, cnt_fg, ["/", "/", "//", "/'", "╱"], fg_fill, 18, (0.5, 0.92))
        mid_d, mid_u = _tile_defs_and_uses("tMid", 1999, cnt_mid, ["/", "'", ".", ":"], mid_fill, 14, (0.28, 0.62))
        bg_d, bg_u = _tile_defs_and_uses("tBg", 2000, cnt_bg, [".", "'", "/", "`"], bg_fill, 11, (0.14, 0.36))
        defs_extra = f"\n    {bg_d}\n    {mid_d}\n    {fg_d}"
        keyframes = "@keyframes drift { from { transform: translate(0px, 0px); } to { transform: translate(-800px, 800px); } }"
        layers_svg = (
            f'<g opacity="{op:.2f}">'
            f'<g class="fx fx-bg">{bg_u}</g>'
            f'<g class="fx fx-mid">{mid_u}</g>'
            f'<g class="fx fx-fg">{fg_u}</g>'
            f'</g>'
        )
    elif effect == "snow":
        fg_d, fg_u = _tile_defs_and_uses("tFg", 2101, cnt_fg, ["*", "·", "❄", "•"], fg_fill, 14, (0.45, 0.85))
        mid_d, mid_u = _tile_defs_and_uses("tMid", 2102, cnt_mid, ["·", "*", "."], mid_fill, 11, (0.25, 0.55))
        bg_d, bg_u = _tile_defs_and_uses("tBg", 2103, cnt_bg, [".", "·"], bg_fill, 9, (0.15, 0.35))
        defs_extra = f"\n    {bg_d}\n    {mid_d}\n    {fg_d}"
        keyframes = "@keyframes drift { from { transform: translate(0px, 0px); } to { transform: translate(-200px, 800px); } }"
        layers_svg = (
            f'<g opacity="{op:.2f}">'
            f'<g class="fx fx-bg">{bg_u}</g>'
            f'<g class="fx fx-mid">{mid_u}</g>'
            f'<g class="fx fx-fg">{fg_u}</g>'
            f'</g>'
        )
    elif effect == "dust":
        fg_d, fg_u = _tile_defs_and_uses("tFg", 2201, max(6, cnt_fg // 2), ["·", "•", "+"], primary, 12, (0.25, 0.55))
        mid_d, mid_u = _tile_defs_and_uses("tMid", 2202, max(8, cnt_mid // 2), [".", "·"], accent, 10, (0.18, 0.42))
        defs_extra = f"\n    {mid_d}\n    {fg_d}"
        keyframes = "@keyframes drift { from { transform: translate(0px, 0px); } to { transform: translate(200px, -800px); } }"
        layers_svg = (
            f'<g opacity="{op:.2f}">'
            f'<g class="fx fx-bg">{mid_u}</g>'
            f'<g class="fx fx-mid">{fg_u}</g>'
            f'</g>'
        )

    backdrop_svg = (
        f'\n  <image href="{backdrop_uri}" width="1600" height="900" preserveAspectRatio="xMidYMid slice" opacity="{backdrop_op:.2f}"/>'
        if (not is_home and backdrop_uri)
        else ""
    )

    scan_def = ""
    scan_rect = ""
    if toggles["crtScanlines"]:
        scan_def = f'\n    <pattern id="crtScan" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="{scan_color}" fill-opacity="0.22"/></pattern>'
        scan_rect = f'<rect width="1600" height="900" fill="url(#crtScan)" opacity="{scan_op:.2f}"/>'

    banner_svg = ""
    if is_home:
        banner_svg = (
            f'\n  <text x="58" y="88" fill="{fg_fill}" fill-opacity="0.72" '
            f'font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" '
            f'font-size="16" letter-spacing="3">{banner_line}</text>'
        )

    style_block = f"""
    {keyframes}
    .fx {{ animation-name: drift; animation-timing-function: linear; animation-iteration-count: infinite; will-change: transform; }}
    .fx-fg {{ animation-duration: {dur_fast:.2f}s; }}
    .fx-mid {{ animation-duration: {dur_mid:.2f}s; }}
    .fx-bg {{ animation-duration: {dur_slow:.2f}s; }}
    @media (prefers-reduced-motion: reduce) {{ .fx {{ animation: none !important; }} }}""" if keyframes else ""

    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
  <style>{style_block}
  </style>
  <defs>
    <radialGradient id="g1" cx="22%" cy="14%" r="60%">
      <stop offset="0%" stop-color="{primary}" stop-opacity="0.20"/>
      <stop offset="100%" stop-color="{bg}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="g2" cx="84%" cy="76%" r="52%">
      <stop offset="0%" stop-color="{link}" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="{bg}" stop-opacity="0"/>
    </radialGradient>{scan_def}{defs_extra}
  </defs>
  <rect width="1600" height="900" fill="{bg}"/>{backdrop_svg}
  <rect width="1600" height="900" fill="url(#g1)"/>
  <rect width="1600" height="900" fill="url(#g2)"/>{banner_svg}
  {layers_svg}
  {scan_rect}
</svg>
"""


def build_mascot_svg(toggles: dict, mascot_src: Path) -> str:
    ext = mascot_src.suffix.lower()
    mime = "image/webp" if ext == ".webp" else "image/png"
    b64 = base64.b64encode(mascot_src.read_bytes()).decode("ascii")
    pos = toggles["mascotPosition"]
    ox = toggles["mascotOffsetX"]
    oy = toggles["mascotOffsetY"]
    scale = toggles["mascotScale"]
    x_pct = "100%" if pos == "right" else "0%"
    tx = -ox if pos == "right" else ox
    img_x = -66 if pos == "right" else 0
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
  <svg x="{x_pct}" y="100%" width="1" height="1" overflow="visible">
    <g transform="translate({tx}, {-oy}) scale({scale:.2f})">
      <image href="data:{mime};base64,{b64}" x="{img_x}" y="-140" width="66" height="140" preserveAspectRatio="xMidYMax meet" style="image-rendering: pixelated;"/>
    </g>
  </svg>
</svg>
"""


def build_pack_logo(label: str, bg: str, accent: str) -> str:
    initials = "".join(w[0] for w in label.split()[:2]).upper()[:2] or "TS"
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <rect x="12" y="12" width="104" height="104" rx="22" fill="{bg}" stroke="{accent}" stroke-width="5"/>
  <text x="64" y="79" text-anchor="middle" fill="{accent}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="42" font-weight="700">{initials}</text>
</svg>
"""


def build_studio_logo() -> str:
    return """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <rect x="12" y="12" width="104" height="104" rx="24" fill="#0d1117" stroke="#60a5fa" stroke-width="4"/>
  <circle cx="48" cy="48" r="14" fill="#4fc3f7"/>
  <circle cx="80" cy="48" r="14" fill="#f25c54"/>
  <circle cx="48" cy="80" r="14" fill="#0f766e"/>
  <circle cx="80" cy="80" r="14" fill="#fbbf24"/>
</svg>
"""


def compile_pack(pack_slug: str, theme_only: bool = False, export_dir: Path | None = None) -> dict:
    pack_dir = THEMES_ROOT / pack_slug
    if not pack_dir.exists():
        raise FileNotFoundError(f"Pack not found: {pack_dir}")

    # Delegate cleanly to a pack's custom generator when present and rebuilding live
    custom_build = pack_dir / "generator" / "build.py"
    if custom_build.exists() and theme_only and export_dir is None:
        out = subprocess.check_output(["python3", str(custom_build), "--theme-only"], text=True, timeout=20)
        return json.loads(out)

    toggles = load_toggles(pack_dir)
    pack_meta_path = pack_dir / "pack.json"
    pack_meta = (
        json.loads(pack_meta_path.read_text(encoding="utf-8"))
        if pack_meta_path.exists()
        else {"name": pack_slug, "displayName": pack_slug.replace("-", " ").title(), "version": "0.1.0"}
    )

    out_dir = export_dir if export_dir is not None else (PLUGINS_DIR / pack_slug)
    assets_dir = out_dir / "assets"
    themes_dir = out_dir / "themes"
    assets_dir.mkdir(parents=True, exist_ok=True)
    themes_dir.mkdir(parents=True, exist_ok=True)

    # Resolve gallery image if in gallery mode
    gallery = list_images(pack_dir / "backgrounds", IMG_EXTS)
    gallery_home_name = None
    gallery_backdrop_uri = None
    if toggles["backgroundMode"] == "gallery" and gallery:
        img = gallery[toggles["galleryIndex"] % len(gallery)]
        if toggles["chatBackdrop"] == "apartment":
            gallery_backdrop_uri = compress_backdrop_uri(pack_dir, img)
        g_hash = hashlib.sha256(img.read_bytes()).hexdigest()[:8]
        gallery_home_name = f"gallery-home-{g_hash}{img.suffix.lower()}"
        g_dst = assets_dir / gallery_home_name
        if not g_dst.exists():
            sync_regular_file(img, g_dst)

    # Resolve mascot sprite
    mascots = list_images(pack_dir / "mascots", MASCOT_EXTS)
    mascot_src = None
    if toggles["mascotEnabled"] and mascots:
        chosen = next((m for m in mascots if m.name == toggles.get("mascotFile")), mascots[0])
        mascot_src = chosen

    themes_src = pack_dir / "themes"
    variant_dirs = sorted(p for p in themes_src.iterdir() if p.is_dir() and (p / "palette.json").exists()) if themes_src.exists() else []
    built = {}
    first_palette = None

    for vdir in variant_dirs:
        vname = vdir.name
        palette = json.loads((vdir / "palette.json").read_text(encoding="utf-8"))
        if first_palette is None:
            first_palette = palette
        contrast = compute_contrast_report(palette)

        backdrop_uri = None
        if toggles["chatBackdrop"] == "apartment":
            if gallery_backdrop_uri:
                backdrop_uri = gallery_backdrop_uri
            else:
                vbg = vdir / "official-chat-bg.jpg"
                if vbg.exists():
                    backdrop_uri = f"data:image/jpeg;base64,{base64.b64encode(vbg.read_bytes()).decode('ascii')}"

        chat_svg = build_effect_svg(toggles, palette, is_home=False, backdrop_uri=backdrop_uri)
        chat_name = write_hashed_svg(assets_dir, f"{vname}-chat", chat_svg)

        home_ascii_svg = build_effect_svg(toggles, palette, is_home=True)
        home_ascii_name = write_hashed_svg(assets_dir, f"{vname}-home-ascii", home_ascii_svg)

        official_home = next((vdir / f"official-home{e}" for e in (".png", ".jpg", ".jpeg", ".webp") if (vdir / f"official-home{e}").exists()), None)
        official_name = f"{vname}-home{official_home.suffix.lower()}" if official_home else None
        if official_home and official_name and (not theme_only or export_dir is not None):
            sync_regular_file(official_home, assets_dir / official_name)

        wallpapers: dict = {
            "chat": {"src": f"assets/{chat_name}", "rendering": "auto", "opacity": 1}
        }
        if toggles["homeWallpaper"] == "official":
            if gallery_home_name and (assets_dir / gallery_home_name).exists():
                wallpapers["home"] = {"src": f"assets/{gallery_home_name}", "rendering": "auto", "opacity": toggles["homeOpacity"]}
            elif official_name and (assets_dir / official_name).exists():
                wallpapers["home"] = {"src": f"assets/{official_name}", "rendering": "auto", "opacity": toggles["homeOpacity"]}
        elif toggles["homeWallpaper"] == "ascii":
            wallpapers["home"] = {"src": f"assets/{home_ascii_name}", "rendering": "auto", "opacity": toggles["homeOpacity"]}

        mascot_name = None
        if mascot_src is not None:
            mascot_svg = build_mascot_svg(toggles, mascot_src)
            mascot_name = write_hashed_svg(assets_dir, f"{vname}-mascot", mascot_svg)
            wallpapers["chatColumn"] = {"src": f"assets/{mascot_name}", "rendering": "pixelated", "opacity": 1}

        theme_json = {
            "id": palette["id"],
            "label": palette["label"],
            "mode": palette["mode"],
            "seeds": palette["seeds"],
            "syntax": palette.get("syntax", {}),
            "wallpapers": wallpapers,
        }
        theme_out = themes_dir / f"{palette['id']}.json"
        atomic_write_text(theme_out, json.dumps(theme_json, indent=2) + "\n")

        cleanup_stale(assets_dir, f"{vname}-chat*.svg", chat_name)
        cleanup_stale(assets_dir, f"{vname}-home-ascii*.svg", home_ascii_name)
        cleanup_stale(assets_dir, f"{vname}-mascot*.svg", mascot_name)

        built[vname] = {"themeFile": str(theme_out), "contrast": contrast}

    cleanup_stale(assets_dir, "gallery-home-*", gallery_home_name)

    if not theme_only or export_dir is not None:
        logo_path = assets_dir / "logo.svg"
        if first_palette:
            atomic_write_text(
                logo_path,
                build_pack_logo(
                    pack_meta.get("displayName", pack_slug),
                    first_palette["seeds"]["background"],
                    first_palette["seeds"]["primary"],
                ),
            )
            validate_svg(logo_path)
        plugin_json = {
            "name": pack_meta.get("name", pack_slug),
            "displayName": pack_meta.get("displayName", pack_slug),
            "description": pack_meta.get("description", f"Custom theme pack built with Antigravity Theme Studio."),
            "logo": "assets/logo.svg",
            "version": pack_meta.get("version", "0.1.0"),
        }
        atomic_write_text(out_dir / "plugin.json", json.dumps(plugin_json, indent=2) + "\n")

    return {"ok": True, "pack": pack_slug, "outDir": str(out_dir), "variants": built, "toggles": toggles}


def install_studio() -> dict:
    assets_dir = STUDIO_PLUGIN_DIR / "assets"
    studio_dir = STUDIO_PLUGIN_DIR / "studio"
    assets_dir.mkdir(parents=True, exist_ok=True)
    studio_dir.mkdir(parents=True, exist_ok=True)

    logo_path = assets_dir / "logo.svg"
    atomic_write_text(logo_path, build_studio_logo())
    validate_svg(logo_path)

    plugin_json = {
        "name": "theme-studio",
        "displayName": "Theme Studio",
        "description": "General-purpose Antigravity Theme Studio: build palettes with live WCAG checks, upload backgrounds/mascots/audio, animate SVG effects, rotate round-robin on new chat, and export theme plugins.",
        "logo": "assets/logo.svg",
        "version": "0.1.0",
        "suggestedPrompts": [
            "Open Theme Studio to create a new Antigravity theme pack",
            "Edit the Rain98 palette or upload custom backgrounds in Theme Studio",
            "Export my custom theme pack as a standalone Antigravity plugin",
        ],
    }
    atomic_write_text(STUDIO_PLUGIN_DIR / "plugin.json", json.dumps(plugin_json, indent=2) + "\n")

    mcp_config = {
        "mcpServers": {
            "studio": {
                "command": NODE_BIN,
                "args": ["${PLUGIN_ROOT}/studio/server.cjs"],
                "env": {
                    "THEMES_ROOT": str(THEMES_ROOT),
                    "THEME_STUDIO_ROOT": str(STUDIO_ROOT),
                },
            }
        }
    }
    atomic_write_text(STUDIO_PLUGIN_DIR / "mcp_config.json", json.dumps(mcp_config, indent=2) + "\n")

    hooks_json = {
        "theme-studio-round-robin": {
            "SessionStart": [
                {
                    "type": "command",
                    "command": f"python3 {STUDIO_ROOT}/engine/rotate.py",
                    "timeout": 10,
                }
            ]
        }
    }
    atomic_write_text(STUDIO_PLUGIN_DIR / "hooks.json", json.dumps(hooks_json, indent=2) + "\n")

    synced = []
    for fname in ("server.cjs", "ui.html"):
        src = STUDIO_DIST / fname
        if src.exists():
            sync_regular_file(src, studio_dir / fname)
            synced.append(fname)

    return {"ok": True, "pluginDir": str(STUDIO_PLUGIN_DIR), "syncedStudio": synced}


if __name__ == "__main__":
    try:
        args = sys.argv[1:]
        if "--install-studio" in args:
            print(json.dumps(install_studio(), indent=2))
        elif args:
            slug = args[0]
            theme_only = "--theme-only" in args
            export_dir = None
            if "--export" in args:
                idx = args.index("--export")
                export_dir = Path(args[idx + 1])
            print(json.dumps(compile_pack(slug, theme_only=theme_only, export_dir=export_dir), indent=2))
        else:
            raise ValueError("Usage: compiler.py --install-studio | <pack_slug> [--theme-only] [--export <dir>]")
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)
