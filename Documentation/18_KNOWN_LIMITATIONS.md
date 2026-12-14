# 18 — Bilinen Sınırlar

## Bu doküman ne işe yarar?

RefactorIQ'nun yapamadıklarını ve bilerek yapmadıklarını dürüstçe listeler. Her madde için üç şey yazılıdır: ne olur, neden kabul edildi ve gerçek bir çözüm ne olurdu. Bir sınırı hocadan önce sizin söylemeniz, sorulduğunda savunmaya geçmekten çok daha güçlü bir konumdur.

Kaynaklar: `docs/ARCHITECTURE.md` 7. bölüm ("Current limits") ve `PROJECT_STATUS.md` içindeki "Known issues" listesi. Kapsam sınırları bilinçli tercihlerdir; diğer maddelerin çoğu bağımsız inceleme aşamasında bulunup doğrulanmış ve bilinçli olarak belgelenmiştir. Hiçbiri gizli bir hata değildir.

## 1. Kapsam sınırları (bilinçli tercihler)

| Sınır | Ne olur | Neden kabul edildi | Gerçek çözüm ne olurdu |
|---|---|---|---|
| **Tek dosya** | Her analiz tek bir C# dosyasıdır; başka dosyadaki bir tipi kullanan kod derleme hatası verir | Ödevin önceliği analiz → önizleme → uygula → geri al akışının eksiksiz ve test edilmiş olmasıdır | Roslyn `Workspace` ile proje/çözüm yüklemek; her dosya için ayrı ağaç, ortak derleme |
| **Dış paket yok** | Kod yalnızca yerel .NET çalışma zamanı kütüphanelerine karşı derlenir (`MetadataReferenceProvider`); NuGet paketi kullanan kod derleme hatası verir | Paket indirmek internet ve güvenilmeyen kod demektir; uygulama çevrimdışı çalışmalıdır | Denetimli bir paket önbelleğinden referans çözümlemek |
| **Derleme hatalı kodda düzeltme kapalı** | Bulgular raporlanır, ama otomatik düzeltme sunulmaz (`SourceHasCompilationErrors`); uygulama isteği 409 `refactoring.unavailable` döner | Derlenmeyen kodda sonuç doğrulanamaz; doğrulanamayan düzeltme yapılmaz | Yukarıdaki iki sınır kalkınca kendiliğinden daralır |
| **Sözdizimi hatalı kodda tespit yok** | Analiz `InvalidSource` olarak saklanır, tanılar gösterilir, bulgu üretilmez | Roslyn hatalı kodu tahmin ederek onarır; tahmin edilmiş ağaçtaki bulgu güvenilmezdir | — (doğru davranış budur) |
| **Yalnızca C#** | `GET /api/languages` tek dil döndürür | Mimari başka dile izin verir, ama sahte sağlayıcı koymak yasaktır | Yeni bir `RefactorIQ.Languages.<X>` projesi + `Program.cs` içinde bir kayıt satırı |
| **Sekiz otomatik düzeltme** | RF001–RF003 ve RF008–RF012 kodu değiştirir; RF004–RF007 tespit eder ve öneri verir. Düzeltmeli kurallar da her bulguyu düzeltmez: RF009 `else if` zincirini, RF008 başlangıç değeri bir şey çağıran değişkeni, RF011 `global using` satırını yalnızca raporlar (tam liste: [22_ADVANCED_RULES.md](22_ADVANCED_RULES.md#12-bilinen-sınırlar)) | Extract Method gibi dönüşümlerin güvenliği bu projenin doğrulama düzeneğiyle gösterilemez | Her yeni kural için ayrı ön koşul kümesi ve tam güvenlik matrisi testi |
| **Yapay zekâ yok** | Açıklamalar ve öneriler kural tanımından gelen sabit metinlerdir | Sonuç deterministik ve çevrimdışı olmalıdır | İsteğe bağlı, deterministik motorun *dışında* duran bir açıklama servisi |
| **Bulut yok, yalnızca `localhost`** | Uygulama `http://localhost:5080` üzerinde, şifrelenmemiş HTTP ile çalışır | Yerel, tek kullanıcılı bir ders projesidir | HTTPS, ters vekil sunucu, üretim için gizli ayar yönetimi |

## 2. Refactoring güvenliğinin sınırları

### 2.1 Davranış eşdeğerliği kanıtlanmaz
- **Ne olur:** Araç bir düzeltmeden sonra kodun aynı davrandığını *kanıtlamaz*. Yaptığı şey şudur: ön koşulları anlam modeliyle denetler, yeniden yazar, sonucu yapısal olarak (yazdır → yeniden ayrıştır → aynı ağaç mı) ve anlamsal olarak (aynı tipler, aynı semboller, aynı sırayla) karşılaştırır, derleyici hatası çıkmadığına bakar. Doğru cümle: **"ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmış"**.
- **Neden kabul edildi:** Kullanıcı kodu güvenilmeyen veridir; çalıştırılmaz. Başarılı bir derleme de eşdeğerlik kanıtı değildir. `SemanticSafetyVerifier` sınıfının kendi açıklaması bunu söyler: "It still is a check, not a proof of behavioural equivalence."
- **Gerçek çözüm:** Biçimsel doğrulama ya da kullanıcının kendi test paketini yalıtılmış (sandbox) bir süreçte çalıştırmak. İkisi de bu projenin kapsamının çok ötesindedir.

### 2.2 Takma ad (aliasing) ve tuple adları
- **Ne olur:** Bir değer ifadesini değişkenin kendisiyle değiştiren düzeltme (`F(x == true)` → `F(x)`) iki özel durumda davranışı değiştirebilir: çağrılan metot argümanı `in` başvurusuyla alıyorsa ya da değişken bir struct alıcısıysa ve çağrı sırasında aynı değişken değiştiriliyorsa; bir de tuple sabitinin içindeyse (çıkarsanan öğe adı değişir). Anlamsal karşılaştırma yalnızca yeniden yazılan düğüme baktığı için bu durumlar yakalanmaz.
- **Neden kabul edildi:** Çok nadir kalıplardır; incelemede bulunup açıkça belgelendi.
- **Gerçek çözüm:** İki yeni ön koşul: sonuç yalın bir değişkense ve `in` argümanı, struct alıcısı ya da tuple öğesi konumundaysa düzeltmeyi reddetmek; her biri için regresyon testi.

### 2.3 Önerilip sonra reddedilen düzeltmeler
- **Ne olur:** Birkaç biçim (`return(x)==true;`, `return!!x;`, `(a == true)!`) "düzeltilebilir" olarak sunulur, ama uygulanırken motorun yapısal doğrulamasından geçemez. Kod değişmez, reddetme nedeni kullanıcıya gösterilir.
- **Neden kabul edildi:** Hata güvenli yöndedir: araç yanlış kod üretmez, yalnızca fazla söz vermiş olur.
- **Gerçek çözüm:** Bu biçimleri kuralın `Evaluate` aşamasında tanıyıp baştan "otomatik düzeltilemez" olarak işaretlemek.

### 2.4 Reddedilen düzeltmenin listede yinelenmesi
- **Ne olur:** "Tümünü uygula" sırasında ilk turda doğrulamadan geçemeyen bir düzeltme, başka düzeltmeler ağacı değiştirdiyse ikinci turda yeniden değerlendirilir ve yeniden reddedilir. Sonuç kod aynıdır; yalnızca düzeltme listesinde ret, tur başına bir kez görünür.
- **Neden kabul edildi:** Zararsızdır; ağaç değiştiği için yeniden değerlendirmek doğru olandır.
- **Gerçek çözüm:** Aynı hedefin retlerini arayüzde tek satırda toplamak.

## 3. Kaynak koruma sınırları

### 3.1 İptal edilemeyen derleyici işi
- **Ne olur:** Derin iç içe lambda çağrılarında (üç aşırı yüklemeye karşı yaklaşık 18 iç içe `N(x => …)`, toplam 370 karakter kadar) aşırı yükleme çözümlemesi üstel sürer ve Roslyn orada iptal isteğine bakmaz. İstek süre sınırında 408 `analysis.timeout` alır, ama analiz yuvası iş gerçekten bitene kadar dolu kalır. Böyle dört istek, uygulama yeniden başlatılana kadar analizin 429 `analysis.busy` döndürmesine yol açar.
- **Neden kabul edildi:** Yerel, tek kullanıcılı bir araçtır. Tasarım yine de güvenli yönde durur: yuvayı erken bırakmak, terk edilmiş işlerin birikip bütün işlemciyi tüketmesi demek olurdu (bkz. [17_DESIGN_DECISIONS.md](17_DESIGN_DECISIONS.md), D19).
- **Gerçek çözüm:** Analizi, süresi dolunca işletim sistemi düzeyinde sonlandırılabilen ayrı bir işçi süreçte çalıştırmak.

### 3.2 Ayrıştırıcı derin iç içelikte iptal edilemez
- **Ne olur:** Kabul edilen en derin iç içelikte (`MaxBracketNesting = 500`) ayrıştırma saniyeler sürebilir ve bu sırada iptal edilemez; yine de 15 saniyelik sınırın altında kalır.
- **Neden kabul edildi:** Sınır, sürecin çökmesini önleyecek ve süreyi sınırın altında tutacak biçimde ölçülerek seçildi (D18).
- **Gerçek çözüm:** 3.1 ile aynı: sonlandırılabilir işçi süreç.

### 3.3 Bulgu üst sınırı
- **Ne olur:** Bir analizde en çok `AnalysisOptions.MaxFindings` (2 000) bulgu saklanır. Analizör kesintiyi `AnalysisResult.Truncated` ile bildirir, ama bu bayrak veritabanına yazılmaz ve arayüzde gösterilmez.
- **Neden kabul edildi:** 2 000 bulgulu tek dosya gerçekçi değildir; sınır, veritabanını ve arayüzü korur.
- **Gerçek çözüm:** `Analyses` tablosuna bir sütun (yeni migration) ve arayüzde "liste kısaltıldı" uyarısı.

## 4. Dedektörlerin kapsamı

| Kural | Sınır | Gerçek çözüm |
|---|---|---|
| RF004 Long Method | Üst düzey deyimleri (top-level statements) ölçmez; RF007 ölçer | `LongMethodDetector` içinde `GlobalStatementSyntax` düğümlerini de metot gövdesi gibi saymak |
| RF005 Long Parameter List | Birincil yapıcı (primary constructor) parametrelerini saymaz | Tip bildirimindeki parametre listesini de denetlemek |
| RF006 Magic Number | Başlatıcıları (`int timeout = 30;`) hariç tutar, ama ifade gövdeli özellikleri (`int Timeout => 30;`) hariç tutmaz | `IsSelfExplainingContext` içine ifade gövdeli üye durumunu eklemek |

**Araç kendi kodunu da işaretler.** `docs/ARCHITECTURE.md` kaydına göre RefactorIQ'nun kendi kaynakları taratıldığında 2 Long Method ve 8 Long Parameter List bulgusu çıkar. Bir örneği kodda kolayca görülür: `AuditLogService.WriteAsync` yedi parametre alır, eşik dörttür. Bu gizlenmedi ve eşik yükseltilerek örtülmedi. Eşikler mutlak kalite ölçüsü değil, `AnalysisOptions` içinden ayarlanabilen sezgisel değerlerdir; bulgu bir hata değil, gözden geçirme önerisidir. Gerçek çözüm, bu metotları bölmek ya da parametreleri bir nesnede toplamaktır.

## 5. Kimlik doğrulama sınırı: sunucu tarafında iptal edilemeyen JWT

- **Ne olur:** Yenileme belirteci (refresh token) ve sunucu tarafında belirteç iptali yoktur. Çıkış yapmak, belirteci tarayıcıdan (`localStorage`) silmektir. Devre dışı bırakılan bir hesap girişte ve `GET /api/auth/me` çağrısında reddedilir; ama daha önce verilmiş bir belirteç, süresi dolana kadar (60 dakika) diğer uç noktalarda geçerli kalır.
- **Neden kabul edildi:** Durumsuz (stateless) JWT'nin bilinen bedelidir; yerel, tek kullanıcılı bir uygulamada 60 dakikalık pencere kabul edilebilir bulundu.
- **Gerçek çözüm:** Kısa ömürlü erişim belirteci + yenileme belirteci ve sunucuda bir iptal listesi; ya da her istekte kullanıcının etkin olup olmadığını denetlemek.

Ayrıntı: [09_SECURITY.md](09_SECURITY.md).

## 6. Veri ve arayüz sınırları

| Sınır | Ne olur | Neden kabul edildi | Gerçek çözüm ne olurdu |
|---|---|---|---|
| **Geçmiş araması** | Büyük/küçük harf duyarsızlığı yalnızca ASCII harflerde çalışır; `İ`/`ı`, `Ö` gibi harflerde tam yazım gerekir | Ayrı küme `C` yerel ayarıyla kurulur ve DataAccess, Npgsql'e özgü işlev kullanmaz (D25) | ICU harmanlaması (collation) ya da `citext`; bedeli, sağlayıcıdan bağımsızlığın bozulmasıdır |
| **Yüklenen dosyalar** | Dosya UTF-8 olmalıdır; başka kod sayfasındaki (örn. Windows-1254) dosya tarayıcıda reddedilir | Bozuk karakterli kodu sessizce saklayıp analiz etmektense reddetmek doğrudur (`sourceFile.ts`) | Kodlamayı algılamak ya da kullanıcıya seçtirmek |
| **Taslaklar** | Henüz analiz edilmemiş kod yalnızca açık sayfada durur; analiz sayfasından çıkılınca kaybolur | Sunucuya yalnızca analiz edilen kod gider; taslak saklamak ayrı bir özelliktir | Taslağı tarayıcı deposunda ya da sunucuda saklamak |
| **Dosya adları (geliştirici için)** | Depoda izlenen dosya adları ASCII olmalıdır; gizli bilgi taraması `git ls-files` çıktısını okur | Yalnızca geliştirme sürecini etkiler | Taramada dosya adlarını kodlamadan bağımsız okumak |

## 7. Hoca sorarsa

**"Refactoring'in davranışı değiştirmediğini nasıl kanıtlıyorsunuz?"**
"Kanıtlamıyoruz ve kanıtladığımızı da söylemiyoruz. Her dönüşüm ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmış bir dönüşümdür; güvenliğinden emin olamadığımız durumda bulguyu raporlayıp kodu değiştirmiyoruz. Kullanıcının kodunu güvenlik nedeniyle hiçbir zaman çalıştırmıyoruz; gerçek bir eşdeğerlik kanıtı biçimsel doğrulama gerektirir, bu da projenin kapsamı dışında."

**"Analiz zaman aşımına uğrarsa iş gerçekten duruyor mu?"**
"Her zaman değil. Roslyn'in bazı aşamaları iptal isteğine bakmıyor; kullanıcı 408 alıyor ama iş arka planda bitene kadar bir analiz yuvasını tutuyor. Bunu ölçtük ve bilerek böyle bıraktık: yuvayı erken bıraksaydık terk edilmiş işler birikirdi. Gerçek çözüm, analizi sonlandırılabilir ayrı bir süreçte çalıştırmak; yerel tek kullanıcılı bir araç için bunu kapsam dışında tuttuk."

**"Aracınızı kendi kodunuzda çalıştırdınız mı?"**
"Evet, ve kendi kodumuzda da bulgu veriyor: iki uzun metot ve sekiz uzun parametre listesi. Bunları gizlemedik, eşiği de yükseltmedik. Eşikler `AnalysisOptions` içindeki sezgisel değerler; bulgu 'bu kod hatalı' demek değil, 'buraya bir daha bak' demek."

## Hocaya nasıl anlatırım?

"Projenin sınırlarını ayrı bir dokümanda topladık, çünkü güvenlik iddiası olan bir aracın neyi garanti *etmediğini* de söylemesi gerekir. Sınırların bir kısmı bilinçli kapsam tercihi: tek dosya, yalnızca C#, on iki kuraldan sekizinde otomatik düzeltme, yapay zekâ yok. Bir kısmı bağımsız incelemede bulunan ve düzeltmek yerine belgelemeyi seçtiğimiz durumlar; her biri için gerçek çözümün ne olacağını da yazdık. Hiçbirinde araç yanlış kodu sessizce kaydetmiyor: emin olamadığı yerde reddediyor ve nedenini gösteriyor."
