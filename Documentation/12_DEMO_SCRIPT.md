# 12 — Canlı Demo Senaryosu

## Bu doküman ne işe yarar?

Sunumda ekranda ne yapacağınızı, o sırada ne söyleyeceğinizi ve her adımın hangi kavramı gösterdiğini sırasıyla verir. Önce hazırlık listesi, sonra yaklaşık on beş dakikalık ana demo, ardından süre daralırsa kullanılacak üç dakikalık yedek demo ve "bir şey ters giderse" tablosu gelir. Düğme ve etiket adları İngilizce arayüzdeki gerçek metinlerdir (`RefactorIQ.Presentation/src/i18n/locales/en/*.json`); örnek dosyaların ürettiği sonuçlar `RefactorIQ.Tests/Unit/Samples/SampleCatalogTests.cs` testleriyle sabitlenmiştir.

## 1. Sunumdan önce

### 1.1 Bir akşam önce

- [ ] **Kurulum tamam mı?** `Scripts\Setup.ps1` bu makinede bir kez çalışmış olmalı. Yeniden çalıştırmak zararsızdır (var olan veriyi ve gizli değerleri korur), ama uygulama zaten açılıyorsa gerek yoktur.
- [ ] **Baştan sona bir prova yapın.** `Start.cmd` dosyasına çift tıklayın ve bölüm 2'deki adımların tamamını bir kez uygulayın.
- [ ] **Demo hesaplarının parolalarına bakın.** Ayrı bir PowerShell penceresinde `Scripts\Setup.ps1 -ShowDemoAccounts` çalıştırın. Komut `admin` (rol: Admin) ve `demo` (rol: User) hesaplarının parolalarını .NET User Secrets içinden okuyup ekrana yazar. Parolalar depoda, slaytta ya da bu dokümanlarda yer almaz; bu pencereyi perdeye yansıyan ekranda açmayın.
- [ ] **Provadan kalan veriyi temizleyin (isteğe bağlı).** `Scripts\ResetDemoData.ps1` önce neyin silineceğini gösterir, sonra `RESET` yazmanızı ister. Yalnızca demo hesaplarının analizlerini siler; hesaplara, başka kullanıcılara ve şemaya dokunmaz. Demo hesaplarının denetim kayıtlarını da silmek isterseniz `-IncludeAuditLogs` ekleyin. Betik, kümenin çalışıyor olmasını ister (uygulama açıkken çalıştırın). Temizlik yaparsanız Dashboard sunumda boş başlar ve canlı olarak dolar.
- [ ] **İnterneti kapatıp deneyin.** Monaco editörü, yazı tipleri ve simgeler npm paketlerinden derlenip uygulamayla birlikte sunulur; CDN isteği yoktur. Wi-Fi kapalıyken analiz ekranını bir kez açarak emin olun.
- [ ] **Editörü hazırlayın.** Depo klasörünü Visual Studio ya da VS Code'da açın; bölüm 2.3'teki beş dosyayı o sırayla sekme olarak açık bırakın.
- [ ] **Kanıt klasörünü bilin.** `Evidence\` altındaki en yeni zaman damgalı klasörde `summary.txt` vardır. Yenisini üretmek isterseniz `Scripts\Test.ps1` çalıştırın (bilgisayarda Google Chrome kurulu olmalıdır). Sayıların yorumu için: [13_TEST_REPORT.md](13_TEST_REPORT.md).
- [ ] **pgAdmin adımını yapacaksanız (isteğe bağlı)** sunucu kaydını şimdi oluşturun: Host `localhost`, Port `5433`, Maintenance database `refactoriq`, Username `refactoriq_app`. Parola, User Secrets içindeki `ConnectionStrings:Default` değerinin `Password=` bölümüdür; `dotnet user-secrets list --project RefactorIQ.WebApi` komutu bütün gizli değerleri ekrana basar, bu yüzden yalnızca perde bağlı değilken çalıştırın ve parolayı pgAdmin'e kaydedin. 5432 numaralı porttaki diğer PostgreSQL kümesi bu projeye ait değildir; ona bağlanmayın.

### 1.2 Sunumdan 10 dakika önce

1. `Stop.cmd` dosyasına çift tıklayın (ya da `Scripts\Stop.ps1`). Yalnızca bu projenin kendi süreçlerini ve kendi PostgreSQL kümesini durdurur; temiz bir başlangıç sağlar.
2. `Start.cmd` dosyasına çift tıklayın (ya da `Scripts\Start.ps1`). Konsolda `RefactorIQ is running.` satırını bekleyin; tarayıcı `http://localhost:5080` adresini kendisi açar.
3. Yeni sekmede `http://localhost:5080/health` adresini açın: `Healthy` yazmalıdır (bu denetim veritabanı bağlantısını da sınar).
4. `demo` ile bir kez giriş yapıp Dashboard'u görün, sonra sağ üstteki kullanıcı menüsünden "Sign out" ile çıkın; demo giriş ekranından başlasın. Oturum belirteci 60 dakika geçerlidir, bu yüzden bu denemeyi sunuma yakın yapın.
5. Arayüz dili "EN" olsun (sağ üstteki EN / TR düğmesi; seçim tarayıcıda saklanır).
6. Dosya Gezgini'nde `Samples\` klasörünü açık tutun; editörde beş sekme ve `summary.txt` hazır olsun.
7. Parolaların göründüğü pencereyi kapatın. İnternet bağlantısı kapalı olabilir.

### 1.3 Soğuk başlatmayı göstermek isterseniz

Hoca "baştan başlat" derse `Stop.cmd`, ardından `Start.cmd` çalıştırın. Konsolda sırasıyla şu başlıklar görünür; her birinin ne yaptığını söyleyebilmelisiniz:

```text
==> Checking the environment
==> Starting PostgreSQL
==> Building the Web API (Release)
==> Checking database migrations (as refactoriq_migrator)
==> Building the user interface
==> Starting the API

RefactorIQ is running.
  Application : http://localhost:5080
  API docs    : http://localhost:5080/swagger
  Health      : http://localhost:5080/health
```

| Başlık | Ne yapıyor |
|---|---|
| Checking the environment | .NET 10 SDK, Node.js, npm paketleri, projenin kendi kümesi ve User Secrets içindeki üç zorunlu değer yerinde mi? |
| Starting PostgreSQL | `%LOCALAPPDATA%\RefactorIQ\pgdata` içindeki kümeyi 5433 numaralı portta başlatır (çalışıyorsa dokunmaz). |
| Building the Web API | `dotnet build` ile `RefactorIQ.WebApi` projesini derler. |
| Checking database migrations | API'yi `--migrate` kipinde çalıştırır: bekleyen EF Core migration'ları `refactoriq_migrator` rolüyle uygulanır ve süreç kapanır. |
| Building the user interface | `npm run build` çıktısını `RefactorIQ.WebApi\wwwroot` klasörüne kopyalar. |
| Starting the API | API'yi arka planda başlatır, `/health` yanıt verene kadar bekler, tarayıcıyı açar. |

Arayüzde değişiklik yapmadıysanız `Scripts\Start.ps1 -SkipFrontendBuild` var olan arayüz derlemesini yeniden kullanır ve başlatmayı kısaltır. `-NoBrowser` tarayıcıyı açmaz, `-Follow` başlatmadan sonra API günlüğünü izlemeye devam eder.

## 2. Ana demo (yaklaşık 15 dakika)

Önerilen süre dağılımı: uygulama akışı (1–24. adımlar) yaklaşık 10 dakika, veritabanı ve Swagger (25–26) 2 dakika, kod turu (27) 2–3 dakika, testler (28) 1 dakika. Süre azalırsa önce 25. adımı, sonra 22 ve 23. adımları atlayın.

### 2.1 Uygulama

| Adım | Ne yapıyorum | Ne söylüyorum | Hangi kavramı gösteriyor |
|---|---|---|---|
| 1 | `Start.cmd` dosyasına çift tıklıyorum. Uygulama hazırlıkta başlatıldığı için betik `The API is already running` deyip adres özetini yazar ve tarayıcıyı açar. | "Uygulama tek komutla açılıyor. Betik ortamı ve yapılandırmayı denetliyor, projeye özel PostgreSQL kümesini başlatıyor, API'yi derliyor, bekleyen migration'ları şema sahibi rolle uyguluyor, arayüzü derleyip API'nin içine kopyalıyor." | Tek komutla çalıştırma, migration, en az yetki |
| 2 | Tarayıcıda `http://localhost:5080`: "Sign in" sayfası. | "Tek süreç, tek adres var: Release derlemesindeki Web API, derlenmiş React uygulamasını da kendisi sunuyor. Her şey bu bilgisayarda çalışıyor; bulut ya da ücretli bir servis yok." | Katmanlı monolit, yerel çalışma |
| 3 | "User name or email" alanına `demo`, "Password" alanına parolayı yazıp "Sign in" düğmesine basıyorum. | "Parola veritabanında düz metin olarak durmuyor; `PasswordHasher<User>` ile özetleniyor. Giriş başarılı olunca sunucu 60 dakikalık bir JWT üretiyor, sonraki her istek bu belirteçle gidiyor." | Kimlik doğrulama, JWT |
| 4 | "Dashboard": "Total analyses", "Total findings", "Auto-fixable findings", "Applied refactorings" kartları; altında "Findings by severity", "Findings by rule", "Recent analyses". Veri temizlendiyse "No analyses yet" boş durumu görünür. | "Buradaki sayılar elle yazılmış değil; oturum açan kullanıcının veritabanındaki analizlerinden hesaplanıyor. Henüz analiz yoksa ekran bunu açıkça söylüyor." | Gerçek veri, boş durum |
| 5 | Sol menüden "Analyzer". Araç çubuğu: "Language" (C#), "File name", "Sample code", "Upload .cs", "Analyze". | "Dil listesi sunucudan geliyor ve yalnızca gerçekten uygulanmış dili, C#'ı içeriyor. Mimari başka dillere açık, ama sahte bir seçenek göstermiyoruz." | Dilden bağımsız mimari |
| 6 | "Upload .cs" → `Samples\CombinedSmellsExample.cs`. Kod editöre gelir. | "Dosya tarayıcıda okunup editöre konuyor; uzantıyı ve boyutu sunucu ayrıca denetliyor. Kod hiçbir aşamada çalıştırılmıyor, yalnızca metin olarak inceleniyor." | Güvenilmeyen girdi |
| 7 | "Analyze". Adres `/analyzer/<id>` olur; özet şeridi: "Findings 3", "Auto-fixable 3", "Applied fixes 0", "Source status: Valid, Completed". | "Sunucu kodu Roslyn ile bir kez ayrıştırdı, derlemeyi ve anlamsal modeli kurdu, yedi dedektörü çalıştırdı. Analiz, bulgular ve öneriler tek işlemde (transaction) PostgreSQL'e yazıldı." | Sözdizimi ve anlamsal analiz, Unit of Work |
| 8 | "Findings" paneli: RF002 Redundant If-Else, RF001 Redundant Boolean Comparison, RF003 Double Negation. Editörde ilgili yerler dalgalı çizgiyle işaretli. | "Üç ayrı kural üç bulgu üretti. Sıra her çalıştırmada aynıdır: bulgular konuma, uzunluğa ve kural kimliğine göre sıralanır." | Kod kokusu tespiti, belirlenimcilik (determinism) |
| 9 | RF002 kartının başlığına tıklıyorum (ipucu: "Show 5:9 in the editor"); editör 5. satıra gider. RF003 kartına tıklayınca 17. satır gösterilir. | "Her bulgu satır ve sütun bilgisiyle saklanıyor; karta tıklayınca editör o konumu gösteriyor." | Konum bilgisi |
| 10 | Kartlardaki "Automatic fix available" rozetini gösteriyorum, "Rationale and suggestion" bölümünü açıyorum. "All fix types" süzgecinde "Automatic fix available" ve "No automatic fix" seçenekleri var. | "RF001–RF003 için otomatik düzeltme var. RF004–RF007 yalnızca tespit edilip öneriyle raporlanıyor, çünkü onları düzeltmek tasarım kararı gerektirir. Otomatik düzeltme de ancak bütün ön koşullar anlamsal modelle doğrulanırsa sunuluyor." | Otomatik düzeltme ile yalnızca öneri ayrımı |
| 11 | "Preview all safe fixes". "Refactoring preview" sayfası: "Changes the code", "Fixes to apply 3", "Rejected fixes 0", "Passes 1", "Fixed point: Reached". | "Önizleme hiçbir şey kaydetmez. Sunucu sonucu özgün koddan hesaplayıp yalnızca gösterir." | Önizleme, sabit nokta (fixed point) |
| 12 | "Changes" kartı: solda mevcut kod, sağda düzeltilmiş kod. Altındaki "Fixes" listesi: `isActive == true` → `isActive`; if-else → `return isActive;`; `!!hasPermission` → `hasPermission`. | "RF001 bulgusu, RF002'nin `if` koşulunun içinde: iki dönüşüm üst üste biniyor. Motor içteki düğümden başlıyor ve her adımda taze bir anlamsal modelle yeniden denetliyor; sonuç tek satır: `return isActive;`." | Örtüşen dönüşümler, önce/sonra karşılaştırması |
| 13 | Sağdaki "Validation" kartı: "Syntax validation", "Compilation validation", "Semantic preconditions" → "Passed". Kartın açıklama cümlesini okuyorum. | "Bu üç denetimi sunucu gerçekten çalıştırdı. İddiamız bilinçli olarak sınırlı: dönüşüm ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmıştır. Davranış eşdeğerliğinin kanıtlandığını söylemiyoruz; ekran da bunu yazıyor." | Doğrulama, dürüst iddia |
| 14 | "Apply". Analiz ekranına dönülür. Bildirim: "Refactoring applied — fixes applied: 3, rejected: 0." "Last apply" şeridi: "Applied: 3", "Rejected: 0", "Passes: 1 · fixed point reached". Özet: "Applied fixes 3", "Fix validation: Passed · 3". "Original" ve "Refactored" yan yana; sağ üstte "Side by side / Diff" seçimi. | "Uygulama isteğinde istemci kod göndermiyor: hangi düzeltmeleri istediğini, gördüğü sürümü ve önizlemenin özetini (hash) gönderiyor. Sunucu sonucu değişmez özgün koddan yeniden üretiyor, son metni bağımsız bir doğrulamadan geçirip tek işlemde kaydediyor." | Güvenli uygulama, iyimser eşzamanlılık |
| 15 | "Apply all safe fixes" düğmesine bir kez daha basıyorum. | "Şimdi aynı işlemi tekrar istiyorum; bakalım kod yeniden değişecek mi?" | Tekrar uygulama |
| 16 | Bildirim: "No changes — already refactored". "Last apply": "Applied: 0", "Rejected: 0", "Passes: 0". "Refactored" kodu aynı. | "İkinci uygulama hiçbir şeyi değiştirmedi: Refactor(Refactor(x)) = Refactor(x). Buna eşgüçlülük (idempotence) deniyor ve bütün örnek dosyalar için testle de denetleniyor." | Eşgüçlülük (idempotence) |
| 17 | "Download refactored". Tarayıcı `CombinedSmellsExample.refactored.cs` dosyasını indirir. | "Dosya düz metin eki olarak geliyor. Satır sonları ve girintiler özgün dosyadaki gibi, çünkü biçimlendirici (formatter) kullanmıyoruz; yalnızca ilgili düğüm değişiyor." | İndirme, biçimin korunması |
| 18 | "Undo". Bildirim: "The last refactoring was undone." "Applied fixes 0"; "Undo" ve "Download refactored" pasifleşir. Ardından "Apply all safe fixes" ile yeniden uyguluyorum ki geçmişte uygulanmış görünsün. | "Geri alma basit, çünkü özgün kod hiç değişmiyor. Saklanan durum 'özgün kod ve uygulanmış düzeltmeler kümesi'; son uygulama grubu çıkarılıyor, kod yeniden hesaplanıyor." | Geri alma, değişmez özgün kod |
| 19 | "Sample code" → "UnsafeRefactoringExample" → "Analyze". "Findings 8", "Auto-fixable 0", "No automatic fixes"; "Preview all safe fixes" ve "Apply all safe fixes" pasif. İlk kartta `confirmed == true`, "No automatic fix" rozeti ve gerekçe metni. | "Bu dosyadaki sekiz kalıbın hepsi kokuya benziyor, ama hiçbiri güvenle düzeltilemez. Örneğin `bool?` üç durumludur: `== true` aynı zamanda null denetimidir. Araç bulguyu raporluyor, nedenini yazıyor ve koda dokunmuyor." | Güvenlik ön koşulları, reddedilen düzeltmeler |
| 20 | "Sample code" → "InvalidSyntaxExample" → "Analyze". Rozetler: "Syntax errors", "Invalid source". Uyarı: "No code smells were detected because the code has syntax errors". "Compiler diagnostics (2)": CS1002 ve CS1026. | "Sözdizimi hatalı kodda Roslyn ağacı tahmin ederek kurar; tahmin edilmiş ağaçta bulgu üretmek güvenilir olmaz. Bu yüzden tespit yapmıyoruz, yalnızca derleyici tanılarını gösteriyoruz. Dosyada `== true` olduğu hâlde bulgu yok." | Geçersiz kaynak davranışı |
| 21 | Sol menüden "History". Tablo sütunları: "File", "Language", "Status", "Lines", "Findings", "Auto-fixable", "Applied", "Created", "Updated", "Actions". "Search by file name" kutusuna `combined` yazıp satıra tıklıyorum; analiz uygulanmış hâliyle açılır. | "Her analiz kullanıcısına bağlı olarak saklanıyor. Başka bir kullanıcının analiz numarasını denerseniz 404 alırsınız ve deneme denetim kaydına düşer; bu kural tek bir sınıfta, `OwnedAnalysisReader` içinde." | Kalıcılık, sahiplik denetimi |
| 22 | "Rule Catalog". On iki kural (sekizinde "Automatic fix" rozeti); "Fix type" süzgeci: "All rules", "Automatic fix", "Suggestion only". RF001 kartında "Detection criteria", "Safety conditions", "Example". | "Katalog da sunucudan geliyor: her kural kendi tanımını taşıyor. Yeni bir kural eklemek, yeni bir sınıf ve tek satırlık bir kayıt demek; var olan sınıflar değişmiyor." | Açık/Kapalı ilkesi (OCP) |
| 23 | Sağ üstteki EN / TR düğmesinden "TR". Menü "Kontrol Paneli", "Analiz", "Geçmiş", "Kural Kataloğu" olur. Sonra yeniden "EN". | "Arka uç arayüz dilinden habersiz: bulgular kural kimliği, hatalar kod taşıyor. Çeviriyi ön yüz `en` ve `tr` JSON dosyalarından yapıyor; iki dosyadaki anahtarların aynı olduğunu `npm run lint` denetliyor." | Çok dillilik (i18n) |
| 24 | Sağ üstte kullanıcı adı → "Sign out". `admin` ile "Sign in". Menüde "Audit Logs" belirir. "All actions" süzgecinden "Refactoring applied" seçiyorum; "Filter by user name" kutusuna `demo` yazıyorum. | "Girişler, analizler, uygulanan ve geri alınan düzeltmeler, reddedilen istekler kaydediliyor. Bu sayfayı yalnızca Admin rolü görebilir; denetim ön yüzde değil sunucuda yapılıyor: `AdminLogsController` üzerinde `[Authorize(Roles = ...)]` var." | Denetim kaydı (audit log), rol tabanlı yetkilendirme |
| 25 | İsteğe bağlı: pgAdmin 4'te önceden kaydettiğim `localhost:5433` sunucusu → `refactoriq` → Query Tool → bölüm 2.2'deki sorgu. | "Az önce ekranda gördüğümüz kayıtlar gerçekten PostgreSQL'de duruyor. Bağlandığım rol `refactoriq_app`: yalnızca satır okuyup yazabilir, tablo oluşturamaz ya da değiştiremez." | PostgreSQL, rol ayrımı |
| 26 | Yeni sekme: `http://localhost:5080/swagger`. `POST /api/analyses` satırını açıp yanıt kodlarını gösteriyorum. Sonra `GET /api/dashboard` → "Try it out" → "Execute" (belirteç vermeden): 401. | "API kendi belgesini üretiyor. Belirteç olmadan çağırınca 401 ve `code` alanı taşıyan bir ProblemDetails dönüyor: her uç nokta, açıkça izin verilmedikçe kimlik doğrulama istiyor." | REST API, tek tip hata biçimi, varsayılan olarak güvenli |
| 27 | Editöre geçip bölüm 2.3'teki beş dosyayı sırayla açıyorum. | Bölüm 2.3'teki cümleler. | Katmanlar, bağımlılık enjeksiyonu, SOLID |
| 28 | `Evidence\` altındaki en yeni klasörde `summary.txt` dosyasını açıyorum. Süre varsa terminalde `dotnet test RefactorIQ.Tests --filter "Category=Unit"`. | "Bu dosyayı `Scripts\Test.ps1` üretiyor: derleme, birim, tümleştirme ve mimari testleri, ön yüz denetimleri, gizli değer taraması ve uçtan uca testler. Çalışmayan bir adım 'NOT RUN' yazılır, geçmiş sayılmaz." | Test ve kanıt |

![Analiz ekranı: üç bulgu](screenshots/04-analyzer-findings-en.png)

![Önizleme: fark görünümü](screenshots/05-preview-diff-en.png)

### 2.2 Yardımcı bilgiler

**`UnsafeRefactoringExample.cs` içindeki sekiz durum** (19. adımda hangisi sorulursa onu gösterin; sıra bulgu sırasıyla aynıdır):

| Metot | Kalıp | Kural | Gerekçe kodu (arayüzde `reasons.<kod>` metni görünür) |
|---|---|---|---|
| `IsConfirmed` | `bool? == true` | RF001 | `NullableOperand` |
| `IsSet` | `dynamic == true` | RF001 | `DynamicOperand` |
| `IsOn` | kullanıcı tanımlı `==` işleci | RF001 | `UserDefinedOperator` |
| `IsHigh` | `!!level` (kullanıcı tanımlı dönüşüm) | RF003 | `ImplicitConversion` |
| `BuildFilter` | ifade ağacı (expression tree) içinde | RF001 | `InsideExpressionTree` |
| `IsReady` | ifadenin içinde yorum | RF001 | `ContainsCommentOrDirective` |
| `Explain` | `[CallerArgumentExpression]` parametresi | RF001 | `CallerArgumentExpression` |
| `AsObject` | dönüş türü `object` | RF002 | `ReturnTypeNotBoolean` |

![Reddedilen düzeltmeler](screenshots/08-unsafe-fixes-refused-en.png)

**25. adım için sorgu** (tablo ve sütun adları büyük-küçük harfe duyarlıdır, çift tırnak gerekir):

```sql
SELECT "Id", "FileName", "Status", "SourceStatus", "CurrentBatch", "UpdatedAtUtc"
FROM "Analyses" ORDER BY "Id" DESC LIMIT 5;

SELECT "Action", "UserName", "Success", "Message"
FROM "AuditLogs" ORDER BY "Id" DESC LIMIT 10;
```

pgAdmin hazır değilse bu adımı atlayın; kalıcılığı 21. ve 24. adımlar zaten gösteriyor. Tablo yapısı: [03_DATABASE.md](03_DATABASE.md).

**Soru gelirse açılacak diğer örnekler.** On üç örnek dosyanın hepsi "Sample code" listesindedir (liste `GET /api/languages/csharp/samples` uç noktasından gelir; dosyalar `Samples\` klasöründen C# modülüne gömülür). Aşağıdaki sonuçlar `SampleCatalogTests` ile sabitlenmiştir:

| Amaç | Örnek | Ne görülür |
|---|---|---|
| "Bir düzeltme yeni bir düzeltmeyi mümkün kılarsa?" | `IdempotenceExample` | "Apply all safe fixes" sonrasında "Passes" 1'den büyüktür ve "fixed point reached" yazar; sonuçta `return isLocked;`, `return hasCard && !isExpired;`, `return !isRegistered;` satırları oluşur. İkinci uygulama yine değişiklik yapmaz. |
| "Yeni kurallar ne yapıyor?" (RF008–RF012) | `AdvancedRefactoringExample` | 16 bulgu, 13'ü otomatik düzeltilebilir. "Apply all safe fixes" 13 düzeltme uygular: kullanılmayan `using System.Text;` ve `int retries` satırları silinir, `(int)count * (long)price` → `count * price`, `Discount` metodu `else`'siz bir koruma cümlesine dönüşür. Üç bulgu gerekçesiyle yerinde kalır: `var started = DateTime.Now;` (başlangıç değeri bir çağrı), `else if` zinciri, struct kopyalayan `((Counter)counter).Next()`. Ayrıntı: [22_ADVANCED_RULES.md](22_ADVANCED_RULES.md#9-arayüzde-deneme-advancedrefactoringexamplecs). |
| "Temiz kodda ne olur?" | `CleanCodeExample` | "No code smells detected"; düzeltme düğmeleri pasiftir, kod değişmez. |
| RF001 çeşitleri | `BasicBooleanSmells` | 5 adet RF001 bulgusu (`== true`, `== false`, `!= true`, sabit solda, parantezli ifade). |
| RF002 çeşitleri | `RedundantIfElseExample` | 3 adet RF002 bulgusu. |
| RF003 çeşitleri | `DoubleNegationExample` | 3 adet RF003 bulgusu. |
| Uzun metot | `LongMethodExample` | 1 adet RF004 bulgusu; "No automatic fix", yalnızca öneri. |
| Uzun parametre listesi | `LongParameterListExample` | 1 adet RF005 bulgusu; yalnızca öneri. |
| Sihirli sayı | `MagicNumberExample` | 6 adet RF006 bulgusu; yalnızca öneri. |
| Derin iç içe yapı | `DeepNestingExample` | 1 adet RF007 bulgusu; yalnızca öneri. |

RF004–RF007 eşikleri `RefactorIQ.Common/Options/AnalysisOptions.cs` içindedir (ör. `LongMethodMaxLines`, `MaxParameters`, `MaxNestingDepth`); kuralların ayrıntısı için [07_ROSLYN.md](07_ROSLYN.md) ve [08_REFACTORING.md](08_REFACTORING.md).

### 2.3 Kod turu: hangi beş dosya, hangi sırayla

Önce mimari şemayı gösterin ([02_ARCHITECTURE.md](02_ARCHITECTURE.md)), sonra bir isteğin izlediği yolu yukarıdan aşağıya takip edin.

| Sıra | Dosya | Gösterdiğim yer | Söylediğim |
|---|---|---|---|
| 1 | `RefactorIQ.WebApi/Program.cs` | "layers" bloğu, `SetFallbackPolicy`, `ValidateScopes` / `ValidateOnBuild` | "Burası birleştirme kökü (composition root): bütün katmanları tanıyan tek yer. Her katman kendi servislerini kendi `Add...()` metoduyla kaydediyor." |
| 2 | `RefactorIQ.WebApi/Controllers/AnalysesController.cs` | Kurucu parametreleri ve `Create` metodu | "Denetleyici yalnızca HTTP'yi servis çağrısına çeviriyor. `DbContext` ya da depo (repository) görmüyor; iki arayüze bağımlı." |
| 3 | `RefactorIQ.Business/Services/CodeAnalysisService.cs` | Kurucu parametreleri, `CreateAsync` içinde `runner.RunAsync`, `analyses.Add`, `unitOfWork.SaveChangesAsync` | "Kullanım senaryosu burada. Servis Roslyn'i de EF Core'u da tanımıyor; yalnızca arayüzlerle konuşuyor. Tek `SaveChangesAsync`, tek transaction." |
| 4 | `RefactorIQ.DataAccess/Concrete/GenericRepository.cs` (yanında `Interfaces/IGenericRepository.cs` ve `Concrete/UnitOfWork.cs`) | Yedi metot; hiçbirinde `SaveChanges` yok | "Depolar sorgular ve ekler, ama kaydetmez. Kaydetme `UnitOfWork` üzerinden yapılır; eşzamanlılık çakışması burada 409'a çevrilen istisnaya dönüşür." |
| 5 | `RefactorIQ.Languages.CSharp/Refactoring/RedundantBooleanComparisonRule.cs` (kaydı: `CSharpLanguageServiceCollectionExtensions.AddCSharpLanguage`) | `IsMatch`, `Evaluate`, `CreateReplacement` | "Bir kural, bir sınıf (toplam on iki kural, sekizi düzeltmeli). `Evaluate` anlamsal modelle güvenliği denetliyor: `bool?`, `dynamic`, kullanıcı tanımlı işleç, ifade ağacı. Güvenli değilse neden kodu dönüyor, düzeltme sunulmuyor." |

`RefactorIQ.WebApi/Program.cs` dosyasından:

```csharp
// ---- layers (each layer registers its own services)
builder.Services.AddRefactorIqData(connectionString);
builder.Services.AddDataAccess();
builder.Services.AddBusiness();
builder.Services.AddCSharpLanguage(); // a further language = one more line like this
```

Sınıfların ayrıntılı anlatımı [10_CODE_WALKTHROUGH.md](10_CODE_WALKTHROUGH.md), ilkelerin koddaki karşılıkları [06_SOLID.md](06_SOLID.md), kayıt ve yaşam süreleri [05_DEPENDENCY_INJECTION.md](05_DEPENDENCY_INJECTION.md), depo deseni [04_REPOSITORY_PATTERN.md](04_REPOSITORY_PATTERN.md) dokümanındadır. Olası sorular için: [11_EXAM_QUESTIONS.md](11_EXAM_QUESTIONS.md).

## 3. Kısa yedek demo (3 dakika, 8 adım)

Süre kısaldıysa ya da ana demo yarıda kesildiyse yalnızca şunları yapın:

| Adım | Ne yapıyorum | Tek cümle |
|---|---|---|
| 1 | `http://localhost:5080` → `demo` ile "Sign in". | "Yerel çalışan, JWT ile korunan tam yığın bir uygulama." |
| 2 | "Analyzer" → "Sample code" → "CombinedSmellsExample" → "Analyze". | "Kod Roslyn ile ayrıştırıldı; üç bulgu veritabanına kaydedildi." |
| 3 | "Preview all safe fixes": fark görünümü ve "Validation" kartı. | "Önizleme kaydetmez; üç denetimin sonucu sunucudan gelir, eşdeğerlik kanıtı iddia etmiyoruz." |
| 4 | "Apply". | "Sonuç, değişmez özgün koddan sunucuda yeniden hesaplanıp kaydedildi." |
| 5 | "Apply all safe fixes" (ikinci kez) → "No changes — already refactored". | "İkinci uygulama hiçbir şeyi değiştirmiyor: eşgüçlülük." |
| 6 | "Undo". | "Özgün kod hiç değişmediği için geri alma güvenli." |
| 7 | "Sample code" → "UnsafeRefactoringExample" → "Analyze": 8 bulgu, 0 otomatik düzeltme. | "Güvenliği doğrulanamayan dönüşüm yapılmıyor; neden yapılmadığı yazıyor." |
| 8 | Editörde `RedundantBooleanComparisonRule.cs` → `Evaluate`; ardından `Evidence\...\summary.txt`. | "Bir kural bir sınıf; güvenlik denetimi anlamsal modelle yapılıyor ve testlerle sınanıyor." |

## 4. Bir şey ters giderse

Sakin kalın, hatayı yüksek sesle okuyun ve aşağıdaki komutu uygulayın. Ayrıntılı nedenler ve diğer durumlar: [16_TROUBLESHOOTING.md](16_TROUBLESHOOTING.md).

| Belirti | İlk yapılacak | Olmazsa |
|---|---|---|
| Uygulama açılmıyor; `Start.cmd` penceresi kırmızı bir hata ile bekliyor | Son satırı okuyun. `... Run Scripts\Setup.ps1 first.` diyorsa `Scripts\Setup.ps1`, ardından `Start.cmd`. | `Stop.cmd`, sonra `Start.cmd`. API günlüğü: `%LOCALAPPDATA%\RefactorIQ\run\api.log` |
| `Port 5080 is used by another program.` | `Stop.cmd`, sonra `Start.cmd` (eski bir RefactorIQ örneği kalmış olabilir). | Portu tutan programı bulun (komut 16 numaralı dokümanda) ve o programı kendiniz kapatın. |
| `/health` sayfası `Unhealthy` yazıyor ya da her işlemde sunucu hatası çıkıyor (veritabanı çalışmıyor) | `Stop.cmd`, sonra `Start.cmd`. API zaten çalışırken yalnızca `Start.cmd` kümeyi başlatmaz. | `%LOCALAPPDATA%\RefactorIQ\postgres.log` dosyasına bakın. |
| Giriş başarısız: "The user name or password is incorrect." | Kullanıcı adı `demo` ya da `admin` olmalı. Perdeye yansımayan bir pencerede `Scripts\Setup.ps1 -ShowDemoAccounts`. | Giriş sayfasındaki "Create an account" ile yeni bir hesap açıp demoya onunla devam edin (rolü User olur; 24. adımı ekran görüntüsünden anlatın). |
| Demo ortasında "Your session has expired. Sign in again to continue." | Yeniden "Sign in" (belirteç 60 dakika geçerlidir). | — |
| Boş ya da yarım yüklenen sayfa | `Ctrl+F5`. Adres normal kipte `http://localhost:5080`, `-Dev` kipinde `http://localhost:5173` olmalı. | `Stop.cmd`, sonra `Start.cmd` (arayüz yeniden derlenip API'ye kopyalanır). |
| "The analyzer is busy right now. Try again in a moment." | Birkaç saniye bekleyip yeniden deneyin. | `Stop.cmd`, sonra `Start.cmd`. |
| Hiçbiri işe yaramadı | `Documentation\screenshots\` klasöründeki ekran görüntüleriyle aynı akışı anlatın; ardından kod turuna ve `Evidence\` klasörüne geçin. | — |

## 5. Normal kip ile `-Dev` kipi arasında geçiş

Sunumda normal kipi kullanın (`Start.cmd`): Release derlemesi, tek adres, `http://localhost:5080`. `Scripts\Start.ps1 -Dev` ise geliştirme içindir: API Debug derlemesiyle Development ortamında çalışır, arayüz Vite geliştirme sunucusundan `http://localhost:5173` adresinde gelir.

**Kip değiştirmeden önce mutlaka `Stop.cmd` çalıştırın.** Aksi hâlde `Scripts\Start.ps1` şu iletiyle durur ve hiçbir şeyi değiştirmez: `RefactorIQ is already running in the other mode (or only half started). Run Scripts\Stop.ps1 first.` `Stop.cmd` kümeyi de durdurur; veritabanı açık kalsın isterseniz `Scripts\Stop.ps1 -KeepDatabase` kullanın.

## Hocaya nasıl anlatırım?

"Demoda tek bir örnek dosyayla bütün akışı gösteriyorum: analiz, önizleme, uygulama, ikinci uygulamada değişiklik olmaması ve geri alma. Ardından aracın neyi yapmadığını gösteriyorum: güvenliği doğrulanamayan sekiz kalıbı raporluyor ama düzeltmiyor, sözdizimi hatalı kodda ise hiç tespit yapmıyor. Kullanıcının kodu hiçbir aşamada çalıştırılmıyor; doğrulama yalnızca derleyici tanılarıyla yapılıyor. İddiamız 'ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmış' dönüşümdür; davranış eşdeğerliğini kanıtladığımızı söylemiyoruz. Son olarak aynı isteğin kodda izlediği yolu beş dosyada gösterip test kanıtlarıyla bitiriyorum."
