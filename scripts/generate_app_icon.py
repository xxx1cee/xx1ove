"""Generate crisp supersampled cream-journal app icons for 小小手账 (Android + Web/iOS)."""
import math
import os
from PIL import Image, ImageDraw

BG_CREAM = (252, 245, 232, 255)      # #FCF5E8
HALO_PEACH = (255, 232, 224, 255)    # #FFE8E0
COCOA = (90, 64, 50, 255)            # #5A4032
BOOK_BODY = (255, 252, 246, 255)     # #FFFCF6
BOOK_SPINE = (255, 227, 141, 255)    # #FFE38D
BOOK_SHADOW = (224, 202, 178, 255)   # #E0CAB2
HEART_CORAL = (255, 152, 138, 255)   # #FF988A
RIBBON_YELLOW = (255, 224, 122, 255) # #FFE07A
WHITE = (255, 255, 255, 255)
DOT_COLOR = (222, 202, 180, 155)


def heart_polygon(cx: float, cy: float, scale: float, steps: int = 120):
    pts = []
    for i in range(steps):
        t = (2.0 * math.pi * i) / steps
        x = 16.0 * (math.sin(t) ** 3)
        y = -(
            13.0 * math.cos(t)
            - 5.0 * math.cos(2.0 * t)
            - 2.0 * math.cos(3.0 * t)
            - math.cos(4.0 * t)
        )
        pts.append((cx + x * scale, cy + y * scale))
    return pts


def draw_icon_canvas(size: int = 1024, include_bg: bool = True, foreground_safe: bool = False) -> Image.Image:
    # Draw at 2x resolution for buttery-smooth anti-aliasing
    S = size * 2
    img = Image.new("RGBA", (S, S), BG_CREAM if include_bg else (0, 0, 0, 0))
    draw = ImageDraw.Draw(img, "RGBA")

    if include_bg:
        # Subtle cream journal dot pattern
        step = int(S * 0.068)
        r = max(2, int(S * 0.0055))
        for y in range(step // 2, S, step):
            for x in range(step // 2, S, step):
                draw.ellipse((x - r, y - r, x + r, y + r), fill=DOT_COLOR)

        # Warm soft pastel circle halo in center
        halo_pad = int(S * 0.12)
        draw.ellipse(
            (halo_pad, halo_pad, S - halo_pad, S - halo_pad),
            fill=HALO_PEACH,
        )

    # Scale book slightly smaller inside adaptive foreground safe zone (66% center)
    k = 0.64 if foreground_safe else 0.78
    cx, cy = S * 0.5, S * 0.49
    bw = S * 0.62 * k
    bh = S * 0.68 * k
    x0 = cx - bw / 2
    y0 = cy - bh / 2
    x1 = cx + bw / 2
    y1 = cy + bh / 2
    radius = int(bw * 0.18)
    stroke = max(6, int(S * 0.028 * k))

    # Bookmark ribbon tail peeking out bottom-right
    rb_x0 = x0 + bw * 0.62
    rb_x1 = x0 + bw * 0.80
    rb_y0 = y1 - bh * 0.08
    rb_y1 = y1 + bh * 0.12
    rb_mid = (rb_x0 + rb_x1) / 2
    rb_notch = rb_y1 - bh * 0.05
    ribbon_pts = [
        (rb_x0, rb_y0),
        (rb_x1, rb_y0),
        (rb_x1, rb_y1),
        (rb_mid, rb_notch),
        (rb_x0, rb_y1),
    ]
    draw.polygon(ribbon_pts, fill=RIBBON_YELLOW)
    draw.line(ribbon_pts + [ribbon_pts[0]], fill=COCOA, width=int(stroke * 0.82), joint="curve")

    # Soft biscuit bottom drop shadow
    sh_off = int(S * 0.028 * k)
    draw.rounded_rectangle(
        (x0, y0 + sh_off, x1, y1 + sh_off),
        radius=radius,
        fill=BOOK_SHADOW,
    )

    # Main notebook rounded cover
    draw.rounded_rectangle(
        (x0, y0, x1, y1),
        radius=radius,
        fill=BOOK_BODY,
        outline=COCOA,
        width=stroke,
    )

    # Left butter-yellow spine band (clipped nicely inside rounded left corners, keeping right cover opaque cream!)
    spine_w = bw * 0.23
    spine_mask = Image.new("L", (S, S), 0)
    sm_draw = ImageDraw.Draw(spine_mask)
    sm_draw.rounded_rectangle(
        (x0 + stroke * 0.4, y0 + stroke * 0.4, x1 - stroke * 0.4, y1 - stroke * 0.4),
        radius=max(4, radius - int(stroke * 0.4)),
        fill=255,
    )
    spine_layer = Image.new("RGBA", (S, S), BOOK_BODY)
    sl_draw = ImageDraw.Draw(spine_layer)
    sl_draw.rectangle((x0, y0, x0 + spine_w, y1), fill=BOOK_SPINE)
    img = Image.composite(spine_layer, img, spine_mask)
    draw = ImageDraw.Draw(img, "RGBA")

    # Re-stroke outer book border + spine divider line cleanly
    draw.rounded_rectangle(
        (x0, y0, x1, y1),
        radius=radius,
        outline=COCOA,
        width=stroke,
    )
    draw.line(
        [(x0 + spine_w, y0 + stroke * 0.5), (x0 + spine_w, y1 - stroke * 0.5)],
        fill=COCOA,
        width=int(stroke * 0.88),
    )

    # Two cute binder loops on the left edge
    for frac in (0.31, 0.69):
        ly = y0 + bh * frac
        lx0 = x0 - bw * 0.08
        lx1 = x0 + bw * 0.09
        lh = stroke * 0.92
        draw.rounded_rectangle(
            (lx0, ly - lh / 2, lx1, ly + lh / 2),
            radius=int(lh / 2),
            fill=COCOA,
        )

    # Plump hand-drawn coral heart centered on the right cover area
    h_cx = x0 + spine_w + (bw - spine_w) * 0.51
    h_cy = cy + bh * 0.01
    h_scale = bw * 0.0145
    pts = heart_polygon(h_cx, h_cy, h_scale)
    draw.polygon(pts, fill=HEART_CORAL)
    draw.line(pts + [pts[0]], fill=COCOA, width=int(stroke * 0.78), joint="curve")

    # Cute white gloss dot on heart upper-left lobe
    gl_r = bw * 0.032
    gl_x = h_cx - bw * 0.085
    gl_y = h_cy - bh * 0.062
    draw.ellipse((gl_x - gl_r, gl_y - gl_r, gl_x + gl_r, gl_y + gl_r), fill=WHITE)

    # Cute mini washi tape strip taped at top-right of notebook
    tape_w = bw * 0.28
    tape_h = bh * 0.075
    tx = x1 - bw * 0.34
    ty = y0 - tape_h * 0.42
    tape_img = Image.new("RGBA", (int(tape_w), int(tape_h)), (255, 164, 149, 215))
    td = ImageDraw.Draw(tape_img)
    stripe_step = max(8, int(tape_h * 0.85))
    for sx in range(-int(tape_h), int(tape_w) + int(tape_h), stripe_step * 2):
        td.polygon(
            [
                (sx, 0),
                (sx + stripe_step, 0),
                (sx + stripe_step - tape_h * 0.6, tape_h),
                (sx - tape_h * 0.6, tape_h),
            ],
            fill=(255, 250, 245, 225),
        )
    tape_rot = tape_img.rotate(-9, expand=True, resample=Image.BICUBIC)
    img.alpha_composite(tape_rot, (int(tx), int(ty)))

    return img.resize((size, size), Image.LANCZOS)


def make_circle_masked(img: Image.Image) -> Image.Image:
    w, h = img.size
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, w - 1, h - 1), fill=255)
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


def main():
    app_root = r"E:\1SoupDaily\Fun\xx1ove\app"
    public_dir = os.path.join(app_root, "public")
    os.makedirs(public_dir, exist_ok=True)

    full_1024 = draw_icon_canvas(1024, include_bg=True, foreground_safe=False)
    fg_1024 = draw_icon_canvas(1024, include_bg=False, foreground_safe=True)

    # Save web/iOS icons
    full_1024.resize((180, 180), Image.LANCZOS).save(os.path.join(public_dir, "apple-touch-icon.png"))
    full_1024.resize((192, 192), Image.LANCZOS).save(os.path.join(public_dir, "icon-192.png"))
    full_1024.resize((512, 512), Image.LANCZOS).save(os.path.join(public_dir, "icon-512.png"))
    print("Saved web/iOS icons in", public_dir)

    res_dir = os.path.join(app_root, "android", "app", "src", "main", "res")
    if os.path.isdir(res_dir):
        legacy_sizes = {
            "mipmap-mdpi": 48,
            "mipmap-hdpi": 72,
            "mipmap-xhdpi": 96,
            "mipmap-xxhdpi": 144,
            "mipmap-xxxhdpi": 192,
        }
        adaptive_sizes = {
            "mipmap-mdpi": 108,
            "mipmap-hdpi": 162,
            "mipmap-xhdpi": 216,
            "mipmap-xxhdpi": 324,
            "mipmap-xxxhdpi": 432,
        }
        for folder, px in legacy_sizes.items():
            target_dir = os.path.join(res_dir, folder)
            os.makedirs(target_dir, exist_ok=True)
            sq = full_1024.resize((px, px), Image.LANCZOS)
            sq.save(os.path.join(target_dir, "ic_launcher.png"))
            make_circle_masked(sq).save(os.path.join(target_dir, "ic_launcher_round.png"))

        for folder, px in adaptive_sizes.items():
            target_dir = os.path.join(res_dir, folder)
            os.makedirs(target_dir, exist_ok=True)
            fg_1024.resize((px, px), Image.LANCZOS).save(
                os.path.join(target_dir, "ic_launcher_foreground.png")
            )

        bg_xml_dir = os.path.join(res_dir, "values")
        os.makedirs(bg_xml_dir, exist_ok=True)
        bg_xml_path = os.path.join(bg_xml_dir, "ic_launcher_background.xml")
        with open(bg_xml_path, "w", encoding="utf-8") as f:
            f.write(
                '<?xml version="1.0" encoding="utf-8"?>\n'
                "<resources>\n"
                '    <color name="ic_launcher_background">#FCF5E8</color>\n'
                "</resources>\n"
            )
        print("Saved all Android mipmap icons in", res_dir)
    else:
        print("Android res dir not created yet:", res_dir)

    # Save iOS 1024x1024 opaque RGB AppIcon & warm cream LaunchScreen Splash PNGs
    ios_assets = os.path.join(app_root, "ios", "App", "App", "Assets.xcassets")
    ios_icon_dir = os.path.join(ios_assets, "AppIcon.appiconset")
    if os.path.isdir(ios_icon_dir):
        opaque_1024 = Image.new("RGB", (1024, 1024), BG_CREAM[:3])
        opaque_1024.paste(full_1024, (0, 0), full_1024)
        opaque_1024.save(os.path.join(ios_icon_dir, "AppIcon-512@2x.png"), format="PNG")
        print("Saved iOS 1024x1024 opaque AppIcon in", ios_icon_dir)

    ios_splash_dir = os.path.join(ios_assets, "Splash.imageset")
    if os.path.isdir(ios_splash_dir):
        splash_px = 1366
        splash = Image.new("RGB", (splash_px, splash_px), BG_CREAM[:3])
        sdraw = ImageDraw.Draw(splash)
        step = 36
        for y in range(step // 2, splash_px, step):
            for x in range(step // 2, splash_px, step):
                sdraw.ellipse((x - 2, y - 2, x + 2, y + 2), fill=(224, 206, 188))
        emblem_sz = 320
        emblem = opaque_1024.resize((emblem_sz, emblem_sz), Image.LANCZOS)
        # Round-mask the emblem gently for the splash center
        emask = Image.new("L", (emblem_sz, emblem_sz), 0)
        ImageDraw.Draw(emask).rounded_rectangle(
            (0, 0, emblem_sz - 1, emblem_sz - 1), radius=72, fill=255
        )
        pos = ((splash_px - emblem_sz) // 2, (splash_px - emblem_sz) // 2)
        splash.paste(emblem, pos, emask)
        for fname in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
            splash.save(os.path.join(ios_splash_dir, fname), format="PNG")
        print("Saved iOS warm cream Splash images in", ios_splash_dir)


if __name__ == "__main__":
    main()
