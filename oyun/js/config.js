// Nesquica — ayarlar
// Yeni bir sürüm yayınlarken APP_VERSION_CODE değerini 1 artır (Android versionCode ile aynı olmalı).
window.NQ_CONFIG = {
  APP_NAME: 'Nesquica',
  APP_VERSION: '1.0.5',
  APP_VERSION_CODE: 6,
  // Uygulamanın paketle gelen içerik sürümü
  BUNDLED_CONTENT_VERSION: 1,
  // İçerik güncelleme adresi (manifest.json). Boşsa güncelleme denetlenmez.
  // Örnek: 'https://KULLANICI-ADIN.github.io/nesquica-guncelleme/manifest.json'
  UPDATE_URL: 'https://notchio.github.io/nesquica-guncelleme/manifest.json',
  // Dağıtım şekli: 'apk' (APK dosyası olarak) ya da 'play' (Google Play)
  DISTRIBUTION: 'apk',
  // true: Android'de yeni sürüm çıkınca güncellemeden oynanamaz (internet varken)
  FORCE_UPDATE: true,
  PACKAGE_ID: 'com.nesquica.oyun',
  START_COINS: 200,
  COST_HINT: 25,
  COST_TARGET: 50,
  COST_ROCKET: 100,
  BONUS_PER_REWARD: 10,
  BONUS_REWARD: 25,
  LEVEL_REWARD: 5,
  PLACE_REWARD: 50,
  DAILY_PUZZLE_REWARD: 60,
  DAILY_GIFTS: [25, 30, 40, 50, 60, 80, 150],
};

// Uygulama ile gelen sürüm notları (en yenisi en üstte)
window.NQ_CHANGELOG = [
  { v: '1.0.5', notes: ['Kapışma bağlantısı çok daha sağlam: oyun aynı anda birden çok sunucu kullanıyor', 'Maçtan çıkıp aynı bağlantıyla dönen oyuncunun puanları artık sayılıyor', 'Bağlantı zayıflayınca oyun kendiliğinden toparlıyor'] },
  { v: '1.0.4', notes: ['Yeni: Kapışma! Oda kur, bağlantıyı arkadaşlarına at, aynı kelimelerde canlı yarışın', 'Oda sahibi bölüm sayısını ve zorluğu seçer, istediğini odadan atabilir', 'Canlı puan tablosu, tepkiler ve sonuç kürsüsü'] },
  { v: '1.0.3', notes: ['Oyunun içinden müzik ve efekt sesini ayarlayabilirsin', 'Kayıt sistemi güçlendirildi, yedek kodu eklendi', 'Görünüm düzeltmeleri, bilgisayarda yan yana oyun ekranı'] },
  { v: '1.0.2', notes: ['Güncellemeler artık kendiliğinden iner', 'Kurulum ekranı kapanırsa tekrar indirmeden devam eder'] },
  { v: '1.0.1', notes: ['Müzik ve sesler telefon hoparlöründe artık net duyuluyor', 'Ses ilk dokunuşta hemen açılıyor', 'iPhone desteği'] },
  { v: '1.0.0', notes: ['Nesquica yayında! 3000 bölüm, 120 durak', 'Günlük bulmaca ve günlük hediye', 'Yılbaşı Şenliği etkinliği'] },
];
