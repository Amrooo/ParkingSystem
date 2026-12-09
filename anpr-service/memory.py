"""Plate-design memory: the engine learns instantly from every plate a person confirmed or corrected.

Each sample stores a coarse layout fingerprint of the plate crop (logo, bands, colours, text positions) and its emirate.
When the engine cannot read the emirate name on a new plate, it looks for the most similar confirmed plates.
Also keeps the labelled crops for the nightly retraining of the character model.
"""
import csv
import os
import threading

import cv2
import numpy as np

BASE = os.path.dirname(os.path.abspath(__file__))
MEM_DIR = os.path.join(BASE, 'memory')
TRAIN_DIR = os.path.join(BASE, 'training')


def _hog(gray: np.ndarray, cell: int = 16, bins: int = 9) -> np.ndarray:
    """Histogram of oriented gradients per cell (unsigned orientation), each cell L2-normalised."""
    g = gray.astype(np.float32)
    gx = cv2.Sobel(g, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(g, cv2.CV_32F, 0, 1, ksize=3)
    mag = np.sqrt(gx * gx + gy * gy)
    ang = (np.degrees(np.arctan2(gy, gx)) % 180) / (180 / bins)
    idx = np.minimum(ang.astype(np.int32), bins - 1)
    h, w = gray.shape
    out = np.zeros((h // cell, w // cell, bins), np.float32)
    for b in range(bins):
        m = np.where(idx == b, mag, 0)
        out[..., b] = m[:h // cell * cell, :w // cell * cell].reshape(h // cell, cell, w // cell, cell).sum(axis=(1, 3))
    out /= np.linalg.norm(out, axis=2, keepdims=True) + 1e-6
    return out.ravel()


def fingerprint(crop: np.ndarray) -> np.ndarray:
    """Coarse layout + colour descriptor, L2-normalised (digits blur out at this scale, design remains)."""
    img = cv2.resize(crop, (192, 64), interpolation=cv2.INTER_AREA)
    gray = cv2.equalizeHist(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY))
    hog = _hog(cv2.GaussianBlur(gray, (5, 5), 0))
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    parts = []
    for band in (hsv[:, :64], hsv[:, 64:128], hsv[:, 128:]):    # colour per left / middle / right third
        h = cv2.calcHist([band], [0, 1], None, [12, 4], [0, 180, 0, 256]).ravel()
        parts.append(h / (h.sum() + 1e-6))
    hog = hog / (np.linalg.norm(hog) + 1e-6)
    col = np.concatenate(parts)
    col = col / (np.linalg.norm(col) + 1e-6)
    v = np.concatenate([hog * 0.7, col * 0.3]).astype(np.float32)
    return v / (np.linalg.norm(v) + 1e-6)


class Memory:
    def __init__(self):
        os.makedirs(MEM_DIR, exist_ok=True)
        os.makedirs(os.path.join(TRAIN_DIR, 'crops'), exist_ok=True)
        self.path = os.path.join(MEM_DIR, 'designs.npz')
        self.lock = threading.Lock()
        self.feats = np.zeros((0, 1), np.float32)
        self.labels: list[str] = []
        self.keys: list[str] = []
        if os.path.exists(self.path):
            d = np.load(self.path, allow_pickle=False)
            self.feats, self.labels, self.keys = d['feats'], list(d['labels']), list(d['keys'])

    def __len__(self):
        return len(self.labels)

    def add(self, crop: np.ndarray, emirate: str, code: str, number: str, key: str) -> int:
        f = fingerprint(crop)
        with self.lock:
            if key in self.keys:                       # same photo labelled again: newest label wins
                i = self.keys.index(key)
                self.feats[i], self.labels[i] = f, emirate
            else:
                self.feats = f[None] if len(self) == 0 else np.vstack([self.feats, f[None]])
                self.labels.append(emirate)
                self.keys.append(key)
            tmp = self.path + '.tmp.npz'
            np.savez(tmp, feats=self.feats, labels=np.array(self.labels), keys=np.array(self.keys))
            os.replace(tmp, self.path)
            # Labelled crop for the nightly character-model retraining.
            rel = os.path.join('crops', key[:20] + '.png')
            cv2.imwrite(os.path.join(TRAIN_DIR, rel), crop)
            self._write_label(rel, (code + number).upper(), emirate)
        return len(self)

    @staticmethod
    def _write_label(rel: str, text: str, emirate: str):
        path = os.path.join(TRAIN_DIR, 'labels.csv')
        rows = []
        if os.path.exists(path):
            with open(path, encoding='utf-8') as fh:
                rows = [r for r in csv.DictReader(fh) if r['image_path'] != rel]
        rows.append({'image_path': rel, 'plate_text': text, 'emirate': emirate})
        tmp = path + '.tmp'
        with open(tmp, 'w', encoding='utf-8', newline='') as fh:
            w = csv.DictWriter(fh, fieldnames=['image_path', 'plate_text', 'emirate'])
            w.writeheader()
            w.writerows(rows)
        os.replace(tmp, path)

    def emirate(self, crop: np.ndarray) -> tuple[str, bool]:
        """(emirate, certain) from the most similar confirmed plates, or ('', False)."""
        if len(self) == 0:
            return '', False
        sims = self.feats @ fingerprint(crop)
        order = np.argsort(-sims)[:5]
        near = [(self.labels[i], float(sims[i])) for i in order if sims[i] >= 0.80]
        if not near:
            return '', False
        votes: dict[str, float] = {}
        for lab, s in near:
            votes[lab] = votes.get(lab, 0) + s
        lab = max(votes, key=votes.get)
        same = [s for l, s in near if l == lab]
        certain = len(same) >= 3 and min(same[:3]) >= 0.90 and votes[lab] >= 0.8 * sum(votes.values())
        return lab, certain
