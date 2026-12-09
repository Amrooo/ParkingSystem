import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AnprLearningSample,
  AnprLearningSummary,
  AnprPlateCategory,
  AnprUaeEmirateCode,
} from '../types/parkingHub';
import { normalizeCanonicalPlate } from './plateStatusEngine';
import {
  forwardExternalPythonAnprLearn,
  getNativeAnprRuntimeStats,
  learnPlateDesignFromBuffer,
  loadVisualDesignMemory,
} from '../../server/anprNeuralEmirateAndMemory.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const LEARNING_FILE = path.resolve(DATA_DIR, 'anpr-learning.json');
const PUBLIC_ASSETS_DIR = path.resolve(process.cwd(), 'public', 'assets');

export const UAE_EMIRATES: AnprUaeEmirateCode[] = ['AD', 'DXB', 'SHJ', 'AJM', 'RAK', 'FUJ', 'UAQ'];
export const PLATE_CATEGORIES: AnprPlateCategory[] = [
  'private',
  'taxi',
  'commercial',
  'export',
  'motorcycle',
];

const TARGET_MATRIX: Record<AnprUaeEmirateCode, Record<AnprPlateCategory, number>> = {
  AD: { private: 25, taxi: 10, commercial: 10, export: 5, motorcycle: 5 },
  DXB: { private: 25, taxi: 10, commercial: 10, export: 5, motorcycle: 5 },
  SHJ: { private: 20, taxi: 8, commercial: 8, export: 4, motorcycle: 4 },
  AJM: { private: 15, taxi: 6, commercial: 6, export: 4, motorcycle: 4 },
  RAK: { private: 12, taxi: 5, commercial: 5, export: 3, motorcycle: 3 },
  FUJ: { private: 10, taxi: 4, commercial: 4, export: 3, motorcycle: 3 },
  UAQ: { private: 10, taxi: 4, commercial: 4, export: 3, motorcycle: 3 },
};

let learningSamples: AnprLearningSample[] = [];

function assertSafePath(target: string, root: string): string {
  const resolved = path.resolve(target);
  if (!resolved.startsWith(root + path.sep)) {
    throw new Error('Unsafe storage path');
  }
  return resolved;
}

export function inferEmirateFromPlate(plate: string): AnprUaeEmirateCode {
  const norm = normalizeCanonicalPlate(plate);
  const token = norm.split(' ')[0];
  if ((UAE_EMIRATES as string[]).includes(token)) {
    return token as AnprUaeEmirateCode;
  }
  return 'AD';
}

function splitPlateTokens(formattedPlate: string): { emirate: AnprUaeEmirateCode; code: string; number: string } {
  const norm = normalizeCanonicalPlate(formattedPlate);
  const parts = norm.split(' ').filter(Boolean);
  let emirate: AnprUaeEmirateCode = 'AD';
  let idx = 0;
  if (parts[0] && (UAE_EMIRATES as string[]).includes(parts[0])) {
    emirate = parts[0] as AnprUaeEmirateCode;
    idx = 1;
  }
  const rest = parts.slice(idx);
  let code = '';
  let number = '';
  if (rest.length >= 2) {
    code = rest[0].replace(/[^A-Z0-9]/g, '').slice(0, 2);
    number = rest.slice(1).join('').replace(/[^0-9]/g, '');
  } else if (rest.length === 1) {
    number = rest[0].replace(/[^0-9]/g, '');
  }
  return { emirate, code, number };
}

export function loadAnprLearningStore(): void {
  loadVisualDesignMemory();
  try {
    const safePath = assertSafePath(LEARNING_FILE, DATA_DIR);
    if (fs.existsSync(safePath)) {
      const parsed = JSON.parse(fs.readFileSync(safePath, 'utf-8'));
      if (Array.isArray(parsed)) {
        learningSamples = parsed.filter((s) => s && typeof s.finalPlate === 'string');
      }
    }
  } catch (err) {
    console.warn('[ANPR Learning] Unable to load learning store:', err instanceof Error ? err.message : err);
  }
}

function saveAnprLearningStore(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const safePath = assertSafePath(LEARNING_FILE, DATA_DIR);
    fs.writeFileSync(safePath, JSON.stringify(learningSamples, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[ANPR Learning] Unable to save learning store:', err instanceof Error ? err.message : err);
  }
}

export interface RecordLearningInput {
  rawPlate: string;
  finalPlate: string;
  emirate?: AnprUaeEmirateCode;
  category?: AnprPlateCategory;
  confidence?: number;
  source: AnprLearningSample['source'];
  actor: string;
  caseId?: string;
  imageUrl?: string;
  imageBase64?: string;
}

function resolveOptionalImageBuffer(imageBase64?: string, imageUrl?: string): Buffer | null {
  if (imageBase64 && imageBase64.trim().length > 32) {
    try {
      const clean = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
      const buf = Buffer.from(clean, 'base64');
      if (buf.length > 64 && buf.length <= 8 * 1024 * 1024) return buf;
    } catch {
      return null;
    }
  }
  if (imageUrl && imageUrl.startsWith('/assets/')) {
    try {
      const rel = imageUrl.replace(/^\/assets\//, '');
      const full = assertSafePath(path.join(PUBLIC_ASSETS_DIR, rel), PUBLIC_ASSETS_DIR);
      if (fs.existsSync(full)) {
        return fs.readFileSync(full);
      }
    } catch {
      return null;
    }
  }
  return null;
}

async function applyVisualLearning(
  sample: AnprLearningSample,
  imageBase64?: string,
  imageUrl?: string
): Promise<void> {
  const imgBuf = resolveOptionalImageBuffer(imageBase64, imageUrl);
  if (!imgBuf) return;

  const { code, number } = splitPlateTokens(sample.finalPlate);
  if (!number) return;

  const sha256 = crypto.createHash('sha256').update(imgBuf).digest('hex');

  // 1. Immediately update native Node.js 576-dim HOG+HSV Visual Plate-Design Memory + retraining crop CSV
  await learnPlateDesignFromBuffer({
    imageBuffer: imgBuf,
    emirate: sample.emirate,
    plateCode: code,
    plateNumber: number,
    key: sha256.slice(0, 32),
  }).catch(() => {});

  // 2. Forward multipart POST /learn to optional on-prem Python ANPR service when configured
  await forwardExternalPythonAnprLearn({
    imageBuffer: imgBuf,
    emirate: sample.emirate,
    code,
    number,
    sha256,
  }).catch(() => {});
}

export function recordAnprLearningSample(input: RecordLearningInput): AnprLearningSample {
  const finalPlate = normalizeCanonicalPlate(input.finalPlate);
  if (!finalPlate || finalPlate.length < 3) {
    throw new Error('Valid finalPlate is required');
  }
  const rawPlate = normalizeCanonicalPlate(input.rawPlate || finalPlate) || finalPlate;
  const emirate: AnprUaeEmirateCode =
    input.emirate && UAE_EMIRATES.includes(input.emirate)
      ? input.emirate
      : inferEmirateFromPlate(finalPlate);
  const category: AnprPlateCategory =
    input.category && PLATE_CATEGORIES.includes(input.category) ? input.category : 'private';

  const wasCorrected = rawPlate.replace(/\s+/g, '') !== finalPlate.replace(/\s+/g, '');

  const sample: AnprLearningSample = {
    id: `LRN-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    rawPlate,
    finalPlate,
    emirate,
    category,
    wasCorrected,
    confidence:
      typeof input.confidence === 'number' && Number.isFinite(input.confidence)
        ? Math.max(0, Math.min(1, input.confidence))
        : undefined,
    source: input.source,
    actor: String(input.actor || 'Operator').slice(0, 64),
    caseId: input.caseId,
    imageUrl: input.imageUrl,
    createdAt: new Date().toISOString(),
  };

  learningSamples.unshift(sample);
  if (learningSamples.length > 2000) learningSamples.length = 2000;
  saveAnprLearningStore();

  // Immediately teach the native 576-dim visual plate-design memory + optional Python engine
  void applyVisualLearning(sample, input.imageBase64, input.imageUrl);

  return sample;
}

export function buildAnprLearningSummary(): AnprLearningSummary {
  const counts: Record<string, number> = {};
  for (const s of learningSamples) {
    const key = `${s.emirate}:${s.category}`;
    counts[key] = (counts[key] || 0) + 1;
  }

  let totalTarget = 0;
  let totalCovered = 0;
  let nextRecommendation: AnprLearningSummary['nextTarget'] = null;
  let lowestRatio = Number.POSITIVE_INFINITY;

  const matrix = UAE_EMIRATES.map((emirate) => {
    const cells = PLATE_CATEGORIES.map((category) => {
      const target = TARGET_MATRIX[emirate][category];
      const count = counts[`${emirate}:${category}`] || 0;
      totalTarget += target;
      totalCovered += Math.min(count, target);
      const ratio = count / Math.max(1, target);
      if (count < target && ratio < lowestRatio) {
        lowestRatio = ratio;
        nextRecommendation = { emirate, category, count, target };
      }
      return { emirate, category, count, target };
    });
    return { emirate, cells };
  });

  const totalSamples = learningSamples.length;
  const correctedCount = learningSamples.filter((s) => s.wasCorrected).length;
  const confirmedCount = totalSamples - correctedCount;
  const runtimeStats = getNativeAnprRuntimeStats();

  return {
    totalSamples,
    confirmedCount,
    correctedCount,
    exactMatchPct:
      totalSamples > 0 ? Math.round((confirmedCount / totalSamples) * 1000) / 10 : 100,
    curriculumPct:
      totalTarget > 0 ? Math.round((totalCovered / totalTarget) * 1000) / 10 : 0,
    confidenceReviewThresholdPct: 85,
    nextTarget: nextRecommendation,
    matrix,
    recentSamples: learningSamples.slice(0, 20),
    externalEngine: {
      configured: runtimeStats.externalPythonEngine.configured,
      reachable: runtimeStats.externalPythonEngine.reachable,
      lastCheckedAt: runtimeStats.externalPythonEngine.lastCheckedAt,
      version: runtimeStats.externalPythonEngine.version,
      model: runtimeStats.externalPythonEngine.model,
    },
    nativeOnnx: {
      emirateOnnxLoaded: runtimeStats.emirateOnnxLoaded,
      emirateOnnxClasses: runtimeStats.emirateOnnxClasses,
      visualDesignMemoryCount: runtimeStats.visualDesignMemoryCount,
    },
  };
}
