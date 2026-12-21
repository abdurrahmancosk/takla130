# TAKLA-130: Google Play'de yayınlama rehberi

Bu klasörde mağaza için gereken her şey var. Sırayla ilerle.

| Dosya | Ne için |
|---|---|
| `ikon_512.png` | Uygulama simgesi (512×512) |
| `one_cikan_gorsel_1024x500.png` | Öne çıkan görsel |
| `ekran-goruntuleri/tel_*.png` | Telefon ekran görüntüleri (1920×1080) |
| `ekran-goruntuleri/tablet_*.png` | 7" ve 10" tablet ekran görüntüleri (2560×1600) |
| `../../GIZLILIK.md` | Gizlilik politikası (Play Console'a bağlantısı girilecek) |

Gizlilik politikası bağlantısı:
`https://github.com/abdurrahmancosk/takla130/blob/main/GIZLILIK.md`

---

## 1. Hesaplar

1. **Google Play Console** geliştirici hesabı: https://play.google.com/console (tek seferlik 25 $, kimlik doğrulaması istenir).
2. **AdMob** hesabı: https://admob.google.com (aynı Google hesabıyla).

> Kişisel (bireysel) geliştirici hesaplarında Google, üretime (herkese açık yayın) geçmeden önce
> **en az 12 test kullanıcısıyla 14 gün boyunca kapalı test** ister. Bunu 6. adımda yapacağız.

## 2. AdMob'da uygulama ve reklam birimleri

1. AdMob → **Uygulamalar → Uygulama ekle** → Android → "Uygulama Google Play'de yayında mı?" → **Hayır** → ad: `TAKLA-130`.
2. Uygulama kimliğini kopyala (`ca-app-pub-…~…` biçiminde).
3. **Reklam birimi ekle** → **Banner** → ad: `menu_banner` → kimliği kopyala (`ca-app-pub-…/…`).
4. **Reklam birimi ekle** → **Geçiş (Interstitial)** → ad: `yaris_sonu` → kimliği kopyala.
5. AdMob → **Gizlilik ve mesajlaşma → GDPR** → bir mesaj oluştur, TAKLA-130'u seç, yayınla
   (AB kullanıcılarına çıkan onay formu budur; oyun bu formu kendisi gösterir).

## 3. GitHub'a kimlikleri ve yükleme anahtarını gir

GitHub'da depo → **Settings → Secrets and variables → Actions**.

**Variables** sekmesi: GEREKMEZ. TAKLA-130'un AdMob kimlikleri doğrudan `android/app/build.gradle` içine yazıldı.
İleride kimlik değiştirmek istersen buraya şu değişkenleri ekleyebilirsin (kodu ezerler):

| Ad | Değer |
|---|---|
| `ADMOB_APP_ID` | 2. adımdaki uygulama kimliği (`~` içeren) |
| `ADMOB_BANNER_ID` | banner birim kimliği |
| `ADMOB_INTERSTITIAL_ID` | geçiş reklamı birim kimliği |

**Secrets** sekmesi → **New repository secret** (Claude'un gönderdiği `PLAY_YUKLEME_ANAHTARI.txt` dosyasından):

| Ad | Değer |
|---|---|
| `UPLOAD_KEYSTORE_BASE64` | dosyadaki uzun metin (tek satır) |
| `UPLOAD_STORE_PASSWORD` | dosyadaki şifre |

Sonra **Actions → APK ve Play AAB derle → Run workflow**. Bittiğinde **Releases** sayfasında
`TAKLA-130-play-v1.0.N.aab` dosyası çıkar. Play'e yüklenecek dosya budur.

> Kimlikler girilmezse oyun Google'ın **test reklamlarını** gösterir (para kazandırmaz).
> Kendi reklamlarına asla tıklama; AdMob hesabı kapatılabilir. Kendi telefonunu AdMob'da
> **Ayarlar → Test cihazları**'na ekle.

## 4. Play Console'da uygulamayı oluştur

**Uygulama oluştur** → Uygulama adı `TAKLA-130` → Dil Türkçe → **Oyun** → **Ücretsiz** → beyanları onayla.

### Mağaza girişi (Ana mağaza girişi)
- **Kısa açıklama** ve **Tam açıklama**: aşağıdaki metinler.
- **Simge**: `ikon_512.png`, **Öne çıkan görsel**: `one_cikan_gorsel_1024x500.png`.
- **Telefon ekran görüntüleri**: `tel_1` … `tel_5`.
- **7 inç ve 10 inç tablet**: `tablet_1` … `tablet_5` (ikisine de aynıları).
- Kategori: **Oyun → Yarış**. Etiketler: Yarış, Araba, Arcade.
- İletişim e-postası: kendi e-posta adresin (Play'de herkese açık görünür).

### Uygulama içeriği (sol menü → Politika → Uygulama içeriği)

| Bölüm | Yanıt |
|---|---|
| Gizlilik politikası | yukarıdaki bağlantı |
| Reklamlar | **Evet, uygulamam reklam içeriyor** |
| Uygulama erişimi | Tüm işlevler kısıtlama olmadan kullanılabilir |
| Hedef kitle | **13-15, 16-17, 18 ve üzeri** (13 yaş altını seçme: seçersen "Aileler" politikası ve farklı reklam ayarları gerekir) |
| Uygulama çocuklara hitap ediyor mu? | Hayır (oyun gerçek bir hobi aracının fiziğini simüle eder) |
| İçerik derecelendirmesi | aşağıdaki anket yanıtları |
| Veri güvenliği | aşağıdaki yanıtlar |
| Haber uygulaması / COVID / Devlet | Hayır |
| Finansal özellikler / Sağlık | Yok |
| Reklam kimliği | **Evet**, kullanılır → amaç: **Reklam veya pazarlama** |

### İçerik derecelendirme anketi (IARC)
- Kategori: **Oyun**.
- Şiddet: araçlar engellere ve duvarlara çarpar, takla atar; insan yok, yaralanma yok, kan yok → **Hayır** (yalnızca "nesnelere karşı gerçekçi olmayan çarpışma" sorulursa **Evet**).
- Korku, cinsellik, küfür, uyuşturucu, kumar, alkol: **Hayır**.
- Kullanıcılar etkileşime girebilir mi? Oyuncular yalnızca **aynı Wi-Fi ağında** oyuncu adlarını görür; sohbet yok → "Kullanıcılar arası etkileşim": **Evet**, ama **mesajlaşma/sohbet yok**, konum paylaşımı yok.
- Dijital satın alma: **Hayır**.
- Beklenen sonuç: PEGI 3 / Herkes.

### Veri güvenliği formu
- Uygulama gerekli kullanıcı veri türlerini topluyor veya paylaşıyor mu? **Evet** (reklam SDK'sı nedeniyle).
- Aktarımda şifreleniyor mu? **Evet** (AdMob HTTPS kullanır).
- Kullanıcı veri silme talebinde bulunabilir mi? **Hayır** — geliştirici veri saklamaz; açıklama: "Oyun verileri yalnızca cihazda tutulur, uygulama silinince silinir."
- Toplanan veriler (hepsi **Google AdMob** tarafından, **Paylaşılan: Evet – reklam ağı**, **İsteğe bağlı değil**, amaç **Reklam veya pazarlama, Analiz, Dolandırıcılığın önlenmesi**):
  - **Cihaz veya diğer kimlikler** (reklam kimliği)
  - **Uygulama etkinliği → Uygulama etkileşimleri** (reklam etkileşimleri)
  - **Uygulama bilgileri ve performansı → Kilitlenme günlükleri, Tanılama**
  - **Konum → Yaklaşık konum** (IP adresinden)
- Oyuncu adı: **toplanmıyor** sayılır (yalnızca cihazda kalır ve yalnızca yerel ağdaki diğer oyunculara gider, geliştiriciye veya internete gitmez).

## 5. AAB'yi yükle (Play Uygulama İmzalama)

1. **Test → Dahili test → Yeni sürüm oluştur**.
2. "Play Uygulama İmzalama" sorulursa **Google tarafından oluşturulan anahtarı kullan** (önerilen) → devam.
3. Releases sayfasından indirdiğin `.aab` dosyasını yükle, sürüm notunu yaz, kaydet ve yayınla.
4. Kendini test kullanıcısı olarak ekle, bağlantıdan yükleyip dene.

## 6. Kapalı test → Üretim

1. **Test → Kapalı test** → yeni kanal → aynı AAB → en az **12 test kullanıcısı** (Gmail adresleri ya da bir Google Grubu) ekle.
2. Test kullanıcıları bağlantıdan katılıp oyunu yüklemeli ve **14 gün** boyunca katılımda kalmalı.
3. 14 gün dolunca Play Console'da **Üretime erişim başvurusu** çıkar → sorulara yanıt ver → onaylanınca **Üretim → Yeni sürüm** ile yayınla.
4. Yayınlandıktan sonra AdMob'da uygulamayı Play mağaza girişine **bağla** (Uygulama ayarları → Mağaza bağla).

## 7. Güncellemeler

`main` dalına her gönderimde GitHub yeni sürüm numarasıyla AAB derler. Yeni AAB'yi Play Console'da
istediğin kanala yükle; sürüm kodu kendiliğinden artar.

---

## Mağaza metinleri

### Uygulama adı (30 karakter)
TAKLA-130: Akrobatik RC Araba

### Kısa açıklama (80 karakter)
Mini şehirde rampalardan atla, takla at; botlara ve arkadaşlarına karşı yarış!

### Tam açıklama
TAKLA-130, gerçek bir 3D baskı akrobatik RC arabanın birebir fiziğiyle sürdüğün bir şehir yarışı oyunu.

🏙️ MİNİ ŞEHİR
Caddeler, kavşaklar, rampalar, masalar, dubalar ve direkler. Serbest sürüşte şehri gez, rampalardan uç, havada takla at.

🏁 6 YARIŞ PİSTİ
Merkez Turu, Rampa Turu, Büyük Tur, Yılan, Sekiz ve Atlama Kupası. Kolay, orta ve zor botlara karşı yarış, tur rekorlarını kır.

📶 AYNI WI-FI'DA ÇOK OYUNCULU
İnternet ya da hesap gerekmez. Aynı ağdaki arkadaşların otomatik görünür; oda kur, adını ve rengini seç, birlikte yarışın.

🤸 GERÇEK FİZİK
Araç tersine dönse de sürülür. Geri vitese dokun, takla at! Duvara çarpınca takla atar, dubaya çarpınca zıplar.

🎮 KONTROL SEÇENEKLERİ
İki parmak, tek parmak ya da telefonu yana yatırarak sür. Sürüş yardımı ve hassasiyet ayarları.

⚙️ GARAJ
Gerçek araçtaki gibi dişli setini (Takla, Denge, Hız) ve motor tipini seç.

Telefon ve tabletlerde akıcı çalışır; grafik kalitesi cihazına göre kendiliğinden ayarlanır.

Oyun ücretsizdir ve reklam içerir. Sürüş sırasında reklam çıkmaz.

### Sürüm notu (ilk sürüm)
İlk sürüm: 6 pist, botlar, aynı Wi-Fi'da çok oyunculu yarış, eğerek sürüş.

---

## English listing (optional second language)

**Short description:** Jump ramps, do flips and race bots and friends in a tiny city!

**Full description:**
TAKLA-130 is a city racing game driven by the exact physics of a real 3D-printed stunt RC car.
Explore the mini city, launch off ramps and flip in the air. Race on 6 tracks against easy, medium
or hard bots, or play with friends on the same Wi-Fi network: no internet or account needed.
The car keeps driving when it is upside down: tap reverse to flip! Choose dual-stick, single-stick
or tilt steering. The game is free and contains ads; no ads are shown while driving.
