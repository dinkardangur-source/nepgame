import React, { useEffect, useRef, useState } from 'react';
import {
  BUILDING_TEMPLATES,
  InsideKingdomState,
  KingdomBuildQueueItem,
  MergeBuildingCategory,
  OUTER_BUILD_CATEGORIES,
  OUTER_BUILD_DURATION_SEC,
  OuterBuildCategory,
} from '../game/InsideKingdom3D';
import { SimCountdownText } from '../game/simClockStore';
import type { CommandHubTab } from './CommandHubDrawer';
import {
  ASSET_3D_SLOT_MAP,
  Asset3DCategory,
  Asset3DStatusMap,
  Custom3DModelSlotId,
} from '../services/customCastleModelStore';

interface InsideKingdomViewProps {
  kingdomState: InsideKingdomState | null;
  resources: {
    wood: number;
    stone: number;
    iron: number;
    food: number;
    crystal: number;
    gold: number;
    gems: number;
  };
  buildingQueue: KingdomBuildQueueItem[];
  trainingSpeedupMinutes: number;
  onSpendResources: (cost: { wood: number; stone: number; iron: number; food: number }) => boolean;
  onGrantReward: (
    type: 'wood' | 'stone' | 'iron' | 'food' | 'crystal' | 'gold' | 'gems',
    amount: number,
    label: string
  ) => void;
  onSelectPlot: (plotId: string) => void;
  onMergeSelected: () => boolean;
  onAutoMergeAll: () => number;
  onQueueBuilding: (category: OuterBuildCategory, preferredPlotId?: string) => boolean;
  onCancelBuild: (jobId: string) => void;
  onSpeedUpBuild: (jobId: string) => void;
  onDemolishOuterPlot?: (plotId: string) => boolean;
  onUpgradeKeep: () => boolean;
  onDispatchTrainedTroops?: (slotIndex: number, count: number) => void;
  onOpenBarracksHub?: () => void;
  onOpenLinkedHub?: (tab: CommandHubTab) => void;
  onShowToast: (msg: string) => void;
  onReturnToWorld: () => void;
  asset3DStatusMap?: Asset3DStatusMap;
  onUploadAsset3DGlb?: (slotId: Custom3DModelSlotId, file: File) => Promise<void>;
  onResetAsset3DGlb?: (slotId: Custom3DModelSlotId) => Promise<void>;
  onOpenAssetStudio?: (category?: Asset3DCategory | 'all', slotId?: Custom3DModelSlotId | null) => void;
}

function resolveKingdomBuildingSlotId(category: MergeBuildingCategory): Custom3DModelSlotId | null {
  if (category === 'wall_gate') return null;
  if (category === 'tower') return 'watch_tower';
  if (category === 'mill') return 'lumber_mill';
  if (category === 'shrine') return 'alliance_hall';
  return Object.prototype.hasOwnProperty.call(ASSET_3D_SLOT_MAP, category)
    ? (category as Custom3DModelSlotId)
    : null;
}

const OUTER_DESCRIPTIONS: Record<OuterBuildCategory, string> = {
  food_farm: 'Produces Food reserves for army upkeep',
  gold_mine: 'Extracts Royal Gold from foothills',
  lumber_mill: 'Produces Timber and Lumber reserves',
  stone_quarry: 'Quarries cut Granite and Stone blocks',
  barracks: 'Trains Infantry, Archers, and Cavalry',
};

export const InsideKingdomView: React.FC<InsideKingdomViewProps> = ({
  kingdomState,
  resources,
  buildingQueue,
  trainingSpeedupMinutes,
  onSpendResources,
  onGrantReward,
  onMergeSelected,
  onAutoMergeAll,
  onQueueBuilding,
  onCancelBuild,
  onSpeedUpBuild,
  onDemolishOuterPlot,
  onUpgradeKeep,
  onDispatchTrainedTroops,
  onOpenBarracksHub,
  onOpenLinkedHub,
  onShowToast,
  asset3DStatusMap,
  onUploadAsset3DGlb,
  onResetAsset3DGlb,
  onOpenAssetStudio,
}) => {
  const [inspectorDismissed, setInspectorDismissed] = useState(false);
  const [isBuildDrawerOpen, setIsBuildDrawerOpen] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const selectedSlotGlbInputRef = useRef<HTMLInputElement | null>(null);
  const [slotGlbBusy, setSlotGlbBusy] = useState(false);
  const [slotGlbError, setSlotGlbError] = useState<string | null>(null);

  const selectedPlotId = kingdomState?.selectedPlotId ?? null;
  useEffect(() => {
    setInspectorDismissed(false);
    setSlotGlbError(null);
  }, [selectedPlotId]);

  const activeBuild = buildingQueue[0] ?? null;
  useEffect(() => {
    if (!isBuildDrawerOpen || !activeBuild || activeBuild.completesAt === null) return;
    setNowTick(Date.now());
    const id = window.setInterval(() => setNowTick(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [isBuildDrawerOpen, activeBuild]);

  if (!kingdomState) return null;

  const { keepLevel, keepMaxLevel, keepPower, plots } = kingdomState;

  const occupiedPlots = plots.filter((p) => p.building !== null);
  const outerPlots = plots.filter((p) => p.zone === 'outer_south');
  const reservedPlotIds = new Set(buildingQueue.map((q) => q.plotId));
  const openOuterPlots = outerPlots.filter(
    (p) => !p.locked && p.building === null && !reservedPlotIds.has(p.plotId)
  );
  const emptyOuterCount = openOuterPlots.length;

  const countMergeablePairs = (): number => {
    const counts = new Map<string, number>();
    for (const p of outerPlots) {
      if (p.locked || !p.building || p.building.level >= p.building.maxLevel) continue;
      const key = `${p.building.category}-${p.building.level}`;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    let pairs = 0;
    counts.forEach((c) => {
      pairs += Math.floor(c / 2);
    });
    return pairs;
  };

  const mergeablePairsCount = countMergeablePairs();

  const totalKingdomPower =
    keepPower +
    occupiedPlots.reduce((sum, p) => sum + (p.building?.powerBonus || 0), 0);

  const selectedPlot =
    selectedPlotId && selectedPlotId !== 'keep'
      ? plots.find((p) => p.plotId === selectedPlotId) || null
      : null;

  const selectedPlotEligibleForBuild =
    Boolean(
      selectedPlot &&
        selectedPlot.zone === 'outer_south' &&
        !selectedPlot.locked &&
        selectedPlot.building === null &&
        !reservedPlotIds.has(selectedPlot.plotId)
    );

  const nextTargetPlot = selectedPlotEligibleForBuild
    ? selectedPlot
    : openOuterPlots[0] ?? null;

  const matchingTwin =
    selectedPlot && !selectedPlot.locked && selectedPlot.building
      ? outerPlots.find(
          (p) =>
            !p.locked &&
            p.plotId !== selectedPlot.plotId &&
            p.building &&
            p.building.category === selectedPlot.building!.category &&
            p.building.level === selectedPlot.building!.level &&
            p.building.level < p.building.maxLevel
        ) || null
      : null;

  const selectedPlotQueueIndex = selectedPlot
    ? buildingQueue.findIndex((q) => q.plotId === selectedPlot.plotId)
    : -1;
  const selectedPlotJob =
    selectedPlotQueueIndex >= 0 ? buildingQueue[selectedPlotQueueIndex] : null;

  const handleAutoMergeClick = () => {
    const mergedCount = onAutoMergeAll();
    if (mergedCount > 0) {
      onShowToast(
        `Auto-Merged ${mergedCount} outer building pair${mergedCount > 1 ? 's' : ''}!`
      );
    } else {
      onShowToast('No matching outer building pairs ready to merge.');
    }
  };

  const keepUpgradeCost = {
    wood: keepLevel * 650,
    stone: keepLevel * 750,
    iron: keepLevel * 450,
    food: keepLevel * 400,
  };

  const canAffordKeepUpgrade =
    keepLevel < keepMaxLevel &&
    resources.wood >= keepUpgradeCost.wood &&
    resources.stone >= keepUpgradeCost.stone &&
    resources.iron >= keepUpgradeCost.iron &&
    resources.food >= keepUpgradeCost.food;

  const handleKeepUpgradeClick = () => {
    if (keepLevel >= keepMaxLevel) {
      onShowToast('Royal Castle (Keep) is at Maximum Tier.');
      return;
    }
    if (!onSpendResources(keepUpgradeCost)) {
      onShowToast('Insufficient resources to upgrade the Royal Castle.');
      return;
    }
    onUpgradeKeep();
    onShowToast(`Upgraded Royal Castle (Keep) to Lv.${keepLevel + 1}!`);
  };

  const handleQuickBuildingAction = () => {
    if (!selectedPlot || !selectedPlot.building) return;
    const b = selectedPlot.building;
    if (b.category === 'barracks') {
      onDispatchTrainedTroops?.(selectedPlot.slotIndex, b.rewardAmount);
      onOpenBarracksHub?.();
      return;
    }
    if (b.category === 'mill' || b.category === 'lumber_mill') {
      onGrantReward('wood', b.rewardAmount, b.name);
      return;
    }
    if (b.rewardType !== 'troops') {
      onGrantReward(b.rewardType, b.rewardAmount, b.name);
    }
  };

  const canSpeedUpAny = trainingSpeedupMinutes >= 1 || resources.gems >= 5;
  const speedUpCostLabel = trainingSpeedupMinutes >= 1 ? '1m Speedup' : '5 Gems';

  const showInspector =
    !isBuildDrawerOpen &&
    !inspectorDismissed &&
    (selectedPlotId === 'keep' || selectedPlot !== null);

  const activeProgressPct =
    activeBuild && activeBuild.startedAt !== null && activeBuild.completesAt !== null
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round(
              ((nowTick - activeBuild.startedAt) / Math.max(1, activeBuild.durationMs)) * 100
            )
          )
        )
      : 0;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 40,
        pointerEvents: 'none',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
      }}
    >
      {/* 1. SELECTED BUILDING / OUTER PLOT INSPECTOR CARD */}
      {showInspector && (
        <div
          className="inside-inspector-card"
          style={{
            position: 'absolute',
            bottom: '72px',
            left: '14px',
            width: '332px',
            maxWidth: 'calc(100vw - 24px)',
            background: 'rgba(11, 18, 32, 0.96)',
            borderTop: '1.5px solid #dfba6e',
            borderLeft: '1.5px solid #dfba6e',
            borderRight: '1.5px solid #dfba6e',
            borderBottom: '4px solid #78350f',
            borderRadius: '12px',
            padding: '12px 14px',
            boxShadow: '0 14px 36px rgba(0, 0, 0, 0.88)',
            pointerEvents: 'auto',
            zIndex: 62,
          }}
        >
          <button
            type="button"
            onClick={() => setInspectorDismissed(true)}
            aria-label="Close inspector"
            style={{
              position: 'absolute',
              top: '8px',
              right: '8px',
              width: '28px',
              height: '28px',
              borderRadius: '6px',
              background: 'rgba(30, 41, 59, 0.9)',
              border: '1px solid rgba(148, 163, 184, 0.35)',
              color: '#cbd5e1',
              fontSize: '12px',
              lineHeight: 1,
              cursor: 'pointer',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            ✕
          </button>

          {selectedPlotId === 'keep' ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px', paddingRight: '28px' }}>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '8px',
                    background: 'linear-gradient(180deg, #78350f, #451a03)',
                    border: '1.5px solid #facc15',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: '21px',
                    flexShrink: 0,
                  }}
                >
                  🏯
                </div>
                <div>
                  <div style={{ font: "800 15px 'Barlow Condensed', sans-serif", color: '#fef08a' }}>
                    Royal Castle (Durbar) (Lv.{keepLevel}/{keepMaxLevel})
                  </div>
                  <div style={{ font: "700 10.5px 'Barlow Condensed', sans-serif", color: '#38bdf8', fontVariantNumeric: 'tabular-nums' }}>
                    CITADEL KEEP · ⚡ {keepPower.toLocaleString()} PWR
                  </div>
                </div>
              </div>

              <div
                style={{
                  padding: '7px 10px',
                  borderRadius: '7px',
                  background: 'rgba(30, 41, 59, 0.85)',
                  border: '1px solid rgba(250, 204, 21, 0.35)',
                  color: '#fde68a',
                  fontSize: '11px',
                  fontWeight: 600,
                  marginBottom: '10px',
                }}
              >
                🔒 Fortified Inside Gate Wall · Fixed Citadel Structure
              </div>

              {keepLevel < keepMaxLevel && (
                <button
                  type="button"
                  onClick={handleKeepUpgradeClick}
                  style={{
                    width: '100%',
                    minHeight: '40px',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    background: canAffordKeepUpgrade
                      ? 'linear-gradient(180deg, #ca8a04, #854d0e)'
                      : 'rgba(30, 41, 59, 0.9)',
                    borderTop: '1px solid #facc15',
                    borderLeft: '1px solid #facc15',
                    borderRight: '1px solid #facc15',
                    borderBottom: '3px solid #713f12',
                    color: canAffordKeepUpgrade ? '#fef08a' : '#94a3b8',
                    font: "800 12.5px 'Barlow Condensed', sans-serif",
                    fontVariantNumeric: 'tabular-nums',
                    cursor: 'pointer',
                  }}
                >
                  🔨 UPGRADE KEEP → LV.{keepLevel + 1} (🌲{keepUpgradeCost.wood.toLocaleString()} · 🪨{keepUpgradeCost.stone.toLocaleString()})
                </button>
              )}
            </>
          ) : selectedPlot && !selectedPlot.building ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px', paddingRight: '28px' }}>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '8px',
                    background: 'linear-gradient(180deg, #0c4a6e, #082f49)',
                    border: '1.5px solid #38bdf8',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: '20px',
                    flexShrink: 0,
                  }}
                >
                  🏗️
                </div>
                <div>
                  <div style={{ font: "800 15px 'Barlow Condensed', sans-serif", color: '#fef08a' }}>
                    {selectedPlot.zone === 'outer_south'
                      ? `Outer Slot #${selectedPlot.slotIndex - 7} of ${outerPlots.length}`
                      : `Inner Plot #${selectedPlot.slotIndex + 1}`}
                  </div>
                  <div style={{ font: "700 10.5px 'Barlow Condensed', sans-serif", color: '#38bdf8' }}>
                    {selectedPlot.locked
                      ? '🔒 INSIDE GATE WALL · FIXED CITADEL'
                      : selectedPlotQueueIndex === 0
                        ? '🔨 CONSTRUCTING NOW'
                        : selectedPlotQueueIndex > 0
                          ? `⏳ QUEUED (#${selectedPlotQueueIndex + 1} IN LINE)`
                          : 'OUTSIDE GATE WALL · OPEN BUILD SLOT'}
                  </div>
                </div>
              </div>

              {selectedPlot.locked ? (
                <div
                  style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    background: 'rgba(30, 41, 59, 0.85)',
                    border: '1px solid rgba(250, 204, 21, 0.35)',
                    color: '#fde68a',
                    fontSize: '11.5px',
                  }}
                >
                  🔒 Inside the gate wall is fortified and cannot be modified, moved, or removed.
                </div>
              ) : selectedPlotJob ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div
                    style={{
                      padding: '9px 10px',
                      borderRadius: '8px',
                      background: 'rgba(15, 23, 42, 0.92)',
                      border: '1px solid rgba(250, 204, 21, 0.4)',
                      color: '#f8fafc',
                      fontSize: '12px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    <span>
                      {BUILDING_TEMPLATES[selectedPlotJob.category].icon}{' '}
                      {BUILDING_TEMPLATES[selectedPlotJob.category].baseName}
                    </span>
                    <span style={{ color: '#fef08a', fontWeight: 700 }}>
                      {selectedPlotQueueIndex === 0 && selectedPlotJob.completesAt !== null ? (
                        <SimCountdownText targetMs={selectedPlotJob.completesAt} format="duration" />
                      ) : (
                        `${OUTER_BUILD_DURATION_SEC[selectedPlotJob.category]}s queued`
                      )}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      disabled={!canSpeedUpAny}
                      onClick={() => onSpeedUpBuild(selectedPlotJob.id)}
                      style={{
                        flex: 1,
                        minHeight: '40px',
                        padding: '6px 10px',
                        borderRadius: '8px',
                        background: canSpeedUpAny
                          ? 'linear-gradient(180deg, #0284c7, #0369a1)'
                          : 'rgba(30, 41, 59, 0.8)',
                        border: '1px solid rgba(56, 189, 248, 0.6)',
                        color: canSpeedUpAny ? '#f8fafc' : '#64748b',
                        font: "800 12px 'Barlow Condensed', sans-serif",
                        cursor: canSpeedUpAny ? 'pointer' : 'not-allowed',
                      }}
                    >
                      ⚡ Speed Up ({speedUpCostLabel})
                    </button>
                    <button
                      type="button"
                      onClick={() => onCancelBuild(selectedPlotJob.id)}
                      style={{
                        minHeight: '40px',
                        padding: '6px 12px',
                        borderRadius: '8px',
                        background: 'rgba(30, 41, 59, 0.95)',
                        border: '1px solid rgba(248, 113, 113, 0.45)',
                        color: '#fca5a5',
                        font: "700 12px 'Barlow Condensed', sans-serif",
                        cursor: 'pointer',
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '280px', overflowY: 'auto', paddingRight: '2px' }}>
                  {OUTER_BUILD_CATEGORIES.map((cat) => {
                    const tpl = BUILDING_TEMPLATES[cat];
                    const canAfford =
                      resources.wood >= tpl.baseCost.wood &&
                      resources.stone >= tpl.baseCost.stone &&
                      resources.iron >= tpl.baseCost.iron &&
                      resources.food >= tpl.baseCost.food;
                    const durationSec = OUTER_BUILD_DURATION_SEC[cat];
                    return (
                      <div
                        key={cat}
                        style={{
                          padding: '7px 9px',
                          borderRadius: '8px',
                          background: 'rgba(15, 23, 42, 0.92)',
                          border: '1px solid rgba(223, 186, 110, 0.28)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontSize: '16px' }}>{tpl.icon}</span>
                            <span style={{ font: "800 12.5px 'Barlow Condensed', sans-serif", color: '#fef08a' }}>
                              {tpl.baseName}
                            </span>
                            <span style={{ fontSize: '10px', color: '#94a3b8', fontVariantNumeric: 'tabular-nums' }}>
                              · {durationSec}s
                            </span>
                          </div>
                          <div style={{ fontSize: '9.5px', color: '#86efac', fontVariantNumeric: 'tabular-nums', marginTop: '2px' }}>
                            🌲{tpl.baseCost.wood.toLocaleString()} · 🪨{tpl.baseCost.stone.toLocaleString()} · ⚒️{tpl.baseCost.iron.toLocaleString()} · 🌾{tpl.baseCost.food.toLocaleString()}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onQueueBuilding(cat, selectedPlot.plotId)}
                          style={{
                            minHeight: '36px',
                            padding: '5px 11px',
                            borderRadius: '7px',
                            background: canAfford
                              ? 'linear-gradient(180deg, #0284c7, #0369a1)'
                              : 'rgba(30, 41, 59, 0.85)',
                            borderTop: canAfford ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.25)',
                            borderLeft: canAfford ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.25)',
                            borderRight: canAfford ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.25)',
                            borderBottom: canAfford ? '3px solid #0c4a6e' : '2px solid #020617',
                            color: canAfford ? '#f8fafc' : '#64748b',
                            font: "800 11.5px 'Barlow Condensed', sans-serif",
                            cursor: canAfford ? 'pointer' : 'not-allowed',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          Queue
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : selectedPlot && selectedPlot.building ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '9px', paddingRight: '28px' }}>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '8px',
                    background: 'linear-gradient(180deg, #451a03, #1e293b)',
                    border: '1.5px solid #facc15',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: '21px',
                    flexShrink: 0,
                  }}
                >
                  {selectedPlot.building.icon}
                </div>
                <div>
                  <div style={{ font: "800 15px 'Barlow Condensed', sans-serif", color: '#fef08a' }}>
                    {selectedPlot.building.name} (Lv.{selectedPlot.building.level}/{selectedPlot.building.maxLevel})
                  </div>
                  <div style={{ font: "700 10px 'Barlow Condensed', sans-serif", color: '#38bdf8', letterSpacing: '0.03em' }}>
                    {selectedPlot.zone === 'outer_south'
                      ? `OUTER GATE AREA #${selectedPlot.slotIndex - 7}`
                      : `INNER CITADEL #${selectedPlot.slotIndex + 1}`}{' '}
                    · {selectedPlot.building.subtitle}
                  </div>
                </div>
              </div>

              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: '8px',
                  background: 'rgba(15, 23, 42, 0.9)',
                  border: '1px solid rgba(148, 163, 184, 0.25)',
                  color: '#e2e8f0',
                  fontSize: '12px',
                  fontWeight: 600,
                  marginBottom: '8px',
                }}
              >
                {selectedPlot.building.productionText}
              </div>

              {selectedPlot.locked ? (
                <div
                  style={{
                    padding: '6px 9px',
                    borderRadius: '7px',
                    background: 'rgba(30, 41, 59, 0.85)',
                    border: '1px solid rgba(250, 204, 21, 0.35)',
                    color: '#fde68a',
                    fontSize: '11px',
                    fontWeight: 600,
                    marginBottom: '9px',
                  }}
                >
                  🔒 Inside Gate Wall · Fixed Fortification
                </div>
              ) : (
                matchingTwin && (
                  <div
                    style={{
                      padding: '7px 9px',
                      borderRadius: '7px',
                      background: 'rgba(6, 78, 59, 0.65)',
                      border: '1px solid #34d399',
                      color: '#bbf7d0',
                      fontSize: '11px',
                      marginBottom: '9px',
                    }}
                  >
                    ✨ Matching Lv.{selectedPlot.building.level} Twin on Outer Area #{matchingTwin.slotIndex - 7}
                  </div>
                )
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={handleQuickBuildingAction}
                  style={{
                    flex: 1,
                    minHeight: '38px',
                    padding: '7px 10px',
                    borderRadius: '8px',
                    background:
                      selectedPlot.building.category === 'barracks'
                        ? 'linear-gradient(180deg, #dc2626, #991b1b)'
                        : 'linear-gradient(180deg, #0284c7, #0369a1)',
                    borderTop: '1px solid rgba(255,255,255,0.45)',
                    borderLeft: '1px solid rgba(255,255,255,0.45)',
                    borderRight: '1px solid rgba(255,255,255,0.45)',
                    borderBottom: '3px solid rgba(0,0,0,0.65)',
                    color: '#fff',
                    font: "800 12px 'Barlow Condensed', sans-serif",
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {selectedPlot.building.category === 'barracks'
                    ? '🗡️ TRAIN TROOPS'
                    : selectedPlot.building.category === 'food_farm'
                      ? '🌾 HARVEST FOOD'
                      : selectedPlot.building.category === 'gold_mine'
                        ? '⛏️ EXTRACT GOLD'
                        : selectedPlot.building.category === 'lumber_mill' || selectedPlot.building.category === 'mill'
                          ? '🪓 HARVEST LUMBER'
                          : selectedPlot.building.category === 'stone_quarry'
                            ? '🪨 QUARRY STONE'
                            : `${selectedPlot.building.quickActionIcon} COLLECT`}
                </button>

                {selectedPlot.locked && BUILDING_TEMPLATES[selectedPlot.building.category]?.linkedHubTab && onOpenLinkedHub && (
                  <button
                    type="button"
                    onClick={() => onOpenLinkedHub(BUILDING_TEMPLATES[selectedPlot.building!.category].linkedHubTab!)}
                    style={{
                      minHeight: '38px',
                      padding: '7px 10px',
                      borderRadius: '8px',
                      background: 'linear-gradient(180deg, #ca8a04, #854d0e)',
                      borderTop: '1px solid #facc15',
                      borderLeft: '1px solid #facc15',
                      borderRight: '1px solid #facc15',
                      borderBottom: '3px solid #713f12',
                      color: '#fef08a',
                      font: "800 11.5px 'Barlow Condensed', sans-serif",
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    🧭 {BUILDING_TEMPLATES[selectedPlot.building.category].linkedActionLabel || 'OPEN HUB'}
                  </button>
                )}

                {!selectedPlot.locked && matchingTwin && (
                  <button
                    type="button"
                    onClick={() => onMergeSelected()}
                    style={{
                      minHeight: '38px',
                      padding: '7px 11px',
                      borderRadius: '8px',
                      background: 'linear-gradient(180deg, #16a34a, #15803d)',
                      borderTop: '1px solid #4ade80',
                      borderLeft: '1px solid #4ade80',
                      borderRight: '1px solid #4ade80',
                      borderBottom: '3px solid #14532d',
                      color: '#fef08a',
                      font: "800 12px 'Barlow Condensed', sans-serif",
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    ✨ MERGE → LV.{selectedPlot.building.level + 1}
                  </button>
                )}

                {!selectedPlot.locked && onDemolishOuterPlot && (
                  <button
                    type="button"
                    onClick={() => onDemolishOuterPlot(selectedPlot.plotId)}
                    title="Clear this Outer Gate plot to construct a different building"
                    style={{
                      minHeight: '38px',
                      padding: '7px 9px',
                      borderRadius: '8px',
                      background: 'rgba(30, 41, 59, 0.95)',
                      borderTop: '1px solid rgba(148, 163, 184, 0.45)',
                      borderLeft: '1px solid rgba(148, 163, 184, 0.45)',
                      borderRight: '1px solid rgba(148, 163, 184, 0.45)',
                      borderBottom: '3px solid #020617',
                      color: '#cbd5e1',
                      font: "700 11px 'Barlow Condensed', sans-serif",
                      cursor: 'pointer',
                    }}
                  >
                    🧹 CLEAR
                  </button>
                )}
              </div>

              {(() => {
                const buildingSlotId = resolveKingdomBuildingSlotId(selectedPlot.building.category);
                if (!buildingSlotId || (!onUploadAsset3DGlb && !onResetAsset3DGlb && !onOpenAssetStudio)) {
                  return null;
                }
                const slotStatus = asset3DStatusMap?.[buildingSlotId];
                const isCustom = slotStatus?.source === 'custom';
                return (
                  <div
                    style={{
                      marginTop: '9px',
                      paddingTop: '8px',
                      borderTop: '1px solid rgba(148, 163, 184, 0.22)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', fontSize: '10.5px', color: '#94a3b8' }}>
                      <span>
                        3D Model:{' '}
                        <strong style={{ color: isCustom ? '#86efac' : '#bae6fd' }}>
                          {isCustom ? `Custom (${slotStatus?.fileName || 'uploaded.glb'})` : 'Default 3D Building'}
                        </strong>
                      </span>
                      {onOpenAssetStudio && (
                        <button
                          type="button"
                          onClick={() => onOpenAssetStudio('kingdom_buildings', buildingSlotId)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#fde047',
                            font: "700 10.5px 'Barlow Condensed', sans-serif",
                            cursor: 'pointer',
                            textDecoration: 'underline',
                            padding: 0,
                          }}
                        >
                          3D Studio
                        </button>
                      )}
                    </div>
                    <input
                      ref={selectedSlotGlbInputRef}
                      type="file"
                      accept=".glb,.gltf"
                      style={{ display: 'none' }}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file || !onUploadAsset3DGlb) return;
                        setSlotGlbError(null);
                        setSlotGlbBusy(true);
                        try {
                          await onUploadAsset3DGlb(buildingSlotId, file);
                        } catch (err) {
                          setSlotGlbError(err instanceof Error ? err.message : 'Failed to load 3D .GLB.');
                        } finally {
                          setSlotGlbBusy(false);
                        }
                      }}
                    />
                    <div style={{ display: 'flex', gap: '6px' }}>
                      {onUploadAsset3DGlb && (
                        <button
                          type="button"
                          disabled={slotGlbBusy}
                          onClick={() => selectedSlotGlbInputRef.current?.click()}
                          style={{
                            flex: 1,
                            minHeight: '34px',
                            borderRadius: '7px',
                            background: 'linear-gradient(180deg, #059669, #065f46)',
                            border: '1px solid #34d399',
                            color: '#ecfdf5',
                            font: "800 11px 'Barlow Condensed', sans-serif",
                            cursor: slotGlbBusy ? 'wait' : 'pointer',
                          }}
                        >
                          {slotGlbBusy ? 'LOADING...' : 'UPLOAD .GLB'}
                        </button>
                      )}
                      {isCustom && onResetAsset3DGlb && (
                        <button
                          type="button"
                          disabled={slotGlbBusy}
                          onClick={async () => {
                            setSlotGlbError(null);
                            setSlotGlbBusy(true);
                            try {
                              await onResetAsset3DGlb(buildingSlotId);
                            } finally {
                              setSlotGlbBusy(false);
                            }
                          }}
                          style={{
                            minHeight: '34px',
                            padding: '0 10px',
                            borderRadius: '7px',
                            background: '#334155',
                            border: '1px solid #64748b',
                            color: '#f8fafc',
                            font: "800 11px 'Barlow Condensed', sans-serif",
                            cursor: slotGlbBusy ? 'wait' : 'pointer',
                          }}
                        >
                          RESET
                        </button>
                      )}
                    </div>
                    {slotGlbError && (
                      <div style={{ fontSize: '10px', color: '#fca5a5' }}>{slotGlbError}</div>
                    )}
                  </div>
                );
              })()}
            </>
          ) : null}
        </div>
      )}

      {/* 2. FLOATING 'BUILD' DRAWER TRIGGER BUTTON */}
      <button
        type="button"
        className="inside-build-trigger"
        onClick={() => setIsBuildDrawerOpen((prev) => !prev)}
        style={{
          position: 'absolute',
          bottom: '16px',
          left: '14px',
          minHeight: '44px',
          padding: '8px 16px',
          borderRadius: '10px',
          background: isBuildDrawerOpen
            ? 'linear-gradient(180deg, #b45309 0%, #78350f 100%)'
            : 'linear-gradient(180deg, rgba(15, 23, 42, 0.96) 0%, rgba(9, 13, 22, 0.96) 100%)',
          borderTop: '1.5px solid #dfba6e',
          borderLeft: '1.5px solid #dfba6e',
          borderRight: '1.5px solid #dfba6e',
          borderBottom: '3.5px solid #78350f',
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.82)',
          color: '#fef08a',
          font: "800 14px 'Barlow Condensed', sans-serif",
          letterSpacing: '0.04em',
          fontVariantNumeric: 'tabular-nums',
          cursor: 'pointer',
          pointerEvents: 'auto',
          zIndex: 64,
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          touchAction: 'manipulation',
        }}
      >
        <span style={{ fontSize: '16px' }}>🔨</span>
        <span>Build</span>
        {activeBuild && activeBuild.completesAt !== null ? (
          <span style={{ fontSize: '12px', color: '#86efac' }}>
            · <SimCountdownText targetMs={activeBuild.completesAt} format="duration" />
            {buildingQueue.length > 1 ? ` (${buildingQueue.length})` : ''}
          </span>
        ) : (
          <span style={{ fontSize: '12px', color: '#94a3b8' }}>
            · {emptyOuterCount}/{outerPlots.length} Open
          </span>
        )}
      </button>

      {/* 3. SLIDE-OUT BUILD DRAWER BACKDROP */}
      {isBuildDrawerOpen && (
        <div
          onClick={() => setIsBuildDrawerOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.48)',
            zIndex: 81,
            pointerEvents: 'auto',
          }}
        />
      )}

      {/* 4. SLIDE-OUT BUILD DRAWER */}
      <aside
        className="inside-build-drawer"
        aria-hidden={!isBuildDrawerOpen}
        style={{
          position: 'fixed',
          top: 0,
          bottom: 0,
          left: 0,
          width: '368px',
          maxWidth: '90vw',
          background: 'linear-gradient(180deg, rgba(13, 19, 32, 0.98) 0%, rgba(7, 11, 20, 0.98) 100%)',
          borderRight: '1.5px solid #dfba6e',
          boxShadow: '14px 0 40px rgba(0, 0, 0, 0.85)',
          transform: isBuildDrawerOpen ? 'translateX(0)' : 'translateX(-108%)',
          transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
          zIndex: 82,
          pointerEvents: isBuildDrawerOpen ? 'auto' : 'none',
          display: 'flex',
          flexDirection: 'column',
          color: '#f8fafc',
        }}
      >
        {/* Drawer Header */}
        <div
          style={{
            padding: '14px 16px 12px',
            borderBottom: '1px solid rgba(223, 186, 110, 0.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <div>
            <div style={{ font: "800 18px 'Barlow Condensed', sans-serif", color: '#fef08a', letterSpacing: '0.03em' }}>
              Build Outer Kingdom
            </div>
            <div style={{ fontSize: '11.5px', color: '#94a3b8', fontVariantNumeric: 'tabular-nums', marginTop: '2px' }}>
              {emptyOuterCount} of {outerPlots.length} Open · ⚡ {totalKingdomPower.toLocaleString()} Power
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsBuildDrawerOpen(false)}
            aria-label="Close Build drawer"
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '8px',
              background: 'rgba(30, 41, 59, 0.9)',
              border: '1px solid rgba(148, 163, 184, 0.3)',
              color: '#e2e8f0',
              fontSize: '16px',
              cursor: 'pointer',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            ✕
          </button>
        </div>

        {/* Relocated Citadel Controls: Auto-Merge & Keep Upgrade */}
        <div
          style={{
            padding: '10px 16px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '8px',
          }}
        >
          <button
            type="button"
            onClick={handleAutoMergeClick}
            style={{
              minHeight: '42px',
              padding: '6px 10px',
              borderRadius: '8px',
              background:
                mergeablePairsCount > 0
                  ? 'linear-gradient(180deg, #16a34a 0%, #15803d 100%)'
                  : 'rgba(30, 41, 59, 0.85)',
              borderTop: mergeablePairsCount > 0 ? '1px solid #4ade80' : '1px solid rgba(148,163,184,0.28)',
              borderLeft: mergeablePairsCount > 0 ? '1px solid #4ade80' : '1px solid rgba(148,163,184,0.28)',
              borderRight: mergeablePairsCount > 0 ? '1px solid #4ade80' : '1px solid rgba(148,163,184,0.28)',
              borderBottom: mergeablePairsCount > 0 ? '3px solid #14532d' : '3px solid #0f172a',
              color: mergeablePairsCount > 0 ? '#fef08a' : '#cbd5e1',
              font: "800 12.5px 'Barlow Condensed', sans-serif",
              fontVariantNumeric: 'tabular-nums',
              cursor: 'pointer',
            }}
          >
            ✨ Auto-Merge ({mergeablePairsCount})
          </button>

          {keepLevel < keepMaxLevel ? (
            <button
              type="button"
              onClick={handleKeepUpgradeClick}
              title={`Upgrade Royal Castle Keep (${keepUpgradeCost.wood.toLocaleString()} Wood, ${keepUpgradeCost.stone.toLocaleString()} Stone)`}
              style={{
                minHeight: '42px',
                padding: '6px 10px',
                borderRadius: '8px',
                background: canAffordKeepUpgrade
                  ? 'linear-gradient(180deg, #ca8a04 0%, #854d0e 100%)'
                  : 'rgba(30, 41, 59, 0.85)',
                borderTop: canAffordKeepUpgrade ? '1px solid #facc15' : '1px solid rgba(148,163,184,0.28)',
                borderLeft: canAffordKeepUpgrade ? '1px solid #facc15' : '1px solid rgba(148,163,184,0.28)',
                borderRight: canAffordKeepUpgrade ? '1px solid #facc15' : '1px solid rgba(148,163,184,0.28)',
                borderBottom: canAffordKeepUpgrade ? '3px solid #713f12' : '3px solid #0f172a',
                color: canAffordKeepUpgrade ? '#fef08a' : '#cbd5e1',
                font: "800 12.5px 'Barlow Condensed', sans-serif",
                fontVariantNumeric: 'tabular-nums',
                cursor: 'pointer',
              }}
            >
              🏯 Keep Lv.{keepLevel + 1}
            </button>
          ) : (
            <div
              style={{
                minHeight: '42px',
                borderRadius: '8px',
                background: 'rgba(30, 41, 59, 0.65)',
                border: '1px solid rgba(250, 204, 21, 0.35)',
                color: '#fde68a',
                font: "800 12px 'Barlow Condensed', sans-serif",
                display: 'grid',
                placeItems: 'center',
              }}
            >
              🏯 Keep Max Lv.{keepLevel}
            </div>
          )}
        </div>

        {/* Scrollable Drawer Body */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '12px 16px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            WebkitOverflowScrolling: 'touch',
          }}
        >
          {/* Target Slot Indicator */}
          <div
            style={{
              padding: '8px 11px',
              borderRadius: '8px',
              background: 'rgba(15, 23, 42, 0.9)',
              border: '1px solid rgba(56, 189, 248, 0.32)',
              fontSize: '11.5px',
              color: '#bae6fd',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {nextTargetPlot
              ? selectedPlotEligibleForBuild
                ? `Target Slot: Outer Area #${nextTargetPlot.slotIndex - 7} (Selected)`
                : `Target Slot: Auto-Assign Outer Area #${nextTargetPlot.slotIndex - 7}`
              : 'All 20 outer slots are built or queued. Merge or clear a slot first.'}
          </div>

          {/* 5 Constructible Building Cards */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ font: "800 12.5px 'Barlow Condensed', sans-serif", color: '#dfba6e', letterSpacing: '0.04em' }}>
              OUTER GATE BUILDINGS
            </div>
            {OUTER_BUILD_CATEGORIES.map((cat) => {
              const tpl = BUILDING_TEMPLATES[cat];
              const durationSec = OUTER_BUILD_DURATION_SEC[cat];
              const hasEnoughWood = resources.wood >= tpl.baseCost.wood;
              const hasEnoughStone = resources.stone >= tpl.baseCost.stone;
              const hasEnoughIron = resources.iron >= tpl.baseCost.iron;
              const hasEnoughFood = resources.food >= tpl.baseCost.food;
              const canQueue =
                nextTargetPlot !== null &&
                hasEnoughWood &&
                hasEnoughStone &&
                hasEnoughIron &&
                hasEnoughFood;

              return (
                <div
                  key={cat}
                  style={{
                    padding: '10px 11px',
                    borderRadius: '10px',
                    background: 'rgba(17, 24, 39, 0.92)',
                    border: '1px solid rgba(223, 186, 110, 0.28)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '7px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
                      <span style={{ fontSize: '20px', flexShrink: 0 }}>{tpl.icon}</span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ font: "800 14px 'Barlow Condensed', sans-serif", color: '#fef08a' }}>
                          {tpl.baseName}
                        </div>
                        <div style={{ fontSize: '11px', color: '#cbd5e1' }}>
                          {OUTER_DESCRIPTIONS[cat]}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!canQueue}
                      onClick={() =>
                        onQueueBuilding(cat, selectedPlotEligibleForBuild ? selectedPlot?.plotId : undefined)
                      }
                      style={{
                        minHeight: '40px',
                        padding: '6px 14px',
                        borderRadius: '8px',
                        background: canQueue
                          ? 'linear-gradient(180deg, #0284c7 0%, #0369a1 100%)'
                          : 'rgba(30, 41, 59, 0.8)',
                        borderTop: canQueue ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.22)',
                        borderLeft: canQueue ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.22)',
                        borderRight: canQueue ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.22)',
                        borderBottom: canQueue ? '3px solid #0c4a6e' : '2px solid #020617',
                        color: canQueue ? '#f8fafc' : '#64748b',
                        font: "800 12.5px 'Barlow Condensed', sans-serif",
                        cursor: canQueue ? 'pointer' : 'not-allowed',
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                      }}
                    >
                      Queue
                    </button>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      fontSize: '10.5px',
                      fontVariantNumeric: 'tabular-nums',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <span style={{ color: hasEnoughWood ? '#86efac' : '#fca5a5' }}>
                        🌲{tpl.baseCost.wood.toLocaleString()}
                      </span>
                      <span style={{ color: '#64748b' }}>·</span>
                      <span style={{ color: hasEnoughStone ? '#86efac' : '#fca5a5' }}>
                        🪨{tpl.baseCost.stone.toLocaleString()}
                      </span>
                      <span style={{ color: '#64748b' }}>·</span>
                      <span style={{ color: hasEnoughIron ? '#86efac' : '#fca5a5' }}>
                        ⚒️{tpl.baseCost.iron.toLocaleString()}
                      </span>
                      <span style={{ color: '#64748b' }}>·</span>
                      <span style={{ color: hasEnoughFood ? '#86efac' : '#fca5a5' }}>
                        🌾{tpl.baseCost.food.toLocaleString()}
                      </span>
                    </div>
                    <span style={{ color: '#94a3b8' }}>⏱ {durationSec}s</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Timed Construction Queue */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ font: "800 12.5px 'Barlow Condensed', sans-serif", color: '#dfba6e', letterSpacing: '0.04em' }}>
                CONSTRUCTION QUEUE ({buildingQueue.length})
              </div>
              <div style={{ fontSize: '10.5px', color: '#94a3b8', fontVariantNumeric: 'tabular-nums' }}>
                {trainingSpeedupMinutes}m Speedups · 💎 {resources.gems.toLocaleString()}
              </div>
            </div>

            {buildingQueue.length === 0 ? (
              <div
                style={{
                  padding: '12px',
                  borderRadius: '8px',
                  background: 'rgba(15, 23, 42, 0.72)',
                  border: '1px solid rgba(148, 163, 184, 0.2)',
                  color: '#94a3b8',
                  fontSize: '11.5px',
                }}
              >
                No buildings under construction. Select a building above to start.
              </div>
            ) : (
              buildingQueue.map((job, idx) => {
                const tpl = BUILDING_TEMPLATES[job.category];
                const isActive = idx === 0;
                return (
                  <div
                    key={job.id}
                    style={{
                      padding: '10px 11px',
                      borderRadius: '10px',
                      background: isActive ? 'rgba(20, 32, 52, 0.96)' : 'rgba(15, 23, 42, 0.84)',
                      border: isActive
                        ? '1px solid rgba(250, 204, 21, 0.5)'
                        : '1px solid rgba(148, 163, 184, 0.22)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '7px',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                        <span style={{ fontSize: '17px' }}>{tpl.icon}</span>
                        <div>
                          <div style={{ font: "800 13px 'Barlow Condensed', sans-serif", color: '#fef08a' }}>
                            {tpl.baseName}
                          </div>
                          <div style={{ fontSize: '10.5px', color: '#94a3b8' }}>
                            Outer Slot #{job.slotIndex - 7} · {isActive ? 'Building now' : `Waiting #${idx + 1}`}
                          </div>
                        </div>
                      </div>
                      <div style={{ font: "800 13px 'Barlow Condensed', sans-serif", color: isActive ? '#86efac' : '#cbd5e1' }}>
                        {isActive && job.completesAt !== null ? (
                          <SimCountdownText targetMs={job.completesAt} format="duration" />
                        ) : (
                          `${OUTER_BUILD_DURATION_SEC[job.category]}s`
                        )}
                      </div>
                    </div>

                    {isActive && (
                      <div
                        style={{
                          height: '6px',
                          borderRadius: '3px',
                          background: 'rgba(15, 23, 42, 0.95)',
                          border: '1px solid rgba(148, 163, 184, 0.25)',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${activeProgressPct}%`,
                            height: '100%',
                            background: 'linear-gradient(90deg, #ca8a04, #facc15)',
                          }}
                        />
                      </div>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <button
                        type="button"
                        disabled={!canSpeedUpAny}
                        onClick={() => onSpeedUpBuild(job.id)}
                        style={{
                          flex: 1,
                          minHeight: '38px',
                          padding: '5px 10px',
                          borderRadius: '7px',
                          background: canSpeedUpAny
                            ? 'linear-gradient(180deg, #0284c7, #0369a1)'
                            : 'rgba(30, 41, 59, 0.78)',
                          border: '1px solid rgba(56, 189, 248, 0.5)',
                          color: canSpeedUpAny ? '#f8fafc' : '#64748b',
                          font: "800 12px 'Barlow Condensed', sans-serif",
                          cursor: canSpeedUpAny ? 'pointer' : 'not-allowed',
                        }}
                      >
                        ⚡ Speed Up ({speedUpCostLabel})
                      </button>
                      <button
                        type="button"
                        onClick={() => onCancelBuild(job.id)}
                        style={{
                          minHeight: '38px',
                          padding: '5px 12px',
                          borderRadius: '7px',
                          background: 'rgba(30, 41, 59, 0.95)',
                          border: '1px solid rgba(248, 113, 113, 0.45)',
                          color: '#fca5a5',
                          font: "700 12px 'Barlow Condensed', sans-serif",
                          cursor: 'pointer',
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </aside>

      <style>{`
        @media (max-height: 540px) {
          .inside-build-trigger {
            bottom: 10px !important;
            left: 10px !important;
          }
          .inside-inspector-card {
            bottom: 62px !important;
            left: 10px !important;
            width: 288px !important;
            padding: 8px 10px !important;
          }
        }
        @media (max-width: 768px) {
          .inside-build-trigger {
            bottom: 12px !important;
            left: 10px !important;
            min-height: 44px !important;
          }
          .inside-inspector-card {
            bottom: 64px !important;
            left: 10px !important;
            width: calc(100vw - 20px) !important;
          }
        }
      `}</style>
    </div>
  );
};
