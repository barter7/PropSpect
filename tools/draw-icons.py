#!/usr/bin/env python3
"""Draws PropSpector's icons (extension/icons/icon16/32/48/128.png) and the store's promo tile.
The mark: the SZN logo with a gold prospector's pickaxe on a light tile. At 16px only the pickaxe fits.
Run from the repository root: python3 tools/draw-icons.py"""
import math
from PIL import Image, ImageDraw, ImageFont

GREEN = (31, 106, 72, 255)
GOLD = (214, 158, 46, 255)
WOOD = (236, 214, 170, 255)
WHITE = (255, 255, 255, 255)
BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
REGULAR = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'


def pickaxe(d, cx, cy, size, angle_deg=-45, handle=WOOD, head=GOLD):
    """A pickaxe centred near (cx, cy), `size` long, handle tilted by angle_deg (screen degrees)."""
    a = math.radians(angle_deg)
    ux, uy = math.cos(a), math.sin(a)           # along the handle, toward the head
    px, py = -uy, ux                            # across the handle
    base = (cx - ux * size * 0.5, cy - uy * size * 0.5)
    top = (cx + ux * size * 0.42, cy + uy * size * 0.42)
    w = max(2, size * 0.12)
    # handle: a thick bar with rounded ends
    hx, hy = px * w / 2, py * w / 2
    d.polygon([(base[0] + hx, base[1] + hy), (top[0] + hx, top[1] + hy), (top[0] - hx, top[1] - hy), (base[0] - hx, base[1] - hy)], fill=handle)
    d.ellipse([base[0] - w / 2, base[1] - w / 2, base[0] + w / 2, base[1] + w / 2], fill=handle)
    # head: a curved blade across the top of the handle, pointed at both ends
    span = size * 0.92                          # tip to tip
    bow = size * 0.20                           # how far the middle sits above the tips
    thick = size * 0.15
    pts_top, pts_bot = [], []
    for i in range(0, 41):
        t = -1 + i / 20                         # -1 .. 1 along the blade
        along = t * span / 2
        lift = bow * (1 - t * t)                # parabola: tips lower than the middle
        half = thick / 2 * (1 - abs(t) ** 1.6)  # tapers to points
        mx = top[0] + px * along + ux * lift
        my = top[1] + py * along + uy * lift
        pts_top.append((mx + ux * half, my + uy * half))
        pts_bot.append((mx - ux * half, my - uy * half))
    d.polygon(pts_top + pts_bot[::-1], fill=head)
    # the eye where the head meets the handle
    e = w * 0.75
    d.ellipse([top[0] - e, top[1] - e, top[0] + e, top[1] + e], fill=head)


TILE = (251, 250, 246, 255)      # off-white, so all four logo colours show
EDGE = (214, 218, 210, 255)
HANDLE_DARK = (110, 78, 44, 255)  # wood that reads on the light tile
LOGO = 'store/source/szn-logo.png'


def icon(size):
    s = size * 8
    img = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    pad = round(s * 0.04)
    d.rounded_rectangle([pad, pad, s - pad, s - pad], radius=round(s * 0.22), fill=TILE,
                        outline=EDGE, width=max(1, round(s * 0.025)))
    if size <= 16:
        # Too small for the SZN logo: the pickaxe alone.
        pickaxe(d, s * 0.46, s * 0.56, s * 0.70, -45, handle=HANDLE_DARK, head=GOLD)
        return img.resize((size, size), Image.LANCZOS)
    pickaxe(d, s * 0.60, s * 0.36, s * 0.42, -45, handle=HANDLE_DARK, head=GOLD)
    # The SZN logo across the lower part of the tile, in front of the pickaxe handle.
    logo = Image.open(LOGO).convert('RGBA')
    lw = round(s * 0.86)
    lh = round(logo.size[1] * lw / logo.size[0])
    logo = logo.resize((lw, lh), Image.LANCZOS)
    img.alpha_composite(logo, (round((s - lw) / 2), round(s * 0.92 - lh)))
    return img.resize((size, size), Image.LANCZOS)


if __name__ == '__main__':
    for size in (16, 32, 48, 128):
        icon(size).save(f'extension/icons/icon{size}.png')
    tile = Image.new('RGB', (440, 280), (246, 245, 241))
    t = ImageDraw.Draw(tile)
    big_icon = icon(128)
    tile.paste(big_icon, (36, 76), big_icon)
    t.text((184, 92), 'PropSpector', font=ImageFont.truetype(BOLD, 34), fill=(23, 32, 27))
    for k, line in enumerate(['Prospect rankings and sold', 'prices on every eBay card', 'listing.']):
        t.text((186, 140 + 20 * k), line, font=ImageFont.truetype(REGULAR, 15), fill=(93, 104, 98))
    tile.save('store/promo-tile-440x280.png')
    print('icons and promo tile drawn')
