#!/usr/bin/env python3
"""
Normalize Act 01 mattress assets (Cloud, Royal, Lux - clean & dirty) to an 85%
tight bounding-box fill ratio with exact center alignment between clean/dirty pairs.
"""

from pathlib import Path
from PIL import Image

MODELS = ("cloud", "royal", "lux")
TARGET_FILL_RATIO = 0.85
UPSCALE_FACTOR = 2


def normalize_pair(products_dir: Path, model: str) -> dict:
    clean_path = products_dir / f"puffy_{model}_45deg_clean.png"
    dirty_path = products_dir / f"puffy_{model}_45deg_dirty.png"

    with Image.open(clean_path) as im_c:
        clean_img = im_c.convert("RGBA")
        clean_img.load()
    with Image.open(dirty_path) as im_d:
        dirty_img = im_d.convert("RGBA")
        dirty_img.load()

    if clean_img.size != dirty_img.size:
        raise ValueError(f"{model}: size mismatch clean={clean_img.size} dirty={dirty_img.size}")

    bbox = clean_img.getbbox()
    if not bbox:
        raise ValueError(f"{model}: empty alpha bounding box in {clean_path.name}")

    x0, y0, x1, y1 = bbox
    bw = x1 - x0
    bh = y1 - y0
    cx = (x0 + x1) / 2.0
    cy = (y0 + y1) / 2.0

    crop_w = bw / TARGET_FILL_RATIO
    crop_h = bh / TARGET_FILL_RATIO

    img_w, img_h = clean_img.size
    left = max(0, round(cx - crop_w / 2.0))
    top = max(0, round(cy - crop_h / 2.0))
    right = min(img_w, round(cx + crop_w / 2.0))
    bottom = min(img_h, round(cy + crop_h / 2.0))

    crop_box = (left, top, right, bottom)
    out_size = ((right - left) * UPSCALE_FACTOR, (bottom - top) * UPSCALE_FACTOR)

    clean_out = clean_img.crop(crop_box).resize(out_size, Image.Resampling.LANCZOS)
    dirty_out = dirty_img.crop(crop_box).resize(out_size, Image.Resampling.LANCZOS)

    for path, out_img in ((clean_path, clean_out), (dirty_path, dirty_out)):
        if path.is_symlink():
            path.unlink()
        out_img.save(path, format="PNG", optimize=True)

    # Verify saved clean bbox & center alignment
    with Image.open(clean_path) as saved_c:
        sb = saved_c.getbbox()
        sw, sh = saved_c.size
        fill_x = (sb[2] - sb[0]) / sw * 100.0
        fill_y = (sb[3] - sb[1]) / sh * 100.0
        scx = (sb[0] + sb[2]) / 2.0
        scy = (sb[1] + sb[3]) / 2.0

    return {
        "model": model,
        "crop_box": crop_box,
        "output_size": out_size,
        "aspect_ratio": round(out_size[0] / out_size[1], 3),
        "fill_pct": (round(fill_x, 2), round(fill_y, 2)),
        "center_offset_px": (round(scx - sw / 2.0, 2), round(scy - sh / 2.0, 2)),
    }


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    products_dir = root / "assets" / "products"
    for model in MODELS:
        res = normalize_pair(products_dir, model)
        print(
            f"[{res['model'].upper()}] size={res['output_size'][0]}x{res['output_size'][1]} "
            f"ratio={res['aspect_ratio']} fill={res['fill_pct'][0]}%x{res['fill_pct'][1]}% "
            f"center_delta={res['center_offset_px']}"
        )


if __name__ == "__main__":
    main()
