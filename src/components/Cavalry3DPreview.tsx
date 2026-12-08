import React from 'react';
import { Unit3DPreview } from './Unit3DPreview';

export interface Cavalry3DPreviewProps {
  accentColor?: string;
  tierLabel?: string;
  compact?: boolean;
  cavalryModelStatus?: { source: 'custom' | 'local' | 'procedural'; fileName?: string };
}

export const Cavalry3DPreview: React.FC<Cavalry3DPreviewProps> = ({
  accentColor = '#fb923c',
  tierLabel = 'THAKURI CAVALRY',
  compact = false,
  cavalryModelStatus,
}) => {
  return (
    <Unit3DPreview
      unitClass="cavalry"
      accentColor={accentColor}
      tierLabel={tierLabel}
      compact={compact}
      assetStatus={cavalryModelStatus}
    />
  );
};
