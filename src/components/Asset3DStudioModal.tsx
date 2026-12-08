import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ASSET_3D_SLOT_CATALOG,
  Asset3DCategory,
  Asset3DStatusMap,
  Custom3DModelSlotId,
} from '../services/customCastleModelStore';

export interface Asset3DStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCategory?: Asset3DCategory | 'all';
  initialSlotId?: Custom3DModelSlotId | null;
  asset3DStatusMap: Asset3DStatusMap;
  onUploadAsset3DGlb: (slotId: Custom3DModelSlotId, file: File) => Promise<void>;
  onImportAsset3DGlbUrl: (slotId: Custom3DModelSlotId, url: string) => Promise<void>;
  onResetAsset3DGlb: (slotId: Custom3DModelSlotId) => Promise<void>;
  myCastleModelStatus?: { source: 'custom' | 'local' | 'procedural'; fileName?: string };
  onUploadMyCastleGlb?: (file: File) => Promise<void>;
  onImportMyCastleGlbUrl?: (url: string) => Promise<void>;
  onResetMyCastleGlb?: () => Promise<void>;
}

const CATEGORY_TABS: Array<{ id: Asset3DCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All (33)' },
  { id: 'troops', label: 'Troops (3)' },
  { id: 'world_buildings', label: 'World Buildings (4)' },
  { id: 'kingdom_buildings', label: 'Kingdom Buildings (12)' },
  { id: 'resources', label: 'Mainland Resources (6)' },
  { id: 'monsters', label: 'Mainland Monsters (8)' },
];

export const Asset3DStudioModal: React.FC<Asset3DStudioModalProps> = ({
  isOpen,
  onClose,
  initialCategory = 'all',
  initialSlotId = null,
  asset3DStatusMap,
  onUploadAsset3DGlb,
  onImportAsset3DGlbUrl,
  onResetAsset3DGlb,
  myCastleModelStatus,
  onUploadMyCastleGlb,
  onImportMyCastleGlbUrl,
  onResetMyCastleGlb,
}) => {
  const [activeCategory, setActiveCategory] = useState<Asset3DCategory | 'all'>(initialCategory);
  const [searchTerm, setSearchTerm] = useState('');
  const [busySlotId, setBusySlotId] = useState<string | null>(null);
  const [slotErrors, setSlotErrors] = useState<Record<string, string>>({});
  const [urlDrafts, setUrlDrafts] = useState<Record<string, string>>({});
  const [activeUploadSlotId, setActiveUploadSlotId] = useState<Custom3DModelSlotId | 'castle' | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveCategory(initialCategory);
    setSlotErrors({});
  }, [isOpen, initialCategory, initialSlotId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const filteredSlots = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return ASSET_3D_SLOT_CATALOG.filter((spec) => {
      if (activeCategory !== 'all' && spec.category !== activeCategory) return false;
      if (!q) return true;
      return (
        spec.label.toLowerCase().includes(q) ||
        spec.subtitle.toLowerCase().includes(q) ||
        spec.slotId.toLowerCase().includes(q) ||
        spec.localDropInUrl.toLowerCase().includes(q)
      );
    });
  }, [activeCategory, searchTerm]);

  const customCount = useMemo(() => {
    let n = myCastleModelStatus?.source === 'custom' ? 1 : 0;
    for (const spec of ASSET_3D_SLOT_CATALOG) {
      if (asset3DStatusMap[spec.slotId]?.source === 'custom') n += 1;
    }
    return n;
  }, [asset3DStatusMap, myCastleModelStatus?.source]);

  if (!isOpen) return null;

  const triggerFilePicker = (target: Custom3DModelSlotId | 'castle') => {
    setActiveUploadSlotId(target);
    fileInputRef.current?.click();
  };

  const handleFileChosen = async (file: File) => {
    const target = activeUploadSlotId;
    if (!target) return;
    setSlotErrors((prev) => {
      const next = { ...prev };
      delete next[target];
      return next;
    });
    setBusySlotId(target);
    try {
      if (target === 'castle') {
        await onUploadMyCastleGlb?.(file);
      } else {
        await onUploadAsset3DGlb(target, file);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load 3D model.';
      setSlotErrors((prev) => ({ ...prev, [target]: msg }));
    } finally {
      setBusySlotId(null);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 120,
        background: 'rgba(2, 6, 16, 0.84)',
        display: 'grid',
        placeItems: 'center',
        padding: '14px',
        pointerEvents: 'auto',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".glb,.gltf"
        style={{ display: 'none' }}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) {
            await handleFileChosen(file);
          }
        }}
      />

      <div
        style={{
          width: 'min(1140px, 98vw)',
          height: 'min(90dvh, 780px)',
          background: 'linear-gradient(180deg, #0b1628 0%, #070d18 100%)',
          border: '1.5px solid rgba(250, 204, 21, 0.52)',
          borderRadius: '12px',
          boxShadow: '0 26px 72px rgba(0, 0, 0, 0.92)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: '#f1f5f9',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '14px 18px',
            borderBottom: '1px solid rgba(148, 163, 184, 0.2)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h2
              style={{
                margin: 0,
                font: "800 19px 'Barlow Condensed', sans-serif",
                color: '#fef08a',
                letterSpacing: '0.04em',
              }}
            >
              3D ASSET STUDIO
            </h2>
            <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
              33 Replaceable Slots · {customCount} Custom GLB Active · Supports .glb / .gltf Upload &amp; Direct URL Import
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter troops, shrines, resources, monsters..."
              style={{
                minWidth: '220px',
                minHeight: '38px',
                padding: '6px 12px',
                borderRadius: '7px',
                background: 'rgba(15, 23, 42, 0.95)',
                border: '1px solid rgba(148, 163, 184, 0.3)',
                color: '#f8fafc',
                fontSize: '12.5px',
              }}
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close 3D Asset Studio"
              style={{
                minWidth: '40px',
                minHeight: '40px',
                borderRadius: '8px',
                background: 'rgba(30, 41, 59, 0.9)',
                border: '1px solid rgba(148, 163, 184, 0.35)',
                color: '#f8fafc',
                fontSize: '16px',
                cursor: 'pointer',
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div
          style={{
            display: 'flex',
            gap: '6px',
            padding: '10px 18px',
            borderBottom: '1px solid rgba(148, 163, 184, 0.16)',
            background: 'rgba(2, 6, 23, 0.45)',
            overflowX: 'auto',
          }}
        >
          {CATEGORY_TABS.map((tab) => {
            const active = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveCategory(tab.id)}
                style={{
                  minHeight: '38px',
                  padding: '6px 14px',
                  borderRadius: '7px',
                  background: active
                    ? 'linear-gradient(180deg, #b45309 0%, #78350f 100%)'
                    : 'rgba(30, 41, 59, 0.7)',
                  border: active ? '1px solid #fde047' : '1px solid rgba(148, 163, 184, 0.22)',
                  color: active ? '#fef08a' : '#cbd5e1',
                  font: "700 12px 'Barlow Condensed', sans-serif",
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Slot Grid */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '16px 18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          {/* Optional Mainland Castles Card when viewing All or World Buildings */}
          {(activeCategory === 'all' || activeCategory === 'world_buildings') &&
            onUploadMyCastleGlb &&
            (!searchTerm.trim() || 'castle'.includes(searchTerm.trim().toLowerCase())) && (
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: '9px',
                  background: 'rgba(15, 23, 42, 0.85)',
                  border: '1px solid rgba(56, 189, 248, 0.35)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ font: "800 15px 'Barlow Condensed', sans-serif", color: '#bae6fd' }}>
                      All Mainland Castles
                    </div>
                    <div style={{ fontSize: '11.5px', color: '#94a3b8' }}>
                      {myCastleModelStatus?.source === 'custom'
                        ? `Custom GLB · ${myCastleModelStatus.fileName || 'custom.glb'}`
                        : myCastleModelStatus?.source === 'local'
                          ? 'Local GLB · public/assets/models/my_castle_rodin.glb'
                          : 'Built-in 3D Himalayan Keep · Drop-in: public/assets/models/my_castle_rodin.glb'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      disabled={busySlotId === 'castle'}
                      onClick={() => triggerFilePicker('castle')}
                      style={{
                        minHeight: '38px',
                        padding: '6px 14px',
                        borderRadius: '7px',
                        background: 'linear-gradient(180deg, #0284c7, #0369a1)',
                        border: '1px solid #38bdf8',
                        color: '#fff',
                        font: "800 12px 'Barlow Condensed', sans-serif",
                        cursor: busySlotId === 'castle' ? 'wait' : 'pointer',
                      }}
                    >
                      {busySlotId === 'castle' ? 'Loading...' : 'Upload .GLB'}
                    </button>
                    {myCastleModelStatus?.source === 'custom' && onResetMyCastleGlb && (
                      <button
                        type="button"
                        disabled={busySlotId === 'castle'}
                        onClick={async () => {
                          setBusySlotId('castle');
                          try {
                            await onResetMyCastleGlb();
                          } finally {
                            setBusySlotId(null);
                          }
                        }}
                        style={{
                          minHeight: '38px',
                          padding: '6px 12px',
                          borderRadius: '7px',
                          background: 'rgba(51, 65, 85, 0.85)',
                          border: '1px solid rgba(148, 163, 184, 0.35)',
                          color: '#f8fafc',
                          font: "800 12px 'Barlow Condensed', sans-serif",
                          cursor: 'pointer',
                        }}
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
                {onImportMyCastleGlbUrl && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const raw = (urlDrafts.castle || '').trim();
                      if (!raw || busySlotId === 'castle') return;
                      setSlotErrors((prev) => {
                        const next = { ...prev };
                        delete next.castle;
                        return next;
                      });
                      setBusySlotId('castle');
                      try {
                        await onImportMyCastleGlbUrl(raw);
                        setUrlDrafts((prev) => ({ ...prev, castle: '' }));
                      } catch (err) {
                        setSlotErrors((prev) => ({
                          ...prev,
                          castle: err instanceof Error ? err.message : 'Unable to import URL.',
                        }));
                      } finally {
                        setBusySlotId(null);
                      }
                    }}
                    style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}
                  >
                    <input
                      type="url"
                      value={urlDrafts.castle || ''}
                      onChange={(e) => setUrlDrafts((prev) => ({ ...prev, castle: e.target.value }))}
                      placeholder="https://.../*.glb"
                      style={{
                        flex: 1,
                        minWidth: '180px',
                        minHeight: '36px',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        background: 'rgba(2, 6, 23, 0.85)',
                        border: '1px solid rgba(56, 189, 248, 0.3)',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    <button
                      type="submit"
                      disabled={busySlotId === 'castle' || !(urlDrafts.castle || '').trim()}
                      style={{
                        minHeight: '36px',
                        padding: '4px 12px',
                        borderRadius: '6px',
                        background: 'linear-gradient(180deg, #059669, #065f46)',
                        border: '1px solid #34d399',
                        color: '#ecfdf5',
                        font: "800 11.5px 'Barlow Condensed', sans-serif",
                        cursor:
                          busySlotId === 'castle' || !(urlDrafts.castle || '').trim()
                            ? 'not-allowed'
                            : 'pointer',
                        opacity: busySlotId === 'castle' || !(urlDrafts.castle || '').trim() ? 0.6 : 1,
                      }}
                    >
                      Apply URL
                    </button>
                  </form>
                )}
                {slotErrors.castle && (
                  <div style={{ fontSize: '11.5px', color: '#fca5a5' }}>{slotErrors.castle}</div>
                )}
              </div>
            )}

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))',
              gap: '12px',
            }}
          >
            {filteredSlots.map((spec) => {
              const status = asset3DStatusMap[spec.slotId] ?? { source: 'procedural' };
              const isBusy = busySlotId === spec.slotId;
              const isHighlighted = initialSlotId === spec.slotId;
              const errMsg = slotErrors[spec.slotId];
              const draftUrl = urlDrafts[spec.slotId] || '';
              const sourceSummary =
                status.source === 'custom'
                  ? `Custom GLB · ${status.fileName || 'custom.glb'}`
                  : status.source === 'local'
                    ? `Local GLB · ${spec.localDropInUrl}`
                    : `Built-in 3D Rig · Drop-in: ${spec.localDropInUrl}`;

              return (
                <div
                  key={spec.slotId}
                  style={{
                    padding: '12px 14px',
                    borderRadius: '9px',
                    background: 'rgba(15, 23, 42, 0.84)',
                    border: isHighlighted
                      ? '1.5px solid #fde047'
                      : status.source === 'custom'
                        ? '1px solid rgba(52, 211, 153, 0.45)'
                        : '1px solid rgba(148, 163, 184, 0.22)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          font: "800 15px 'Barlow Condensed', sans-serif",
                          color: status.source === 'custom' ? '#a7f3d0' : '#fef08a',
                          letterSpacing: '0.02em',
                        }}
                      >
                        {spec.label}
                      </div>
                      <div style={{ fontSize: '11.5px', color: '#cbd5e1', marginTop: '1px' }}>
                        {spec.subtitle}
                      </div>
                      <div
                        style={{
                          fontSize: '11px',
                          color: status.source === 'custom' ? '#6ee7b7' : '#94a3b8',
                          marginTop: '3px',
                          wordBreak: 'break-word',
                        }}
                      >
                        {sourceSummary}
                      </div>
                    </div>
                    <div
                      style={{
                        width: '14px',
                        height: '14px',
                        borderRadius: '4px',
                        backgroundColor: `#${spec.fallbackColorHex.toString(16).padStart(6, '0')}`,
                        border: '1px solid rgba(255,255,255,0.28)',
                        flexShrink: 0,
                        marginTop: '3px',
                      }}
                      title="Fallback tint"
                    />
                  </div>

                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => triggerFilePicker(spec.slotId)}
                      style={{
                        flex: 1,
                        minHeight: '38px',
                        padding: '6px 12px',
                        borderRadius: '7px',
                        background: 'linear-gradient(180deg, #0284c7, #0369a1)',
                        border: '1px solid #38bdf8',
                        color: '#fff',
                        font: "800 12px 'Barlow Condensed', sans-serif",
                        cursor: isBusy ? 'wait' : 'pointer',
                      }}
                    >
                      {isBusy ? 'Loading...' : 'Upload .GLB'}
                    </button>
                    {status.source === 'custom' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setSlotErrors((prev) => {
                            const next = { ...prev };
                            delete next[spec.slotId];
                            return next;
                          });
                          setBusySlotId(spec.slotId);
                          try {
                            await onResetAsset3DGlb(spec.slotId);
                          } catch (err) {
                            setSlotErrors((prev) => ({
                              ...prev,
                              [spec.slotId]: err instanceof Error ? err.message : 'Unable to reset model.',
                            }));
                          } finally {
                            setBusySlotId(null);
                          }
                        }}
                        style={{
                          minHeight: '38px',
                          padding: '6px 12px',
                          borderRadius: '7px',
                          background: 'rgba(51, 65, 85, 0.85)',
                          border: '1px solid rgba(148, 163, 184, 0.35)',
                          color: '#f8fafc',
                          font: "800 12px 'Barlow Condensed', sans-serif",
                          cursor: isBusy ? 'wait' : 'pointer',
                        }}
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const trimmed = draftUrl.trim();
                      if (!trimmed || isBusy) return;
                      setSlotErrors((prev) => {
                        const next = { ...prev };
                        delete next[spec.slotId];
                        return next;
                      });
                      setBusySlotId(spec.slotId);
                      try {
                        await onImportAsset3DGlbUrl(spec.slotId, trimmed);
                        setUrlDrafts((prev) => ({ ...prev, [spec.slotId]: '' }));
                      } catch (err) {
                        setSlotErrors((prev) => ({
                          ...prev,
                          [spec.slotId]: err instanceof Error ? err.message : 'Unable to import URL.',
                        }));
                      } finally {
                        setBusySlotId(null);
                      }
                    }}
                    style={{ display: 'flex', gap: '6px' }}
                  >
                    <input
                      type="url"
                      value={draftUrl}
                      onChange={(e) =>
                        setUrlDrafts((prev) => ({ ...prev, [spec.slotId]: e.target.value }))
                      }
                      placeholder="https://.../*.glb"
                      style={{
                        flex: 1,
                        minWidth: 0,
                        minHeight: '36px',
                        padding: '4px 9px',
                        borderRadius: '6px',
                        background: 'rgba(2, 6, 23, 0.85)',
                        border: '1px solid rgba(148, 163, 184, 0.28)',
                        color: '#f8fafc',
                        fontSize: '11.5px',
                      }}
                    />
                    <button
                      type="submit"
                      disabled={isBusy || !draftUrl.trim()}
                      style={{
                        minHeight: '36px',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        background: 'linear-gradient(180deg, #059669, #065f46)',
                        border: '1px solid #34d399',
                        color: '#ecfdf5',
                        font: "800 11.5px 'Barlow Condensed', sans-serif",
                        cursor: isBusy || !draftUrl.trim() ? 'not-allowed' : 'pointer',
                        opacity: isBusy || !draftUrl.trim() ? 0.6 : 1,
                      }}
                    >
                      Apply URL
                    </button>
                  </form>

                  {errMsg && (
                    <div
                      style={{
                        fontSize: '11px',
                        color: '#fca5a5',
                        background: 'rgba(153, 27, 27, 0.3)',
                        border: '1px solid rgba(248, 113, 113, 0.4)',
                        borderRadius: '6px',
                        padding: '5px 8px',
                      }}
                    >
                      {errMsg}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
