# 16 — Sorun Giderme

## Bu doküman ne işe yarar?

Kurulumda, başlatmada, kullanımda ya da testlerde karşılaşılabilecek sorunları **belirti → neden → çözüm** sırasıyla listeler. Buradaki iletiler betiklerin (`Scripts\*.ps1`, `Start.cmd`, `Stop.cmd`) ve kodun ürettiği gerçek iletilerdir; ekranda gördüğünüz İngilizce satırı aşağıdaki tablolarda arayabilirsiniz. Sunum günü hızlı kurtarma adımları için: [12_DEMO_SCRIPT.md](12_DEMO_SCRIPT.md), 4. bölüm.

İki temel kural:

- Betikler yalnızca kendi PostgreSQL kümesini (cluster) yönetir: `%LOCALAPPDATA%\RefactorIQ\pgdata`, port **5433**. Bilgisayardaki diğer PostgreSQL kümesine (`C:\pgdata\18`, port **5432**) hiçbir adımda dokunmayın; `Assert-OwnCluster` fonksiyonu bunu betik düzeyinde de engeller.
- Parola, bağlantı dizesi (connection string) ya da JWT anahtarı hiçbir dosyaya, belgeye veya sohbete yazılmaz. Hepsi .NET User Secrets içindedir.

## 1. Önemli dosya ve klasörler

| Ne | Nerede | Kim yazar |
|---|---|---|
| API günlüğü (log) | `%LOCALAPPDATA%\RefactorIQ\run\api.log` | `Scripts\Start.ps1` (`Start-LoggedProcess`) |
| Vite geliştirme sunucusu günlüğü (`-Dev`) | `%LOCALAPPDATA%\RefactorIQ\run\web.log` | `Scripts\Start.ps1 -Dev` |
| Uçtan uca test API'sinin günlüğü | `%LOCALAPPDATA%\RefactorIQ\run\e2e-api.log` (kopyası `Evidence\<zaman>\e2e-api-log.txt`) | `Scripts\Test.ps1` |
| PostgreSQL günlüğü | `%LOCALAPPDATA%\RefactorIQ\postgres.log` | `pg_ctl start -l ...` (`Start-Cluster`) |
| Veri klasörü | `%LOCALAPPDATA%\RefactorIQ\pgdata` | `Scripts\Setup.ps1` (`initdb`) |
| Başlatılan süreçlerin kaydı | `%LOCALAPPDATA%\RefactorIQ\run\*.pid.json` | süreç numarası **ve** başlangıç zamanı |
| Gizli değerler | .NET User Secrets (`%APPDATA%\Microsoft\UserSecrets\refactoriq-webapi-7d1c2f0e\secrets.json`) | `Scripts\Setup.ps1` |
| Test kanıtları | `Evidence\<yyyyMMdd-HHmmss>\summary.txt` ve ham çıktılar | `Scripts\Test.ps1` |

`Scripts\Start.ps1` başarılı olduğunda özet satırlarında API günlüğünün yolunu da yazar (`API log : ...`). Günlüğü canlı izlemek için `Scripts\Start.ps1 -Follow` kullanılabilir (Ctrl+C yalnızca izlemeyi bırakır, uygulama çalışmaya devam eder).

## 2. Kurulum (`Scripts\Setup.ps1`)

| Belirti | Neden | Çözüm |
|---|---|---|
| `.NET 10 SDK not found. Install it with: winget install Microsoft.DotNet.SDK.10` | `dotnet --list-sdks` çıktısında `10.` ile başlayan SDK yok | İletideki komutla .NET 10 SDK'yı kurun, yeni bir PowerShell penceresi açıp Setup'ı tekrar çalıştırın. |
| `Node.js 22.12 or newer is required (found ...)` | Node.js sürümü eski | Node.js 22.12 veya üstünü kurun. |
| `node` komutu tanınmıyor (PowerShell "is not recognized" hatası) | Node.js hiç kurulu değil ya da PATH'te yok | Node.js'i kurun ve yeni pencere açın. |
| `PostgreSQL 18 binaries not found. Install PostgreSQL 18 or set REFACTORIQ_PG_BIN to its 'bin' folder.` | `pg_ctl.exe`, ne `REFACTORIQ_PG_BIN` ortam değişkenindeki klasörde ne de `C:\Program Files\PostgreSQL\18\bin` içinde bulundu | PostgreSQL 18'i kurun ya da `REFACTORIQ_PG_BIN` değişkenine `bin` klasörünü yazın. Yalnızca **programlar** paylaşılır; veri klasörü RefactorIQ'ya aittir. |
| `Missing ...\postgres-admin.secret. The cluster was not created by this script.` | `pgdata` klasörü var ama Setup'ın sakladığı (DPAPI ile şifrelenmiş) yönetici parolası dosyası yok | Bkz. 9. bölüm. Bu durumda veri klasörünü kendiliğinden silmeyin. |
| `Refusing to continue: ...` | Güvenlik ağı: veri klasörü `%LOCALAPPDATA%\RefactorIQ` dışında, `C:\pgdata` altında ya da port 5432 seçilmiş | Betik ayarlarını değiştirmeyin; bu ileti diğer kümeyi korumak içindir. |
| `npm ci failed (exit code ...)` / `dotnet restore failed ...` | Paket geri yükleme (restore) başarısız; genellikle ağ yok | Ağ bağlantısını kontrol edip tekrar çalıştırın. Paketler zaten yüklüyse `Scripts\Setup.ps1 -SkipRestore`. |

Setup tekrar çalıştırılabilir (idempotent): var olan küme, veriler ve gizli değerler korunur. Seçenekler: `-ShowDemoAccounts`, `-SkipRestore`, `-SkipMigrations`.

## 3. Başlatma ve durdurma (`Start` / `Stop`)

| Belirti | Neden | Çözüm |
|---|---|---|
| `Missing configuration (ConnectionStrings:Default, ...). Run Scripts\Setup.ps1 first.` | User Secrets içinde gerekli anahtarlar yok | `Scripts\Setup.ps1` |
| `npm packages are not restored. Run Scripts\Setup.ps1 first.` | `RefactorIQ.Presentation\node_modules` yok | `Scripts\Setup.ps1` |
| `The RefactorIQ PostgreSQL cluster does not exist. Run Scripts\Setup.ps1 first.` | `pgdata\PG_VERSION` yok | `Scripts\Setup.ps1` |
| `Port 5080 is used by another program. Close it (or run Scripts\Stop.ps1 if it is an older RefactorIQ instance).` | 5080 portunu başka bir süreç dinliyor | Önce `Stop.cmd`. Hâlâ doluysa portu tutan programı bulun (aşağıdaki komut) ve onu **kendiniz** kapatın. |
| `Port 5173 is used by another program.` (yalnızca `-Dev`) | Vite'ın portu dolu; `vite.config.ts` içinde `strictPort: true` olduğu için başka porta geçmez | Bu ileti API başlatıldıktan sonra gelir: önce `Stop.cmd`, portu boşaltın, sonra `Scripts\Start.ps1 -Dev`. |
| `RefactorIQ is already running in the other mode (or only half started). Run Scripts\Stop.ps1 first.` | API normal kipte çalışırken `-Dev` istendi (ya da tersi) veya önceki başlatma yarım kaldı | `Stop.cmd`, sonra istediğiniz kipte yeniden başlatın. Kip geçişi: [12_DEMO_SCRIPT.md](12_DEMO_SCRIPT.md), 5. bölüm. |
| `PostgreSQL did not start. See ...\postgres.log.` | Küme başlatılamadı (çoğunlukla 5433 portu dolu) | `%LOCALAPPDATA%\RefactorIQ\postgres.log` dosyasının son satırlarını okuyun. 5433'ü başka bir program tutuyorsa onu kapatın. |
| `api did not answer at http://localhost:5080/health. Last log lines: ...` | API açılırken durdu; iletinin altında `api.log` dosyasının son 20 satırı vardır | Son satırları okuyun (aşağıdaki migration ve yapılandırma iletileri en olası nedenlerdir). Tam günlük: `run\api.log`. |
| `dotnet build failed (exit code ...)` / `Frontend build failed ...` | Derleme hatası | Hata çıktısını okuyun; kaynak kod değiştiyse önce düzeltin. |
| `Start.cmd` penceresi kapanmadan bekliyor | `Start.cmd` hata durumunda `pause` çalıştırır, hata okunabilsin diye | İletiyi okuyun, bir tuşa basın. |
| `Port 5080 is still in use by a program that was not started by Scripts\Start.ps1 - it was left alone.` | `Stop.ps1` yalnızca kendi başlattığı süreçleri durdurur | Bilinçli bir davranıştır; o programı kendiniz kapatın. |

Portu dinleyen süreci bulmak için (yalnızca okur, hiçbir şeyi kapatmaz):

```powershell
Get-NetTCPConnection -LocalPort 5080 -State Listen | Select-Object -ExpandProperty OwningProcess | ForEach-Object { Get-Process -Id $_ }
```

`5080` yerine `5173`, `5081` ya da `5433` yazılabilir. **Port 5432'deki PostgreSQL'i kapatmayın**; o, projeyle ilgisi olmayan diğer kümedir.

`Stop.cmd` API'yi, Vite sunucusunu, uçtan uca test API'sini ve RefactorIQ kümesini durdurur. Veritabanı açık kalsın isterseniz: `Scripts\Stop.ps1 -KeepDatabase`. `Start.ps1` API zaten çalışıyorsa kümeyi yeniden başlatmaz; veritabanı kapandıysa `Stop.cmd` → `Start.cmd` yapın. Veritabanı kapalıyken `http://localhost:5080/health` sağlıksız (Unhealthy) döner, çünkü sağlık denetimi `AddDbContextCheck<RefactorDbContext>("database")` ile veritabanını da yoklar.

### Bekleyen migration ve eksik yapılandırma iletileri (`api.log`)

| İleti | Neden | Çözüm |
|---|---|---|
| `The database schema is missing N migration(s). Run Scripts\Start.ps1 or 'dotnet run --project RefactorIQ.WebApi -- --migrate'.` | API, şema güncel değilken açılmayı reddeder (`StartupTasks.PrepareDatabaseAsync`). Uygulama rolü `refactoriq_app` şemayı değiştiremediği için kendisi migration uygulamaz. | `Scripts\Start.ps1` her başlatmada `--migrate` adımını `refactoriq_migrator` rolüyle zaten çalıştırır. API'yi elle başlattıysanız iletideki komutu kullanın. |
| `ConnectionStrings:Default is not configured. Run Scripts\Setup.ps1 first (see appsettings.Example.md).` | API User Secrets'ta bağlantı dizesi bulamadı | `Scripts\Setup.ps1` |
| `ConnectionStrings:Migrator is not configured. Run Scripts\Setup.ps1 first.` | `--migrate` için şema sahibi bağlantısı yok | `Scripts\Setup.ps1` |

## 4. PowerShell yürütme ilkesi (execution policy)

`.ps1` dosyası "running scripts is disabled on this system" benzeri bir hatayla açılmıyorsa:

- Başlatmak ve durdurmak için kökteki `Start.cmd` ve `Stop.cmd` dosyalarını kullanın. İkisi de `powershell -NoProfile -ExecutionPolicy Bypass -File ...` ile çalışır ve parametreleri aynen geçirir (`Start.cmd -Dev` gibi).
- `.cmd` karşılığı olmayan betikler için aynı kalıbı kullanın; sistem ayarı değişmez, izin yalnızca o çalıştırma için geçerlidir:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File Scripts\Setup.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File Scripts\Setup.ps1 -ShowDemoAccounts
powershell -NoProfile -ExecutionPolicy Bypass -File Scripts\Test.ps1
```

Betikler Windows PowerShell 5.1 için yazılmıştır ve yönetici hakkı gerektirmez.

## 5. Giriş ve oturum

| Belirti | Neden | Çözüm |
|---|---|---|
| "Kullanıcı adı veya parola hatalı." (401, `auth.invalid_credentials`) | Bilinmeyen kullanıcı ile yanlış parola **bilerek** aynı yanıtı alır | Demo hesaplarının adı `admin` ve `demo`'dur. Parolaları görmek için perdeye yansımayan bir pencerede `Scripts\Setup.ps1 -ShowDemoAccounts`. |
| `No demo accounts yet. Run Scripts\Setup.ps1 first.` | User Secrets içinde demo parolaları yok | `Scripts\Setup.ps1`; hesaplar bir sonraki API başlatılışında oluşturulur (`DemoAccountSeeder`). |
| Gösterilen parola çalışmıyor | `DemoAccountSeeder` yalnızca **olmayan** hesabı oluşturur, var olan hesabın parolasını güncellemez; User Secrets'taki parola sonradan değiştiyse veritabanındaki eski hâliyle eşleşmez | Giriş sayfasındaki "Create an account" bağlantısıyla yeni bir hesap açın (rolü `User` olur) ve onunla devam edin. |
| "Bu hesap devre dışı bırakılmış..." (401, `auth.account_disabled`) | Hesabın `IsActive` değeri `false` | Uygulamada hesabı yeniden etkinleştiren bir ekran ya da uç nokta (endpoint) yoktur; başka bir hesapla devam edin ya da yeni hesap açın. |
| Bir saat sonra "Oturumunuzun süresi doldu. Devam etmek için yeniden giriş yapın." | JWT belirtecinin (token) ömrü `Jwt:LifetimeMinutes` = 60 dakikadır (`appsettings.json`); sunucu süresi geçmiş belirteci 401 ile reddeder, arayüz oturumu kapatıp bu uyarıyı gösterir | Yeniden giriş yapın. |

Demo parolası hiçbir belgede yazılı değildir; tek kaynak `Scripts\Setup.ps1 -ShowDemoAccounts` çıktısıdır.

## 6. Analiz ve refactoring sırasında alınan hatalar

Tüm hatalar RFC 7807 ProblemDetails biçiminde, sabit bir `code` ile döner; durumu `GlobalExceptionHandler.StatusFor` belirler. Arayüz `errors.<code>` anahtarıyla çevirir.

| HTTP / `code` | Belirti | Neden | Çözüm |
|---|---|---|---|
| 408 `analysis.timeout` | "Analiz çok uzun sürdü ve iptal edildi." | İş `Analysis:AnalysisTimeoutSeconds` (varsayılan 15 sn) içinde bitmedi (`AnalysisRunner`) | Kodu küçültün ya da bölün, tekrar deneyin. |
| 429 `analysis.busy` | "Analiz motoru şu anda meşgul..." | Aynı anda en çok `MaxConcurrentAnalyses` (4) iş çalışır; boş yer yoksa istek **beklemeden** reddedilir. Süresi dolmuş bir iş arka planda bitene kadar yerini tutar. | Birkaç saniye bekleyip tekrar deneyin; sürmesi hâlinde `Stop.cmd` → `Start.cmd`. |
| 409 `concurrency.conflict` | "Bu analiz bu arada değiştirildi..." | İstekteki beklenen sürüm (`EnsureVersion`) ya da satırın `xmin` sürüm belirteci güncel değil: analiz başka bir sekmede/istekte değişti | Sayfayı yenileyip en güncel hâli inceleyin, işlemi yeniden yapın. |
| 409 `refactoring.stale_preview` | "Analiz değiştiği için önizleme güncel değil..." | Uygulanacak sonuç, onaylanan önizlemeyle aynı değil | Yeni önizlemeyi inceleyip yeniden uygulayın. |
| 409 `refactoring.nothing_to_undo` | "Geri alınacak bir işlem yok." | Uygulanmış refactoring yok | Beklenen davranış. |
| 413 `analysis.source_too_large` | "Kaynak kod izin verilen boyuttan büyük." | Kaynak `MaxSourceLength` (200 000 karakter) sınırını ya da 2 MB istek gövdesi sınırını aşıyor | Dosyayı bölün. |
| 422 `analysis.too_complex` | "...güvenli biçimde analiz edilemeyecek kadar derin iç içe yapılar..." | Ayraç iç içeliği `MaxBracketNesting` (500) ya da sözdizimi ağacı derinliği `MaxSyntaxDepth` (250) aşıldı | İç içe yapıyı azaltın. |
| 400 `analysis.source_empty` | "Kaynak kod boş..." | Editör boş | Kod yapıştırın, dosya yükleyin ya da örnek seçin. |

## 7. Dosya yükleme reddedildi

Yükleme tarayıcıda okunur (`sourceFile.ts` → `readSourceFile`); sunucu uzantıyı ve boyutu yeniden denetler.

| Arayüz iletisi | Neden | Çözüm |
|---|---|---|
| "Bu dil için yalnızca .cs uzantılı dosyalar yüklenebilir." | Uzantı `.cs` değil (sunucu tarafında `SourceText.NormalizeFileName` → 400 `analysis.invalid_file_name`; ad en çok 200 karakter) | `.cs` dosyası seçin. |
| "Kaynak kod çok büyük: sınır ... karakterdir." (sınır 200 000) | 200 000 karakterden uzun; 800 000 bayttan büyük dosya hiç okunmaz | Dosyayı bölün. |
| "Dosya okunamadı. Dosyanın UTF-8 metin olarak kaydedildiğinden emin olun." | Dosya UTF-8 değil (ör. Windows-1254); geçersiz baytlar yerine geçme karakterine (U+FFFD) dönüşür ve yükleme reddedilir | Dosyayı editörde "UTF-8" olarak yeniden kaydedin. |

İkili (binary) içerik NUL karakteri taşıyorsa sunucu 400 `validation.failed` döner (`CodeAnalysisService.CreateAsync`).

## 8. Tek başına yapıştırılan metot "sözdizimi hatası" veriyor

Belirti: `public int Add(int a, int b) { ... }` gibi `public` ile başlayan tek bir metot yapıştırıldığında analiz "Kodda sözdizimi hataları olduğu için code smell tespit edilmedi" uyarısıyla biter ve hiç bulgu çıkmaz.

Neden: Analiz tek bir C# dosyası üzerinde çalışır. Bir metot bir tipin (class, struct, record) içinde olmalıdır. Dosya düzeyinde yalnızca üst düzey deyimler (top-level statements) ve yerel fonksiyonlar bulunabilir; yerel fonksiyon da `public` gibi erişim belirleyici alamaz. Sözdizimi hatalı kaynakta tespit yapılmaz, düzeltme de yapılmaz (`SourceHasSyntaxErrors`).

Çözüm (ikisinden biri):

- Metodu bir sınıfın içine alın: `public class Demo { public int Add(int a, int b) { ... } }`.
- Erişim belirleyiciyi kaldırıp üst düzey deyim olarak yazın: `int Add(int a, int b) { ... }`.

Uyarı kutusundaki tanılar (diagnostics) tıklanınca editörde ilgili satıra gidilir. Derleme hatası olan (ama sözdizimi geçerli) kodda ise bulgular raporlanır, otomatik düzeltme `SourceHasCompilationErrors` gerekçesiyle kapalı kalır.

## 9. PostgreSQL kümesi

- Durumu görmek: `Scripts\Start.ps1` ilk adımlarda "PostgreSQL cluster already running on port 5433." ya da "PostgreSQL cluster started on port 5433." yazar.
- Başlamıyorsa: `%LOCALAPPDATA%\RefactorIQ\postgres.log`. En sık neden 5433 portunun dolu olmasıdır.
- Diğer küme (port 5432, `C:\pgdata\18`) bu projeyle ilgisizdir. Onu başlatmak, durdurmak ya da ayarlarını değiştirmek RefactorIQ sorunlarını çözmez.
- **Veri klasörünü silmek son çaredir.** `%LOCALAPPDATA%\RefactorIQ\pgdata` silinirse tüm kullanıcı hesapları, analiz geçmişi ve denetim kayıtları (audit log) **geri dönüşsüz** kaybolur. Bunu yapmadan önce `Stop.cmd` ile kümeyi durdurun, klasörün bir kopyasını alın ve yalnızca bu klasörü hedeflediğinizden emin olun. Demoyu temiz başlatmak içinse silmek gerekmez: `Scripts\ResetDemoData.ps1` yalnızca demo hesaplarının analizlerini siler (`-IncludeAuditLogs` ile denetim kayıtlarını da), onay için `RESET` yazmanızı ister ve tek işlemde (transaction) çalışır.

## 10. Testler

| Belirti | Neden | Çözüm |
|---|---|---|
| Entegrasyon testleri bağlantı hatasıyla düşüyor | Testler gerçek PostgreSQL test veritabanı `refactoriq_test` ile çalışır; küme kapalı | `Scripts\Test.ps1` kümeyi kendisi başlatır. `dotnet test` doğrudan çalıştırılacaksa küme açık olmalı (ör. `Start.cmd`, ardından `Scripts\Stop.ps1 -KeepDatabase`). |
| `ConnectionStrings:Test is not configured. Run Scripts\Setup.ps1 before the integration tests.` | Test bağlantı dizesi User Secrets'ta yok (`TestSettings`) | `Scripts\Setup.ps1` |
| Playwright tarayıcı bulamıyor | `playwright.config.ts` içinde `channel: 'chrome'`: bilgisayarda kurulu Google Chrome kullanılır | Google Chrome'u kurun. |
| `Port 5081 is used by another program.` | Uçtan uca testler test veritabanına bağlı ayrı bir API örneğini 5081'de çalıştırır | Önce `Stop.cmd` (yarım kalmış `e2e-api` sürecini de durdurur); port hâlâ doluysa tutan programı kendiniz kapatın. |
| Uçtan uca adımı atlamak | — | `Scripts\Test.ps1 -SkipE2E` (ayrıca `-SkipBackend`, `-SkipFrontend`, tek dosya için `-E2EArguments 'e2e/auth.spec.ts'`). |

Her çalıştırma sonucu `Evidence\<zaman>\summary.txt` dosyasına yazar; çalışmayan bir adım `NOT RUN` olarak görünür, asla geçti sayılmaz. Hata ayrıntıları aynı klasördeki ham çıktılardadır (`build.txt`, `test-integration.txt`, `e2e.txt` ...). Güncel sonuçlar: [13_TEST_REPORT.md](13_TEST_REPORT.md).

## Hocaya nasıl anlatırım?

"Hata iletileri rastgele değil: betikler her hatada ne yapılacağını söyleyen tek bir satır yazar, API ise her hatayı sabit bir `code` ile ProblemDetails olarak döner. Betikler yalnızca kendi başlattıkları süreçleri, süreç numarası ve başlangıç zamanıyla tanıyıp durdurur; bilgisayardaki diğer PostgreSQL kümesine hiçbir koşulda dokunmaz. Gizli değerler yalnızca User Secrets'tadır; demo parolasını bile belgeye yazmadık."
