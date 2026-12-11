# Kavurma — abonelik sağlığı

Küçük bir BI dashboard demosu. Kavurma Roasters'ın (kurgusal bir İstanbul kavurmacısı) aylık kahve aboneliğini izler: büyüme churn'ü yeniyor mu, aboneler hangi planlarda, bu hafta kaç kutu kavrulacak ve kim ayrılmak üzere?

**Canlı demo:** <https://kavurma.quotic.xyz>

![Genel bakış](docs/overview.png)

## Çalıştırma

Vite + React uygulaması. Geliştirme için Node 24 kullanın; sürüm `.nvmrc` dosyasında sabitlenmiştir.

```bash
npm install
npm run dev       # http://localhost:5173
```

Üretim derlemesi ve önizlemesi:

```bash
npm run build
npm run preview   # http://localhost:4173
```

Tandem ile yerel kurulum ve doğrulama: `./scripts/bootstrap.sh` ve ardından
`./scripts/verify.sh`. Bu kapı Node testlerini, Vite üretim derlemesini,
mimari ve yerel secret kontrollerini çalıştırır. GitHub koruması ve CI ayrıca
sahibi tarafından yapılandırılmalıdır; bkz. `docs/github-setup.md`.

`npm run build` çıktısı `dist/` altındadır. Uygulama `BrowserRouter` kullanır; sunucunun bilinmeyen yolları `index.html`'e düşürmesi gerekir. Vite dev ve preview bunu kendiliğinden yapar, Vercel'de `vercel.json` içindeki SPA rewrite aynı işi görür.

## Rotalar

| Yol | Görünüm | Erişim |
| --- | --- | --- |
| `/giris` | Demo giriş kapısı | Herkes; oturum açıksa `/genel-bakis`'e döner |
| `/genel-bakis` | Genel bakış | `admin`, `operations`, `viewer` |
| `/aboneler` | Aboneler; `?filter=all\|risk\|healthy`, `?q=<arama>`, `?drawer=<abone no>` | `admin`, `operations`, `viewer` |
| `/aksiyonlar` | Aksiyon kuyruğu | `admin`, `operations`; `viewer` `/genel-bakis`'e yönlenir |
| `/partiler` | Kavurma partileri; haftalık kapasite kullanımı, uyarı eşiği ve atlanan abone etkisi | `admin`, `operations`, `viewer` |
| `/` ve bilinmeyen yollar | Oturum varsa `/genel-bakis`, yoksa `/giris` | — |

- Adresler artık hash değil, gerçek yollardır: `#aboneler` yerine `/aboneler`.
- `/aboneler` filtre ve arama durumunu sorgu parametrelerinde tutar; bağlantı paylaşılabilir ve yenilemede korunur. Sıralama yalnızca arayüz durumudur.
- Abone çekmecesi `/aboneler?drawer=<abone no>` ile adreslenir; kapatınca yalnızca `drawer` parametresi silinir, `filter` ve `q` korunur. Çekmecede **Özet** ve **Risk & Müdahale** sekmeleri vardır; hızlı müdahale notunu yalnızca `admin` ve `operations` ekleyebilir, `viewer` günlüğü salt okunur görür.
- Oturum yokken korumalı bir yola girilirse `/giris`'e yönlenir; başarılı girişten sonra istendiği yola döner.
- `viewer` rolü `/aksiyonlar` adresine doğrudan girdiğinde `/genel-bakis`'e yönlendirilir ve kısa bir bilgi gösterilir.
- Her görünümün kendi `document.title` değeri, aktif kenar çubuğu bağlantısı ve breadcrumb etiketi vardır.

## Giriş ve roller

Bu demo, gerçek bir müşteri uygulaması gibi davranması için istemci tarafında çalışan **sahte bir giriş** ve rol modeli içerir. Sunucu, çerez veya gerçek şifre doğrulaması yoktur; hesaplar ve şifreler bilerek giriş kartında gösterilir. Bu bir güvenlik kontrolü değildir, yalnızca demo/QA içindir.

| E-posta | Şifre | Rol | Ad |
| --- | --- | --- | --- |
| `admin@kavurma.co` | `Kavurma!Admin1` | `admin` (Yönetici) | Elif Demir |
| `ops@kavurma.co` | `Kavurma!Ops1` | `operations` (Operasyon) | Deniz Acar |
| `viewer@kavurma.co` | `Kavurma!Viewer1` | `viewer` (İzleyici) | Ece Yılmaz |

Giriş kartındaki bir demo hesabına tıklamak e-posta ve şifre alanlarını doldurur; form klavyeyle de gönderilebilir.

| Yetki | `admin` | `operations` | `viewer` |
| --- | --- | --- | --- |
| Genel bakış | ✓ | ✓ | ✓ |
| Aboneler, arama/filtre/sıralama | ✓ | ✓ | ✓ |
| Abone detayı | ✓ | ✓ | ✓ (salt okunur) |
| Abonelerde toplu seçim ve seçili CSV | ✓ | ✓ | — |
| Aksiyonlar görünümü | ✓ | ✓ | — |
| CSV indir | ✓ | ✓ | — |
| Mesaj taslağı | ✓ | ✓ | — |
| Aksiyon çöz / yeniden aç | ✓ | ✓ | — |
| Yeni aksiyon oluştur | ✓ | ✓ | — |

Davranış:

- Giriş başarılı olduğunda `{email, role, name, title}` kaydı `sessionStorage` içinde `kavurma.session` anahtarıyla tutulur ve `/genel-bakis` açılır. `localStorage` kullanılmaz.
- Aynı sekmede sayfa yenilenirse oturum korunur; yeni tarayıcı oturumu kapalı başlar.
- Kenar çubuğundaki **Çıkış yap** düğmesi kaydı siler ve `/giris` adresine döner.
- Oturum yokken `/giris` dışındaki bütün adresler `/giris`'e yönlenir. Girişten sonra kullanıcı ilk istediği korumalı adrese geri döner.
- Kenar çubuğundaki kullanıcı kartı oturum açan kişinin adını ve unvanını gösterir; `viewer` için Aksiyonlar bağlantısı, CSV, toplu seçim onay kutuları ve toplu işlem çubuğu, mesaj ve aksiyon düğmeleri gizlenir.

## Neler var

- **Giriş** — `/giris` adresindeki demo giriş kapısı; üç hesap, satır içi hata ve şifre göster/gizle. Oturum yokken diğer adresler buraya yönlenir.
- **Dört KPI** — aylık yinelenen gelir, aktif abone, yeni abone, aylık churn. Değişimler son 4 haftaya göre hesaplanır; referans dönem her etiketin yanında yazar.
- **Abone akışı** — haftalık katılan/ayrılan sütunları veya Net Büyüme görünümü (haftalık net değişim ve churn); 4 / 8 / 13 hafta arasında geçiş. Her hafta sütunu klavyeyle seçilebilir; seçilen haftanın katılan, ayrılan, net ve churn değerleri grafiğin altındaki canlı özet şeridinde görünür. Seçimi aynı haftaya tıklayarak veya Esc ile temizleyebilirsin.
- **Plan dağılımı** — Keşif, Tek Menşe ve Ofis planlarının abone sayıları; çubuklar gerçek payı gösterir.
- **Kavurma planı** — bu haftanın kutu/kapasite oranı, atlayan abone sayısı ve bir sonraki kavurma.
- **Riskli aboneler** — risk skoruna göre sıralı liste. Her satırdaki **Mesaj** düğmesi, müşteriye özel bir taslak açar; taslağı düzenleyip panoya kopyalayabilir veya e-posta uygulamasında açabilirsin.
- **Aboneler** — 24 kişilik tam liste; arama, Tümü/Riskli/Sağlıklı filtresi ve sıralama. Filtre veya arama aktifken sonuç satırı "filtre aktif" göstergesini, aktif sorguyu ve filtresiz toplam abone sayısını gösterir; "Temizle" düğmesi filtreyi ve aramayı sıfırlar. Mobilde tablo, tüm alanları koruyan iki satırlı kartlara dönüşür.
- **Toplu seçim** — `admin` ve `operations` rolleri satır onay kutularıyla abone seçebilir; başlıktaki **Tümünü seç** yalnızca o an filtrelenmiş listeyi kapsar. Seçim varken canlı bir çubuk seçili abone sayısını ve aylık plan değerini gösterir, seçilenleri UTF-8 BOM'lu RFC 4180 CSV olarak indirir (abone no, ad, plan, risk skoru, sinyal) ve seçimi temizler. `viewer` rolünde onay kutuları ve çubuk hiç görünmez.
- **Abone detayı** — bir aboneye (tablo satırı, kart veya riskli abone satırı) tıklayınca sağdan detay çekmecesi açılır: risk skoru ve durumu, plan, üyelik süresi, son kutu, sinyal ve e-posta. Çekmeceden e-posta kopyalanabilir veya kişiye özel mesaj taslağı açılabilir.
- **Aksiyonlar** — teslimat, ödeme ve geri kazanım kuyruğu; kategori/durum filtresi, telafi veya çözüm kaydı, çözüldü/yeniden aç ve mesaj taslağına geçiş. Başlıktaki **+ Yeni aksiyon** düğmesi abone, kategori, hedef tarih ve operasyon notu isteyen bir pencere açar; eksik veya kısa not alanları `aria-invalid` ile işaretlenir, ilk hatalı alana odaklanılır ve Türkçe hata mesajı duyurulur. Geçerli form yeni bekleyen aksiyonu kuyruğun başına ekler, kategori/durum sayılarını ve özet çubuğunu anında günceller, pencereyi kapatır ve "Yeni aksiyon kuyruğa eklendi." bildirimini gösterir. Yalnızca `admin` ve `operations` rolleri görür.
- **Kavurma partileri** — haftalık parti listesi, menşe, kavrum seviyesi, kutu/kg, durum ve not; durum filtresi. Üstteki **Kapasite Kullanımı & Uyarı Eşiği** paneli partilerin çekirdek kilosunu (442 kg) haftalık 2.100 kutuluk kapasiteyle (525 kg) karşılaştırır, yüzdeyi ve durumu (Normal / Eşik Yakın / Kapasite Aşımı) gösterir, %80 eşiğini çubuk üzerinde işaretler. **Atlanan Abone Etkisi** bölümü varsayılan olarak kapalıdır; açıldığında atlanan abone sayısını, ertelenen çekirdeği ve aylık plan değerini, ayrıca risk skoru 35 ve üzeri aboneleri listeler. Her satır `/aboneler?drawer=<abone no>&filter=risk` bağlantısıyla aboneyi riskli filtrede ve çekmecesi açık şekilde açar.
- **CSV indir** — haftalık akışı ve abone listesini tek dosyada indirir. `viewer` rolünde gizlidir.
- Klavye: `/` aramaya gider, `Esc` açık katmanı kapatır, tüm kontroller klavyeyle kullanılabilir.

## Veri

Bütün sayılar `src/data.js` içinden gelir. Toplamlar satırlardan hesaplanır; dosyanın sonundaki `console.assert` kontrolleri plan toplamlarını, haftalık netleri, kanal toplamını ve riskli abone sayısını birbirine bağlar:

```js
console.assert(totalSubs === snapshot.activeSubscribers, ...);
console.assert(sum(channels, 'value') === 90, ...);
```

Demo verisi gerçek değildir. İsimler, e-posta adresleri (`@kavurma.co`), tutarlar ve tarihler örnek olarak yazıldı; gerçek kullanımda değiştirilmelidir. Para birimi TRY, tarihler 22 Kasım 2026 anlık görüntüsüdür.

## Yapı

```
index.html                 Vite giriş belgesi (#root)
vite.config.js             Vite + React eklentisi
vercel.json                SPA deep-link rewrite
src/main.jsx               React kökü ve global CSS
src/App.jsx                BrowserRouter ve rota tablosu
src/data.js                demo verisi, demo hesapları ve tutarlılık kontrolleri
src/lib/charts.js          bağımlılıksız SVG grafik yardımcıları
src/lib/flowStats.js       haftalık net, churn ve dönem özeti hesapları
src/lib/format.js          sayı/tarih biçimleri, risk seviyesi, CSV, pano kopyalama
src/lib/subscriberCsv.js   toplu seçim, aylık değer özeti ve RFC 4180 CSV üretimi
src/context/               oturum/rol ve toast sağlayıcıları
src/components/            kabuk, korumalı rota kapıları, diyaloglar, grafik
src/views/                 Giriş, Genel bakış, Aboneler, Aksiyonlar, Partiler
src/styles/app.css         tema tokenları, kabuk, paneller, giriş kartı, mobil düzen
public/fonts/              IBM Plex Sans + Mono (self-hosted, OFL)
public/fonts.css           @font-face tanımları
```

Tasarım: tinted L-frame + beyaz çalışma sayfası; veri rengi kavurma amberi. IBM Plex Sans metin, IBM Plex Mono yalnızca kimlikler, anahtarlar ve demo giriş bilgileri için.

## Sınırlar

- Giriş ve roller **sahtedir**: istemci tarafında çalışır, sunucuda doğrulanmaz ve bir güvenlik sınırı oluşturmaz. Şifreler herkese açık demo değerleridir; gerçek kullanıcı veya müşteri verisiyle kullanılmamalıdır.
- Canlı veri, API, gerçek mesaj gönderimi ve kalıcı aksiyon kaydı yok. Mesaj düğmesi yalnızca panoya kopyalar veya `mailto:` açar; çözülen aksiyonlar sayfa yenilenince sıfırlanır.
- Uygulama JavaScript ve bir build adımı gerektirir. `file://` ile açılış desteklenmez; istemci yönlendirmesi için sunucu tarafında SPA fallback gerekir.
- Node testleri bazı veri ve biçimlendirme kurallarını kapsar; rota ve rol davranışları için otomatik tarayıcı testi henüz yoktur.
- Bu README satırı Attest otomatik QA (S6) kabul probe'udur: `main`'e merge, `Record Attest deployment` workflow'unun deployment kaydı açmasını ve Attest'in exact-SHA doğrulamasını tetikler. Uygulama davranışını değiştirmez.
- İkinci satır: S6 kabul probe'unun devamı; ilk probe'da binding üretildiği ancak webhook ortam çözümlemesinin en eski ortamı seçtiği görüldü. Bu merge, Preview ortamı binding'iyle exact-SHA otomatik QA zincirini doğrular.
- Üçüncü satır: webhook ortam çözümlemesi düzeltmesi sonrası probe; bağlı Kavurma Smoke ortamının seçilip 4 kayıtlı check'in exact-SHA ile koşması beklenir.
- Dördüncü satır: üçüncü probe'un ardından binding ve exact-SHA otomatik QA zincirinin güncel durum doğrulaması; bağlı Kavurma Smoke ortamındaki kayıtlı check'lerin bu merge commit'i için koşması beklenir. Uygulama davranışını değiştirmez.
- Beşinci satır: GitHub repository bağlantısı ve automatic QA binding'i yeniden kurulduktan sonra zincirin uçtan uca doğrulaması; bu merge'ün deployment kaydı ve bağlı kayıtlı check'leri exact-SHA ile tetiklemesi beklenir. Uygulama davranışını değiştirmez.
