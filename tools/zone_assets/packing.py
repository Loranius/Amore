"""Формат ресурсів «Зони»: gzip, у ньому заголовок JSON і сирі масиви вершин.
Читає його `src/features/zone/render/assets.ts`."""
import gzip
import json
import struct

import numpy as np


class Packer:
    def __init__(self): self.head, self.blob = [], bytearray()

    def add(self, a): self.blob += b'\0' * (-len(self.blob) % 4); o = len(self.blob); self.blob += a.tobytes(); return o

    def mesh(self, name, pos, nor, uv, lm, tint, idx, stand=None):
        """Позиції й нормалі — уже в осях гри (y угору); тон — до двох, четвертий канал — сяйво."""
        lo, hi = pos.min(0), pos.max(0); span = np.maximum(hi - lo, 1e-3); q = np.zeros((len(pos), 4), '<u2'); q[:, :3] = np.round((pos - lo) / span * 65535)
        nn = np.zeros((len(pos), 4), 'i1'); nn[:, :3] = np.round(nor * 127); idx = np.asarray(idx); add = self.add
        self.head.append(dict(name=name, vertices=len(pos), indices=int(idx.size), low=lo.round(4).tolist(), span=span.round(4).tolist(), position=add(q), normal=add(nn), uv=add(np.round(np.clip(uv, 0, 63.9) * 1024).astype('<u2')), light=add(np.round(np.clip(lm, 0, 1) * 65535).astype('<u2')), color=add(np.round(np.clip(tint * np.array([.5, .5, .5, 1]), 0, 1) * 255).astype('u1')), index=add(idx.astype('<u4' if len(pos) > 65535 else '<u2').ravel())))
        if stand is not None: self.head[-1]['stand'] = add(np.round(stand, 2).astype('<f4'))  # корінь (x, z) і ознака

    def write(self, path, meta):
        meta = json.dumps(dict(meshes=self.head, **meta), separators=(',', ':')).encode(); meta += b' ' * (-(len(meta) + 4) % 4)
        path.write_bytes(gzip.compress(struct.pack('<I', len(meta)) + meta + bytes(self.blob), 9, mtime=0)); return path.stat().st_size
