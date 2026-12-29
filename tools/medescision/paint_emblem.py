#!/usr/bin/env python3
"""python3 tools/medescision/paint_emblem.py      (needs numpy, pillow and cairosvg)

Puts the Medescision's emblem on its four panels (both sides, the front apron, the rear) in the V3.2 models, in place.
The emblem is tools/medescision/emblem.svg: two right angles, corner to corner, a harpoon with its rope and a scythe
with its blade. It took the place of the red cross, which is a protected sign. 1 unit in the drawing is 1 mm on the
machine. Run it again after the drawing changes: panels that were already painted only get the new picture.

What it changes in Chassis_Main: the cross's eight red bars and the panels' outer faces go, the panels' edges take the
body's green, and four flat faces with a picture of their own (Mat_Medescision_Emblem) take their place, 5 mm proud.
"""
import io, json, struct
from pathlib import Path
import cairosvg
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
MODELS = HERE.parents[1] / 'client/assets/props/medescision'
W, H = 1024, 512                    # the drawing, its middle at the emblem's middle
MIDDLE = 0.849                      # that middle's height on the sides: clear of the running board, which hides what is under 0.69
OUT = 0.005
NAME = 'Mat_Medescision_Emblem'
# each panel's corners as seen from outside (top left, top right, bottom right, bottom left), and where on it the emblem's middle is (0..1 down), and its size
PANELS = [
    ([(.845, 1.02, .41), (.845, 1.02, -.61), (.845, .62, -.61), (.845, .62, .41)], (1.02 - MIDDLE) / .40, 1),
    ([(-.845, 1.02, -.61), (-.845, 1.02, .41), (-.845, .62, .41), (-.845, .62, -.61)], (1.02 - MIDDLE) / .40, 1),
    ([(.46, 1.0, -1.859), (-.46, 1.0, -1.859), (-.46, .56, -1.859), (.46, .56, -1.859)], .5, 1.2),
    ([(-.33, 1.015, 1.9945), (.33, 1.015, 1.9945), (.33, .679, 1.8165), (-.33, .679, 1.8165)], .5, 1.05),
]
TYPES = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
SIZES = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def read(path):
    raw = path.read_bytes()
    n = struct.unpack('<I', raw[12:16])[0]
    j = json.loads(raw[20:20 + n])
    size = struct.unpack('<I', raw[20 + n:24 + n])[0]
    b = raw[28 + n:28 + n + size]
    views = [b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in j['bufferViews']]
    return j, views


def write(path, j, views):
    out = bytearray()
    for v, data in zip(j['bufferViews'], views):
        out += b'\0' * (-len(out) % 4)
        v['byteOffset'], v['byteLength'] = len(out), len(data)
        out += data
    out += b'\0' * (-len(out) % 4)
    j['buffers'] = [{'byteLength': len(out)}]
    text = json.dumps(j, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    body = struct.pack('<II', len(text), 0x4E4F534A) + text + struct.pack('<II', len(out), 0x004E4942) + bytes(out)
    path.write_bytes(struct.pack('<III', 0x46546C67, 2, 12 + len(body)) + body)


def values(j, views, i):
    a = j['accessors'][i]
    n, t, at = SIZES[a['type']], TYPES[a['componentType']], a.get('byteOffset', 0)
    assert not j['bufferViews'][a['bufferView']].get('byteStride'), 'interleaved: not the model this was written for'
    return np.frombuffer(views[a['bufferView']], t, n * a['count'], at).reshape(a['count'], n).copy()


def add(j, views, data, kind, component, target=None, bounds=False):
    views.append(data.tobytes())
    j['bufferViews'].append({'buffer': 0, **({'target': target} if target else {})})
    j['accessors'].append({'bufferView': len(views) - 1, 'componentType': component, 'count': len(data), 'type': kind,
                           **({'min': data.min(0).tolist(), 'max': data.max(0).tolist()} if bounds else {})})
    return len(j['accessors']) - 1


def faces():
    pos, nor, uv, idx = [], [], [], []
    for corners, down, size in PANELS:
        c = np.array(corners, float)
        right, below = c[1] - c[0], c[3] - c[0]
        n = np.cross(below, right); n /= np.linalg.norm(n)
        w, h = np.linalg.norm(right) * 1000 / W / size, np.linalg.norm(below) * 1000 / H / size
        k = len(pos)
        for p, (u, v) in zip(c, [(-.5, -down), (.5, -down), (.5, 1 - down), (-.5, 1 - down)]):
            pos.append(p + n * OUT); nor.append(n); uv.append((.5 + u * w, .5 + v * h))
        idx += [k, k + 3, k + 1, k + 1, k + 3, k + 2]
    return np.array(pos, '<f4'), np.array(nor, '<f4'), np.array(uv, '<f4'), np.array(idx, '<u2').reshape(-1, 1)


def paint(path, width):
    j, views = read(path)
    art = Image.open(io.BytesIO(cairosvg.svg2png(url=str(HERE / 'emblem.svg'), output_width=W * 2))).convert('RGB')
    png = io.BytesIO(); art.resize((width, width // 2), Image.LANCZOS).quantize(128).convert('RGB').quantize(128).save(png, 'PNG', optimize=True)
    old = next((m for m in j['materials'] if m['name'] == NAME), None)
    if old:
        image = j['textures'][old['pbrMetallicRoughness']['baseColorTexture']['index']]['source']
        views[j['images'][image]['bufferView']] = png.getvalue()
        write(path, j, views)
        return
    mesh = j['meshes'][next(n for n in j['nodes'] if n.get('name') == 'Chassis_Main')['mesh']]
    body = mesh['primitives'][0]
    at = body['attributes']
    pos, uv = values(j, views, at['POSITION']), values(j, views, at['TEXCOORD_0'])
    tri = values(j, views, body['indices']).reshape(-1, 3)
    # the atlas is three tiles by three: the bottom row's first is the panels' ivory, its second the cross's red, the top row's first the body's green
    tile = lambda t: (uv[t].mean(1)[:, 0] * 3).astype(int) + 3 * (uv[t].mean(1)[:, 1] * 3).astype(int)
    kind = tile(tri)
    p = pos[tri]
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]
    outer = np.zeros(len(tri), bool)
    for corners, *_ in PANELS:
        c = np.array(corners, float)
        m = np.cross(c[3] - c[0], c[1] - c[0]); m /= np.linalg.norm(m)
        outer |= (kind == 6) & (n @ m > .99) & (np.abs((p.mean(1) - c.mean(0)) @ m) < .02)
    red = kind == 7
    assert red.sum() == 96 and outer.sum() == 16, f'not the model this was written for: {red.sum()} red, {outer.sum()} outer'
    ivory = np.unique(tri[kind == 6])
    uv[ivory, 1] -= 2 / 3
    keep = tri[~(red | outer)].reshape(-1, 1).astype(TYPES[j['accessors'][body['indices']]['componentType']])
    for i, data in ((at['TEXCOORD_0'], uv.astype('<f4')), (body['indices'], keep)):
        a = j['accessors'][i]
        views.append(data.tobytes())
        j['bufferViews'].append({'buffer': 0, 'target': 34963 if i == body['indices'] else 34962})
        a.update(bufferView=len(views) - 1, byteOffset=0, count=len(data))
        a.pop('min', None); a.pop('max', None)
    views.append(png.getvalue()); j['bufferViews'].append({'buffer': 0})
    j['images'].append({'bufferView': len(views) - 1, 'mimeType': 'image/png', 'name': 'Medescision_Emblem'})
    j['samplers'].append({'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071})
    j['textures'].append({'sampler': len(j['samplers']) - 1, 'source': len(j['images']) - 1})
    j['materials'].append({'name': NAME, 'pbrMetallicRoughness': {'baseColorTexture': {'index': len(j['textures']) - 1}, 'metallicFactor': 0.0, 'roughnessFactor': 0.8}})
    P, N, U, I = faces()
    mesh['primitives'].append({'attributes': {'POSITION': add(j, views, P, 'VEC3', 5126, 34962, True), 'NORMAL': add(j, views, N, 'VEC3', 5126, 34962),
                                              'TEXCOORD_0': add(j, views, U, 'VEC2', 5126, 34962)},
                               'indices': add(j, views, I, 'SCALAR', 5123, 34963), 'material': len(j['materials']) - 1})
    drop_unused(j, views)
    write(path, j, views)


def drop_unused(j, views):
    used = sorted({a['bufferView'] for a in j['accessors'] if 'bufferView' in a} | {i['bufferView'] for i in j['images']})
    to = {v: k for k, v in enumerate(used)}
    for q in [*j['accessors'], *j['images']]:
        if 'bufferView' in q: q['bufferView'] = to[q['bufferView']]
    views[:] = [views[v] for v in used]
    j['bufferViews'] = [j['bufferViews'][v] for v in used]


if __name__ == '__main__':
    for name, width in (('medescision-v3.2-master.glb', 1024), ('medescision-v3.2-lod.glb', 512)):
        paint(MODELS / name, width)
        print(name, (MODELS / name).stat().st_size)
