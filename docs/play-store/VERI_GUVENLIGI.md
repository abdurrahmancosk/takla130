# Play Console – Veri güvenliği formu yanıtları (v1.1.x: AdMob + Play Oyunlar)

Yer: Play Console → TAKLA-130 → **Politika ve programlar → Uygulama içeriği → Veri güvenliği → Yönet**.
Not: Bu yanıtlar temkinli (fazla beyan) tarafta tutuldu; fazla beyan red sebebi olmaz, eksik beyan olur.
Google, kendi SDK'larının (AdMob, Play Oyunlar) topladığı verilerin de bu formda beyan edilmesini ister.
Google'ın SDK açıklama sayfaları değişebilir; şüphede kalırsan Play Console'daki "SDK veri beyanı" bağlantılarına bak.

## 1. Veri toplama ve güvenlik
| Soru | Yanıt |
|---|---|
| Uygulamanız gerekli kullanıcı veri türlerini topluyor veya paylaşıyor mu? | **Evet** |
| Toplanan tüm kullanıcı verileri aktarım sırasında şifreleniyor mu? | **Evet** (AdMob ve Play Oyunlar HTTPS kullanır) |
| Kullanıcıların veri silme isteğinde bulunabileceği bir yöntem sağlıyor musunuz? | **Hayır**. Oyunda hesap oluşturma yok, geliştiricinin sunucusu yok. Play Oyunlar verileri Google Hesabı / Play Oyunlar ayarlarından silinir. |
| Hesap oluşturma | **Uygulamam hesap oluşturmaya izin vermiyor** (Play Oyunlar girişi Google'ın kendi hesabıdır) |

## 2. Veri türleri

| Kategori → Tür | Toplanıyor | Paylaşılıyor | Kaynak | İsteğe bağlı mı | Amaç |
|---|---|---|---|---|---|
| **Konum → Yaklaşık konum** | Evet | Evet | AdMob (IP'den) | Hayır (zorunlu) | Reklam veya pazarlama, Analiz, Sahtekarlığı önleme/güvenlik |
| **Kişisel bilgiler → Kullanıcı kimlikleri** | Evet | Hayır | Play Oyunlar (oyuncu kimliği) | **Evet** (giriş isteğe bağlı) | Uygulama işlevselliği |
| **Kişisel bilgiler → Ad** | Evet | Hayır | Play Oyunlar oyuncu adı | **Evet** | Uygulama işlevselliği |
| **Fotoğraflar ve videolar → Fotoğraflar** | Hayır | — | (Profil resmi yalnızca ekranda gösterilir, saklanmaz; beyan gerekmez) | — | — |
| **Uygulama etkinliği → Uygulama etkileşimleri** | Evet | Evet | AdMob (reklam etkileşimleri) | Hayır | Reklam veya pazarlama, Analiz |
| **Uygulama etkinliği → Diğer işlemler** (oyun puanları) | Evet | Hayır | Play Oyunlar skor tabloları | **Evet** | Uygulama işlevselliği |
| **Uygulama bilgileri ve performansı → Kilitlenme günlükleri** | Evet | Hayır | AdMob / Play Oyunlar SDK | Hayır | Analiz |
| **Uygulama bilgileri ve performansı → Tanılama** | Evet | Hayır | AdMob / Play Oyunlar SDK | Hayır | Analiz, Sahtekarlığı önleme |
| **Cihaz veya diğer kimlikler** | Evet | Evet | AdMob (reklam kimliği), Play Oyunlar | Hayır | Reklam veya pazarlama, Analiz, Sahtekarlığı önleme, Uygulama işlevselliği |

Her türde "Veriler geçici olarak mı işleniyor?" sorusuna **Hayır** de.

Toplanmayanlar (işaretleme): e-posta, telefon, adres, finansal bilgi, sağlık, mesajlar, kişiler, takvim, dosyalar, sesler, web geçmişi, tam konum.

Wi-Fi çok oyunculu mod: oyuncu adı ve araç konumu yalnızca aynı yerel ağdaki cihazlara doğrudan gider, internete/geliştiriciye gitmez. Google'ın tanımında bu "toplama" sayılmaz; beyan gerekmez.

## 3. Gizlilik politikası
Gizlilik politikası URL'si değişmez: https://sites.google.com/view/takla130-gizlilik/ana-sayfa
Sites sayfasındaki metni GIZLILIK.md'deki güncel metinle değiştir (yeni bölüm: "Puan tabloları (Google Play Oyunlar)").
