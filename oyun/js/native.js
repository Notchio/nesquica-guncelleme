// Nesquica — Android eklentilerini (geri tuşu, titreşim, kalıcı kayıt) tanıtır
(function () {
  try {
    const cap = window.Capacitor;
    if (window.capacitorExports && cap && cap.isNativePlatform && cap.isNativePlatform()) {
      ['App', 'Haptics', 'Preferences', 'Guncelleyici'].forEach(n => { try { window.capacitorExports.registerPlugin(n); } catch (e) { } });
    }
  } catch (e) { }
})();
