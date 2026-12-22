#!/usr/bin/env python3
"""Typographic share card: Aaron Pierre Fan Club. Monogram only — no likeness."""
import random

from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1200, 630
BLACK = (7, 7, 8)
CHARCOAL = (20, 20, 22)
GOLD = (198, 161, 91)
GOLD_HI = (236, 216, 164)
GOLD_DEEP = (118, 86, 40)
WHITE = (246, 243, 236)
SILVER = (215, 216, 222)

FONT = "/workspace/.grok/fonts"


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gold_at(t):
    stops = [
        (0.00, (206, 176, 112)),
        (0.16, GOLD_HI),
        (0.40, GOLD),
        (0.52, (168, 128, 64)),
        (0.64, (228, 204, 146)),
        (0.82, GOLD),
        (1.00, GOLD_DEEP),
    ]
    for (t0, c0), (t1, c1) in zip(stops, stops[1:]):
        if t <= t1:
            u = 0 if t1 == t0 else (t - t0) / (t1 - t0)
            return lerp(c0, c1, max(0, min(1, u)))
    return stops[-1][1]


def font(name, size):
    return ImageFont.truetype(f"{FONT}/{name}", size)


def measure(text, face, tracking):
    if text == "":
        return 0
    return sum(face.getlength(ch) for ch in text) + tracking * (len(text) - 1)


def sprite(text, face, tracking, fill="gold"):
    ascent, descent = face.getmetrics()
    pad = 6
    tw = measure(text, face, tracking)
    width = max(1, int(round(tw + pad * 2 + 2)))
    height = int(ascent + descent + pad * 2)
    mask = Image.new("L", (width, height), 0)
    draw = ImageDraw.Draw(mask)
    x = pad
    y = pad - 1
    for ch in text:
        draw.text((x, y), ch, font=face, fill=255)
        x += face.getlength(ch) + tracking
    if fill == "gold":
        out = Image.new("RGBA", (width, height))
        px = out.load()
        mp = mask.load()
        for yy in range(height):
            col = gold_at((yy - pad) / max(ascent + descent - 1, 1))
            for xx in range(width):
                a = mp[xx, yy]
                if a:
                    px[xx, yy] = (*col, a)
    else:
        solid = Image.new("RGBA", (width, height), (*fill, 255))
        out = Image.new("RGBA", (width, height), (0, 0, 0, 0))
        out.paste(solid, mask=mask)
    return out


def paste(base, layer, cx, top):
    x = int(round(cx - layer.width / 2))
    y = int(round(top))
    base.alpha_composite(layer, (x, y))
    return (x, y, x + layer.width, y + layer.height)


def main():
    img = Image.new("RGB", (W, H), BLACK)
    glow = Image.new("L", (W, H), 0)
    ImageDraw.Draw(glow).ellipse((160, 20, 1040, 610), fill=255)
    glow = glow.filter(ImageFilter.GaussianBlur(78))
    img = Image.composite(Image.new("RGB", (W, H), CHARCOAL), img, glow.point(lambda p: int(p * 0.72)))

    vig = Image.new("L", (W, H), 0)
    ImageDraw.Draw(vig).ellipse((-60, -80, W + 60, H + 100), fill=255)
    vig = vig.filter(ImageFilter.GaussianBlur(36))
    inv = vig.point(lambda p: int((255 - p) * 0.62))
    img = Image.composite(Image.new("RGB", (W, H), (0, 0, 0)), img, inv)

    base = img.convert("RGBA")
    draw = ImageDraw.Draw(base)

    draw.rectangle((36, 36, W - 37, H - 37), outline=(*GOLD, 150), width=1)
    draw.rectangle((44, 44, W - 45, H - 45), outline=(*GOLD, 55), width=1)

    def brackets(x0, y0, x1, y1, length=34):
        col = (*GOLD, 230)
        w = 2
        segs = (
            ((x0, y0), (x0 + length, y0)),
            ((x0, y0), (x0, y0 + length)),
            ((x1, y0), (x1 - length, y0)),
            ((x1, y0), (x1, y0 + length)),
            ((x0, y1), (x0 + length, y1)),
            ((x0, y1), (x0, y1 - length)),
            ((x1, y1), (x1 - length, y1)),
            ((x1, y1), (x1, y1 - length)),
        )
        for a, b in segs:
            draw.line((*a, *b), fill=col, width=w)

    brackets(62, 62, W - 63, H - 63)

    mono = sprite("AP", font("Cinzel-Bold.ttf", 132), 34)
    title = sprite("AARON PIERRE", font("Cinzel-Semi.ttf", 68), 12, WHITE)
    sub = sprite("FAN CLUB", font("Cinzel-Regular.ttf", 28), 22)
    tag = sprite("a private circle", font("Cormorant-Italic.ttf", 30), 2, SILVER)

    print(
        "widths",
        {k: v.width for k, v in (("mono", mono), ("title", title), ("sub", sub), ("tag", tag))},
    )

    gap_after_mono = 6
    rule_block = 22
    gap_after_rule = 16
    gap_title_sub = 2
    gap_sub_tagrule = 16
    gap_tag = 12

    block = (
        mono.height
        + gap_after_mono
        + rule_block
        + gap_after_rule
        + title.height
        + gap_title_sub
        + sub.height
        + gap_sub_tagrule
        + 1
        + gap_tag
        + tag.height
    )
    y = (H - block) / 2 - 2
    cx = W / 2

    glow_mask = mono.split()[-1].filter(ImageFilter.GaussianBlur(16))
    glow_layer = Image.new("RGBA", mono.size, (0, 0, 0, 0))
    tint = Image.new("RGBA", mono.size, (*GOLD, 255))
    glow_layer.paste(tint, mask=glow_mask.point(lambda p: int(p * 0.28)))
    paste(base, glow_layer, cx, y + 2)
    boxes = [paste(base, mono, cx, y)]
    y += mono.height + gap_after_mono

    rule_w = int(title.width * 0.72)
    ry = y + rule_block / 2
    draw.line((cx - rule_w / 2, ry, cx - 12, ry), fill=(*GOLD, 220), width=1)
    draw.line((cx + 12, ry, cx + rule_w / 2, ry), fill=(*GOLD, 220), width=1)
    d = 4.5
    draw.polygon(
        [(cx, ry - d), (cx + d, ry), (cx, ry + d), (cx - d, ry)],
        fill=(*GOLD, 235),
    )
    y += rule_block + gap_after_rule

    boxes.append(paste(base, title, cx, y))
    y += title.height + gap_title_sub
    boxes.append(paste(base, sub, cx, y))
    y += sub.height + gap_sub_tagrule

    rw2 = int(sub.width * 0.46)
    draw.line((cx - rw2 / 2, y, cx + rw2 / 2, y), fill=(*SILVER, 130), width=1)
    y += gap_tag
    boxes.append(paste(base, tag, cx, y))

    # Fine grain so the black field is not a dead flat.
    random.seed(11)
    noise = Image.new("L", (W, H), 0)
    npx = noise.load()
    for yy in range(H):
        row = yy & 1
        for xx in range(row, W, 2):
            npx[xx, yy] = random.randint(0, 36)
    grain = Image.merge("RGB", (noise, noise, noise)).convert("RGBA")
    grain.putalpha(noise.point(lambda p: 18 if p else 0))
    base = Image.alpha_composite(base, grain)

    out = base.convert("RGB")
    out.save("/workspace/.grok/og-raw.png", "PNG")
    xs0 = min(b[0] for b in boxes)
    ys0 = min(b[1] for b in boxes)
    xs1 = max(b[2] for b in boxes)
    ys1 = max(b[3] for b in boxes)
    print("content-box", (xs0, ys0, xs1, ys1), "margins", xs0, ys0, W - xs1, H - ys1)


if __name__ == "__main__":
    main()
