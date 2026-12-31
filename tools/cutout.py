"""Cuts the pictures for common/things/ out of the ones of katahimo/weight-ranking, which were made on white.

    python tools/cutout.py <folder of weight-ranking>/public/img/items

Needs Pillow, NumPy and SciPy. White that is left between legs and spikes is removed, and the white that is mixed
into the pixels of the outline is taken out, so that the pictures have no bright rim on a dark background.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

SOURCE = Path(sys.argv[1])
TARGET = Path(__file__).parent.parent / 'common' / 'things'

# white: pixels whose darkest channel is above this are background, where they touch the outside or fill `least` pixels
# dark: pixels of the thing itself are darker than this; brighter ones near the outline are mixed with white
# light: the thing itself is as bright as the background, so only its outline is trimmed
# legs: box (x0, y0, x1, y1) of the source, the only place where enclosed white is background
# turn: degrees, to lay the thing along the line of its size
PICTURES = {
    'yen1': dict(light=True),
    'ladybug': dict(white=238, least=400, dark=100),
    'ant': dict(white=205, least=6, dark=95),
    'flea': dict(white=205, least=6, dark=75),
    'daphnia': dict(white=236, least=8, dark=215, legs=(0, 60, 100, 170), turn=78),
    'paramecium': dict(white=200, least=100000, dark=180, turn=-47),
}


def background(rgb, alpha, white, least, legs=None):
    outside = alpha < 128
    bright = (rgb.min(axis=2) > white) & ~outside
    parts, n = nd.label(bright | outside, np.ones((3, 3)))
    sizes = nd.sum(bright, parts, range(n + 1))
    touching = np.unique(parts[outside])
    allowed = np.ones_like(bright)
    if legs:
        allowed[:] = False
        allowed[legs[1]:legs[3], legs[0]:legs[2]] = True
    remove = np.isin(parts, touching) | (sizes >= least)[parts]
    return outside | (bright & remove & allowed)


def unmix(rgb, solid, white, dark):
    """Alpha and colour of the outline: each pixel is taken for a mixture of white and the nearest colour further in."""
    core = nd.binary_erosion(solid, iterations=6) | (nd.binary_erosion(solid, iterations=3) & (rgb.min(axis=2) < white - 15)) | (solid & (rgb.min(axis=2) < dark))
    _, (iy, ix) = nd.distance_transform_edt(~core, return_indices=True)
    inner = rgb[iy, ix]
    way = inner - 255.0
    a = ((rgb - 255.0) * way).sum(axis=2) / np.maximum((way**2).sum(axis=2), 1)
    a = np.where(core, 1, np.clip(a, 0, 1))
    band = nd.binary_dilation(solid) & ~core
    colour = np.where(band[..., None], inner, rgb)
    return np.where(solid | band, a, 0), colour


def trim(alpha):
    """A smooth outline, one pixel further in."""
    soft = nd.gaussian_filter((alpha > 128).astype(float), 1.1)
    return np.clip((soft - 0.62) / 0.33, 0, 1)


for source, how in PICTURES.items():
    image = Image.open(SOURCE / f'{source}.webp').convert('RGBA')
    data = np.asarray(image).astype(float)
    rgb, alpha = data[..., :3], data[..., 3]
    if how.get('light'):
        opacity = trim(alpha)
    else:
        solid = ~background(rgb, alpha, how['white'], how['least'], how.get('legs'))
        parts, n = nd.label(solid, np.ones((3, 3)))
        solid = parts == 1 + np.argmax(nd.sum(solid, parts, range(1, n + 1)))  # no crumbs
        opacity, rgb = unmix(rgb, solid, how['white'], how['dark'])
    # turning and shrinking must not mix in the colour of transparent pixels
    _, (iy, ix) = nd.distance_transform_edt(opacity < 0.5, return_indices=True)
    rgb = np.where((opacity < 0.02)[..., None], rgb[iy, ix], rgb)
    layers = np.dstack([rgb * opacity[..., None], opacity * 255])
    if 'turn' in how:
        layers = np.dstack([np.asarray(Image.fromarray(layers[..., k].astype('float32')).rotate(how['turn'], expand=True, resample=Image.BICUBIC)) for k in range(4)])
    opacity = np.clip(layers[..., 3:], 0, 255)
    rgb = np.clip(layers[..., :3] / np.maximum(opacity / 255, 1e-3), 0, 255)
    ys, xs = np.where(opacity[..., 0] > 40)
    out = np.dstack([rgb, opacity])[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    Image.fromarray(np.round(out).astype('uint8'), 'RGBA').save(TARGET / f'{source}.webp', quality=88, exact=True)
