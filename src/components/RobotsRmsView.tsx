import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ChevronDown,
  Cpu,
  Navigation,
  Radio,
  Radar,
  Send,
} from 'lucide-react';
import type { ParkingHubState } from '../types/parkingHub';
import { ConnectionStatusLabel, ResilientImage } from './StatusText';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import { ICON_ROBOT_PNG } from './BrandLogos';
import { PatrolRobotSvgIcon } from './UaePlateAndDossier';
import { resolveMediaUrl, robotPatrolFeed } from '../assets/media';

const ROBOT_BG_PHOTO = robotPatrolFeed;

interface RobotsRmsViewProps {
  state: ParkingHubState;
  lang?: Language;
  onDispatchRobot: (payload: {
    robotId: string;
    taskType: 'patrol' | 'reinspect' | 'return_dock';
    targetZoneId: string;
    targetSpaceId?: string;
  }) => Promise<void>;
}

export function RobotsRmsView({ state, lang = 'en', onDispatchRobot }: RobotsRmsViewProps) {
  const t = TRANSLATIONS[lang];
  const [selectedRobotId, setSelectedRobotId] = useState(state.robots[0]?.id || '');
  const [taskType, setTaskType] = useState<'patrol' | 'reinspect' | 'return_dock'>('patrol');
  const [targetZoneId, setTargetZoneId] = useState(state.zones[0]?.id || 'PZ_A1');
  const [targetSpaceId, setTargetSpaceId] = useState(state.spaces[0]?.id || 'A04');
  const [dispatching, setDispatching] = useState(false);

  useEffect(() => {
    if (state.robots.length > 0 && !state.robots.some((r) => r.id === selectedRobotId)) {
      setSelectedRobotId(state.robots[0].id);
    }
    if (state.zones.length > 0 && !state.zones.some((z) => z.id === targetZoneId)) {
      const nextZoneId = state.zones[0].id;
      setTargetZoneId(nextZoneId);
      const firstSpace = state.spaces.find((s) => s.zoneId === nextZoneId);
      if (firstSpace) setTargetSpaceId(firstSpace.id);
    }
  }, [state.robots, state.zones, state.spaces, selectedRobotId, targetZoneId]);

  const selectedRobot =
    state.robots.find((r) => r.id === selectedRobotId) || state.robots[0];

  const zoneSpaces = state.spaces.filter((s) => s.zoneId === targetZoneId);

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRobot) return;
    setDispatching(true);
    try {
      await onDispatchRobot({
        robotId: selectedRobot.id,
        taskType,
        targetZoneId,
        targetSpaceId: taskType === 'reinspect' ? targetSpaceId : undefined,
      });
    } finally {
      setDispatching(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Fleet Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-emerald-300/75 via-white/90 to-sky-300/65 dark:from-emerald-500/45 dark:via-slate-700/80 dark:to-sky-500/40 shadow-2xs">
          <div className="h-full bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-2xl p-3.5">
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400">{t.rmsConnectedUnits}</div>
            <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {state.robots.length}
            </div>
            <div className="mt-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              {state.robots.filter((r) => r.status !== 'offline').length} {t.rmsOnlineInFleet}
            </div>
          </div>
        </div>
        <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-sky-300/75 via-white/90 to-indigo-300/65 dark:from-sky-500/45 dark:via-slate-700/80 dark:to-indigo-500/40 shadow-2xs">
          <div className="h-full bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-2xl p-3.5">
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400">{t.rmsActiveMissions}</div>
            <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {
                state.robots.filter(
                  (r) => r.status === 'patrolling' || r.status === 'reinspecting'
                ).length
              }
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {t.rmsActiveMissionsSub}
            </div>
          </div>
        </div>
        <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-teal-300/75 via-white/90 to-emerald-300/65 dark:from-teal-500/45 dark:via-slate-700/80 dark:to-emerald-500/40 shadow-2xs">
          <div className="h-full bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-2xl p-3.5">
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400">{t.rmsSensorStack}</div>
            <div className="mt-1.5 text-sm font-extrabold font-mono text-slate-900 dark:text-slate-100">
              Hesai XT32M2X + IMX462
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {t.rmsSensorStackSub}
            </div>
          </div>
        </div>
        <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-sky-300/75 via-white/90 to-slate-300/65 dark:from-sky-500/45 dark:via-slate-700/80 dark:to-slate-600/50 shadow-2xs">
          <div className="h-full bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-2xl p-3.5">
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400">{t.rmsGatewayEndpoint}</div>
            <div className="mt-1.5 text-xs font-mono font-bold text-[#0054A6] dark:text-sky-400 truncate">
              POST /api/hub/dispatch/robot
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {t.rmsGatewaySub}
            </div>
          </div>
        </div>
      </div>

      {/* Main Split: Fleet List + Active Unit Telemetry & Mission Control */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Fleet List with Robot Photo Background Fading Top-Right -> Bottom-Left */}
        <div className="xl:col-span-5 p-[1.5px] rounded-[25.5px] bg-gradient-to-br from-emerald-300/70 via-white/95 to-sky-300/60 dark:from-emerald-500/40 dark:via-slate-700/80 dark:to-sky-500/40 shadow-xs">
          <div className="bg-white/78 dark:bg-[#111827]/84 backdrop-blur-2xl rounded-3xl p-3 space-y-2.5">
          {state.robots.map((robot) => {
            const active = selectedRobot?.id === robot.id;
            return (
              <div
                key={robot.id}
                className={`p-[1.5px] rounded-[17.5px] transition-all shadow-2xs ${
                  active
                    ? 'bg-gradient-to-br from-emerald-500 via-teal-400 to-sky-500 shadow-emerald-500/15'
                    : 'bg-gradient-to-br from-slate-200/90 via-white/95 to-emerald-200/75 dark:from-slate-700/85 dark:via-slate-800/70 dark:to-emerald-600/35 hover:from-emerald-400/75 hover:to-teal-400/75'
                }`}
              >
              <motion.button
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.99 }}
                onClick={() => setSelectedRobotId(robot.id)}
                className="group relative overflow-hidden w-full text-start p-4 rounded-2xl bg-white/95 dark:bg-slate-900/95 transition-all cursor-pointer"
              >
                {/* Robot Photo Fading Top-Right -> Bottom-Left (-19% opacity) */}
                <img
                  src={resolveMediaUrl(robot.feedImage, ROBOT_BG_PHOTO)}
                  alt={robot.id}
                  className="absolute inset-0 w-full h-full object-cover object-right-top opacity-[0.81] transition-transform duration-500 group-hover:scale-105"
                />
                <div
                  className="absolute inset-0 dark:hidden"
                  style={{
                    background:
                      'linear-gradient(225deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.58) 38%, rgba(255,255,255,0.93) 70%, rgba(255,255,255,0.98) 100%)',
                  }}
                />
                <div
                  className="hidden dark:block absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(225deg, rgba(15,23,42,0.14) 0%, rgba(15,23,42,0.72) 40%, rgba(15,23,42,0.95) 72%, rgba(15,23,42,0.99) 100%)',
                  }}
                />

                <div className="relative z-10">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-emerald-500/15 backdrop-blur-md border border-emerald-500/35 flex items-center justify-center shrink-0">
                        <PatrolRobotSvgIcon
                          className="w-6 h-6"
                          active={robot.status === 'patrolling' || robot.status === 'reinspecting'}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                          {robot.id}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300 truncate">
                          {robot.model} · {robot.zoneId}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <ConnectionStatusLabel status={robot.status} lang={lang} />
                      <div className="px-1.5 py-0.5 rounded-lg bg-white/85 dark:bg-slate-900/85 border border-emerald-400/45 backdrop-blur-md shadow-2xs flex items-center justify-center">
                        <img
                          src={ICON_ROBOT_PNG}
                          alt={`${robot.id} Robot Logo`}
                          className="w-8 h-6 object-contain drop-shadow-[0_2px_4px_rgba(15,41,66,0.22)]"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-2 text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[82%]">
                    {robot.currentTask}
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-3 text-[11px] font-mono max-w-[88%]">
                    <div>
                      <div className="flex justify-between text-slate-600 dark:text-slate-300 mb-1">
                        <span>{t.batLabel} 1</span>
                        <span className="tabular-nums font-bold">{robot.battery1}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            robot.battery1 > 50
                              ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                              : robot.battery1 > 25
                                ? 'bg-amber-500'
                                : 'bg-gradient-to-r from-[#E11D48] to-[#BE123C]'
                          }`}
                          style={{ width: `${robot.battery1}%` }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-slate-600 dark:text-slate-300 mb-1">
                        <span>{t.batLabel} 2</span>
                        <span className="tabular-nums font-bold">{robot.battery2}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            robot.battery2 > 50
                              ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                              : robot.battery2 > 25
                                ? 'bg-amber-500'
                                : 'bg-gradient-to-r from-[#E11D48] to-[#BE123C]'
                          }`}
                          style={{ width: `${robot.battery2}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </motion.button>
              </div>
            );
          })}
          </div>
        </div>

        {/* Selected Robot Telemetry & Dispatch */}
        {selectedRobot && (
          <div className="xl:col-span-7 space-y-4">
            <div className="p-[1.5px] rounded-[25.5px] bg-gradient-to-br from-emerald-300/75 via-white/95 to-sky-300/65 dark:from-emerald-500/40 dark:via-slate-700/80 dark:to-sky-500/40 shadow-xs">
            <div className="bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-3xl overflow-hidden p-4 space-y-4">
              <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-emerald-400/70 via-slate-200/80 to-sky-400/70 dark:from-emerald-500/45 dark:via-slate-700/80 dark:to-sky-500/45">
              <div className="relative rounded-2xl overflow-hidden bg-slate-950">
                <ResilientImage
                  src={resolveMediaUrl(selectedRobot.feedImage, ROBOT_BG_PHOTO)}
                  alt={`Optical stream from ${selectedRobot.id}`}
                  className="w-full h-64 object-cover"
                />
                <div className="absolute top-3 start-3 px-2.5 py-1 rounded-xl bg-slate-950/80 backdrop-blur-md text-xs font-mono font-bold text-white flex items-center gap-2 border border-white/15">
                  <PatrolRobotSvgIcon className="w-4 h-4" />
                  <span>{selectedRobot.id} · {selectedRobot.zoneId}</span>
                </div>
                <div className="absolute top-3 end-3">
                  <ConnectionStatusLabel status={selectedRobot.status} lang={lang} />
                </div>
                <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-center justify-between text-xs text-white font-mono">
                  <span>
                    ({Math.round(selectedRobot.x)}, {Math.round(selectedRobot.y)})
                  </span>
                  <span className="tabular-nums">
                    {selectedRobot.speedMps.toFixed(1)} m/s · {selectedRobot.gpsFix}
                  </span>
                </div>
              </div>
              </div>

              {/* Hardware Modules Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-emerald-300/75 via-slate-200/80 to-teal-300/70 dark:from-emerald-500/40 dark:via-slate-700/80 dark:to-teal-500/35">
                  <div className="h-full p-3 rounded-2xl bg-slate-50/95 dark:bg-slate-900/90">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <Radar className="w-3.5 h-3.5 text-emerald-500" />
                      <span>{t.rmsLidarLabel}</span>
                    </div>
                    <div className="mt-1 font-mono font-bold text-slate-900 dark:text-slate-100">
                      {selectedRobot.lidarModel}
                    </div>
                  </div>
                </div>
                <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-sky-300/75 via-slate-200/80 to-blue-300/70 dark:from-sky-500/40 dark:via-slate-700/80 dark:to-blue-500/35">
                  <div className="h-full p-3 rounded-2xl bg-slate-50/95 dark:bg-slate-900/90">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <Navigation className="w-3.5 h-3.5 text-sky-500" />
                      <span>{t.rmsPosLabel}</span>
                    </div>
                    <div className="mt-1 font-mono font-bold text-slate-900 dark:text-slate-100">
                      {selectedRobot.gpsFix}
                    </div>
                  </div>
                </div>
                <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-indigo-300/75 via-slate-200/80 to-sky-300/70 dark:from-indigo-500/40 dark:via-slate-700/80 dark:to-sky-500/35">
                  <div className="h-full p-3 rounded-2xl bg-slate-50/95 dark:bg-slate-900/90">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <Cpu className="w-3.5 h-3.5 text-indigo-500" />
                      <span>{t.rmsAiLabel}</span>
                    </div>
                    <div className="mt-1 font-mono font-bold text-slate-900 dark:text-slate-100 truncate">
                      {selectedRobot.computeModule}
                    </div>
                  </div>
                </div>
                <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-amber-300/75 via-slate-200/80 to-orange-300/70 dark:from-amber-500/40 dark:via-slate-700/80 dark:to-orange-500/35">
                  <div className="h-full p-3 rounded-2xl bg-slate-50/95 dark:bg-slate-900/90">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <Radio className="w-3.5 h-3.5 text-amber-500" />
                      <span>{t.rmsLteLabel}</span>
                    </div>
                    <div className="mt-1 font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {selectedRobot.lteSignalDbm} dBm
                    </div>
                  </div>
                </div>
              </div>
            </div>
            </div>

            {/* Hub -> RMS Task Dispatcher */}
            <div className="p-[1.5px] rounded-[25.5px] bg-gradient-to-br from-emerald-300/75 via-white/95 to-teal-300/65 dark:from-emerald-500/40 dark:via-slate-700/80 dark:to-teal-500/40 shadow-xs">
            <form
              onSubmit={handleDispatch}
              className="bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-3xl p-4 space-y-3.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t.rmsMissionType}
                  </label>
                  <div className="relative">
                    <select
                      value={taskType}
                      onChange={(e) =>
                        setTaskType(e.target.value as 'patrol' | 'reinspect' | 'return_dock')
                      }
                      className="w-full appearance-none ps-3 pe-8 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                    >
                      <option value="patrol">{t.rmsMissionPatrol}</option>
                      <option value="reinspect">{t.rmsMissionReinspect}</option>
                      <option value="return_dock">{t.rmsMissionDock}</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t.rmsTargetZone}
                  </label>
                  <div className="relative">
                    <select
                      value={targetZoneId}
                      onChange={(e) => {
                        const zId = e.target.value;
                        setTargetZoneId(zId);
                        const firstBay = state.spaces.find((s) => s.zoneId === zId);
                        if (firstBay) setTargetSpaceId(firstBay.id);
                      }}
                      className="w-full appearance-none ps-3 pe-8 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                    >
                      {state.zones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.code} — {z.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t.rmsTargetSlot}
                  </label>
                  <div className="relative">
                    <select
                      value={targetSpaceId}
                      onChange={(e) => setTargetSpaceId(e.target.value)}
                      disabled={taskType !== 'reinspect'}
                      className="w-full appearance-none ps-3 pe-8 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 disabled:opacity-50 cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                    >
                      {zoneSpaces.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code} ({s.type})
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {t.rmsTargetRobot} <strong className="text-slate-800 dark:text-slate-200">{selectedRobot.id}</strong>
                </span>
                <button
                  type="submit"
                  disabled={dispatching}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm shadow-emerald-600/20 transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{dispatching ? t.rmsSendingCommandBtn : t.rmsSendCommandBtn}</span>
                </button>
              </div>
            </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

