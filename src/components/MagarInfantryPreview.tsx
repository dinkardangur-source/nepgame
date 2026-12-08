import React from 'react';
import { UnitSpriteClass } from '../game/UnitSpriteAtlases';
import { Asset3DSlotStatus } from '../services/customCastleModelStore';
import { PreviewUnitClass, Unit3DPreview } from './Unit3DPreview';

interface MagarInfantryPreviewProps {
  unitClass?: UnitSpriteClass;
  accentColor?: string;
  tierLabel?: string;
  compact?: boolean;
  showIdlePortrait?: boolean;
  cavalryModelStatus?: { source: 'custom' | 'local' | 'procedural'; fileName?: string };
  assetStatus?: Asset3DSlotStatus;
}

export const MagarInfantryPreview: React.FC<MagarInfantryPreviewProps> = ({
  unitClass = 'infantry',
  accentColor = '#facc15',
  tierLabel = 'MAGAR INFANTRY',
  compact = false,
  cavalryModelStatus,
  assetStatus,
}) => {
  const previewClass: PreviewUnitClass =
    unitClass === 'archer'
      ? 'archer'
      : unitClass === 'cavalry'
        ? 'cavalry'
        : 'infantry';

  return (
    <Unit3DPreview
      unitClass={previewClass}
      accentColor={accentColor}
      tierLabel={tierLabel}
      compact={compact}
      assetStatus={assetStatus ?? (previewClass === 'cavalry' ? cavalryModelStatus : undefined)}
    />
  );
};
