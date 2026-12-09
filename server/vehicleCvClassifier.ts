import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import {
  AutoProcessor,
  AutoTokenizer,
  CLIPTextModelWithProjection,
  CLIPVisionModelWithProjection,
  RawImage,
  env as transformersEnv,
} from '@huggingface/transformers';

export type VehicleBodyType =
  | 'SUV / 4x4'
  | 'Sedan'
  | 'Pickup Truck'
  | 'Hatchback'
  | 'Coupe / Sports'
  | 'Compact Crossover'
  | 'Minivan / MPV'
  | 'Commercial Van';

export interface VehicleCatalogEntry {
  id: string;
  make: string;
  model: string;
  bodyType: VehicleBodyType;
  regionTag?: 'UAE Popular' | 'Luxury' | 'EV' | 'Commercial' | 'Global';
  isCustom?: boolean;
  sampleCount?: number;
  updatedAt?: string;
}

export interface VehicleModelCandidate {
  id: string;
  make: string;
  model: string;
  fullName: string;
  bodyType: VehicleBodyType;
  confidence: number;
  isCustom?: boolean;
}

export interface VehicleCvResult {
  vehicleDetected: boolean;
  sceneType: 'vehicle_photo' | 'plate_closeup';
  make: string;
  model: string;
  fullName: string;
  bodyType: VehicleBodyType | 'Unknown';
  bodyConfidence: number;
  color: string;
  colorConfidence: number;
  modelConfidence: number;
  topCandidates: VehicleModelCandidate[];
  catalogSize: number;
  customModelsCount: number;
  engine: string;
  tokenCost: 0;
  latencyMs: number;
}

const MODEL_ID = 'Xenova/clip-vit-base-patch32';
const CV_CACHE_DIR = path.resolve(process.cwd(), 'data', 'cv-models');
const CATALOG_EMBEDDINGS_FILE = path.join(CV_CACHE_DIR, 'uae-vehicle-catalog-embeddings-v2.json');
const CUSTOM_MODELS_FILE = path.join(CV_CACHE_DIR, 'custom-trained-models.json');

// Comprehensive Built-in UAE & Global Vehicle Catalog (125+ real models across 32+ makes)
export const BUILTIN_VEHICLE_CATALOG: VehicleCatalogEntry[] = [
  // Toyota
  { id: 'toyota-land-cruiser', make: 'Toyota', model: 'Land Cruiser', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'toyota-prado', make: 'Toyota', model: 'Land Cruiser Prado', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'toyota-fortuner', make: 'Toyota', model: 'Fortuner', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'toyota-fj-cruiser', make: 'Toyota', model: 'FJ Cruiser', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'toyota-rav4', make: 'Toyota', model: 'RAV4', bodyType: 'Compact Crossover', regionTag: 'UAE Popular' },
  { id: 'toyota-corolla-cross', make: 'Toyota', model: 'Corolla Cross', bodyType: 'Compact Crossover', regionTag: 'UAE Popular' },
  { id: 'toyota-highlander', make: 'Toyota', model: 'Highlander', bodyType: 'SUV / 4x4', regionTag: 'Global' },
  { id: 'toyota-camry', make: 'Toyota', model: 'Camry', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'toyota-corolla', make: 'Toyota', model: 'Corolla', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'toyota-yaris', make: 'Toyota', model: 'Yaris', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'toyota-crown', make: 'Toyota', model: 'Crown', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'toyota-hilux', make: 'Toyota', model: 'Hilux', bodyType: 'Pickup Truck', regionTag: 'UAE Popular' },
  { id: 'toyota-hiace', make: 'Toyota', model: 'HiAce', bodyType: 'Commercial Van', regionTag: 'Commercial' },
  { id: 'toyota-innova', make: 'Toyota', model: 'Innova', bodyType: 'Minivan / MPV', regionTag: 'UAE Popular' },

  // Nissan
  { id: 'nissan-patrol', make: 'Nissan', model: 'Patrol', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'nissan-patrol-safari', make: 'Nissan', model: 'Patrol Safari', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'nissan-x-trail', make: 'Nissan', model: 'X-Trail', bodyType: 'Compact Crossover', regionTag: 'UAE Popular' },
  { id: 'nissan-pathfinder', make: 'Nissan', model: 'Pathfinder', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'nissan-kicks', make: 'Nissan', model: 'Kicks', bodyType: 'Compact Crossover', regionTag: 'UAE Popular' },
  { id: 'nissan-sunny', make: 'Nissan', model: 'Sunny', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'nissan-altima', make: 'Nissan', model: 'Altima', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'nissan-maxima', make: 'Nissan', model: 'Maxima', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'nissan-tiida', make: 'Nissan', model: 'Tiida', bodyType: 'Hatchback', regionTag: 'UAE Popular' },
  { id: 'nissan-navara', make: 'Nissan', model: 'Navara', bodyType: 'Pickup Truck', regionTag: 'Commercial' },
  { id: 'nissan-urvan', make: 'Nissan', model: 'Urvan', bodyType: 'Commercial Van', regionTag: 'Commercial' },

  // Lexus
  { id: 'lexus-lx', make: 'Lexus', model: 'LX 600 / 570', bodyType: 'SUV / 4x4', regionTag: 'Luxury' },
  { id: 'lexus-gx', make: 'Lexus', model: 'GX 460', bodyType: 'SUV / 4x4', regionTag: 'Luxury' },
  { id: 'lexus-rx', make: 'Lexus', model: 'RX 350', bodyType: 'Compact Crossover', regionTag: 'Luxury' },
  { id: 'lexus-nx', make: 'Lexus', model: 'NX 350', bodyType: 'Compact Crossover', regionTag: 'Luxury' },
  { id: 'lexus-es', make: 'Lexus', model: 'ES 350', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'lexus-ls', make: 'Lexus', model: 'LS 500', bodyType: 'Sedan', regionTag: 'Luxury' },
  { id: 'lexus-is', make: 'Lexus', model: 'IS 350', bodyType: 'Sedan', regionTag: 'Luxury' },

  // Mercedes-Benz
  { id: 'mercedes-g-class', make: 'Mercedes-Benz', model: 'G-Class (G63)', bodyType: 'SUV / 4x4', regionTag: 'Luxury' },
  { id: 'mercedes-gle', make: 'Mercedes-Benz', model: 'GLE', bodyType: 'SUV / 4x4', regionTag: 'Luxury' },
  { id: 'mercedes-gls', make: 'Mercedes-Benz', model: 'GLS', bodyType: 'SUV / 4x4', regionTag: 'Luxury' },
  { id: 'mercedes-glc', make: 'Mercedes-Benz', model: 'GLC', bodyType: 'Compact Crossover', regionTag: 'Luxury' },
  { id: 'mercedes-s-class', make: 'Mercedes-Benz', model: 'S-Class', bodyType: 'Sedan', regionTag: 'Luxury' },
  { id: 'mercedes-e-class', make: 'Mercedes-Benz', model: 'E-Class', bodyType: 'Sedan', regionTag: 'Luxury' },
  { id: 'mercedes-c-class', make: 'Mercedes-Benz', model: 'C-Class', bodyType: 'Sedan', regionTag: 'Luxury' },
  { id: 'mercedes-a-class', make: 'Mercedes-Benz', model: 'A-Class', bodyType: 'Hatchback', regionTag: 'Luxury' },
  { id: 'mercedes-v-class', make: 'Mercedes-Benz', model: 'V-Class', bodyType: 'Minivan / MPV', regionTag: 'Luxury' },
  { id: 'mercedes-sprinter', make: 'Mercedes-Benz', model: 'Sprinter', bodyType: 'Commercial Van', regionTag: 'Commercial' },

  // BMW
  { id: 'bmw-x5', make: 'BMW', model: 'X5', bodyType: 'SUV / 4x4', regionTag: 'Luxury' },
  { id: 'bmw-x6', make: 'BMW', model: 'X6', bodyType: 'SUV / 4x4', regionTag: 'Luxury' },
  { id: 'bmw-x7', make: 'BMW', model: 'X7', bodyType: 'SUV / 4x4', regionTag: 'Luxury' },
  { id: 'bmw-x3', make: 'BMW', model: 'X3', bodyType: 'Compact Crossover', regionTag: 'Luxury' },
  { id: 'bmw-3-series', make: 'BMW', model: '3 Series', bodyType: 'Sedan', regionTag: 'Luxury' },
  { id: 'bmw-5-series', make: 'BMW', model: '5 Series', bodyType: 'Sedan', regionTag: 'Luxury' },
  { id: 'bmw-7-series', make: 'BMW', model: '7 Series', bodyType: 'Sedan', regionTag: 'Luxury' },
  { id: 'bmw-m4', make: 'BMW', model: 'M4 Coupe', bodyType: 'Coupe / Sports', regionTag: 'Luxury' },

  // Land Rover / Range Rover
  { id: 'range-rover-vogue', make: 'Land Rover', model: 'Range Rover Vogue', bodyType: 'SUV / 4x4', regionTag: 'Luxury' },
  { id: 'range-rover-sport', make: 'Land Rover', model: 'Range Rover Sport', bodyType: 'SUV / 4x4', regionTag: 'Luxury' },
  { id: 'range-rover-velar', make: 'Land Rover', model: 'Range Rover Velar', bodyType: 'SUV / 4x4', regionTag: 'Luxury' },
  { id: 'land-rover-defender', make: 'Land Rover', model: 'Defender', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'land-rover-discovery', make: 'Land Rover', model: 'Discovery', bodyType: 'SUV / 4x4', regionTag: 'Luxury' },

  // Porsche & Audi
  { id: 'porsche-cayenne', make: 'Porsche', model: 'Cayenne', bodyType: 'SUV / 4x4', regionTag: 'Luxury' },
  { id: 'porsche-macan', make: 'Porsche', model: 'Macan', bodyType: 'Compact Crossover', regionTag: 'Luxury' },
  { id: 'porsche-panamera', make: 'Porsche', model: 'Panamera', bodyType: 'Sedan', regionTag: 'Luxury' },
  { id: 'porsche-911', make: 'Porsche', model: '911', bodyType: 'Coupe / Sports', regionTag: 'Luxury' },
  { id: 'porsche-taycan', make: 'Porsche', model: 'Taycan', bodyType: 'Sedan', regionTag: 'EV' },
  { id: 'audi-q7', make: 'Audi', model: 'Q7', bodyType: 'SUV / 4x4', regionTag: 'Luxury' },
  { id: 'audi-q8', make: 'Audi', model: 'Q8', bodyType: 'SUV / 4x4', regionTag: 'Luxury' },
  { id: 'audi-q5', make: 'Audi', model: 'Q5', bodyType: 'Compact Crossover', regionTag: 'Luxury' },
  { id: 'audi-a6', make: 'Audi', model: 'A6', bodyType: 'Sedan', regionTag: 'Luxury' },
  { id: 'audi-a4', make: 'Audi', model: 'A4', bodyType: 'Sedan', regionTag: 'Luxury' },

  // Hyundai & Kia
  { id: 'hyundai-tucson', make: 'Hyundai', model: 'Tucson', bodyType: 'Compact Crossover', regionTag: 'UAE Popular' },
  { id: 'hyundai-santa-fe', make: 'Hyundai', model: 'Santa Fe', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'hyundai-palisade', make: 'Hyundai', model: 'Palisade', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'hyundai-creta', make: 'Hyundai', model: 'Creta', bodyType: 'Compact Crossover', regionTag: 'UAE Popular' },
  { id: 'hyundai-elantra', make: 'Hyundai', model: 'Elantra', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'hyundai-sonata', make: 'Hyundai', model: 'Sonata', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'hyundai-accent', make: 'Hyundai', model: 'Accent', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'hyundai-staria', make: 'Hyundai', model: 'Staria', bodyType: 'Minivan / MPV', regionTag: 'UAE Popular' },
  { id: 'kia-sportage', make: 'Kia', model: 'Sportage', bodyType: 'Compact Crossover', regionTag: 'UAE Popular' },
  { id: 'kia-sorento', make: 'Kia', model: 'Sorento', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'kia-telluride', make: 'Kia', model: 'Telluride', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'kia-seltos', make: 'Kia', model: 'Seltos', bodyType: 'Compact Crossover', regionTag: 'UAE Popular' },
  { id: 'kia-k5', make: 'Kia', model: 'K5 / Optima', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'kia-cerato', make: 'Kia', model: 'Cerato / K3', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'kia-picanto', make: 'Kia', model: 'Picanto', bodyType: 'Hatchback', regionTag: 'UAE Popular' },
  { id: 'kia-carnival', make: 'Kia', model: 'Carnival', bodyType: 'Minivan / MPV', regionTag: 'UAE Popular' },

  // Honda & Mitsubishi
  { id: 'honda-accord', make: 'Honda', model: 'Accord', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'honda-civic', make: 'Honda', model: 'Civic', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'honda-city', make: 'Honda', model: 'City', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'honda-cr-v', make: 'Honda', model: 'CR-V', bodyType: 'Compact Crossover', regionTag: 'UAE Popular' },
  { id: 'honda-pilot', make: 'Honda', model: 'Pilot', bodyType: 'SUV / 4x4', regionTag: 'Global' },
  { id: 'mitsubishi-pajero', make: 'Mitsubishi', model: 'Pajero', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'mitsubishi-montero-sport', make: 'Mitsubishi', model: 'Montero Sport', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'mitsubishi-outlander', make: 'Mitsubishi', model: 'Outlander', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'mitsubishi-asx', make: 'Mitsubishi', model: 'ASX', bodyType: 'Compact Crossover', regionTag: 'UAE Popular' },
  { id: 'mitsubishi-attrage', make: 'Mitsubishi', model: 'Attrage', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'mitsubishi-lancer', make: 'Mitsubishi', model: 'Lancer', bodyType: 'Sedan', regionTag: 'Global' },
  { id: 'mitsubishi-l200', make: 'Mitsubishi', model: 'L200', bodyType: 'Pickup Truck', regionTag: 'Commercial' },

  // American (Ford, Chevrolet, GMC, Jeep, Dodge, Cadillac)
  { id: 'ford-explorer', make: 'Ford', model: 'Explorer', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'ford-expedition', make: 'Ford', model: 'Expedition', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'ford-edge', make: 'Ford', model: 'Edge', bodyType: 'Compact Crossover', regionTag: 'UAE Popular' },
  { id: 'ford-bronco', make: 'Ford', model: 'Bronco', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'ford-territory', make: 'Ford', model: 'Territory', bodyType: 'Compact Crossover', regionTag: 'UAE Popular' },
  { id: 'ford-mustang', make: 'Ford', model: 'Mustang', bodyType: 'Coupe / Sports', regionTag: 'UAE Popular' },
  { id: 'ford-f150', make: 'Ford', model: 'F-150', bodyType: 'Pickup Truck', regionTag: 'UAE Popular' },
  { id: 'ford-ranger', make: 'Ford', model: 'Ranger', bodyType: 'Pickup Truck', regionTag: 'Global' },
  { id: 'chevrolet-tahoe', make: 'Chevrolet', model: 'Tahoe', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'chevrolet-captiva', make: 'Chevrolet', model: 'Captiva', bodyType: 'Compact Crossover', regionTag: 'UAE Popular' },
  { id: 'chevrolet-malibu', make: 'Chevrolet', model: 'Malibu', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'chevrolet-camaro', make: 'Chevrolet', model: 'Camaro', bodyType: 'Coupe / Sports', regionTag: 'UAE Popular' },
  { id: 'chevrolet-silverado', make: 'Chevrolet', model: 'Silverado', bodyType: 'Pickup Truck', regionTag: 'UAE Popular' },
  { id: 'gmc-yukon', make: 'GMC', model: 'Yukon', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'gmc-sierra', make: 'GMC', model: 'Sierra', bodyType: 'Pickup Truck', regionTag: 'UAE Popular' },
  { id: 'jeep-wrangler', make: 'Jeep', model: 'Wrangler', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'jeep-grand-cherokee', make: 'Jeep', model: 'Grand Cherokee', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'dodge-charger', make: 'Dodge', model: 'Charger', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'dodge-challenger', make: 'Dodge', model: 'Challenger', bodyType: 'Coupe / Sports', regionTag: 'UAE Popular' },
  { id: 'ram-1500', make: 'RAM', model: '1500', bodyType: 'Pickup Truck', regionTag: 'UAE Popular' },
  { id: 'cadillac-escalade', make: 'Cadillac', model: 'Escalade', bodyType: 'SUV / 4x4', regionTag: 'Luxury' },

  // EV Leaders (Tesla, BYD)
  { id: 'tesla-model-3', make: 'Tesla', model: 'Model 3', bodyType: 'Sedan', regionTag: 'EV' },
  { id: 'tesla-model-y', make: 'Tesla', model: 'Model Y', bodyType: 'Compact Crossover', regionTag: 'EV' },
  { id: 'tesla-model-s', make: 'Tesla', model: 'Model S', bodyType: 'Sedan', regionTag: 'EV' },
  { id: 'tesla-model-x', make: 'Tesla', model: 'Model X', bodyType: 'SUV / 4x4', regionTag: 'EV' },
  { id: 'byd-atto-3', make: 'BYD', model: 'Atto 3', bodyType: 'Compact Crossover', regionTag: 'EV' },
  { id: 'byd-seal', make: 'BYD', model: 'Seal', bodyType: 'Sedan', regionTag: 'EV' },
  { id: 'byd-song-plus', make: 'BYD', model: 'Song Plus', bodyType: 'Compact Crossover', regionTag: 'EV' },

  // Rapidly Growing UAE Brands (MG, Jetour, Chery, Geely, Haval, Tank, GAC)
  { id: 'mg-zs', make: 'MG', model: 'ZS', bodyType: 'Compact Crossover', regionTag: 'UAE Popular' },
  { id: 'mg-5', make: 'MG', model: 'MG5', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'mg-gt', make: 'MG', model: 'GT', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'mg-rx5', make: 'MG', model: 'RX5', bodyType: 'Compact Crossover', regionTag: 'UAE Popular' },
  { id: 'jetour-t2', make: 'Jetour', model: 'T2', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'jetour-dashing', make: 'Jetour', model: 'Dashing', bodyType: 'Compact Crossover', regionTag: 'UAE Popular' },
  { id: 'jetour-x70', make: 'Jetour', model: 'X70', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'chery-tiggo-8', make: 'Chery', model: 'Tiggo 8 Pro', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'geely-coolray', make: 'Geely', model: 'Coolray', bodyType: 'Compact Crossover', regionTag: 'UAE Popular' },
  { id: 'geely-monjaro', make: 'Geely', model: 'Monjaro', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'haval-h6', make: 'Haval', model: 'H6', bodyType: 'Compact Crossover', regionTag: 'UAE Popular' },
  { id: 'tank-300', make: 'Tank', model: '300', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'gac-gs8', make: 'GAC', model: 'GS8', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },

  // European, Japanese & Others
  { id: 'vw-golf', make: 'Volkswagen', model: 'Golf', bodyType: 'Hatchback', regionTag: 'Global' },
  { id: 'vw-tiguan', make: 'Volkswagen', model: 'Tiguan', bodyType: 'Compact Crossover', regionTag: 'Global' },
  { id: 'vw-touareg', make: 'Volkswagen', model: 'Touareg', bodyType: 'SUV / 4x4', regionTag: 'Global' },
  { id: 'vw-teramont', make: 'Volkswagen', model: 'Teramont', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'mazda-cx5', make: 'Mazda', model: 'CX-5', bodyType: 'Compact Crossover', regionTag: 'UAE Popular' },
  { id: 'mazda-cx9', make: 'Mazda', model: 'CX-9', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'mazda-6', make: 'Mazda', model: 'Mazda6', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'mazda-3', make: 'Mazda', model: 'Mazda3', bodyType: 'Sedan', regionTag: 'Global' },
  { id: 'suzuki-jimny', make: 'Suzuki', model: 'Jimny', bodyType: 'SUV / 4x4', regionTag: 'UAE Popular' },
  { id: 'suzuki-swift', make: 'Suzuki', model: 'Swift', bodyType: 'Hatchback', regionTag: 'UAE Popular' },
  { id: 'suzuki-dzire', make: 'Suzuki', model: 'Dzire', bodyType: 'Sedan', regionTag: 'UAE Popular' },
  { id: 'infiniti-qx80', make: 'Infiniti', model: 'QX80', bodyType: 'SUV / 4x4', regionTag: 'Luxury' },
  { id: 'volvo-xc90', make: 'Volvo', model: 'XC90', bodyType: 'SUV / 4x4', regionTag: 'Luxury' },
  { id: 'mini-cooper', make: 'MINI', model: 'Cooper', bodyType: 'Hatchback', regionTag: 'Global' },
  { id: 'peugeot-3008', make: 'Peugeot', model: '3008', bodyType: 'Compact Crossover', regionTag: 'Global' },
  { id: 'renault-duster', make: 'Renault', model: 'Duster', bodyType: 'Compact Crossover', regionTag: 'UAE Popular' },
  { id: 'isuzu-dmax', make: 'Isuzu', model: 'D-Max', bodyType: 'Pickup Truck', regionTag: 'Commercial' },
];

const BODY_TYPE_PROMPTS: Array<{ type: VehicleBodyType; prompt: string }> = [
  { type: 'SUV / 4x4', prompt: 'a photo of a large SUV or 4x4 off-road utility vehicle' },
  { type: 'Sedan', prompt: 'a photo of a four-door passenger sedan saloon car' },
  { type: 'Pickup Truck', prompt: 'a photo of a pickup truck with an open cargo bed' },
  { type: 'Hatchback', prompt: 'a photo of a small compact hatchback car' },
  { type: 'Coupe / Sports', prompt: 'a photo of a low two-door sports car or coupe' },
  { type: 'Compact Crossover', prompt: 'a photo of a mid-size compact crossover SUV' },
  { type: 'Minivan / MPV', prompt: 'a photo of a family minivan or MPV people carrier' },
  { type: 'Commercial Van', prompt: 'a photo of a commercial cargo van or delivery minibus' },
];

const COLOR_PROMPTS: Array<{ color: string; prompt: string }> = [
  { color: 'White', prompt: 'a white colored car' },
  { color: 'Silver', prompt: 'a silver metallic colored car' },
  { color: 'Grey', prompt: 'a dark grey or charcoal colored car' },
  { color: 'Black', prompt: 'a black colored car' },
  { color: 'Blue', prompt: 'a blue or navy colored car' },
  { color: 'Red', prompt: 'a red colored car' },
  { color: 'Beige / Gold', prompt: 'a beige, champagne, or gold colored car' },
  { color: 'Green', prompt: 'a green colored car' },
  { color: 'Brown', prompt: 'a brown or bronze colored car' },
  { color: 'Maroon', prompt: 'a dark maroon or burgundy colored car' },
  { color: 'Yellow / Orange', prompt: 'a yellow or orange colored car' },
];

const SCENE_PROMPTS = [
  'a tight cropped close-up image containing only a license plate rectangle filling the entire frame with no car visible',
  'a photograph of a car, SUV, or sedan parked in a parking lot or street',
];

interface CustomModelRecord extends VehicleCatalogEntry {
  embedding: number[];
  sampleCount: number;
  updatedAt: string;
}

interface CachedEmbeddingsFile {
  version: string;
  catalogHash: string;
  sceneEmbeddings: number[][];
  bodyEmbeddings: number[][];
  colorEmbeddings: number[][];
  catalogEmbeddings: number[][];
}

interface ClipRuntime {
  tokenizer: Awaited<ReturnType<typeof AutoTokenizer.from_pretrained>>;
  textModel: Awaited<ReturnType<typeof CLIPTextModelWithProjection.from_pretrained>>;
  processor: Awaited<ReturnType<typeof AutoProcessor.from_pretrained>>;
  visionModel: Awaited<ReturnType<typeof CLIPVisionModelWithProjection.from_pretrained>>;
  sceneEmbeddings: Float32Array[];
  bodyEmbeddings: Float32Array[];
  colorEmbeddings: Float32Array[];
  catalogEmbeddings: Float32Array[];
  customModels: Array<{ entry: VehicleCatalogEntry; embedding: Float32Array }>;
}

let runtimePromise: Promise<ClipRuntime> | null = null;
let runtimeQueue: Promise<unknown> = Promise.resolve();

function l2Normalize(vec: ArrayLike<number>): Float32Array {
  const out = new Float32Array(vec.length);
  let normSq = 0;
  for (let i = 0; i < vec.length; i++) {
    const v = Number(vec[i]) || 0;
    out[i] = v;
    normSq += v * v;
  }
  const norm = Math.sqrt(normSq) || 1;
  for (let i = 0; i < out.length; i++) {
    out[i] /= norm;
  }
  return out;
}

function dot(a: Float32Array, b: Float32Array): number {
  let s = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) s += a[i] * b[i];
  return s;
}

function softmax(logits: number[], temperature = 100): number[] {
  let maxVal = -Infinity;
  for (const l of logits) {
    const scaled = l * temperature;
    if (scaled > maxVal) maxVal = scaled;
  }
  const exps = logits.map((l) => Math.exp(l * temperature - maxVal));
  const sum = exps.reduce((a, b) => a + b, 0) || 1;
  return exps.map((e) => e / sum);
}

async function encodeTextsBatch(
  tokenizer: ClipRuntime['tokenizer'],
  textModel: ClipRuntime['textModel'],
  texts: string[]
): Promise<Float32Array[]> {
  const results: Float32Array[] = [];
  const batchSize = 32;
  for (let i = 0; i < texts.length; i += batchSize) {
    const slice = texts.slice(i, i + batchSize);
    const inputs = tokenizer(slice, { padding: true, truncation: true });
    const output = (await textModel(inputs)) as { text_embeds: { data: Float32Array; dims: number[] } };
    const dim = output.text_embeds.dims[1];
    for (let j = 0; j < slice.length; j++) {
      const sub = output.text_embeds.data.subarray(j * dim, (j + 1) * dim);
      results.push(l2Normalize(sub));
    }
  }
  return results;
}

async function encodeImageBuffer(
  processor: ClipRuntime['processor'],
  visionModel: ClipRuntime['visionModel'],
  imageBuf: Buffer
): Promise<Float32Array> {
  const { data, info } = await sharp(imageBuf)
    .rotate()
    .flatten({ background: '#ffffff' })
    .resize({ width: 512, height: 512, fit: 'inside', withoutEnlargement: true })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const rawImg = new RawImage(new Uint8ClampedArray(data), info.width, info.height, 3);
  const inputs = await processor(rawImg);
  const output = (await visionModel(inputs)) as { image_embeds: { data: Float32Array; dims: number[] } };
  return l2Normalize(output.image_embeds.data);
}

function computeCatalogHash(): string {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(BUILTIN_VEHICLE_CATALOG.map((c) => `${c.id}:${c.make}:${c.model}:${c.bodyType}`)))
    .digest('hex')
    .slice(0, 16);
}

function loadCustomModelsFromDisk(): Array<{ entry: VehicleCatalogEntry; embedding: Float32Array }> {
  try {
    if (!fs.existsSync(CUSTOM_MODELS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(CUSTOM_MODELS_FILE, 'utf8')) as CustomModelRecord[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((r) => r && r.id && r.make && r.model && Array.isArray(r.embedding) && r.embedding.length === 512)
      .map((r) => ({
        entry: {
          id: r.id,
          make: r.make,
          model: r.model,
          bodyType: r.bodyType || 'SUV / 4x4',
          regionTag: r.regionTag || 'UAE Popular',
          isCustom: true,
          sampleCount: r.sampleCount || 1,
          updatedAt: r.updatedAt,
        },
        embedding: l2Normalize(r.embedding),
      }));
  } catch {
    return [];
  }
}

function saveCustomModelsToDisk(models: Array<{ entry: VehicleCatalogEntry; embedding: Float32Array }>) {
  if (!fs.existsSync(CV_CACHE_DIR)) {
    fs.mkdirSync(CV_CACHE_DIR, { recursive: true });
  }
  const payload: CustomModelRecord[] = models.map((m) => ({
    ...m.entry,
    isCustom: true,
    sampleCount: m.entry.sampleCount || 1,
    updatedAt: m.entry.updatedAt || new Date().toISOString(),
    embedding: Array.from(m.embedding),
  }));
  fs.writeFileSync(CUSTOM_MODELS_FILE, JSON.stringify(payload, null, 2));
}

async function getClipRuntime(): Promise<ClipRuntime> {
  if (!runtimePromise) {
    runtimePromise = (async () => {
      if (!fs.existsSync(CV_CACHE_DIR)) {
        fs.mkdirSync(CV_CACHE_DIR, { recursive: true });
      }
      transformersEnv.cacheDir = CV_CACHE_DIR;
      transformersEnv.allowLocalModels = true;

      const [tokenizer, textModel, processor, visionModel] = await Promise.all([
        AutoTokenizer.from_pretrained(MODEL_ID),
        CLIPTextModelWithProjection.from_pretrained(MODEL_ID, { dtype: 'q8' }),
        AutoProcessor.from_pretrained(MODEL_ID),
        CLIPVisionModelWithProjection.from_pretrained(MODEL_ID, { dtype: 'q8' }),
      ]);

      const expectedHash = computeCatalogHash();
      let sceneEmbeddings: Float32Array[] | null = null;
      let bodyEmbeddings: Float32Array[] | null = null;
      let colorEmbeddings: Float32Array[] | null = null;
      let catalogEmbeddings: Float32Array[] | null = null;

      if (fs.existsSync(CATALOG_EMBEDDINGS_FILE)) {
        try {
          const cached = JSON.parse(fs.readFileSync(CATALOG_EMBEDDINGS_FILE, 'utf8')) as CachedEmbeddingsFile;
          if (
            cached.version === 'v1' &&
            cached.catalogHash === expectedHash &&
            cached.catalogEmbeddings?.length === BUILTIN_VEHICLE_CATALOG.length
          ) {
            sceneEmbeddings = cached.sceneEmbeddings.map((v) => l2Normalize(v));
            bodyEmbeddings = cached.bodyEmbeddings.map((v) => l2Normalize(v));
            colorEmbeddings = cached.colorEmbeddings.map((v) => l2Normalize(v));
            catalogEmbeddings = cached.catalogEmbeddings.map((v) => l2Normalize(v));
          }
        } catch {
          // recompute cache
        }
      }

      if (!sceneEmbeddings || !bodyEmbeddings || !colorEmbeddings || !catalogEmbeddings) {
        sceneEmbeddings = await encodeTextsBatch(tokenizer, textModel, SCENE_PROMPTS);
        bodyEmbeddings = await encodeTextsBatch(
          tokenizer,
          textModel,
          BODY_TYPE_PROMPTS.map((b) => b.prompt)
        );
        colorEmbeddings = await encodeTextsBatch(
          tokenizer,
          textModel,
          COLOR_PROMPTS.map((c) => c.prompt)
        );

        // Two-prompt ensemble per vehicle model for sharper visual separation
        const promptsA = BUILTIN_VEHICLE_CATALOG.map(
          (v) => `a parking lot or street photo of a ${v.make} ${v.model} ${v.bodyType}`
        );
        const promptsB = BUILTIN_VEHICLE_CATALOG.map(
          (v) => `rear or front exterior view of a ${v.make} ${v.model} car`
        );
        const [embA, embB] = await Promise.all([
          encodeTextsBatch(tokenizer, textModel, promptsA),
          encodeTextsBatch(tokenizer, textModel, promptsB),
        ]);
        catalogEmbeddings = embA.map((a, idx) => {
          const b = embB[idx];
          const avg = new Float32Array(a.length);
          for (let k = 0; k < a.length; k++) avg[k] = (a[k] + b[k]) * 0.5;
          return l2Normalize(avg);
        });

        const toSave: CachedEmbeddingsFile = {
          version: 'v1',
          catalogHash: expectedHash,
          sceneEmbeddings: sceneEmbeddings.map((v) => Array.from(v)),
          bodyEmbeddings: bodyEmbeddings.map((v) => Array.from(v)),
          colorEmbeddings: colorEmbeddings.map((v) => Array.from(v)),
          catalogEmbeddings: catalogEmbeddings.map((v) => Array.from(v)),
        };
        fs.writeFileSync(CATALOG_EMBEDDINGS_FILE, JSON.stringify(toSave));
      }

      const customModels = loadCustomModelsFromDisk();

      return {
        tokenizer,
        textModel,
        processor,
        visionModel,
        sceneEmbeddings,
        bodyEmbeddings,
        colorEmbeddings,
        catalogEmbeddings,
        customModels,
      };
    })().catch((err) => {
      runtimePromise = null;
      throw err;
    });
  }
  return runtimePromise;
}

function runSerializedCv<T>(fn: (rt: ClipRuntime) => Promise<T>): Promise<T> {
  const next = runtimeQueue.then(async () => {
    const rt = await getClipRuntime();
    return fn(rt);
  });
  runtimeQueue = next.catch(() => {});
  return next;
}

export async function classifyVehicleFromBuffer(imageBuf: Buffer): Promise<VehicleCvResult> {
  const startedAt = Date.now();
  return runSerializedCv(async (rt) => {
    const imgEmbed = await encodeImageBuffer(rt.processor, rt.visionModel, imageBuf);

    // 1. Scene gate: distinguish tight plate-only close-ups (+0.069 diff) vs real vehicle photos (-0.003 to +0.02 diff)
    const sceneLogits = rt.sceneEmbeddings.map((e) => dot(imgEmbed, e));
    const isPlateCloseup = sceneLogits[0] - sceneLogits[1] > 0.042;

    const totalCatalogSize = BUILTIN_VEHICLE_CATALOG.length + rt.customModels.length;

    if (isPlateCloseup) {
      return {
        vehicleDetected: false,
        sceneType: 'plate_closeup',
        make: 'Unknown',
        model: 'Unknown',
        fullName: 'Plate Close-up Only',
        bodyType: 'Unknown',
        bodyConfidence: 0,
        color: 'Unknown',
        colorConfidence: 0,
        modelConfidence: 0,
        topCandidates: [],
        catalogSize: totalCatalogSize,
        customModelsCount: rt.customModels.length,
        engine: 'ParkHub Local ONNX CLIP-ViT Vehicle Classifier (Zero-Token)',
        tokenCost: 0,
        latencyMs: Date.now() - startedAt,
      };
    }

    // 2. Body type classification
    const bodyLogits = rt.bodyEmbeddings.map((e) => dot(imgEmbed, e));
    const bodyProbs = softmax(bodyLogits, 35);
    let bestBodyIdx = 0;
    for (let i = 1; i < bodyProbs.length; i++) {
      if (bodyProbs[i] > bodyProbs[bestBodyIdx]) bestBodyIdx = i;
    }
    const bestBodyType = BODY_TYPE_PROMPTS[bestBodyIdx].type;
    const bodyConfidence = Math.round(bodyProbs[bestBodyIdx] * 1000) / 1000;

    // 3. Exterior paint color classification
    const colorLogits = rt.colorEmbeddings.map((e) => dot(imgEmbed, e));
    const colorProbs = softmax(colorLogits, 32);
    let bestColorIdx = 0;
    for (let i = 1; i < colorProbs.length; i++) {
      if (colorProbs[i] > colorProbs[bestColorIdx]) bestColorIdx = i;
    }
    const bestColor = COLOR_PROMPTS[bestColorIdx].color;
    const colorConfidence = Math.round(colorProbs[bestColorIdx] * 1000) / 1000;

    // 4. Make & Model classification across ALL built-in + custom trained models
    const allEntries: Array<{ entry: VehicleCatalogEntry; sim: number }> = [];
    for (let i = 0; i < BUILTIN_VEHICLE_CATALOG.length; i++) {
      const entry = BUILTIN_VEHICLE_CATALOG[i];
      let sim = dot(imgEmbed, rt.catalogEmbeddings[i]);
      // Gentle body-type coherence boost when body classification is confident
      if (bodyConfidence >= 0.45 && entry.bodyType === bestBodyType) {
        sim += 0.015;
      }
      allEntries.push({ entry, sim });
    }
    for (const custom of rt.customModels) {
      let sim = dot(imgEmbed, custom.embedding);
      if (bodyConfidence >= 0.45 && custom.entry.bodyType === bestBodyType) {
        sim += 0.015;
      }
      allEntries.push({ entry: custom.entry, sim });
    }

    allEntries.sort((a, b) => b.sim - a.sim);
    const topPool = allEntries.slice(0, 8);
    const poolProbs = softmax(
      topPool.map((x) => x.sim),
      38
    );

    const topCandidates: VehicleModelCandidate[] = topPool.slice(0, 3).map((item, idx) => ({
      id: item.entry.id,
      make: item.entry.make,
      model: item.entry.model,
      fullName: `${item.entry.make} ${item.entry.model}`,
      bodyType: item.entry.bodyType,
      confidence: Math.round(Math.min(0.98, Math.max(0.12, poolProbs[idx])) * 1000) / 1000,
      isCustom: item.entry.isCustom,
    }));

    const top = topCandidates[0];
    const resolvedBodyType = bodyConfidence >= 0.42 ? bestBodyType : top.bodyType;
    return {
      vehicleDetected: true,
      sceneType: 'vehicle_photo',
      make: top.make,
      model: top.model,
      fullName: top.fullName,
      bodyType: resolvedBodyType,
      bodyConfidence,
      color: bestColor,
      colorConfidence,
      modelConfidence: top.confidence,
      topCandidates,
      catalogSize: totalCatalogSize,
      customModelsCount: rt.customModels.length,
      engine: 'ParkHub Local ONNX CLIP-ViT Vehicle Classifier (Zero-Token)',
      tokenCost: 0,
      latencyMs: Date.now() - startedAt,
    };
  });
}

export function getVehicleCatalogSummary(): {
  totalModels: number;
  builtinCount: number;
  customCount: number;
  makes: string[];
  bodyTypes: VehicleBodyType[];
  customModels: VehicleCatalogEntry[];
  builtinSample: VehicleCatalogEntry[];
  allModels: VehicleCatalogEntry[];
  engine: string;
  tokenCost: 0;
} {
  const customDisk = loadCustomModelsFromDisk().map((m) => m.entry);
  const all = [...customDisk, ...BUILTIN_VEHICLE_CATALOG];
  const makes = Array.from(new Set(all.map((m) => m.make))).sort();
  return {
    totalModels: all.length,
    builtinCount: BUILTIN_VEHICLE_CATALOG.length,
    customCount: customDisk.length,
    makes,
    bodyTypes: BODY_TYPE_PROMPTS.map((b) => b.type),
    customModels: customDisk,
    builtinSample: BUILTIN_VEHICLE_CATALOG.slice(0, 24),
    allModels: all,
    engine: 'ParkHub Local ONNX CLIP-ViT Vehicle Classifier (Zero-Token)',
    tokenCost: 0,
  };
}

export async function trainCustomVehicleModel(params: {
  make: string;
  model: string;
  bodyType: VehicleBodyType;
  imageBuffer?: Buffer;
}): Promise<{
  entry: VehicleCatalogEntry;
  totalModels: number;
  customCount: number;
  usedVisualPhoto: boolean;
}> {
  const cleanMake = params.make.trim().slice(0, 48);
  const cleanModel = params.model.trim().slice(0, 64);
  if (!cleanMake || !cleanModel) {
    throw Object.assign(new Error('Vehicle make and model name are required'), { statusCode: 400 });
  }
  const validBodies = new Set(BODY_TYPE_PROMPTS.map((b) => b.type));
  const bodyType: VehicleBodyType = validBodies.has(params.bodyType) ? params.bodyType : 'SUV / 4x4';
  const id = `custom-${cleanMake}-${cleanModel}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);

  return runSerializedCv(async (rt) => {
    const textPrompts = [
      `a parking lot or street photo of a ${cleanMake} ${cleanModel} ${bodyType}`,
      `rear or front exterior view of a ${cleanMake} ${cleanModel} car`,
    ];
    const textEmbeds = await encodeTextsBatch(rt.tokenizer, rt.textModel, textPrompts);
    const avgText = new Float32Array(textEmbeds[0].length);
    for (let i = 0; i < avgText.length; i++) {
      avgText[i] = (textEmbeds[0][i] + textEmbeds[1][i]) * 0.5;
    }
    const textNorm = l2Normalize(avgText);

    let finalEmbed = textNorm;
    let usedVisualPhoto = false;
    if (params.imageBuffer && params.imageBuffer.length > 0) {
      const imgEmbed = await encodeImageBuffer(rt.processor, rt.visionModel, params.imageBuffer);
      const blended = new Float32Array(imgEmbed.length);
      for (let i = 0; i < imgEmbed.length; i++) {
        blended[i] = imgEmbed[i] * 0.65 + textNorm[i] * 0.35;
      }
      finalEmbed = l2Normalize(blended);
      usedVisualPhoto = true;
    }

    const existingIdx = rt.customModels.findIndex((m) => m.entry.id === id);
    let savedEntry: VehicleCatalogEntry;
    if (existingIdx >= 0) {
      const existing = rt.customModels[existingIdx];
      const prevCount = existing.entry.sampleCount || 1;
      const merged = new Float32Array(finalEmbed.length);
      for (let i = 0; i < finalEmbed.length; i++) {
        merged[i] = (existing.embedding[i] * prevCount + finalEmbed[i]) / (prevCount + 1);
      }
      savedEntry = {
        ...existing.entry,
        make: cleanMake,
        model: cleanModel,
        bodyType,
        isCustom: true,
        sampleCount: prevCount + 1,
        updatedAt: new Date().toISOString(),
      };
      rt.customModels[existingIdx] = {
        entry: savedEntry,
        embedding: l2Normalize(merged),
      };
    } else {
      savedEntry = {
        id,
        make: cleanMake,
        model: cleanModel,
        bodyType,
        regionTag: 'UAE Popular',
        isCustom: true,
        sampleCount: 1,
        updatedAt: new Date().toISOString(),
      };
      rt.customModels.unshift({
        entry: savedEntry,
        embedding: finalEmbed,
      });
    }

    saveCustomModelsToDisk(rt.customModels);

    return {
      entry: savedEntry,
      totalModels: BUILTIN_VEHICLE_CATALOG.length + rt.customModels.length,
      customCount: rt.customModels.length,
      usedVisualPhoto,
    };
  });
}
