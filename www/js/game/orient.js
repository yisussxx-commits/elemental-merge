// Hướng màn hình: Portrait (mặc định) / Landscape / Auto (theo cảm biến). Khung logic: dọc 540×960, ngang 960×540.
import { S } from './state.js';

export const MODES = ['portrait', 'landscape', 'auto'];
export const LOGICAL = { portrait: [540, 960], landscape: [960, 540] };

export const mode = () => (MODES.includes(S.settings.orient) ? S.settings.orient : 'portrait');

/** true nếu hiện tại phải dùng bố cục ngang */
export function isLandscape() {
  const m = mode();
  if (m === 'landscape') return true;
  if (m === 'auto') return window.innerWidth > window.innerHeight;
  return false;
}

/** Khoá hướng thật của thiết bị (Android). Trên web thì bỏ qua. */
export function lockNative() {
  try { window.EMNative?.setOrientation?.(mode()); } catch (e) { /* không có cầu nối native */ }
  try {
    const so = screen.orientation;
    if (so?.lock && window.Capacitor?.isNativePlatform?.()) {
      const m = mode();
      so.lock(m === 'portrait' ? 'portrait' : m === 'landscape' ? 'landscape' : 'any').catch(() => {});
    }
  } catch (e) { /* ignore */ }
}
