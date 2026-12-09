import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import * as ort from 'onnxruntime-node';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const MODELS_DIR = path.resolve(DATA_DIR, 'anpr-models');
const TRAINING_DIR = path.resolve(DATA_DIR, 'anpr-training');
const TRAINING_CROPS_DIR = path.resolve(TRAINING_DIR, 'crops');
const DESIGNS_JSON_PATH = path.resolve(MODELS_DIR, 'designs.json');
const EMIRATE_ONNX_PATH = path.resolve(MODELS_DIR, 'emirate.onnx');
const EMIRATE_CLASSES_PATH = path.resolve(MODELS_DIR, 'emirate_classes.json');
const LABELS_CSV_PATH = path.resolve(TRAINING_DIR, 'labels.csv');

export interface VisualDesignEntry {
  key: string;
  emirate: string;
  feat: number[];
}

export interface NeuralEmiratePrediction {
  emirate: string;
  probability: number;
  classes: string[];
}

export interface MemoryMatchPrediction {
  emirate: string;
  certain: boolean;
  topSimilarity: number;
  matchedCount: number;
}

export interface ExternalAnprResult {
  plate: string;
  score: number;
  country: string;
  emirate: string;
  code: string;
  number: string;
  category: string;
  emirateCertain: boolean;
  box: number[];
  raw: string;
  engineVersion: string;
  ms: number;
}

export interface ExternalEngineHealth {
  configured: boolean;
  reachable: boolean;
  engine?: string;
  version?: string;
  model?: string;
  emirateModel?: boolean;
  learnedDesigns?: number;
  lastCheckedAt: string | null;
}

function assertSafePath(target: string, rootDir: string): string {
  const resolved = path.resolve(target);
  if (!resolved.startsWith(rootDir + path.sep)) {
    throw new Error('Unsafe model/data path');
  }
  return resolved;
}

// ---------------------------------------------------------------------------
// 1. Native ONNX Emirate Visual Classifier (trained CNN: [1, 96, 224, 3] RGB)
// ---------------------------------------------------------------------------
let emirateSessionPromise: Promise<{ session: ort.InferenceSession; classes: string[] } | null> | null = null;
let emirateModelReady = false;
let emirateModelClasses: string[] = [];

async function getEmirateOnnxSession(): Promise<{ session: ort.InferenceSession; classes: string[] } | null> {
  if (emirateSessionPromise) return emirateSessionPromise;

  emirateSessionPromise = (async () => {
    try {
      const onnxPath = assertSafePath(EMIRATE_ONNX_PATH, DATA_DIR);
      const classesPath = assertSafePath(EMIRATE_CLASSES_PATH, DATA_DIR);
      if (!fs.existsSync(onnxPath) || !fs.existsSync(classesPath)) {
        return null;
      }
      const classes = JSON.parse(fs.readFileSync(classesPath, 'utf-8'));
      if (!Array.isArray(classes) || classes.length === 0) return null;
      const session = await ort.InferenceSession.create(onnxPath, {
        executionProviders: ['cpu'],
      });
      emirateModelReady = true;
      emirateModelClasses = classes.map(String);
      return { session, classes: emirateModelClasses };
    } catch (err) {
      console.warn(
        '[ANPR-ONNX] Emirate classifier unavailable:',
        err instanceof Error ? err.message : err
      );
      return null;
    }
  })();

  return emirateSessionPromise;
}

export async function classifyEmirateOnnx(plateCropBuffer: Buffer): Promise<NeuralEmiratePrediction | null> {
  const loaded = await getEmirateOnnxSession();
  if (!loaded) return null;
  try {
    // Exact preprocessing from SAAED engine.py: resize to 224x96 RGB float32 [1, 96, 224, 3]
    const rawRgb = await sharp(plateCropBuffer)
      .rotate()
      .flatten({ background: '#ffffff' })
      .resize(224, 96, { fit: 'fill', kernel: sharp.kernel.cubic })
      .removeAlpha()
      .raw()
      .toBuffer();

    const floatData = new Float32Array(224 * 96 * 3);
    for (let i = 0; i < floatData.length; i++) {
      floatData[i] = rawRgb[i];
    }

    const inputName = loaded.session.inputNames[0];
    const outputName = loaded.session.outputNames[0];
    const tensor = new ort.Tensor('float32', floatData, [1, 96, 224, 3]);
    const outputs = await loaded.session.run({ [inputName]: tensor });
    const probs = outputs[outputName]?.data as Float32Array | undefined;
    if (!probs || probs.length === 0) return null;

    let bestIdx = 0;
    let bestProb = probs[0];
    for (let i = 1; i < probs.length; i++) {
      if (probs[i] > bestProb) {
        bestProb = probs[i];
        bestIdx = i;
      }
    }
    return {
      emirate: loaded.classes[bestIdx] || '',
      probability: Number(bestProb),
      classes: loaded.classes,
    };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// 2. Visual Plate-Design Memory (576-dim HOG + 3-band HSV Cosine Matcher)
//    Directly compatible with SAAED-Smart-Parking/anpr-engine/memory.py
// ---------------------------------------------------------------------------
let designEntries: VisualDesignEntry[] = [];
let designsLoaded = false;

export function loadVisualDesignMemory(): number {
  if (designsLoaded) return designEntries.length;
  designsLoaded = true;
  try {
    const safePath = assertSafePath(DESIGNS_JSON_PATH, DATA_DIR);
    if (fs.existsSync(safePath)) {
      const parsed = JSON.parse(fs.readFileSync(safePath, 'utf-8'));
      if (Array.isArray(parsed)) {
        designEntries = parsed.filter(
          (e) =>
            e &&
            typeof e.key === 'string' &&
            typeof e.emirate === 'string' &&
            Array.isArray(e.feat) &&
            e.feat.length === 576
        );
      }
    }
  } catch (err) {
    console.warn('[ANPR-Memory] Failed loading visual plate designs:', err instanceof Error ? err.message : err);
  }
  return designEntries.length;
}

function saveVisualDesignMemory(): void {
  try {
    fs.mkdirSync(MODELS_DIR, { recursive: true });
    const safePath = assertSafePath(DESIGNS_JSON_PATH, DATA_DIR);
    const tmpPath = `${safePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(designEntries), 'utf-8');
    fs.renameSync(tmpPath, safePath);
  } catch (err) {
    console.warn('[ANPR-Memory] Failed saving visual plate designs:', err instanceof Error ? err.message : err);
  }
}

function rgbToOpenCvHsv(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const v = max;
  const s = max === 0 ? 0 : Math.round((d / max) * 255);
  let hDeg = 0;
  if (d > 0) {
    if (max === r) hDeg = 60 * (((g - b) / d) % 6);
    else if (max === g) hDeg = 60 * ((b - r) / d + 2);
    else hDeg = 60 * ((r - g) / d + 4);
    if (hDeg < 0) hDeg += 360;
  }
  // OpenCV HSV H is in [0..179]
  const h = Math.min(179, Math.max(0, Math.round(hDeg / 2)));
  return [h, s, v];
}

function histogramEqualizeGray(gray: Uint8Array): Float32Array {
  const hist = new Int32Array(256);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  const cdf = new Int32Array(256);
  let acc = 0;
  let cdfMin = 0;
  for (let i = 0; i < 256; i++) {
    acc += hist[i];
    cdf[i] = acc;
    if (cdfMin === 0 && acc > 0) cdfMin = acc;
  }
  const denom = Math.max(1, gray.length - cdfMin);
  const out = new Float32Array(gray.length);
  for (let i = 0; i < gray.length; i++) {
    out[i] = Math.round(((cdf[gray[i]] - cdfMin) / denom) * 255);
  }
  return out;
}

function boxBlur5x5(src: Float32Array, w: number, h: number): Float32Array {
  const dst = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let cnt = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const ny = Math.min(h - 1, Math.max(0, y + dy));
        const rowOff = ny * w;
        for (let dx = -2; dx <= 2; dx++) {
          const nx = Math.min(w - 1, Math.max(0, x + dx));
          sum += src[rowOff + nx];
          cnt++;
        }
      }
      dst[y * w + x] = sum / cnt;
    }
  }
  return dst;
}

/**
 * Exact 576-dim plate-design fingerprint matching SAAED memory.py:
 * 432-dim HOG (192x64, cell=16, 9 unsigned bins, cell-L2 normalized) * 0.7
 * + 144-dim 3-band HSV histogram (12 H x 4 S bins per horizontal third) * 0.3, L2-normalized.
 */
export async function computePlateDesignFingerprint(cropBuffer: Buffer): Promise<Float32Array> {
  const W = 192;
  const H = 64;
  const rgb = await sharp(cropBuffer)
    .rotate()
    .flatten({ background: '#ffffff' })
    .resize(W, H, { fit: 'fill', kernel: sharp.kernel.cubic })
    .removeAlpha()
    .raw()
    .toBuffer();

  const grayRaw = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const r = rgb[i * 3];
    const g = rgb[i * 3 + 1];
    const b = rgb[i * 3 + 2];
    grayRaw[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  }

  const eq = histogramEqualizeGray(grayRaw);
  const blurred = boxBlur5x5(eq, W, H);

  // Sobel gradients + 16x16 cell HOG (4 rows x 12 cols x 9 bins = 432)
  const cell = 16;
  const bins = 9;
  const cellsY = H / cell; // 4
  const cellsX = W / cell; // 12
  const hog = new Float32Array(cellsY * cellsX * bins);

  for (let y = 0; y < H; y++) {
    const ym1 = Math.max(0, y - 1);
    const yp1 = Math.min(H - 1, y + 1);
    const cy = Math.floor(y / cell);
    for (let x = 0; x < W; x++) {
      const xm1 = Math.max(0, x - 1);
      const xp1 = Math.min(W - 1, x + 1);
      const gx =
        -blurred[ym1 * W + xm1] +
        blurred[ym1 * W + xp1] -
        2 * blurred[y * W + xm1] +
        2 * blurred[y * W + xp1] -
        blurred[yp1 * W + xm1] +
        blurred[yp1 * W + xp1];
      const gy =
        -blurred[ym1 * W + xm1] -
        2 * blurred[ym1 * W + x] -
        blurred[ym1 * W + xp1] +
        blurred[yp1 * W + xm1] +
        2 * blurred[yp1 * W + x] +
        blurred[yp1 * W + xp1];
      const mag = Math.hypot(gx, gy);
      let deg = (Math.atan2(gy, gx) * 180) / Math.PI;
      deg = ((deg % 180) + 180) % 180;
      const bin = Math.min(bins - 1, Math.floor(deg / (180 / bins)));
      const cx = Math.floor(x / cell);
      hog[(cy * cellsX + cx) * bins + bin] += mag;
    }
  }

  // Per-cell L2 normalization
  for (let c = 0; c < cellsY * cellsX; c++) {
    let normSq = 0;
    const base = c * bins;
    for (let b = 0; b < bins; b++) normSq += hog[base + b] * hog[base + b];
    const inv = 1 / (Math.sqrt(normSq) + 1e-6);
    for (let b = 0; b < bins; b++) hog[base + b] *= inv;
  }

  // Global HOG L2 norm
  let hogNormSq = 0;
  for (let i = 0; i < hog.length; i++) hogNormSq += hog[i] * hog[i];
  const hogInv = 1 / (Math.sqrt(hogNormSq) + 1e-6);
  for (let i = 0; i < hog.length; i++) hog[i] *= hogInv;

  // 3-band HSV color histogram (left 0..64, mid 64..128, right 128..192) -> 3 * 12 * 4 = 144
  const col = new Float32Array(144);
  for (let band = 0; band < 3; band++) {
    const xStart = band * 64;
    const xEnd = xStart + 64;
    const offset = band * 48;
    let sum = 0;
    for (let y = 0; y < H; y++) {
      for (let x = xStart; x < xEnd; x++) {
        const idx = (y * W + x) * 3;
        const [hVal, sVal] = rgbToOpenCvHsv(rgb[idx], rgb[idx + 1], rgb[idx + 2]);
        const hb = Math.min(11, Math.floor((hVal / 180) * 12));
        const sb = Math.min(3, Math.floor((sVal / 256) * 4));
        col[offset + hb * 4 + sb] += 1;
        sum += 1;
      }
    }
    const invSum = 1 / (sum + 1e-6);
    for (let i = 0; i < 48; i++) col[offset + i] *= invSum;
  }

  let colNormSq = 0;
  for (let i = 0; i < col.length; i++) colNormSq += col[i] * col[i];
  const colInv = 1 / (Math.sqrt(colNormSq) + 1e-6);
  for (let i = 0; i < col.length; i++) col[i] *= colInv;

  const combined = new Float32Array(576);
  let totalNormSq = 0;
  for (let i = 0; i < 432; i++) {
    const v = hog[i] * 0.7;
    combined[i] = v;
    totalNormSq += v * v;
  }
  for (let i = 0; i < 144; i++) {
    const v = col[i] * 0.3;
    combined[432 + i] = v;
    totalNormSq += v * v;
  }
  const finalInv = 1 / (Math.sqrt(totalNormSq) + 1e-6);
  for (let i = 0; i < 576; i++) combined[i] *= finalInv;
  return combined;
}

export async function matchEmirateFromDesignMemory(
  plateCropBuffer: Buffer
): Promise<MemoryMatchPrediction> {
  loadVisualDesignMemory();
  if (designEntries.length === 0) {
    return { emirate: '', certain: false, topSimilarity: 0, matchedCount: 0 };
  }
  const vec = await computePlateDesignFingerprint(plateCropBuffer);
  const scored: Array<{ emirate: string; sim: number }> = [];
  for (const entry of designEntries) {
    let dot = 0;
    const f = entry.feat;
    for (let i = 0; i < 576; i++) dot += f[i] * vec[i];
    if (dot >= 0.8) {
      scored.push({ emirate: entry.emirate, sim: dot });
    }
  }
  if (scored.length === 0) {
    return { emirate: '', certain: false, topSimilarity: 0, matchedCount: 0 };
  }
  scored.sort((a, b) => b.sim - a.sim);
  const top5 = scored.slice(0, 5);
  const votes: Record<string, number> = {};
  let totalVotes = 0;
  for (const item of top5) {
    votes[item.emirate] = (votes[item.emirate] || 0) + item.sim;
    totalVotes += item.sim;
  }
  let bestLabel = '';
  let bestVote = -1;
  for (const [lab, v] of Object.entries(votes)) {
    if (v > bestVote) {
      bestVote = v;
      bestLabel = lab;
    }
  }
  const same = top5.filter((x) => x.emirate === bestLabel).map((x) => x.sim);
  const certain =
    same.length >= 3 &&
    Math.min(...same.slice(0, 3)) >= 0.9 &&
    bestVote >= 0.8 * totalVotes;

  return {
    emirate: bestLabel,
    certain,
    topSimilarity: Math.round(top5[0].sim * 1000) / 1000,
    matchedCount: same.length,
  };
}

function appendTrainingLabelCsv(relCropPath: string, plateText: string, emirate: string): void {
  fs.mkdirSync(TRAINING_DIR, { recursive: true });
  const csvPath = assertSafePath(LABELS_CSV_PATH, DATA_DIR);
  const cleanText = plateText.replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const cleanEmirate = emirate.replace(/[^A-Z]/gi, '').toUpperCase();
  const existingRows: string[] = [];
  if (fs.existsSync(csvPath)) {
    const lines = fs.readFileSync(csvPath, 'utf-8').split(/\r?\n/).filter(Boolean);
    for (const line of lines.slice(1)) {
      if (!line.startsWith(`${relCropPath},`)) existingRows.push(line);
    }
  }
  existingRows.push(`${relCropPath},${cleanText},${cleanEmirate}`);
  const out = ['image_path,plate_text,emirate', ...existingRows].join('\n') + '\n';
  fs.writeFileSync(csvPath, out, 'utf-8');
}

export async function learnPlateDesignFromBuffer(params: {
  imageBuffer: Buffer;
  emirate: string;
  plateCode: string;
  plateNumber: string;
  key?: string;
}): Promise<{ learnedDesignsCount: number; key: string }> {
  loadVisualDesignMemory();
  const normEmirate = params.emirate.trim().toUpperCase().replace(/^FU$/, 'FUJ');
  const key =
    (params.key && params.key.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)) ||
    crypto.createHash('sha256').update(params.imageBuffer).digest('hex').slice(0, 32);

  const vec = await computePlateDesignFingerprint(params.imageBuffer);
  const featArr = Array.from(vec, (v) => Math.round(v * 1e6) / 1e6);

  const existingIdx = designEntries.findIndex((e) => e.key === key);
  if (existingIdx >= 0) {
    designEntries[existingIdx] = { key, emirate: normEmirate, feat: featArr };
  } else {
    designEntries.push({ key, emirate: normEmirate, feat: featArr });
  }
  saveVisualDesignMemory();

  // Save labelled PNG crop + labels.csv so nightly Python retraining scripts can consume them directly
  try {
    fs.mkdirSync(TRAINING_CROPS_DIR, { recursive: true });
    const cropFilename = `${key.slice(0, 20)}.png`;
    const cropFullPath = assertSafePath(path.join(TRAINING_CROPS_DIR, cropFilename), DATA_DIR);
    await sharp(params.imageBuffer)
      .rotate()
      .flatten({ background: '#ffffff' })
      .resize({ width: 480, height: 200, fit: 'inside', withoutEnlargement: true })
      .png()
      .toFile(cropFullPath);
    appendTrainingLabelCsv(`crops/${cropFilename}`, `${params.plateCode}${params.plateNumber}`, normEmirate);
  } catch {
    // non-blocking disk crop persistence
  }

  return { learnedDesignsCount: designEntries.length, key };
}

// ---------------------------------------------------------------------------
// 3. HSV Plate Background Category & Abu Dhabi White-on-Red Inversion Helpers
// ---------------------------------------------------------------------------
export async function detectPlateColourCategoryHsv(
  plateCropBuffer: Buffer
): Promise<'Taxi' | 'Export' | null> {
  try {
    const W = 120;
    const H = 48;
    const rgb = await sharp(plateCropBuffer)
      .rotate()
      .flatten({ background: '#ffffff' })
      .resize(W, H, { fit: 'fill' })
      .removeAlpha()
      .raw()
      .toBuffer();

    const y0 = Math.floor(H * 0.15);
    const y1 = Math.floor(H * 0.85);
    const x0 = Math.floor(W * 0.1);
    const x1 = Math.floor(W * 0.9);
    let yellow = 0;
    let blue = 0;
    let total = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const idx = (y * W + x) * 3;
        const [hVal, sVal, vVal] = rgbToOpenCvHsv(rgb[idx], rgb[idx + 1], rgb[idx + 2]);
        total++;
        if (sVal > 110 && vVal > 90) {
          if (hVal >= 18 && hVal <= 34) yellow++;
          if (hVal >= 95 && hVal <= 125) blue++;
        }
      }
    }
    if (total === 0) return null;
    if (yellow / total > 0.35) return 'Taxi';
    if (blue / total > 0.35) return 'Export';
    return null;
  } catch {
    return null;
  }
}

/**
 * Isolates Abu Dhabi's red code box (left side or top red band) and inverts
 * white digits on red into high-contrast black digits on white for OCR.
 */
export async function extractAbuDhabiRedBoxInvertedCrop(
  plateCropBuffer: Buffer
): Promise<Buffer | null> {
  try {
    const W = 240;
    const H = 80;
    const rgb = await sharp(plateCropBuffer)
      .rotate()
      .flatten({ background: '#ffffff' })
      .resize(W, H, { fit: 'fill' })
      .removeAlpha()
      .raw()
      .toBuffer();

    let minX = W;
    let maxX = 0;
    let minY = H;
    let maxY = 0;
    let redPixels = 0;

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = (y * W + x) * 3;
        const [hVal, sVal, vVal] = rgbToOpenCvHsv(rgb[idx], rgb[idx + 1], rgb[idx + 2]);
        const isRed = (hVal <= 12 || hVal >= 160) && sVal >= 80 && vVal >= 60;
        if (isRed) {
          redPixels++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    if (redPixels < 0.03 * W * H || bw < 14 || bh < 0.2 * H) {
      return null;
    }

    // Old-style Abu Dhabi top red band: code sits in the middle third
    let rx0 = minX;
    let rx1 = maxX;
    if (bw > 0.55 * W) {
      rx0 = minX + Math.floor(bw * 0.33);
      rx1 = minX + Math.floor(bw * 0.67);
    }

    const roiW = Math.max(8, rx1 - rx0 + 1);
    const roiH = Math.max(8, bh);
    // White text on red -> black text (0) on white (255)
    const bin = Buffer.alloc(roiW * roiH);
    for (let y = 0; y < roiH; y++) {
      for (let x = 0; x < roiW; x++) {
        const idx = ((minY + y) * W + (rx0 + x)) * 3;
        const [, sVal, vVal] = rgbToOpenCvHsv(rgb[idx], rgb[idx + 1], rgb[idx + 2]);
        const isWhiteText = sVal <= 75 && vVal >= 145;
        bin[y * roiW + x] = isWhiteText ? 0 : 255;
      }
    }

    return await sharp(bin, { raw: { width: roiW, height: roiH, channels: 1 } })
      .resize(roiW * 3, roiH * 3, { kernel: sharp.kernel.cubic })
      .extend({ top: 18, bottom: 18, left: 18, right: 18, background: '#ffffff' })
      .png()
      .toBuffer();
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// 4. Fuzzy Stylized Logo & GCC Country Rules (Ported from SAAED engine.py)
// ---------------------------------------------------------------------------
const FUZZY_EMIRATE_TARGETS: Array<{ code: 'AD' | 'DXB' | 'SHJ' | 'AJM' | 'RAK' | 'FU' | 'UAQ'; words: string[] }> = [
  { code: 'AD', words: ['ABUDHABI', 'DHABI'] },
  { code: 'DXB', words: ['DUBAI'] },
  { code: 'SHJ', words: ['SHARJAH', 'SHARJA'] },
  { code: 'AJM', words: ['AJMAN'] },
  { code: 'RAK', words: ['KHAIMAH', 'RASALKHAIMAH'] },
  { code: 'FU', words: ['FUJAIRAH'] },
  { code: 'UAQ', words: ['QUWAIN', 'UMMALQUWAIN'] },
];

function bigramSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const map = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2);
    map.set(bg, (map.get(bg) || 0) + 1);
  }
  let inter = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2);
    const cnt = map.get(bg) || 0;
    if (cnt > 0) {
      inter++;
      map.set(bg, cnt - 1);
    }
  }
  return (2 * inter) / (a.length - 1 + (b.length - 1));
}

export function matchFuzzyEmirateLogo(rawText: string): 'AD' | 'DXB' | 'SHJ' | 'AJM' | 'RAK' | 'FU' | 'UAQ' | null {
  const upper = rawText.toUpperCase();
  const tokens = upper.split(/[^A-Z]+/).filter((t) => t.length >= 4);

  // Stylised emirate logo patterns from SAAED engine.py (e.g. DUSRI -> DXB, A?MAN -> AJM)
  for (const tk of tokens) {
    if (/^DU[A-Z]{2,3}I?$/.test(tk) || tk.startsWith('DUB')) return 'DXB';
    if (/^A[A-Z]?[MN]A?N$/.test(tk) || tk.includes('JMAN')) return 'AJM';
  }
  if (/\bA[.,]{1,2}AN\b|\bAJ\b/.test(upper)) return 'AJM';

  let bestCode: 'AD' | 'DXB' | 'SHJ' | 'AJM' | 'RAK' | 'FU' | 'UAQ' | null = null;
  let bestScore = 0;
  for (const entry of FUZZY_EMIRATE_TARGETS) {
    for (const w of entry.words) {
      for (const tk of tokens) {
        const sim = bigramSimilarity(tk, w);
        if (sim > bestScore) {
          bestScore = sim;
          bestCode = entry.code;
        }
      }
    }
  }
  return bestScore >= 0.72 ? bestCode : null;
}

const GCC_PATTERNS: Array<{ country: string; re: RegExp }> = [
  { country: 'KSA', re: /\b(KSA|K\.S\.A|SAUDI)\b|السعودية/i },
  { country: 'QAT', re: /\b(QAT|QATAR)\b|قطر/i },
  { country: 'KWT', re: /\b(KWT|KUWAIT)\b|الكويت/i },
  { country: 'BHR', re: /\b(BHR|BAHRAIN)\b|البحرين/i },
  { country: 'OMN', re: /\b(OMN|OMAN)\b|عمان/i },
];

export function detectGccCountry(rawText: string): string | null {
  for (const g of GCC_PATTERNS) {
    if (g.re.test(rawText)) return g.country;
  }
  return null;
}

// ---------------------------------------------------------------------------
// 5. Hybrid External Python YOLOv9 + fast-plate-ocr + RapidOCR Service Bridge
// ---------------------------------------------------------------------------
let lastExternalHealth: ExternalEngineHealth = {
  configured: Boolean((process.env.ANPR_ENGINE_URL || '').trim()),
  reachable: false,
  lastCheckedAt: null,
};

function getExternalBaseUrl(): string {
  return (process.env.ANPR_ENGINE_URL || '').trim().replace(/\/+$/, '');
}

export async function checkExternalPythonAnprHealth(): Promise<ExternalEngineHealth> {
  const baseUrl = getExternalBaseUrl();
  if (!baseUrl) {
    lastExternalHealth = { configured: false, reachable: false, lastCheckedAt: null };
    return lastExternalHealth;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const resp = await fetch(`${baseUrl}/health`, { signal: controller.signal });
    if (resp.ok) {
      const data: any = await resp.json();
      lastExternalHealth = {
        configured: true,
        reachable: Boolean(data?.ok),
        engine: data?.engine,
        version: data?.version,
        model: data?.model,
        emirateModel: Boolean(data?.emirate_model),
        learnedDesigns: typeof data?.learned_designs === 'number' ? data.learned_designs : undefined,
        lastCheckedAt: new Date().toISOString(),
      };
      return lastExternalHealth;
    }
  } catch {
    // unreachable -> fall back cleanly to local Node.js ONNX engine
  } finally {
    clearTimeout(timer);
  }
  lastExternalHealth = {
    configured: true,
    reachable: false,
    lastCheckedAt: new Date().toISOString(),
  };
  return lastExternalHealth;
}

export async function callExternalPythonAnprUpload(
  imageBuffer: Buffer,
  mimeType = 'image/jpeg'
): Promise<ExternalAnprResult | null> {
  const baseUrl = getExternalBaseUrl();
  if (!baseUrl) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const form = new FormData();
    const blob = new Blob([new Uint8Array(imageBuffer)], { type: mimeType });
    form.append('upload', blob, 'plate.jpg');

    const headers: Record<string, string> = {};
    const token = (process.env.ANPR_ENGINE_TOKEN || '').trim();
    if (token) headers.Authorization = `Bearer ${token}`;

    const resp = await fetch(`${baseUrl}/upload`, {
      method: 'POST',
      headers,
      body: form,
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const data: any = await resp.json();
    const first = Array.isArray(data?.results) ? data.results[0] : null;
    if (!first || !first.number) return null;

    lastExternalHealth = {
      ...lastExternalHealth,
      configured: true,
      reachable: true,
      engine: data?.engine || 'saaed-anpr',
      version: data?.version,
      lastCheckedAt: new Date().toISOString(),
    };

    return {
      plate: String(first.plate || ''),
      score: Number(first.score || 0.85),
      country: String(first.country || 'UAE'),
      emirate: String(first.emirate || ''),
      code: String(first.code || ''),
      number: String(first.number || ''),
      category: String(first.category || 'private'),
      emirateCertain: first.emirate_certain !== false,
      box: Array.isArray(first.box) ? first.box.map(Number) : [],
      raw: String(first.raw || ''),
      engineVersion: String(data?.version || '2.4'),
      ms: Number(data?.ms || 0),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function forwardExternalPythonAnprLearn(params: {
  imageBuffer: Buffer;
  emirate: string;
  code: string;
  number: string;
  sha256?: string;
}): Promise<boolean> {
  const baseUrl = getExternalBaseUrl();
  if (!baseUrl) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const form = new FormData();
    form.append('upload', new Blob([new Uint8Array(params.imageBuffer)], { type: 'image/jpeg' }), 'learn.jpg');
    form.append('emirate', params.emirate.replace(/^FU$/, 'FUJ'));
    form.append('code', params.code);
    form.append('number', params.number);
    if (params.sha256) form.append('sha256', params.sha256);

    const headers: Record<string, string> = {};
    const token = (process.env.ANPR_ENGINE_TOKEN || '').trim();
    if (token) headers.Authorization = `Bearer ${token}`;

    const resp = await fetch(`${baseUrl}/learn`, {
      method: 'POST',
      headers,
      body: form,
      signal: controller.signal,
    });
    return resp.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function getNativeAnprRuntimeStats() {
  loadVisualDesignMemory();
  return {
    emirateOnnxLoaded: emirateModelReady || fs.existsSync(EMIRATE_ONNX_PATH),
    emirateOnnxClasses: emirateModelClasses.length > 0 ? emirateModelClasses : ['AD', 'DXB'],
    visualDesignMemoryCount: designEntries.length,
    externalPythonEngine: lastExternalHealth,
  };
}
