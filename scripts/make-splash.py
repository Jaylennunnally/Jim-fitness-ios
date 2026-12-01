#!/usr/bin/env python3
"""Build an opaque App Store icon and a matching launch splash from the JIM mark."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
ICON = ROOT / "ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png"
SPLASH_DIR = ROOT / "ios/App/App/Assets.xcassets/Splash.imageset"
SPLASH_FILES = [
    "splash-2732x2732.png",
    "splash-2732x2732-1.png",
    "splash-2732x2732-2.png",
]
NAVY = (10, 17, 40)
MID = (22, 48, 110)
BABY = (142, 203, 255)
FONT = "/usr/share/fonts/truetype/macos/Inter-Bold.ttf"


def flatten_icon():
    image = Image.open(ICON).convert("RGBA")
    flat = Image.new("RGB", image.size, NAVY)
    flat.paste(image, mask=image.getchannel("A"))
    if flat.size != (1024, 1024):
        flat = flat.resize((1024, 1024), Image.Resampling.LANCZOS)
    flat.save(ICON, format="PNG")


def radial(size):
    small = 540
    canvas = Image.new("RGB", (small, small), NAVY)
    pixels = canvas.load()
    cx, cy = small * 0.5, small * 0.40
    reach = small * 0.72
    for y in range(small):
        for x in range(small):
            dist = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5 / reach
            t = dist * dist
            if t > 1:
                t = 1
            pixels[x, y] = tuple(round(MID[i] + (NAVY[i] - MID[i]) * t) for i in range(3))
    return canvas.resize((size, size), Image.Resampling.LANCZOS)


def rounded_mark(size):
    icon = Image.open(ICON).convert("RGBA").resize((size, size), Image.Resampling.LANCZOS)
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=int(size * 0.23), fill=255)
    icon.putalpha(mask)
    return icon


def splash():
    size = 2732
    canvas = radial(size).convert("RGBA")
    mark_size = 820
    mark = rounded_mark(mark_size)
    shadow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    left = (size - mark_size) // 2
    top = int(size * 0.34)
    ImageDraw.Draw(shadow).rounded_rectangle(
        (left, top + 18, left + mark_size, top + mark_size + 18),
        radius=int(mark_size * 0.23),
        fill=(0, 0, 0, 110),
    )
    canvas.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(28)))
    canvas.alpha_composite(mark, (left, top))
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.truetype(FONT, 72)
    text = "STAY LOCKED IN"
    # Draw letter-spaced by character so it matches the web splash tracking.
    gap = 10
    widths = [font.getlength(ch) for ch in text]
    total = sum(widths) + gap * (len(text) - 1)
    x = (size - total) / 2
    y = top + mark_size + 78
    for ch, width in zip(text, widths):
        draw.text((x, y), ch, font=font, fill=BABY)
        x += width + gap
    flat = Image.new("RGB", canvas.size, NAVY)
    flat.paste(canvas, mask=canvas.getchannel("A"))
    for name in SPLASH_FILES:
        flat.save(SPLASH_DIR / name, format="PNG")


if __name__ == "__main__":
    flatten_icon()
    splash()
    print(f"Wrote {ICON.name} and {len(SPLASH_FILES)} splash images")
