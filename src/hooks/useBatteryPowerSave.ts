import { useCallback, useEffect, useRef, useState } from 'react';

interface BatteryManagerLike extends EventTarget {
  charging: boolean;
  level: number;
  chargingTime: number;
  dischargingTime: number;
}

interface NavigatorWithBattery extends Navigator {
  getBattery?: () => Promise<BatteryManagerLike>;
}

export interface BatteryPowerStatus {
  supported: boolean;
  levelPct: number | null;
  charging: boolean;
  autoEnabled: boolean;
}

export function useBatteryPowerSave(params: {
  powerSaveMode: boolean;
  onAutoEnablePowerSave: (batteryPct: number) => void;
}) {
  const { powerSaveMode, onAutoEnablePowerSave } = params;
  const [batteryStatus, setBatteryStatus] = useState<BatteryPowerStatus>({
    supported: false,
    levelPct: null,
    charging: false,
    autoEnabled: false,
  });

  const powerSaveRef = useRef(powerSaveMode);
  powerSaveRef.current = powerSaveMode;

  const autoCallbackRef = useRef(onAutoEnablePowerSave);
  autoCallbackRef.current = onAutoEnablePowerSave;

  // Prevents repeatedly fighting the user if they manually turn Power Save off while battery < 20%
  const suppressedWhileLowRef = useRef(false);
  const autoTriggeredRef = useRef(false);

  const notifyManualPowerSaveToggle = useCallback((nextEnabled: boolean) => {
    if (!nextEnabled) {
      suppressedWhileLowRef.current = true;
      autoTriggeredRef.current = false;
      setBatteryStatus((prev) => ({ ...prev, autoEnabled: false }));
    } else {
      suppressedWhileLowRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined') return;
    const nav = navigator as NavigatorWithBattery;
    if (typeof nav.getBattery !== 'function') return;

    let cancelled = false;
    let batteryObj: BatteryManagerLike | null = null;

    const evaluateBattery = () => {
      if (!batteryObj || cancelled) return;
      const pct = Math.round(batteryObj.level * 100);
      const isCharging = Boolean(batteryObj.charging);
      const isLowDischarging = !isCharging && batteryObj.level < 0.2;

      if (!isLowDischarging) {
        suppressedWhileLowRef.current = false;
        if (autoTriggeredRef.current) {
          autoTriggeredRef.current = false;
        }
      } else if (!powerSaveRef.current && !suppressedWhileLowRef.current) {
        autoTriggeredRef.current = true;
        autoCallbackRef.current(pct);
      }

      setBatteryStatus({
        supported: true,
        levelPct: pct,
        charging: isCharging,
        autoEnabled: autoTriggeredRef.current && powerSaveRef.current,
      });
    };

    void nav
      .getBattery()
      .then((battery) => {
        if (cancelled) return;
        batteryObj = battery;
        evaluateBattery();
        battery.addEventListener('levelchange', evaluateBattery);
        battery.addEventListener('chargingchange', evaluateBattery);
      })
      .catch(() => {
        // Battery Status API denied or unavailable in this browser context
      });

    return () => {
      cancelled = true;
      if (batteryObj) {
        batteryObj.removeEventListener('levelchange', evaluateBattery);
        batteryObj.removeEventListener('chargingchange', evaluateBattery);
      }
    };
  }, []);

  useEffect(() => {
    if (!powerSaveMode) {
      autoTriggeredRef.current = false;
      setBatteryStatus((prev) => (prev.autoEnabled ? { ...prev, autoEnabled: false } : prev));
    }
  }, [powerSaveMode]);

  return {
    batteryStatus,
    notifyManualPowerSaveToggle,
  };
}
