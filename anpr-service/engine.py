"""
SAAED ANPR engine — UAE + GCC plates.

Pipeline: plate detection (YOLOv9) → crop → two readers:
  * plate OCR (fast-plate-ocr global CCT model) for the plate characters,
  * scene text OCR (RapidOCR) for the printed words (emirate / country / category) and token layout,
then country rules split the code and number, and identify emirate/country and category.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, asdict, field

import os

import cv2
import numpy as np

EMIRATES = {
    'AD': ['ABU DHABI', 'ABUDHABI', 'A.D', 'A D', 'ABU', 'DHABI', 'أبوظبي', 'ابوظبي', 'أبو ظبي'],
    'DXB': ['DUBAI', 'DXB', 'DUB', 'دبي'],
    'SHJ': ['SHARJAH', 'SHJ', 'SHARJA', 'الشارقة'],
    'AJM': ['AJMAN', 'AJM', 'عجمان', 'A J'],
    'RAK': ['RAS AL KHAIMAH', 'RAK', 'R.A.K', 'KHAIMAH', 'رأس الخيمة', 'راس الخيمة'],
    'FUJ': ['FUJAIRAH', 'FUJ', 'الفجيرة'],
    'UAQ': ['UMM AL QUWAIN', 'UAQ', 'U.A.Q', 'QUWAIN', 'أم القيوين', 'ام القيوين'],
}
COUNTRIES = {
    'UAE': ['U.A.E', 'UAE', 'UNITED ARAB EMIRATES', 'الإمارات', 'الامارات'],
    'KSA': ['KSA', 'K.S.A', 'SAUDI', 'السعودية'],
    'QAT': ['QATAR', 'قطر'],
    'KWT': ['KUWAIT', 'الكويت'],
    'BHR': ['BAHRAIN', 'البحرين'],
    'OMN': ['OMAN', 'عمان'],
}
CATEGORIES = {
    'taxi': ['TAXI', 'أجرة', 'اجرة'],
    'export': ['EXPORT', 'تصدير', 'للتصدير'],
    'police': ['POLICE', 'شرطة'],
    'diplomatic': ['DIPLOMATIC', 'C.D', 'CD ', 'C.C', 'هيئة سياسية', 'دبلوماسي'],
    'transport': ['TRANSPORT', 'نقل', 'PUBLIC'],
    'temporary': ['TEMPORARY', 'TEMP', 'مؤقت'],
    'trade': ['TRADE', 'تجربة'],
    'classic': ['CLASSIC', 'كلاسيك'],
}
# Saudi plates use a fixed Latin letter set.
KSA_LETTERS = set('ABJDRSXTEGKLZNHUV')


@dataclass
class Plate:
    country: str = ''          # UAE / KSA / QAT / KWT / BHR / OMN
    emirate: str = ''          # UAE only: AD DXB SHJ AJM RAK FUJ UAQ
    code: str = ''             # UAE code letter(s)/digits, KSA letters, KWT code ...
    number: str = ''
    category: str = 'private'
    confidence: float = 0.0
    emirate_certain: bool = True   # False = emirate not read on the plate, only inferred from the code style
    text: str = ''             # raw plate OCR
    words: list = field(default_factory=list)
    box: list = field(default_factory=list)

    def as_dict(self):
        return asdict(self)


class Engine:
    def __init__(self):
        from fast_plate_ocr import LicensePlateRecognizer
        from open_image_models import LicensePlateDetector
        from rapidocr_onnxruntime import RapidOCR
        from memory import Memory
        self.det = LicensePlateDetector(detection_model='yolo-v9-t-640-license-plate-end2end', conf_thresh=0.25)
        # A retrained SAAED model (promoted only after it beat the previous one) replaces the base model.
        active = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'models', 'active')
        if os.path.exists(os.path.join(active, 'model.onnx')) and os.path.exists(os.path.join(active, 'plate_config.yaml')):
            self.ocr = LicensePlateRecognizer(onnx_model_path=os.path.join(active, 'model.onnx'), plate_config_path=os.path.join(active, 'plate_config.yaml'))
            self.model_version = open(os.path.join(active, 'VERSION')).read().strip() if os.path.exists(os.path.join(active, 'VERSION')) else 'saaed'
        else:
            self.ocr = LicensePlateRecognizer('cct-s-v2-global-model')
            self.model_version = 'base'
        self.txt = RapidOCR()
        self.memory = Memory()
        # Emirate classifier trained nightly on the plates people taught (logo / colours / layout).
        self.emclf = None
        clf = os.path.join(active, 'emirate.onnx')
        if os.path.exists(clf) and os.path.exists(os.path.join(active, 'emirate_classes.json')):
            import json
            import onnxruntime as ort
            self.emclf = (ort.InferenceSession(clf, providers=['CPUExecutionProvider']), json.load(open(os.path.join(active, 'emirate_classes.json'))))

    def _emirate_model(self, crop) -> tuple[str, float]:
        if not self.emclf:
            return '', 0.0
        sess, classes = self.emclf
        x = cv2.cvtColor(cv2.resize(crop, (224, 96), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB).astype(np.float32)[None]
        p = sess.run(None, {sess.get_inputs()[0].name: x})[0][0]
        return classes[int(p.argmax())], float(p.max())

    def learn(self, img: np.ndarray, emirate: str, code: str, number: str, key: str) -> int:
        """A person confirmed / corrected this plate: remember its design now, keep it for retraining."""
        crops = self._plates(img)
        crop = max(crops, key=lambda c: c[2])[0] if crops else img
        return self.memory.add(crop, emirate, code, number, key)

    # ---------- public ----------
    def read(self, img: np.ndarray) -> Plate | None:
        crops = self._plates(img)
        best = None
        for crop, box, dconf in crops:
            p = self._read_crop(crop)
            if not p.number:
                continue
            p.box = box
            p.confidence = round(p.confidence * (0.85 + 0.15 * dconf), 4)
            if not best or p.confidence > best.confidence:
                best = p
        return best

    # ---------- detection ----------
    def _plates(self, img):
        h, w = img.shape[:2]
        out = []
        for d in self.det.predict(img):
            x1, y1, x2, y2 = d.bounding_box.x1, d.bounding_box.y1, d.bounding_box.x2, d.bounding_box.y2
            px, py = int((x2 - x1) * 0.06), int((y2 - y1) * 0.12)
            x1, y1, x2, y2 = max(0, x1 - px), max(0, y1 - py), min(w, x2 + px), min(h, y2 + py)
            if x2 - x1 > 10 and y2 - y1 > 6:
                out.append((img[y1:y2, x1:x2], [x1, y1, x2, y2], float(d.confidence)))
        # Close-up photo of a plate: the whole image is the plate.
        if not out or (h / max(w, 1) < 0.75 and all((b[2] - b[0]) < w * 0.5 for _, b, _ in out)):
            out.append((img, [0, 0, w, h], 0.6))
        return out

    # ---------- reading ----------
    def _read_crop(self, crop: np.ndarray) -> Plate:
        p = Plate()
        rgb = cv2.cvtColor(crop, cv2.COLOR_BGR2RGB)
        pred = self.ocr.run(rgb, return_confidence=True)[0]
        p.text = pred.plate.replace('_', '')
        char_conf = float(np.mean(pred.char_probs[:max(1, len(p.text))])) if len(p.text) else 0.0

        scale = 600 / max(crop.shape[1], 1) if crop.shape[1] < 600 else 1.0
        big = cv2.resize(crop, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC) if scale != 1.0 else crop
        res, _ = self.txt(big)
        # token = (text, conf, x1, y1, x2, y2) in big-image coordinates
        tokens = []
        for r in res or []:
            xs = [pt[0] for pt in r[0]]; ys = [pt[1] for pt in r[0]]
            tokens.append((str(r[1]), float(r[2]), min(xs), min(ys), max(xs), max(ys)))
        p.words = [t[0] for t in tokens]
        joined = ' '.join(p.words).upper()

        p.country = self._match(joined, COUNTRIES)
        p.emirate = self._match(joined, EMIRATES)
        p.category = self._match(joined, CATEGORIES) or 'private'
        if p.emirate and not p.country:
            p.country = 'UAE'

        p.number, num_tok = self._number(p.text, tokens)
        p.code = self._code(p, tokens, num_tok, big)
        if p.country == 'KSA':
            m = re.fullmatch(r'(\d{1,4})([A-Z]{3})', re.sub(r'[^A-Z0-9]', '', p.text.upper()))
            if m:
                p.number, p.code = m.group(1), m.group(2)
        if not p.country:
            p.country = 'UAE'
        if p.category == 'private':
            p.category = self._colour_category(big) or 'private'
        p.confidence = round(char_conf, 4)
        if p.country == 'UAE' and not p.emirate:
            # Emirate name not read: use plate designs people have confirmed before; a weak match or a guess goes to review.
            # 1) emirate classifier learned from taught plates, 2) strong match of confirmed designs, 3) code-style guess.
            em, prob = self._emirate_model(crop)
            learned, certain = self.memory.emirate(crop)
            if em and prob >= 0.90:
                p.emirate, certain = em, True
            elif certain:
                p.emirate = learned
            else:
                p.emirate = self._emirate_by_code(p.code, big)
            p.emirate_certain = certain
            if not certain:
                p.confidence = round(min(p.confidence, 0.80), 4)
        return p

    @staticmethod
    def _match(text: str, table: dict) -> str:
        """Exact phrase first, then fuzzy per token (stylised logos: DUSRI → DUBAI)."""
        from difflib import SequenceMatcher
        t = ' ' + re.sub(r'\s+', ' ', text) + ' '
        for key, words in table.items():
            for w in words:
                if len(w) >= 3 and w.upper() in t:
                    return key
        best, score = '', 0.0
        toks = [x for x in re.split(r'[^A-Z؀-ۿ]+', text.upper()) if len(x) >= 4]
        for key, words in table.items():
            for w in words:
                wu = w.upper().replace(' ', '').replace('.', '')
                if len(wu) < 4:
                    continue
                for tk in toks:
                    r = SequenceMatcher(None, tk, wu).ratio()
                    if r > score:
                        best, score = key, r
        if score >= 0.72:
            return best
        # Stylised emirate logos read as near-misses: DU?RI / DUB?? = Dubai, A?MAN = Ajman.
        if table is EMIRATES:
            for tk in toks:
                if re.fullmatch(r'DU[A-Z]{2,3}I?', tk) or tk.startswith('DUB'):
                    return 'DXB'
                if re.fullmatch(r'A[A-Z.,]?[MN]A?N', tk) or 'JMAN' in tk:
                    return 'AJM'
            if re.search(r'A[.,]{1,2}AN|AJ', text.upper()):
                return 'AJM'
        return ''

    @staticmethod
    def _number(raw_text: str, tokens):
        """Plate number: the longest digit token from scene OCR, reconciled with the plate OCR string."""
        raw = re.sub(r'[^A-Z0-9]', '', raw_text.upper())
        tail = (re.search(r'(\d+)$', raw) or [None, ''])[1] if re.search(r'(\d+)$', raw) else ''
        best, best_tok = '', None
        for t in tokens:
            d = re.sub(r'[^0-9]', '', t[0])
            if len(d) < 2 or len(re.sub(r'[0-9 \-]', '', t[0])) > 1:
                continue
            key = (len(d) if len(d) <= 5 else 4.5, t[5] - t[3])
            if not best or key > (len(best) if len(best) <= 5 else 4.5, best_tok[5] - best_tok[3]):
                best, best_tok = d, t
        if len(best) > 5:
            best = best[-5:]
        # Plate OCR saw more of the number than the scene OCR token (token was split).
        if tail and len(tail) > len(best) and best and best in tail and len(tail) <= 5:
            best = tail
        if not best and tail:
            best = tail[-5:]
        return best, best_tok

    def _code(self, p: Plate, tokens, num_tok, big) -> str:
        """Code = a short letter/digit token beside the number; for red-box plates, OCR the red box."""
        cands = []
        for t in tokens:
            if t is num_tok:
                continue
            s = re.sub(r'[^A-Z0-9]', '', t[0].upper())
            if not s or s in ('UAE', 'AD', 'UA', 'AE', 'DUBAI') or (p.number and s in p.number and len(s) > 1):
                continue
            if re.fullmatch(r'[A-Z]{1,2}', s) or re.fullmatch(r'\d{1,2}', s):
                cands.append((s, t[5] - t[3], t))
            elif re.fullmatch(r'[A-Z]\d{2,5}', s) and p.number and s[1:] == p.number:
                cands.append((s[0], t[5] - t[3], t))
        # plate OCR prefix ("A33044", "N47153")
        raw = re.sub(r'[^A-Z0-9]', '', p.text.upper())
        if p.number and raw.endswith(p.number) and 0 < len(raw) - len(p.number) <= 2:
            pre = raw[: len(raw) - len(p.number)]
            if pre.isalpha():
                cands.append((pre, 999, None))
        red = self._red_box_code(big)
        if red:
            cands.append((red, 998, None))
        if not cands and num_tok is not None:
            left = self._left_code(big, num_tok)
            if left:
                cands.append((left, 997, None))
        if not cands:
            return ''
        # Prefer letters (Dubai etc.), then the tallest token.
        cands.sort(key=lambda c: (-c[1], not c[0].isalpha()))
        return cands[0][0]

    def _rec(self, img) -> list:
        """Recognition only (no detection) on a small region; returns [(text, score)]."""
        res, _ = self.txt(img, use_det=False, use_cls=False, use_rec=True)
        out = [(str(r[0]), float(r[1])) for r in (res or [])]
        pred = self.ocr.run(cv2.cvtColor(img, cv2.COLOR_BGR2RGB), return_confidence=True)[0]
        out.append((pred.plate.replace('_', ''), float(np.mean(pred.char_probs)) if len(pred.char_probs) else 0))
        return out

    @staticmethod
    def _pad(img, k=0.25):
        h, w = img.shape[:2]
        return cv2.copyMakeBorder(img, int(h * k), int(h * k), int(w * k), int(w * k), cv2.BORDER_CONSTANT, value=(255, 255, 255))

    def _red_box_code(self, big) -> str:
        """Abu Dhabi: the code is white on a red box (left) or a red top band (old style)."""
        hsv = cv2.cvtColor(big, cv2.COLOR_BGR2HSV)
        red = cv2.inRange(hsv, (0, 80, 60), (12, 255, 255)) | cv2.inRange(hsv, (160, 80, 60), (180, 255, 255))
        h, w = red.shape
        red = cv2.morphologyEx(red, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
        cnts, _ = cv2.findContours(red, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        if not cnts:
            return ''
        x, y, bw, bh = cv2.boundingRect(max(cnts, key=cv2.contourArea))
        if bw * bh < 0.03 * h * w or bh < 0.2 * h:
            return ''
        roi = big[y:y + bh, x:x + bw]
        if bw > 0.55 * w:                       # top band: code sits in the middle
            roi = roi[:, int(bw * 0.33): int(bw * 0.67)]
        # white text on red → black text on white
        rh = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV)
        white = cv2.inRange(rh, (0, 0, 150), (180, 70, 255))
        bin_img = cv2.cvtColor(255 - white, cv2.COLOR_GRAY2BGR)
        for img in (bin_img, roi):
            img = self._pad(cv2.resize(img, None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC))
            for txt, sc in self._rec(img):
                d = re.sub(r'[^0-9]', '', txt.replace('O', '0').replace('I', '1').replace('l', '1'))
                if 1 <= len(d) <= 2 and 1 <= int(d) <= 50 and sc > 0.4:
                    return d
        return ''

    def _left_code(self, big, num_tok) -> str:
        """Dubai-style plates: the code letter(s) printed to the left of the number."""
        x1 = int(num_tok[2])
        if x1 < 15:
            return ''
        h = big.shape[0]
        roi = big[:, max(0, int(x1 * 0.0)):x1]
        roi = self._pad(cv2.resize(roi, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC), 0.15)
        for txt, sc in self._rec(roi):
            t = re.sub(r'[^A-Z]', '', txt.upper().replace('DUBAI', '').replace('UAE', ''))
            if 1 <= len(t) <= 2 and sc > 0.5:
                return t
        return ''

    @staticmethod
    def _colour_category(big) -> str:
        """Plate background colour: strong yellow = taxi / transport, strong blue = export."""
        h, w = big.shape[:2]
        core = cv2.cvtColor(big[int(h * .15):int(h * .85), int(w * .1):int(w * .9)], cv2.COLOR_BGR2HSV)
        sat = core[..., 1] > 110
        val = core[..., 2] > 90
        hue = core[..., 0]
        yellow = ((hue >= 18) & (hue <= 34) & sat & val).mean()
        blue = ((hue >= 95) & (hue <= 125) & sat & val).mean()
        if yellow > 0.35:
            return 'taxi'
        if blue > 0.35:
            return 'export'
        return ''

    @staticmethod
    def _emirate_by_code(code: str, big) -> str:
        """No emirate word read: numeric codes are Abu Dhabi style, a letter code is Dubai style (most common)."""
        if not code:
            hsv = cv2.cvtColor(big, cv2.COLOR_BGR2HSV)
            red = (cv2.inRange(hsv, (0, 90, 70), (10, 255, 255)) | cv2.inRange(hsv, (165, 90, 70), (180, 255, 255))).mean() / 255
            return 'AD' if red > 0.05 else ''
        if code.isdigit():
            return 'AD'
        return 'DXB'


def load(path: str) -> np.ndarray:
    data = np.fromfile(path, dtype=np.uint8)
    return cv2.imdecode(data, cv2.IMREAD_COLOR)
