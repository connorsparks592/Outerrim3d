import React, { useState } from 'react';
import {
  DEFAULT_DROID_COLOR_ID,
  DROID_COLORS,
  DROID_TYPE_ORDER,
  DROID_TYPES,
  getDroidColorPreset,
  type CompanionDroidConfig,
  type DroidCompanionType,
} from '../game/droids';
import { useModalTouchScroll } from './modalTouchScroll';

interface DroidPickerModalProps {
  open: boolean;
  currentCompanion: CompanionDroidConfig | null;
  isCssRotatedLandscape?: boolean;
  onConfirm: (cfg: CompanionDroidConfig) => void;
  onClose: () => void;
}

export function DroidPickerModal({
  open,
  currentCompanion,
  isCssRotatedLandscape = false,
  onConfirm,
  onClose,
}: DroidPickerModalProps) {
  const [selectedType, setSelectedType] = useState<DroidCompanionType>(
    currentCompanion?.type ?? 'astromech'
  );
  const [selectedColorId, setSelectedColorId] = useState<string>(
    currentCompanion?.colorId ?? DEFAULT_DROID_COLOR_ID
  );
  const scrollTouchProps = useModalTouchScroll(isCssRotatedLandscape);

  if (!open) return null;

  const activeDef = DROID_TYPES[selectedType];
  const activeColor = getDroidColorPreset(selectedColorId);

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/75 safe-modal-inset"
      role="dialog"
      aria-modal="true"
      aria-label="Choose Companion Droid"
      onClick={onClose}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div
        className="w-full max-w-xl max-h-full flex flex-col bg-[#160e09] border-2 border-purple-500/80 shadow-[0_0_32px_rgba(168,85,247,0.32)] text-amber-50 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-start justify-between gap-2 px-3.5 sm:px-4 pt-3 pb-2.5 border-b border-purple-700/60 bg-[#160e09]">
          <div>
            <div className="text-[10px] font-hud-mono uppercase tracking-[0.2em] text-purple-300">
              Orrik&apos;s Droid Outfitter · Companion Bay
            </div>
            <h2 className="text-base sm:text-lg font-bold tracking-wide text-amber-100">
              {currentCompanion ? 'Reconfigure Companion Droid' : 'Claim Your Companion Droid'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-3.5 py-1 text-xs font-hud-mono bg-[#241710] hover:bg-purple-900/60 border border-purple-500/70 text-purple-100 cursor-pointer shrink-0"
          >
            Close
          </button>
        </div>

        <div className="flex-1 min-h-0 modal-scroll p-3.5 sm:p-4" {...scrollTouchProps}>
          {/* Droid Chassis Selector */}
          <div>
            <div className="text-[10px] font-hud-mono uppercase tracking-wider text-amber-300 mb-1.5">
              1. Select Droid Chassis
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DROID_TYPE_ORDER.map((typeId) => {
                const def = DROID_TYPES[typeId];
                const isSelected = selectedType === typeId;
                return (
                  <button
                    key={typeId}
                    type="button"
                    onClick={() => setSelectedType(typeId)}
                    className={`text-left p-2.5 border transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#2a1a35] border-purple-400 shadow-[0_0_12px_rgba(192,132,252,0.28)]'
                        : 'bg-[#1f140d] border-amber-800/60 hover:border-purple-500/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-amber-50">{def.name}</span>
                      <span className={`text-[9px] font-hud-mono px-1 py-0.5 border border-current ${def.accentCss}`}>
                        {def.modelCode}
                      </span>
                    </div>
                    <div className="text-[11px] text-purple-200/90 mt-0.5">{def.roleTitle}</div>
                    <div className="mt-2 space-y-1 text-[10px] font-hud-mono bg-black/35 p-1.5">
                      <div>
                        <span className="text-emerald-300">PASSIVE:</span> {def.passiveLabel}
                      </div>
                      <div>
                        <span className="text-sky-300">ACTIVE [2]:</span> {def.activeLabel} ({def.cooldownSec}s)
                      </div>
                    </div>
                    <p className="mt-1.5 text-[10px] text-amber-100/75 leading-snug">
                      {def.activeDesc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Paint Color Swatches */}
          <div className="mt-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-hud-mono uppercase tracking-wider text-amber-300">
                2. Choose Chassis Finish
              </span>
              <span className="text-[11px] font-hud-mono text-purple-200">
                {activeColor.name}
              </span>
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
              {DROID_COLORS.map((preset) => {
                const isPicked = selectedColorId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.name}
                    onClick={() => setSelectedColorId(preset.id)}
                    className={`flex flex-col items-center gap-1 p-1.5 border cursor-pointer transition ${
                      isPicked
                        ? 'bg-[#2a1a35] border-purple-300 scale-105'
                        : 'bg-[#1f140d] border-amber-800/50 hover:border-purple-500/70'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded-sm border border-white/40"
                      style={{
                        background: `linear-gradient(135deg, ${preset.swatchCss} 60%, ${preset.accentCss} 100%)`,
                      }}
                    />
                    <span className="text-[8px] font-hud-mono text-amber-100/90 leading-tight text-center truncate w-full">
                      {preset.name.split(' ')[1] ?? preset.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Pinned Confirm Footer */}
        <div className="shrink-0 px-3.5 sm:px-4 py-2.5 border-t border-purple-700/50 bg-[#160e09] flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] text-amber-200/85 font-hud-mono">
            {activeDef.name} · <span className="text-purple-200">{activeColor.name}</span>
          </div>
          <button
            type="button"
            onClick={() => onConfirm({ type: selectedType, colorId: selectedColorId })}
            className="min-h-[36px] px-4 py-1.5 bg-purple-700 hover:bg-purple-600 border border-purple-300/80 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
          >
            {currentCompanion ? 'Deploy Updated Droid' : 'Activate Companion'}
          </button>
        </div>
      </div>
    </div>
  );
}
