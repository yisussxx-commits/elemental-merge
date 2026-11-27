// Cờ bản build. Bản Android lấy từ build-flags.json do Gradle đóng gói theo biến thể (debug/release).
// Mặc định AN TOÀN: chạy trong app gốc (Android) mà không đọc được cờ => debug = false (không Debug Menu, không IAP giả lập).
// Chỉ khi chạy trên trình duyệt (http, dev server / test headless) mới mặc định debug = true.
export const FLAGS = { debug: false, native: false };

const isNative = () => !!(window.Capacitor?.isNativePlatform?.() || window.EMNative || location.protocol === 'https:' || location.protocol === 'capacitor:');

export async function loadFlags() {
  FLAGS.native = isNative();
  if (!FLAGS.native) { FLAGS.debug = true; return FLAGS; }
  try {
    const r = await fetch('build-flags.json', { cache: 'no-store' });
    const j = r.ok ? await r.json() : null;
    FLAGS.debug = j?.debug === true;
  } catch (e) { FLAGS.debug = false; }
  return FLAGS;
}
