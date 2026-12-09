// Canonical Vite-bundled static media imports so every photo, background image,
// hardware cutout, vehicle studio render, and brand logo is emitted cleanly into
// production `dist/` and `dist-mobile/` bundles for live publishing.

import saaedOfficialLogo from './images/Saaed_Logo_2__1__f81fd3df.webp';
import iconPmsPng from './images/pms_parking_transparent.webp';
import iconRobotPng from './images/lynx_robot_transparent.webp';
import iconAnprPng from './images/anpr_camera_transparent.webp';

import heroParkingBanner from './images/smart_parking_hero_banner_1794559940134.webp';
import aerialPlazaMap from './images/aerial_parking_plaza_map_1794559940669.webp';
import robotPatrolFeed from './images/robot_patrol_feed_1794559479186.webp';
import anprCameraFeedA from './images/anpr_camera_feed_a_1794559479266.webp';
import anprCameraFeedB from './images/anpr_camera_feed_b_1794559481141.webp';
import mobilePatrolVehicle from './images/mobile_anpr_patrol_vehicle_1794559941399.webp';
import operatorAvatar from './images/operator_avatar_1794559480881.webp';

import violationEvidenceSuv from './images/violation_evidence_suv_1794650503324.webp';
import violationEvidenceSedan from './images/violation_evidence_sedan_1794650503530.webp';
import violationEvidenceEv from './images/violation_evidence_ev_1794650505121.webp';

import carSuvStudio from './images/car_suv_studio_1794818790953.webp';
import carSedanStudio from './images/car_sedan_studio_1794818792373.webp';
import carEvStudio from './images/car_ev_studio_1794818792576.webp';

import walkthroughCoupePng from './images/walkthrough_coupe_transparent.webp';
import walkthroughEvCrossoverPng from './images/walkthrough_ev_crossover_transparent.webp';
import walkthroughRoadsterPng from './images/walkthrough_roadster_transparent.webp';

export {
  saaedOfficialLogo,
  iconPmsPng,
  iconRobotPng,
  iconAnprPng,
  heroParkingBanner,
  aerialPlazaMap,
  robotPatrolFeed,
  anprCameraFeedA,
  anprCameraFeedB,
  mobilePatrolVehicle,
  operatorAvatar,
  violationEvidenceSuv,
  violationEvidenceSedan,
  violationEvidenceEv,
  carSuvStudio,
  carSedanStudio,
  carEvStudio,
  walkthroughCoupePng,
  walkthroughEvCrossoverPng,
  walkthroughRoadsterPng,
};

const API_IMAGE_FALLBACK_MAP: Record<string, string> = {
  '/assets/images/smart_parking_hero_banner_1794559940134.jpg': heroParkingBanner,
  '/assets/images/aerial_parking_plaza_map_1794559940669.jpg': aerialPlazaMap,
  '/assets/images/robot_patrol_feed_1794559479186.jpg': robotPatrolFeed,
  '/assets/images/anpr_camera_feed_a_1794559479266.jpg': anprCameraFeedA,
  '/assets/images/anpr_camera_feed_b_1794559481141.jpg': anprCameraFeedB,
  '/assets/images/mobile_anpr_patrol_vehicle_1794559941399.jpg': mobilePatrolVehicle,
  '/assets/images/operator_avatar_1794559480881.jpg': operatorAvatar,
  '/assets/images/violation_evidence_suv_1794650503324.jpg': violationEvidenceSuv,
  '/assets/images/violation_evidence_sedan_1794650503530.jpg': violationEvidenceSedan,
  '/assets/images/violation_evidence_ev_1794650505121.jpg': violationEvidenceEv,
  '/assets/aistudio/Saaed_Logo_2__1__f81fd3df.png': saaedOfficialLogo,
  '/assets/aistudio/pms_parking_transparent.png': iconPmsPng,
  '/assets/aistudio/lynx_robot_transparent.png': iconRobotPng,
  '/assets/aistudio/anpr_camera_transparent.png': iconAnprPng,
  '/assets/images/car_suv_studio_1794818790953.jpg': carSuvStudio,
  '/assets/images/car_sedan_studio_1794818792373.jpg': carSedanStudio,
  '/assets/images/car_ev_studio_1794818792576.jpg': carEvStudio,
  '/assets/images/walkthrough_coupe_transparent.png': walkthroughCoupePng,
  '/assets/images/walkthrough_ev_crossover_transparent.png': walkthroughEvCrossoverPng,
  '/assets/images/walkthrough_roadster_transparent.png': walkthroughRoadsterPng,
};

export function resolveMediaUrl(url?: string | null, fallback = aerialPlazaMap): string {
  if (!url) return fallback;
  return API_IMAGE_FALLBACK_MAP[url] || url;
}
