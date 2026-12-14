// True only inside the installed Android app (Capacitor WebView).
export function isNativeApp() {
  return Boolean(typeof window !== "undefined" && window.Capacitor?.isNativePlatform?.());
}
