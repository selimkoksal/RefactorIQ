# RefactorIQ

C# kaynak kodunu Microsoft Roslyn ile statik olarak analiz eden, kod kokularını (code smell) tespit eden ve bunların bir kısmını **güvenli, deterministik ve tekrarlanabilir** biçimde otomatik düzelten yerel bir web uygulaması.

## Bu doküman ne işe yarar?

Depoyu ilk kez açan kişinin (özellikle dersin hocasının) projeyi beş dakikada tanıması, kurması, çalıştırması ve test etmesi için yazılmıştır. Ayrıntılı anlatım `Documentation/` klasöründeki Türkçe dokümanlardadır; bu dosya onlara yönlendiren bir giriş kapısıdır.

## Proje tanımı

RefactorIQ, bir üniversite yazılım mühendisliği dersi için geliştirilmiş, tamamen `localhost` üzerinde çalışan tam yığın (full-stack) bir uygulamadır. Kullanıcı tek bir C# dosyasını yapıştırır, yükler veya hazır örneklerden birini açar; uygulama kodu **çalıştırmadan** sözdizimi ağacı (syntax tree) ve anlamsal model (semantic model) üzerinden inceler, bulguları listeler ve güvenliği doğrulanabilen düzeltmeleri önizleme → uygulama → geri alma akışıyla sunar.

Otomatik düzeltmeler için projenin iddiası şudur: **"ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmış"**. Davranışsal eşdeğerliğin kanıtlandığı iddia edilmez; güvenliği doğrulanamayan bir düzeltme uygulanmaz, nedeni kullanıcıya gösterilir.

## Özellikler

| Kural | Ad | Davranış |
|---|---|---|
| RF001 | Redundant Boolean Comparison | Tespit + otomatik düzeltme |
| RF002 | Redundant If-Else | Tespit + otomatik düzeltme |
| RF003 | Double Negation | Tespit + otomatik düzeltme |
| RF004 | Long Method | Tespit + öneri |
| RF005 | Long Parameter List | Tespit + öneri |
| RF006 | Magic Number | Tespit + öneri |
| RF007 | Deep Nesting | Tespit + öneri |
| RF008 | Unused Local Variable | Tespit + otomatik düzeltme |
| RF009 | Redundant Else | Tespit + otomatik düzeltme |
| RF010 | Redundant Cast | Tespit + otomatik düzeltme |
| RF011 | Unused Using Directive | Tespit + otomatik düzeltme |
| RF012 | Redundant Parentheses | Tespit + otomatik düzeltme |

Toplam **12 analiz kuralı**, bunların **8'i otomatik düzeltmeli**. Otomatik düzeltmeli kurallarda da güvenliği doğrulanamayan bulgu düzeltilmez; gerekçesiyle birlikte yalnızca raporlanır.

- **Analiz:** kod yapıştırma, `.cs` dosyası yükleme veya `Samples/` klasöründeki 13 örnekten birini açma. Eşik değerleri koda gömülü değildir; `AnalysisOptions` sınıfından (`RefactorIQ.WebApi/appsettings.json` içindeki `Analysis` bölümü) gelir.
- **Yeniden düzenleme (refactoring):** tek bir bulgu veya "tüm güvenli düzeltmeler" için önizleme (diff), uygulama ve geri alma. "Tümünü uygula" geçiş sınırı olan bir sabit noktaya (fixed point) kadar çalışır; ikinci kez uygulamak kodu değiştirmez (idempotence).
- **Kimlik doğrulama ve yetkilendirme:** kayıt ve giriş, JWT Bearer, `User` / `Admin` rolleri; her kullanıcı yalnızca kendi analizlerini görür.
- **Geçmiş ve raporlama:** analiz geçmişi (arama, sayfalama, silme, özgün / düzeltilmiş kodu indirme), kontrol paneli, kural kataloğu, yöneticiye özel denetim kayıtları (audit log).
- **İki dilli arayüz:** İngilizce (varsayılan) ve Türkçe; metinlerin tamamı `react-i18next` kaynak dosyalarından gelir.
- **Kaynak sınırları:** kaynak boyutu, analiz süresi ve eşzamanlı analiz sayısı sınırlıdır (`AnalysisOptions`, `AnalysisRunner`).
- **API belgeleri:** Swagger arayüzü (`/swagger`) ve sağlık denetimi (`/health`).

## Kullanılan teknolojiler

Sürümler tek yerden sabitlenmiştir: `Directory.Packages.props`, `global.json`, `dotnet-tools.json` ve `RefactorIQ.Presentation/package.json` (+ `package-lock.json`).

| Alan | Teknoloji | Sürüm |
|---|---|---|
| Çalışma zamanı | .NET SDK (`net10.0`) | 10.0.405 |
| Web API | ASP.NET Core, `Microsoft.AspNetCore.Authentication.JwtBearer` | 10.0.16 |
| API belgeleri | `Swashbuckle.AspNetCore` | 10.3.1 |
| ORM | `Microsoft.EntityFrameworkCore` (Code First, migration) | 10.0.16 |
| Veritabanı sağlayıcısı | `Npgsql.EntityFrameworkCore.PostgreSQL` | 10.0.4 |
| Veritabanı | PostgreSQL | 18 |
| Kod analizi | `Microsoft.CodeAnalysis.CSharp` (Roslyn) | 5.0.0 |
| Parola özeti | `Microsoft.Extensions.Identity.Core` (`PasswordHasher<User>`) | 10.0.16 |
| Backend testleri | `xunit`, `Microsoft.AspNetCore.Mvc.Testing` | 2.9.3, 10.0.16 |
| Arayüz | React, TypeScript, Vite | ^19.3.1, ~6.0.3, ^8.4.2 |
| Kod editörü | `monaco-editor`, `@monaco-editor/react` (yerel paket, CDN yok) | ^0.58.0, ~4.7.0 |
| Çok dillilik | `i18next`, `react-i18next` | ^27.2.12, ^18.0.3 |
| Yönlendirme | `react-router` | ^7.18.7 |
| Uçtan uca test | `@playwright/test` (yerel Chrome ile) | ~1.66.0 |
| Migration aracı | `dotnet-ef` (yerel araç) | 10.0.16 |

## Mimari

Katmanlı mimari (layered architecture) kullanan tek parça bir uygulamadır. Derleme zamanı referansları yalnızca aşağıdaki yönde akar; döngüsel referans yoktur:

```
Common ← Data ← DataAccess ← Business ← WebApi (composition root)
Common ← Languages.CSharp ←────────────── WebApi
Tests → hepsi        Presentation (npm; WebApi ile yalnızca HTTP üzerinden konuşur)
```

![RefactorIQ katmanlı mimari diyagramı](Documentation/diagrams/01-architecture.png)

- Denetleyiciler (controller) yalnızca `RefactorIQ.Business` arayüzlerini çağırır; `DbContext` veya depo (repository) görmez.
- Roslyn tipleri yalnızca `RefactorIQ.Languages.CSharp` içindedir. İş katmanı dili `ILanguageProvider` sözleşmesi üzerinden tanır; yeni bir dil, yeni bir proje ve `Program.cs` içinde tek satırlık kayıt demektir.
- Bu kurallar `RefactorIQ.Tests/Architecture` altındaki mimari testleriyle otomatik denetlenir.

Ayrıntı: [Documentation/02_ARCHITECTURE.md](Documentation/02_ARCHITECTURE.md) · SOLID: [Documentation/06_SOLID.md](Documentation/06_SOLID.md) · İngilizce mühendislik referansı: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## Kurulum gereksinimleri

| Gereksinim | Not |
|---|---|
| Windows + Windows PowerShell 5.1 | Betikler 5.1 için yazılmıştır; yönetici yetkisi gerekmez. |
| .NET 10 SDK | `Scripts\Setup.ps1` denetler (`winget install Microsoft.DotNet.SDK.10`). |
| Node.js 22.12 veya üstü | `Scripts\Setup.ps1` sürümü denetler. |
| PostgreSQL 18 ikili dosyaları | Varsayılan konum `C:\Program Files\PostgreSQL\18\bin`; farklıysa `REFACTORIQ_PG_BIN` ortam değişkeni `bin` klasörünü göstermelidir. Yalnızca ikili dosyalar kullanılır, veri klasörü projeye özeldir. |
| Google Chrome | Yalnızca uçtan uca (Playwright) testleri için. |
| Git | `Scripts\Test.ps1` içindeki gizli bilgi taraması `git ls-files` çıktısını okur. |

## PostgreSQL yapılandırması

`Scripts\Setup.ps1` projeye **özel** bir PostgreSQL kümesi (cluster) kurar; makinedeki başka bir PostgreSQL kurulumuna (ör. 5432 portu) dokunmaz ve betikler bunu `Assert-OwnCluster` ile ayrıca denetler.

| Öğe | Değer |
|---|---|
| Veri klasörü | `%LOCALAPPDATA%\RefactorIQ\pgdata` |
| Port / erişim | 5433, yalnızca `localhost`, `scram-sha-256` |
| Veritabanları | `refactoriq` (uygulama), `refactoriq_test` (testler) |
| `refactoriq_migrator` | Şema sahibi; yalnızca migration uygular |
| `refactoriq_app` | Yalnızca veri işlemleri (DML); çalışan uygulama bu rolü kullanır |
| `refactoriq_test` | Yalnızca `refactoriq_test` veritabanına bağlanabilir |

Parolalar ve JWT anahtarı betik tarafından rastgele üretilir ve **yalnızca .NET User Secrets** içinde saklanır. `RefactorIQ.WebApi/appsettings.json` yalnızca `ConnectionStrings:Default`, `ConnectionStrings:Migrator`, `Jwt:SigningKey` ve `Seed:*` için boş yer tutucular içerir (`ConnectionStrings:Test` yalnızca User Secrets'ta durur). Elle ayarlamak isteyenler için örnek (değerler yer tutucudur; gerçek değer hiçbir dosyaya yazılmaz):

```powershell
dotnet user-secrets set "ConnectionStrings:Default"  "Host=localhost;Port=5433;Database=refactoriq;Username=refactoriq_app;Password=<parola>" --project RefactorIQ.WebApi
dotnet user-secrets set "ConnectionStrings:Migrator" "Host=localhost;Port=5433;Database=refactoriq;Username=refactoriq_migrator;Password=<parola>" --project RefactorIQ.WebApi
dotnet user-secrets set "ConnectionStrings:Test"     "Host=localhost;Port=5433;Database=refactoriq_test;Username=refactoriq_test;Password=<parola>" --project RefactorIQ.WebApi
dotnet user-secrets set "Jwt:SigningKey"             "<en-az-32-rastgele-karakter>" --project RefactorIQ.WebApi
dotnet user-secrets set "Seed:AdminPassword"         "<parola>" --project RefactorIQ.WebApi
dotnet user-secrets set "Seed:DemoPassword"          "<parola>" --project RefactorIQ.WebApi
```

Aynı anahtarlar ortam değişkeni olarak da verilebilir (`ConnectionStrings__Default`, `Jwt__SigningKey` …); ortam değişkeni User Secrets değerinin önüne geçer. Ayrıntı: [Documentation/03_DATABASE.md](Documentation/03_DATABASE.md) ve `RefactorIQ.WebApi/appsettings.Example.md`.

## Migration komutları

Şema yalnızca `RefactorIQ.Data/Migrations` altındaki EF Core migration'larıyla değişir (mevcut migration: `InitialCreate`). `Scripts\Setup.ps1` ve `Scripts\Start.ps1` bekleyen migration'ları kendiliğinden uygular; elle çalıştırmak için:

```powershell
# Bekleyen migration'ları şema sahibi rolle (ConnectionStrings:Migrator) uygular ve çıkar
dotnet run --project RefactorIQ.WebApi -- --migrate

# Yeni bir migration oluşturur (dotnet-ef yerel araçtır; veritabanı bağlantısı gerekmez)
dotnet tool restore
dotnet ef migrations add <Ad> --project RefactorIQ.Data --startup-project RefactorIQ.Data
```

Çalışan uygulama şemayı değiştiremez: `StartupTasks.PrepareDatabaseAsync` yalnızca bekleyen migration olup olmadığına bakar ve şema eskiyse başlamayı reddeder.

## Çalıştırma komutları

```powershell
Scripts\Setup.ps1          # bir kez: araç denetimi, küme, roller, gizli bilgiler, paketler, migration
Scripts\Start.ps1          # uygulamayı başlatır ve tarayıcıyı açar (Start.cmd çift tıklanarak da çalışır)
Scripts\Stop.ps1           # yalnızca bu projenin süreçlerini ve kendi PostgreSQL kümesini durdurur (Stop.cmd)
```

| Mod | Komut | Adres |
|---|---|---|
| Sunum (varsayılan) | `Scripts\Start.ps1` | http://localhost:5080 — Release API, derlenmiş arayüzü de kendisi sunar |
| Geliştirme | `Scripts\Start.ps1 -Dev` | http://localhost:5173 — Debug API + Vite geliştirme sunucusu |
| API belgeleri | — | http://localhost:5080/swagger |
| Sağlık denetimi | — | http://localhost:5080/health |

Diğer anahtarlar: `Start.ps1 -NoBrowser`, `-SkipFrontendBuild`, `-Follow` · `Stop.ps1 -KeepDatabase` · `Setup.ps1 -SkipRestore`, `-SkipMigrations`. PowerShell betik çalıştırmayı engelliyorsa `Start.cmd` / `Stop.cmd` kullanılabilir veya komut `powershell -ExecutionPolicy Bypass -File Scripts\Setup.ps1` biçiminde verilebilir. Sorun yaşanırsa: [Documentation/16_TROUBLESHOOTING.md](Documentation/16_TROUBLESHOOTING.md).

## Test komutları

Hepsi tek komutla (derleme, birim + entegrasyon + mimari testleri, arayüz lint ve derlemesi, gizli bilgi taraması, Playwright uçtan uca testleri):

```powershell
Scripts\Test.ps1
```

Her adımın ham çıktısı ve `summary.txt` özeti `Evidence\<zaman damgası>\` klasörüne yazılır; çalışmayan bir adım "PASS" olarak değil `NOT RUN` olarak raporlanır. Tek tek çalıştırmak için:

```powershell
dotnet build RefactorIQ.sln
dotnet test RefactorIQ.Tests --filter "Category=Unit"
dotnet test RefactorIQ.Tests --filter "Category=Integration"    # gerçek PostgreSQL: refactoriq_test (küme çalışıyor olmalı)
dotnet test RefactorIQ.Tests --filter "Category=Architecture"

cd RefactorIQ.Presentation
npm run lint        # ESLint + EN/TR çeviri anahtarlarının eşitliği
npm run build       # tsc -b && vite build
```

Uçtan uca testler `Scripts\Test.ps1` üzerinden çalıştırılır: betik, test veritabanına bağlı ayrı bir API örneğini (port 5081) o çalıştırmaya özel geçici gizli bilgilerle başlatır, sonra Playwright'ı yerel Chrome ile koşturur. Adım atlamak için `-SkipBackend`, `-SkipFrontend`, `-SkipE2E`; tek bir senaryo dosyası için `-E2EArguments 'e2e/auth.spec.ts'` kullanılır.

Gerçek sonuçlar ve sayılar: [Documentation/13_TEST_REPORT.md](Documentation/13_TEST_REPORT.md).

## Demo kullanıcıları

Depoda hazır parola **yoktur**. Akış şöyledir:

1. `Scripts\Setup.ps1`, `Seed:AdminPassword` ve `Seed:DemoPassword` değerlerini rastgele üretip User Secrets'a yazar.
2. Uygulama açılırken `StartupTasks.PrepareDatabaseAsync`, bu iki değer tanımlıysa `DemoAccountSeeder.SeedAsync` metodunu çağırır.
3. `DemoAccountSeeder`, yoksa `admin` (rol `Admin`) ve `demo` (rol `User`) hesaplarını oluşturur; parolayı `IPasswordHasher<User>` ile özetleyerek saklar ve hesapları `IsDemoAccount = true` olarak işaretler.

```powershell
Scripts\Setup.ps1 -ShowDemoAccounts    # kullanıcı adlarını ve üretilen parolaları yalnızca konsolda gösterir
Scripts\ResetDemoData.ps1              # RESET yazılınca yalnızca demo hesaplarının analizlerini siler
```

Arayüzdeki kayıt sayfasından yeni hesap da açılabilir; kayıt olan kişi rolünü seçemez, her zaman `User` olur (`AuthService`).

## Örnek kullanım

1. `Scripts\Start.ps1` ile uygulamayı açın ve `demo` hesabıyla giriş yapın.
2. **Analiz** sayfasında "Örnek yükle…" listesinden `CombinedSmellsExample.cs` dosyasını seçip **Analiz et** düğmesine basın (`POST /api/analyses`). Bulgular editörde işaretlenir ve sağda listelenir:

   ![Analiz sayfası: örnek kod ve bulgu listesi](Documentation/screenshots/04-analyzer-findings-en.png)

3. **Tüm güvenli düzeltmeleri önizle** (`POST /api/analyses/{id}/refactor/preview`): mevcut kod ile düzeltilmiş kod yan yana gösterilir; bu adımda hiçbir şey kaydedilmez.

   ![Önizleme sayfası: düzeltme öncesi ve sonrası fark görünümü](Documentation/screenshots/05-preview-diff-en.png)

4. **Uygula** (`POST /api/analyses/{id}/refactor/apply`): sonuç sunucuda özgün koddan yeniden hesaplanır, doğrulanır ve kaydedilir. Aynı işlemi ikinci kez istemek kodu değiştirmez.
5. **Geri al** (`POST /api/analyses/{id}/refactor/undo`): en son uygulama işlemi geri alınır.

Güvenliği doğrulanamayan düzeltmelerin nasıl reddedildiğini görmek için `UnsafeRefactoringExample.cs`, sözdizimi hatalı kodun davranışı için `InvalidSyntaxExample.cs` örneği kullanılabilir. Adım adım sunum senaryosu: [Documentation/12_DEMO_SCRIPT.md](Documentation/12_DEMO_SCRIPT.md).

## Proje yapısı

```
RefactorIQ/
├── RefactorIQ.Common/            Varlıklar (entity), enum'lar, DTO'lar, hata tipleri, seçenekler, dilden bağımsız analiz sözleşmeleri
├── RefactorIQ.Data/              RefactorDbContext, Fluent API yapılandırmaları, migration'lar, DatabaseMigrator
├── RefactorIQ.DataAccess/        Interfaces/ + Concrete/ depolar (repository), IUnitOfWork
├── RefactorIQ.Business/          Kullanım senaryosu servisleri, LanguageRegistry, AnalysisRunner, DemoAccountSeeder
├── RefactorIQ.Languages.CSharp/  Roslyn ile ilgili her şey: bağlam, dedektörler, düzeltme kuralları, motor, doğrulayıcı
├── RefactorIQ.WebApi/            Denetleyiciler, JWT ve hata yönetimi altyapısı, Program.cs (composition root)
├── RefactorIQ.Presentation/      React + TypeScript arayüzü (src/), Playwright testleri (e2e/)
├── RefactorIQ.Tests/             Unit/, Integration/, Architecture/ testleri
├── Samples/                      Arayüzden açılabilen 13 örnek C# dosyası
├── Scripts/                      Setup, Start, Stop, Test, ResetDemoData, GenerateDocs, GenerateSrs betikleri, sql/ ve DocTools/
├── Evidence/                     Test çalıştırmalarının ham çıktıları ve özetleri
├── Documentation/                Türkçe akademik dokümanlar, diagrams/, screenshots/, SRS/ (İngilizce gereksinim belgesi)
├── docs/                         İngilizce mühendislik referansı (gereksinimler, mimari kararlar, plan)
├── Start.cmd / Stop.cmd          Çift tıklamayla başlatma ve durdurma
├── Directory.Packages.props      NuGet paket sürümlerinin tek merkezi
├── Directory.Build.props         Ortak derleme ayarları (net10.0, Nullable, uyarılar hata sayılır)
├── global.json, dotnet-tools.json  .NET SDK ve dotnet-ef sürüm sabitlemesi
├── CLAUDE.md, PROJECT_STATUS.md  Proje kuralları ve güncel durum
└── RefactorIQ.sln
```

Dosya dosya açıklama: [Documentation/20_FILE_GUIDE.md](Documentation/20_FILE_GUIDE.md).

## Dokümantasyon haritası

| Doküman | İçerik |
|---|---|
| [00_START_HERE](Documentation/00_START_HERE.md) | Sunuma hazırlık: çalıştırma ve sunum rehberi, iki günlük çalışma planı |
| [01_PROJECT_OVERVIEW](Documentation/01_PROJECT_OVERVIEW.md) | Projenin amacı, kapsamı ve genel görünümü |
| [02_ARCHITECTURE](Documentation/02_ARCHITECTURE.md) | Katmanlar, proje referansları, bağımlılık kuralları |
| [03_DATABASE](Documentation/03_DATABASE.md) | PostgreSQL kümesi, roller, tablolar, EF Core ve migration |
| [04_REPOSITORY_PATTERN](Documentation/04_REPOSITORY_PATTERN.md) | Depo (Repository) ve Unit of Work desenleri |
| [05_DEPENDENCY_INJECTION](Documentation/05_DEPENDENCY_INJECTION.md) | Bağımlılık enjeksiyonu, servis kayıtları ve yaşam süreleri |
| [06_SOLID](Documentation/06_SOLID.md) | SOLID ilkelerinin koddaki karşılıkları |
| [07_ROSLYN](Documentation/07_ROSLYN.md) | Roslyn ile analiz: bağlam, dedektörler, belirlenimcilik |
| [08_REFACTORING](Documentation/08_REFACTORING.md) | Düzeltme kuralları, güvenlik ön koşulları, doğrulama, geri alma |
| [09_SECURITY](Documentation/09_SECURITY.md) | Kimlik doğrulama, yetkilendirme, gizli bilgiler, girdi sınırları |
| [10_CODE_WALKTHROUGH](Documentation/10_CODE_WALKTHROUGH.md) | Bir isteğin katmanlar boyunca adım adım izlenmesi |
| [11_EXAM_QUESTIONS](Documentation/11_EXAM_QUESTIONS.md) | Olası sınav / sunum soruları ve yanıtları |
| [12_DEMO_SCRIPT](Documentation/12_DEMO_SCRIPT.md) | Sunum sırasında izlenecek demo senaryosu |
| [13_TEST_REPORT](Documentation/13_TEST_REPORT.md) | Gerçek test sonuçları ve kanıt dosyaları |
| [14_TEACHER_COMPARISON](Documentation/14_TEACHER_COMPARISON.md) | Hocanın örnek projesindeki kavramlarla karşılaştırma |
| [15_API_REFERENCE](Documentation/15_API_REFERENCE.md) | Uç noktalar (endpoint), istek / yanıt biçimleri, hata kodları |
| [16_TROUBLESHOOTING](Documentation/16_TROUBLESHOOTING.md) | Kurulum ve çalıştırma sorunlarının çözümü |
| [17_DESIGN_DECISIONS](Documentation/17_DESIGN_DECISIONS.md) | Tasarım kararları ve gerekçeleri |
| [18_KNOWN_LIMITATIONS](Documentation/18_KNOWN_LIMITATIONS.md) | Bilinen sınırlar ve kabul edilen riskler |
| [19_CONCEPTS](Documentation/19_CONCEPTS.md) | Temel kavramlar sözlüğü |
| [20_FILE_GUIDE](Documentation/20_FILE_GUIDE.md) | Klasör ve dosya rehberi |
| [21_DELIVERY_CHECKLIST](Documentation/21_DELIVERY_CHECKLIST.md) | Teslim kontrol listesi: her maddenin gerçek durumu ve kanıtı |
| [22_ADVANCED_RULES](Documentation/22_ADVANCED_RULES.md) | Yeni kurallar RF008–RF012: mantık, sınıflar, Roslyn mekanizmaları, SOLID ilişkisi, olası sorular |
| [RefactorIQ_Sunum.pptx](Documentation/RefactorIQ_Sunum.pptx) | Türkçe sunum (konuşmacı notlarıyla) |

### Üretilen dokümanları yeniden oluşturmak

Sunum, test raporu ve diyagram görselleri elle yazılmaz; depodaki betiklerle gerçek girdilerinden üretilir:

```powershell
Scripts\GenerateDocs.ps1
```

| Çıktı | Girdi | Üreten dosya |
|---|---|---|
| `Documentation/diagrams/*.svg`, `*.png` | `Documentation/diagrams/*.mmd` | `Scripts/DocTools/render-diagrams.mjs` |
| `Documentation/13_TEST_REPORT.md` | `Evidence/<çalıştırma>/` (`Scripts\Test.ps1` çıktısı) | `Scripts/DocTools/test-report.js` |
| `Documentation/RefactorIQ_Sunum.pptx` | aynı kanıt klasörü, `screenshots/`, `diagrams/` | `Scripts/DocTools/build-deck.js` |

Betik varsayılan olarak **her adımı geçmiş en yeni** kanıt klasörünü kullanır (`-Evidence <ad>` ile seçilebilir); tamamı geçmemiş bir çalıştırmadan rapor ya da sunum üretmeyi reddeder. Adım atlamak için `-SkipDiagrams`, `-SkipTestReport`, `-SkipDeck`; slaytları PowerPoint ile PNG olarak dışa aktarıp gözle denetlemek için `-PreviewFolder <klasör>`. İlk çalıştırma araç paketlerini `Scripts/DocTools/node_modules` altına kurar (bir kez ağ gerekir; uygulamanın kendisi bu paketleri kullanmaz). Diyagramlar için Google Chrome gerekir.

## Mevcut sınırlar

- Her analiz **tek bir C# dosyasıdır**; çok dosyalı proje / solution analizi ve NuGet paket çözümleme yoktur.
- Yalnızca C# desteklenir; mimari başka dillere açıktır, ancak başka bir dil uygulanmamıştır.
- On iki kuraldan sekizi (RF001–RF003 ve RF008–RF012) otomatik düzeltilir; RF004–RF007 yalnızca tespit edilir ve öneri sunulur. Düzeltmeli kurallarda da güvenliği doğrulanamayan bulgu düzeltilmez (ör. `else if` zinciri, başlangıç değeri metot çağıran kullanılmayan değişken, `global using`).
- Davranışsal eşdeğerlik ön koşul denetimi ve anlamsal karşılaştırmayla sınanır, **kanıtlanmaz**.
- Sözdizimi hatası olan kodda tespit yapılmaz; derleme hatası olan kodda yalnızca tespit yapılır, otomatik düzeltme gerekçesiyle birlikte kapatılır.
- Yenileme belirteci (refresh token) ve sunucu taraflı belirteç iptali yoktur; uygulama yalnızca `localhost` için tasarlanmıştır.

Doğrulanmış sınırların tam listesi: [Documentation/18_KNOWN_LIMITATIONS.md](Documentation/18_KNOWN_LIMITATIONS.md).

## Güvenlik notları

- **Depoda gizli bilgi yoktur.** Bağlantı dizeleri, JWT anahtarı ve demo parolaları yalnızca .NET User Secrets veya ortam değişkenlerinde durur; `Scripts\Test.ps1` izlenen her dosyayı gizli bilgi açısından tarar.
- **Kullanıcı kodu hiçbir zaman çalıştırılmaz.** Üretim kodu `Emit` çağırmaz; doğrulama yalnızca Roslyn tanılamalarıyla yapılır ve bu kural bir mimari testiyle korunur.
- Gönderilen kod güvenilmeyen veri sayılır: boyut, süre, eşzamanlılık ve iç içe geçme derinliği sınırlıdır; sonuçlar her zaman sunucuda saklanan özgün koddan yeniden hesaplanır.
- Çalışan uygulama şemayı değiştiremeyen `refactoriq_app` rolüyle bağlanır; parolalar `PasswordHasher<User>` ile özetlenir; hatalar yığın izi içermeyen ProblemDetails yanıtlarıdır.

Ayrıntı: [Documentation/09_SECURITY.md](Documentation/09_SECURITY.md).

## Lisans ve akademik not

Bu depo bir üniversite yazılım mühendisliği dersi için hazırlanmış akademik bir çalışmadır; depoda ayrı bir lisans dosyası yoktur. Kullanılan üçüncü taraf paketler kendi lisanslarına tabidir. Uygulama hiçbir yapay zekâ / LLM servisi, bulut servisi veya ücretli servis kullanmaz; analiz tümüyle yerelde, Roslyn ile yapılır.

## Hocaya nasıl anlatırım?

"RefactorIQ, C# kodunu çalıştırmadan Roslyn ile analiz eden ve on iki kod kokusunu tespit edip sekizini güvenli biçimde düzelten katmanlı bir web uygulamasıdır. Referanslar tek yönlüdür: Common, Data, DataAccess, Business ve en dışta WebApi; Roslyn ise yalnızca Languages.CSharp projesindedir ve iş katmanı onu `ILanguageProvider` arayüzü üzerinden tanır. Veriler EF Core Code First ile PostgreSQL'de tutulur; uygulama şemayı değiştiremeyen bir rolle bağlanır, migration'ları ayrı bir rol uygular. Düzeltmeler için eşdeğerlik kanıtı iddia etmiyoruz: her adım ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmıştır; doğrulanamayan düzeltme uygulanmaz. Tek komutla kurulur (`Scripts\Setup.ps1`), tek komutla çalışır (`Scripts\Start.ps1`) ve tek komutla test edilir (`Scripts\Test.ps1`)."
