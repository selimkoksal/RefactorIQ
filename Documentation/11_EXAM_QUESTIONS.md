# 11 — Hocanın Sorabileceği Sorular ve Cevapları

## Bu doküman ne işe yarar?

Sunumda hocanın sorabileceği, RefactorIQ'ya özel 80 soruyu (kolay, orta, zor), hocanın doğrudan koda işaret ettiği 14 senaryoyu ve dürüst cevabı bir sınırlama olan 8 tuzak soruyu içerir. Sonradan eklenen beş kuralla (RF008–RF012) ilgili 16 soru ve kısa cevapları ayrı bir dokümandadır: [22_ADVANCED_RULES.md](22_ADVANCED_RULES.md#11-hocanın-sorabileceği-sorular). Her cevabın altında açılacak gerçek dosya ile gösterilecek sınıf ve metot yazılıdır; soru geldiğinde o dosyayı açıp cevabı kodun üzerinden vermek mümkündür. Kavramların uzun anlatımı diğer dokümanlardadır; burada yalnızca sözlü sınavda söylenecek kadarı vardır ve gerektiğinde ilgili dokümana bağlantı verilir.

## Nasıl çalışılır?

- Her soruda dört bölüm vardır: **Kısa sözlü cevap** (yüksek sesle söylenecek cümleler), **Ayrıntı** (hoca "biraz aç" derse), **Dosya** ve **Sınıf / metot** (ekranda gösterilecek yer). "Hoca koda işaret ederse" ve "Tuzak sorular" bölümlerinde biçim daha kısadır: söylenecek cümleler ve açılacak dosya.
- Dosya yolları depo köküne göredir. Satır numarası bilerek yazılmadı; dosyayı açıp sınıf ya da metot adını aratmak yeterlidir.
- Önce kısa cevapları ezberlemeden, kendi cümlelerinle söyleyebilecek kadar oku; sonra her sorunun dosyasını en az bir kez aç.
- Test sayıları bu dokümanda yoktur; gerçek sonuçlar [13_TEST_REPORT.md](13_TEST_REPORT.md) içindedir.
- Projenin refactoring hakkındaki iddiası her yerde aynıdır: düzeltmeler **"ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmış"** düzeltmelerdir. Davranışın birebir korunduğu **kanıtlanmış değildir** ve hiçbir cevapta böyle söylenmemelidir.

İçindekiler: [Kolay sorular](#kolay-sorular) · [Orta sorular](#orta-sorular) · [Zor sorular](#zor-sorular) · [Hoca koda işaret ederse](#hoca-koda-işaret-ederse) · [Tuzak sorular](#tuzak-sorular) · [Hocaya nasıl anlatırım?](#hocaya-nasıl-anlatırım)

---

## Kolay sorular

![Katmanlar ve bağımlılık yönü](diagrams/01-architecture.png)

### S1. Neden katmanlı mimari kullandın?

- **Kısa sözlü cevap:** Her işin tek bir yeri olsun ve bir yerdeki değişiklik diğerlerini bozmasın diye. Veritabanı, iş kuralları, Roslyn analizi ve HTTP ayrı projelerde duruyor; bağımlılıklar tek yöne akıyor.
- **Ayrıntı:** Katmanlı mimari (layered architecture) burada klasör adı değil, ayrı derlenen projelerdir. Referans zinciri `Common ← Data ← DataAccess ← Business ← WebApi` ve `Common ← Languages.CSharp ← WebApi` şeklindedir. Böylece PostgreSQL ile ilgili bir değişiklik `RefactorIQ.Data` içinde, Roslyn ile ilgili bir değişiklik `RefactorIQ.Languages.CSharp` içinde kalır. Kuralların bozulmadığını mimari testler derlenmiş assembly referanslarına bakarak denetler; yasak bir referans eklenirse test kırılır. Ayrıntı: [02_ARCHITECTURE.md](02_ARCHITECTURE.md).
- **Dosya:** `docs/ARCHITECTURE.md`, `RefactorIQ.Tests/Architecture/LayerDependencyTests.cs`
- **Sınıf / metot:** `LayerDependencyTests.Project_references_form_the_agreed_chain_without_cycles`

### S2. Common katmanında ne bulunur?

- **Kısa sözlü cevap:** Bütün katmanların ortak kullandığı, hiçbir kütüphaneye bağlı olmayan sade tipler: entity'ler, enum'lar, DTO'lar, hata tipleri, ayar sınıfı ve dilden bağımsız analiz sözleşmeleri.
- **Ayrıntı:** `Entities/` altında `User`, `Analysis`, `CodeSmell`, `RefactoringSuggestion`, `AuditLog` ve ortak taban `BaseEntity`; `Dtos/` altında API'nin giriş-çıkış modelleri; `Errors/` altında `AppException` ailesi ile `ErrorCodes` ve `ReasonCodes`; `Options/AnalysisOptions.cs`; `Analysis/Contracts.cs` içinde `ILanguageProvider`, `ICodeAnalyzer`, `ICodeRefactorer`, `ICodeValidator`. Common hiçbir NuGet paketine ve hiçbir projeye referans vermez; ne EF Core'u ne Roslyn'u tanır. Bunu `Common_depends_on_nothing_but_the_base_class_library` testi doğrular.
- **Dosya:** `RefactorIQ.Common/Analysis/Contracts.cs`, `RefactorIQ.Common/Entities/Analysis.cs`
- **Sınıf / metot:** `ILanguageProvider`, `BaseEntity`, `AppException`

### S3. Data ve DataAccess farkı nedir?

- **Kısa sözlü cevap:** Data "veritabanı neye benziyor" sorusunu cevaplar; DataAccess "veriye nasıl erişilir" sorusunu. Data'da DbContext, tablo eşlemeleri ve migration'lar var; DataAccess'te repository'ler ve Unit of Work var.
- **Ayrıntı:** `RefactorIQ.Data` yalnızca modeli tanımlar: `RefactorDbContext`, `Configurations/` altındaki Fluent API sınıfları, `Migrations/` ve `DatabaseMigrator`. PostgreSQL sürücüsünü (Npgsql) bilen tek katman budur. `RefactorIQ.DataAccess` sorguları barındırır: `Interfaces/` altında sözleşmeler, `Concrete/` altında `GenericRepository<TEntity>`, özel repository'ler ve `UnitOfWork`. DataAccess, Npgsql'e referans vermez; yalnızca sağlayıcıdan bağımsız EF Core API'lerini kullanır. Ayrıntı: [03_DATABASE.md](03_DATABASE.md) ve [04_REPOSITORY_PATTERN.md](04_REPOSITORY_PATTERN.md).
- **Dosya:** `RefactorIQ.Data/RefactorDbContext.cs`, `RefactorIQ.DataAccess/Concrete/GenericRepository.cs`
- **Sınıf / metot:** `RefactorDbContext.OnModelCreating`, `GenericRepository<TEntity>`

### S4. Business katmanı neden var?

- **Kısa sözlü cevap:** İş kuralları ne controller'da ne repository'de dursun diye. "Analiz et", "önizle", "uygula", "geri al", "giriş yap" gibi kullanım senaryolarının her biri Business'ta bir servistir.
- **Ayrıntı:** Servisler: `AuthService`, `CodeAnalysisService`, `RefactoringService`, `AnalysisHistoryService`, `DashboardService`, `RuleCatalogService`, `AuditLogService`; yardımcılar: `OwnedAnalysisReader` (sahiplik kuralı), `LanguageRegistry` (dil seçimi), `AnalysisRunner` (eşzamanlılık ve süre sınırı). "Derlenmeyen kod refactor edilmez", "başkasının analizi 404 döner", "eski sürümle gelen istek 409 alır" gibi kurallar buradadır. Business; EF Core'u, Npgsql'i, Roslyn'u ve ASP.NET Core'u tanımaz, yalnızca arayüzlerle konuşur.
- **Dosya:** `RefactorIQ.Business/Services/CodeAnalysisService.cs`, `RefactorIQ.Business/BusinessServiceCollectionExtensions.cs`
- **Sınıf / metot:** `CodeAnalysisService.CreateAsync`, `BusinessServiceCollectionExtensions.AddBusiness`

### S5. View katmanı nedir?

- **Kısa sözlü cevap:** Kullanıcının gördüğü ve dış dünyayla konuşan kısım. Bizde iki parça: React ile yazılmış arayüz ve ona JSON veren Web API controller'ları.
- **Ayrıntı:** `RefactorIQ.Presentation`, React 19 + TypeScript ile yazılmış tek sayfalı uygulamadır (SPA); sayfalar `src/pages/` altındadır ve API ile yalnızca HTTP üzerinden, `src/api/http.ts` aracılığıyla konuşur. `RefactorIQ.WebApi` ise controller'ları, JWT doğrulamasını, hata dönüşümünü ve DI kayıtlarını barındırır; Razor view üretmez, JSON döndürür. Sunum modunda API, derlenmiş arayüzü `wwwroot` klasöründen kendisi sunar (`app.UseStaticFiles()` ve `app.MapFallback(...)`), bu yüzden tek adres vardır.
- **Dosya:** `RefactorIQ.Presentation/src/app/router.tsx`, `RefactorIQ.WebApi/Controllers/AnalysesController.cs`, `RefactorIQ.WebApi/Program.cs`
- **Sınıf / metot:** `AnalysesController.Create`, `router` (rota haritası)

### S6. Interface nedir?

- **Kısa sözlü cevap:** Bir sınıfın "ne yapacağını" söyleyen ama "nasıl yapacağını" söylemeyen sözleşmedir. İçinde yalnızca metot ve özellik imzaları vardır.
- **Ayrıntı:** Arayüz (interface) örneği olarak `ICodeAnalyzer` tek bir metot tanımlar: `AnalysisResult Analyze(string source, CancellationToken cancellationToken)`. Bu sözleşmeyi C# için `CSharpCodeAnalyzer` Roslyn kullanarak gerçekleştirir. Çağıran taraf (`CodeAnalysisService`) yalnızca arayüzü bilir; arkasında Roslyn olduğunu bilmez. Projedeki bütün arayüzler `I` ile başlar ve gerçekleştirimlerinden ayrı dosyalarda durur (`Interfaces/` ve `Concrete/` ya da `Services/` klasörleri).
- **Dosya:** `RefactorIQ.Common/Analysis/Contracts.cs`, `RefactorIQ.Languages.CSharp/Analysis/CSharpCodeAnalyzer.cs`
- **Sınıf / metot:** `ICodeAnalyzer.Analyze`, `CSharpCodeAnalyzer.Analyze`

### S7. Interface kullanmanın faydası nedir?

- **Kısa sözlü cevap:** Kullanan sınıf somut sınıfa bağlanmaz; arkadaki gerçekleştirimi değiştirebilir ya da testte sahtesini koyabilirim, kullanan kod hiç değişmez.
- **Ayrıntı:** Projede üç somut karşılığı var. Birincisi, Business katmanı `IAnalysisRepository` gibi arayüzleri bildiği için EF Core'a referans vermeden çalışır. İkincisi, `ICurrentUser` sayesinde Business "şu anki kullanıcı kim" sorusunu `HttpContext`'i tanımadan sorar; gerçek cevabı WebApi'deki `HttpCurrentUser` verir. Üçüncüsü, testlerde `FakeLanguageProvider` gerçek C# modülünün yanına ikinci bir `ILanguageProvider` olarak takılır ve uygulama uçtan uca çalışmaya devam eder.
- **Dosya:** `RefactorIQ.Business/Interfaces/ICurrentUser.cs`, `RefactorIQ.WebApi/Infrastructure/HttpCurrentUser.cs`, `RefactorIQ.Tests/Support/FakeLanguageProvider.cs`
- **Sınıf / metot:** `ICurrentUser`, `HttpCurrentUser.UserId`, `FakeLanguageProvider`

### S8. Repository nedir?

- **Kısa sözlü cevap:** Veritabanı sorgularını tek bir yerde toplayan sınıftır. Servis "bana bu kullanıcının analizini getir" der; sorgunun nasıl yazıldığını bilmez.
- **Ayrıntı:** Repository (depo) deseni, iş kodu ile veri erişimi arasına bir arayüz koyar. Örneğin `IAnalysisRepository.GetOwnedWithDetailsAsync(id, userId, ...)` bir analizi bulguları ve önerileriyle birlikte, ama yalnızca sahibine getirir. Sorgu `AnalysisRepository` içinde LINQ ile yazılıdır. Repository'ler `SaveChanges` çağırmaz; kaydetme işi `IUnitOfWork` üzerinden bir kez yapılır. Ayrıntı: [04_REPOSITORY_PATTERN.md](04_REPOSITORY_PATTERN.md).
- **Dosya:** `RefactorIQ.DataAccess/Interfaces/IAnalysisRepository.cs`, `RefactorIQ.DataAccess/Concrete/AnalysisRepository.cs`
- **Sınıf / metot:** `AnalysisRepository.GetOwnedWithDetailsAsync`

### S9. DbContext nedir?

- **Kısa sözlü cevap:** EF Core'un veritabanına açılan kapısıdır. Tabloları temsil eder, yüklenen nesnelerdeki değişiklikleri izler ve kaydet dediğimde SQL'e çevirir.
- **Ayrıntı:** Bizim sınıfımız `RefactorDbContext`'tir; beş tabloyu `DbSet` olarak sunar ve `OnModelCreating` içinde `ApplyConfigurationsFromAssembly` ile `Configurations/` klasöründeki eşleme sınıflarını yükler. Değişiklik izleme (change tracking) sayesinde repository'den okunan bir entity servis içinde değiştirilir ve `SaveChangesAsync` çağrılınca yalnızca değişen sütunlar için `UPDATE` üretilir. DbContext her HTTP isteği için bir tane oluşturulur (Scoped); sorgular yalnızca DataAccess içindedir (WebApi onu yalnızca açılışta bekleyen migration denetimi için `StartupTasks.PrepareDatabaseAsync` içinde çözer).
- **Dosya:** `RefactorIQ.Data/RefactorDbContext.cs`, `RefactorIQ.Data/DataServiceCollectionExtensions.cs`
- **Sınıf / metot:** `RefactorDbContext.OnModelCreating`, `DataServiceCollectionExtensions.AddRefactorIqData`

### S10. DbSet nedir?

- **Kısa sözlü cevap:** DbContext içinde bir tabloyu temsil eden koleksiyondur. Üzerinde LINQ yazarım, EF Core bunu SQL'e çevirir.
- **Ayrıntı:** `RefactorDbContext` içinde `Users`, `Analyses`, `CodeSmells`, `RefactoringSuggestions` ve `AuditLogs` adında beş `DbSet` vardır; örneğin `public DbSet<User> Users => Set<User>();`. Generic repository tablo adını bilmeden aynı şeye `Context.Set<TEntity>()` ile ulaşır. `Set.Add(entity)` satırı veritabanına hemen yazmaz, yalnızca nesneyi "eklenecek" diye işaretler; yazma `SaveChangesAsync` ile olur.
- **Dosya:** `RefactorIQ.Data/RefactorDbContext.cs`, `RefactorIQ.DataAccess/Concrete/GenericRepository.cs`
- **Sınıf / metot:** `RefactorDbContext.Analyses`, `GenericRepository<TEntity>.Set`

### S11. Entity Framework Core nedir?

- **Kısa sözlü cevap:** .NET'in ORM aracıdır; C# sınıflarını tablolara, LINQ sorgularını SQL'e çevirir. Biz Code First çalıştık: önce sınıfları yazdık, şemayı migration üretti.
- **Ayrıntı:** ORM (Object-Relational Mapping) sayesinde elle SQL yazmadan `User`, `Analysis` gibi sınıflarla çalışırız. Entity'ler `RefactorIQ.Common/Entities` altında sade sınıflardır (POCO); üzerlerinde EF Core attribute'u yoktur. Sütun uzunlukları, ilişkiler, indeksler ve kısıtlar `RefactorIQ.Data/Configurations` altında Fluent API ile tanımlıdır. Proje EF Core 10 ve PostgreSQL sağlayıcısı Npgsql ile çalışır; sürümler `Directory.Packages.props` içinde sabitlenmiştir.
- **Dosya:** `RefactorIQ.Data/Configurations/AnalysisConfiguration.cs`, `RefactorIQ.Common/Entities/Analysis.cs`
- **Sınıf / metot:** `AnalysisConfiguration.Configure`

### S12. Migration nedir?

- **Kısa sözlü cevap:** Veritabanı şemasındaki değişikliğin kod olarak tutulan, sürümlenen kaydıdır. Şemayı elle değil migration ile oluşturuyoruz; böylece her makinede aynı şema kurulur.
- **Ayrıntı:** Projede tek migration vardır: `InitialCreate`. `Up` metodu beş tabloyu, indeksleri ve kısıtları oluşturur; `Down` geri alır. Migration'ı uygulama normal çalışırken uygulamaz: API `--migrate` argümanıyla başlatıldığında `StartupTasks.MigrateAsync`, şema sahibi rolün bağlantısıyla `DatabaseMigrator.MigrateAsync` çağırır ve çıkar; bunu `Scripts\Start.ps1` her açılışta yapar. Normal açılışta `StartupTasks.PrepareDatabaseAsync` yalnızca bekleyen migration var mı diye bakar, varsa çalışmayı reddeder. Yeni migration `dotnet ef migrations add <Ad> --project RefactorIQ.Data --startup-project RefactorIQ.Data` komutuyla üretilir.
- **Dosya:** `RefactorIQ.Data/Migrations/20261213010107_InitialCreate.cs`, `RefactorIQ.Data/DatabaseMigrator.cs`, `RefactorIQ.WebApi/Infrastructure/StartupTasks.cs`
- **Sınıf / metot:** `InitialCreate.Up`, `DatabaseMigrator.MigrateAsync`, `StartupTasks.PrepareDatabaseAsync`

### S13. Neden PostgreSQL tercih ettin?

- **Kısa sözlü cevap:** Projenin gereksinimi PostgreSQL'di; ayrıca açık kaynak, ücretsiz ve tamamen yerelde çalışıyor. Üstelik PostgreSQL'e özgü birkaç özelliği gerçekten kullanıyorum: `xmin`, `jsonb` ve rol ayrımı.
- **Ayrıntı:** `Analyses` tablosunda eşzamanlılık kontrolü için PostgreSQL'in her güncellemede değişen `xmin` sistem sütunu kullanılır. Derleyici tanıları ve mesaj argümanları `jsonb` sütunlarında saklanır. Çalışma anında uygulama yalnızca veri okuyup yazabilen `refactoriq_app` rolüyle bağlanır; şemayı yalnızca `refactoriq_migrator` değiştirebilir. Veritabanı, projeye ait ayrı bir kümede (cluster), 5433 portunda ve yalnızca localhost'ta çalışır. Testler de SQLite ya da EF InMemory ile değil, gerçek PostgreSQL üzerinde koşar. Ayrıntı: [03_DATABASE.md](03_DATABASE.md).
- **Dosya:** `RefactorIQ.Data/Configurations/AnalysisConfiguration.cs`, `Scripts/sql/02-main-database-privileges.sql`
- **Sınıf / metot:** `AnalysisConfiguration.Configure` (`IsRowVersion`, `HasColumnType("jsonb")`)

### S14. Npgsql ne işe yarıyor?

- **Kısa sözlü cevap:** .NET ile PostgreSQL arasındaki sürücüdür. EF Core tek başına PostgreSQL konuşamaz; Npgsql sağlayıcısı LINQ'i PostgreSQL'in SQL lehçesine çevirir ve bağlantıyı kurar.
- **Ayrıntı:** Kullanılan paket `Npgsql.EntityFrameworkCore.PostgreSQL`'dir. Kodda görünen yeri `options.UseNpgsql(connectionString)` satırıdır. Bu pakete yalnızca `RefactorIQ.Data` (ve testler) referans verir; DataAccess, Business ve WebApi'nin Npgsql'i tanımadığını `LayerDependencyTests` denetler. Bağlantı dizesi kaynak kodda yoktur; .NET User Secrets ya da ortam değişkeninden okunur.
- **Dosya:** `RefactorIQ.Data/DataServiceCollectionExtensions.cs`, `RefactorIQ.Data/DatabaseMigrator.cs`
- **Sınıf / metot:** `DataServiceCollectionExtensions.AddRefactorIqData`, `DatabaseMigrator.CreateContext`

### S15. Dependency Injection nedir?

- **Kısa sözlü cevap:** Bir sınıfın ihtiyaç duyduğu nesneleri kendisinin `new` ile üretmesi yerine dışarıdan almasıdır. Nesneleri ASP.NET Core'un servis kabı (container) üretir ve verir.
- **Ayrıntı:** Bağımlılık enjeksiyonu (Dependency Injection, DI) için kayıtlar uygulama açılırken yapılır. `Program.cs` birleştirme köküdür (composition root): `AddRefactorIqData`, `AddDataAccess`, `AddBusiness` ve `AddCSharpLanguage` çağrılarıyla her katman kendi servislerini kaydeder, ardından web'e özgü kayıtlar eklenir (`ICurrentUser → HttpCurrentUser`, `ITokenService → JwtTokenService`, `GlobalExceptionHandler`). Bir istek geldiğinde kap, controller'ı ve onun ihtiyaç duyduğu servis, repository ve DbContext zincirini kendisi kurar. Ayrıntı: [05_DEPENDENCY_INJECTION.md](05_DEPENDENCY_INJECTION.md).
- **Dosya:** `RefactorIQ.WebApi/Program.cs`
- **Sınıf / metot:** `Program.cs` içindeki `builder.Services.AddDataAccess();` ve `builder.Services.AddBusiness();` satırları

### S16. Constructor Injection nedir?

- **Kısa sözlü cevap:** Bağımlılıkların kurucu metodun parametresi olarak istenmesidir. Sınıf neye ihtiyacı olduğunu imzasında açıkça söyler.
- **Ayrıntı:** Projede C#'ın birincil kurucu (primary constructor) yazımı kullanılır: `public class AnalysesController(ICodeAnalysisService analysis, IAnalysisHistoryService history) : ControllerBase`. Parametrelerin hepsi arayüzdür; controller hangi somut sınıfın geleceğini bilmez. Aynı desen servislerde de vardır: `CodeAnalysisService`, kurucusunda `ILanguageRegistry`, `IAnalysisRunner`, `IAnalysisRepository`, `IUnitOfWork`, `IAuditLogService`, `ICurrentUser` ve `IOptions<AnalysisOptions>` ister. Özellik (property) ya da metot enjeksiyonu kullanılmaz.
- **Dosya:** `RefactorIQ.WebApi/Controllers/AnalysesController.cs`, `RefactorIQ.Business/Services/CodeAnalysisService.cs`
- **Sınıf / metot:** `AnalysesController` kurucusu, `CodeAnalysisService` kurucusu

### S17. AddScoped ne anlama gelir?

- **Kısa sözlü cevap:** "Bu servisten her HTTP isteği için bir tane üret, istek bitince at" demektir. Aynı istek içinde herkes aynı nesneyi alır.
- **Ayrıntı:** `services.AddScoped<IAnalysisRepository, AnalysisRepository>();` satırı "biri `IAnalysisRepository` isterse `AnalysisRepository` ver, ömrü istek kadar olsun" anlamına gelir. Repository'ler, `UnitOfWork`, Business servisleri, `HttpCurrentUser` ve `RefactorDbContext` Scoped'dur. Bunun önemi şudur: aynı istekteki bütün repository'ler aynı DbContext'i paylaşır, böylece yaptıkları değişiklikler `UnitOfWork.SaveChangesAsync` ile tek seferde, birlikte kaydedilir.
- **Dosya:** `RefactorIQ.DataAccess/DataAccessServiceCollectionExtensions.cs`
- **Sınıf / metot:** `DataAccessServiceCollectionExtensions.AddDataAccess`

### S18. SOLID'in beş prensibi nelerdir?

- **Kısa sözlü cevap:** Tek sorumluluk, açık-kapalı, Liskov yerine geçme, arayüz ayrımı ve bağımlılıkların tersine çevrilmesi. Beşinin de projede gösterebileceğim gerçek bir örneği var.
- **Ayrıntı:** SRP (Single Responsibility): her kod kokusu için ayrı bir detector sınıfı. OCP (Open/Closed): `CSharpCodeAnalyzer` detector'ları `IEnumerable<ICodeSmellDetector>` olarak alır, yeni kural sınıf eklenip kaydedilerek gelir. LSP (Liskov Substitution): her `ICodeSmellDetector` aynı sözleşmeye uyar, biri diğerinin yerine geçebilir. ISP (Interface Segregation): `ICodeAnalyzer`, `ICodeRefactorer` ve `ICodeValidator` ayrı arayüzlerdir. DIP (Dependency Inversion): controller'lar servis arayüzlerine, servisler repository arayüzlerine bağlıdır. Her birinin ayrıntısı S29–S33'te ve [06_SOLID.md](06_SOLID.md) içindedir.
- **Dosya:** `RefactorIQ.Languages.CSharp/Detectors/ICodeSmellDetector.cs`, `RefactorIQ.Common/Analysis/Contracts.cs`
- **Sınıf / metot:** `ICodeSmellDetector`, `CSharpCodeAnalyzer` kurucusu

### S19. DTO ve Entity farkı nedir?

- **Kısa sözlü cevap:** Entity veritabanındaki satırın karşılığıdır; DTO ise API'nin dışarıya verdiği ya da dışarıdan aldığı veridir. Entity API'den hiç çıkmaz, çünkü içinde parola özeti gibi gösterilmemesi gereken alanlar vardır.
- **Ayrıntı:** `User` entity'sinde `PasswordHash` bulunur; dışarıya giden `UserDto` yalnızca `Id`, `UserName`, `Email` ve `Role` taşır. Dönüşüm elle yazılmıştır (AutoMapper yok): analizler için `AnalysisMapper.ToDetail` ve `AnalysisMapper.ToDto`, kullanıcı için `AuthService` içindeki `ToDto`. Controller'ların entity alıp döndürmediğini ve DTO'larda `PasswordHash` geçmediğini mimari testler denetler. DTO'lar ayrıca giriş doğrulamasını taşır (`[Required]`, `[StringLength]`).
- **Dosya:** `RefactorIQ.Common/Entities/User.cs`, `RefactorIQ.Common/Dtos/AuthDtos.cs`, `RefactorIQ.Business/Mapping/AnalysisMapper.cs`
- **Sınıf / metot:** `UserDto`, `AnalysisMapper.ToDetail`, `LayerDependencyTests.Data_transfer_objects_contain_no_entity_and_no_password_hash`

### S20. LINQ nedir?

- **Kısa sözlü cevap:** C# içinde koleksiyonları ve veritabanı tablolarını aynı yazımla sorgulamamı sağlayan dil özelliğidir: `Where`, `Select`, `OrderBy`, `GroupBy` gibi.
- **Ayrıntı:** Projede iki türü var. Veritabanına giden LINQ: `AnalysisRepository.GetSummariesAsync` içindeki `Where → OrderByDescending → Skip → Take → Select` zinciri SQL'e çevrilir ve sayfalama veritabanında yapılır; `CodeSmellRepository.CountByRuleAsync` içindeki `GroupBy` da veritabanında çalışır. Bellekteki LINQ: `CSharpCodeAnalyzer.AnalyzeCore`, detector sonuçlarını `SelectMany` ile birleştirip `OrderBy(...).ThenBy(...)` ile sıralar. Generic repository'nin `Expression<Func<TEntity, bool>>` alması, lambda'nın SQL'e çevrilebilmesi içindir.
- **Dosya:** `RefactorIQ.DataAccess/Concrete/AnalysisRepository.cs`, `RefactorIQ.DataAccess/Concrete/CodeSmellRepository.cs`
- **Sınıf / metot:** `AnalysisRepository.GetSummariesAsync`, `CodeSmellRepository.CountByRuleAsync`

### S21. Async/Await ne işe yarar?

- **Kısa sözlü cevap:** Veritabanı gibi bekleme gerektiren işlerde iş parçacığını (thread) bloke etmemeye yarar. Sorgu sürerken sunucu o thread ile başka isteklere bakabilir.
- **Ayrıntı:** Controller'dan repository'ye kadar bütün zincir `async`'tir ve her metot `CancellationToken` alıp aşağı aktarır; kullanıcı isteği iptal ederse sorgu da iptal edilir. Kodda `.Result` ya da `.Wait()` yoktur; bunu `SourceRuleTests.Async_code_is_never_blocked` denetler. Roslyn analizi ise G/Ç değil, işlemci işidir; bu yüzden `ICodeAnalyzer.Analyze` senkrondur ve `AnalysisRunner.RunAsync` onu `Task.Run` ile ayrı bir işte, süre sınırı altında çalıştırır.
- **Dosya:** `RefactorIQ.WebApi/Controllers/AnalysesController.cs`, `RefactorIQ.Business/Services/AnalysisRunner.cs`
- **Sınıf / metot:** `AnalysesController.Create`, `AnalysisRunner.RunAsync`

### S22. Code smell nedir? Proje hangilerini buluyor?

- **Kısa sözlü cevap:** Kod kokusu, çalışan ama okunması ve bakımı zor olan, ileride hataya davetiye çıkaran yapıdır. Hata değildir, uyarıdır. Proje yedi tanesini buluyor.
- **Ayrıntı:** Kod kokusu (code smell) kuralları: RF001 Gereksiz Boolean Karşılaştırması (`x == true`), RF002 Gereksiz If-Else (`if (c) return true; else return false;`), RF003 Çift Olumsuzlama (`!!x`), RF004 Uzun Metot, RF005 Uzun Parametre Listesi, RF006 Sihirli Sayı, RF007 Derin İç İçelik. İlk üçü otomatik düzeltilebilir; son dördü yalnızca tespit edilir ve öneri verilir. Her kural kendini bir `RuleDescriptor` ile tanıtır (ad, önem derecesi, gerekçe, tespit ölçütü); kural kataloğu sayfası bu bilgiyi gösterir. Ayrıntı: [07_ROSLYN.md](07_ROSLYN.md).
- **Dosya:** `RefactorIQ.Languages.CSharp/Detectors/LongMethodDetector.cs`, `RefactorIQ.Languages.CSharp/Refactoring/RedundantBooleanComparisonRule.cs`
- **Sınıf / metot:** `LongMethodDetector.Rule`, `RedundantBooleanComparisonRule.Rule`

### S23. Refactoring nedir?

- **Kısa sözlü cevap:** Kodun dışarıdan görünen davranışını değiştirmeden iç yapısını iyileştirmektir. Proje bunu sekiz kural için otomatik yapıyor, ama yalnızca güvenli olduğunu doğrulayabildiği yerde.
- **Ayrıntı:** Yeniden düzenleme (refactoring) akışı dört adımdır: analiz → önizleme → uygulama → geri alma. Önizleme hiçbir şey kaydetmez, farkı ve doğrulama sonucunu gösterir; uygulama sonucu sunucuda yeniden hesaplar ve tek transaction ile kaydeder; geri alma son uygulamayı iptal eder. Projenin iddiası "davranış aynıdır" değildir; düzeltmeler "ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmış"tır. Ayrıntı: [08_REFACTORING.md](08_REFACTORING.md).
- **Dosya:** `RefactorIQ.Business/Interfaces/IRefactoringService.cs`, `RefactorIQ.Business/Services/RefactoringService.cs`
- **Sınıf / metot:** `RefactoringService.PreviewAsync`, `RefactoringService.ApplyAsync`, `RefactoringService.UndoAsync`

### S24. Roslyn nedir?

- **Kısa sözlü cevap:** Microsoft'un açık kaynak C# derleyici platformudur. Derleyicinin kodu nasıl gördüğünü bana API olarak verir: sözdizimi ağacı, tipler, semboller ve derleme hataları.
- **Ayrıntı:** Kullanılan paket `Microsoft.CodeAnalysis.CSharp`'tır. Roslyn'un yalnızca "ön yüzünü" kullanıyoruz: metni ayrıştırma (parse), derleme nesnesi kurma, anlamsal model ve tanılar (diagnostics). Kod hiçbir zaman çalıştırılmaz ve üretim kodunda `Emit` çağrılmaz; bunu `SourceRuleTests.Production_code_never_executes_or_emits_code` denetler. Roslyn'a referans veren tek proje `RefactorIQ.Languages.CSharp`'tır; Roslyn tipleri Common'a, Business'a ya da API'ye sızmaz.
- **Dosya:** `RefactorIQ.Languages.CSharp/Analysis/CSharpAnalysisContextFactory.cs`, `RefactorIQ.Tests/Architecture/LayerDependencyTests.cs`
- **Sınıf / metot:** `CSharpAnalysisContextFactory.Create`, `LayerDependencyTests.Roslyn_is_known_to_the_csharp_language_module_only`

### S25. Projeyi nasıl kurup çalıştırıyorsun?

- **Kısa sözlü cevap:** Bir kez `Scripts\Setup.ps1` çalıştırıyorum, sonra `Scripts\Start.ps1` ya da `Start.cmd`. Uygulama `http://localhost:5080` adresinde açılıyor.
- **Ayrıntı:** `Setup.ps1` araçları denetler, projeye ait PostgreSQL kümesini 5433 portunda kurar, üç rolü ve iki veritabanını oluşturur, parolaları ve JWT anahtarını üretip yalnızca .NET User Secrets'a yazar. `Start.ps1` kümeyi başlatır, migration'ları uygular, arayüzü derleyip API'nin içine kopyalar ve API'yi başlatır; Swagger `/swagger`, sağlık kontrolü `/health` adresindedir. `Start.ps1 -Dev` geliştirme modudur (Vite, `http://localhost:5173`). `Scripts\Stop.ps1` yalnızca bu projenin başlattığı süreçleri ve kendi kümesini durdurur. Demo hesaplarının parolaları yalnızca `Scripts\Setup.ps1 -ShowDemoAccounts` ile görülür. Sorun çıkarsa: [16_TROUBLESHOOTING.md](16_TROUBLESHOOTING.md).
- **Dosya:** `Scripts/Setup.ps1`, `Scripts/Start.ps1`, `Scripts/Stop.ps1`, `Start.cmd`
- **Sınıf / metot:** `Start.ps1` başındaki açıklama bloğu ve `param(...)` bölümü (`-Dev`, `-NoBrowser`, `-SkipFrontendBuild`, `-Follow`)

---

## Orta sorular

### S26. Interface ile abstract class farkı nedir?

- **Kısa sözlü cevap:** Interface yalnızca sözleşmedir, içinde ortak kod ve durum taşımaz; soyut sınıf ise ortak kodu ve alanları alt sınıflarıyla paylaşır. Bir sınıf birçok interface'i gerçekleştirebilir ama tek bir sınıftan türeyebilir.
- **Ayrıntı:** Projede ikisi yan yana durur. `IRefactoringRule` bir arayüzdür: motorun bir kuraldan beklediği üç metodu (`IsMatch`, `Evaluate`, `CreateEdit`) söyler. `FixableRuleBase` ise soyut sınıftır (abstract class): sekiz kural için birebir aynı olan `Detect` döngüsünü bir kez yazar ve kurala özgü adımları `abstract` bırakır; bu Şablon Metot (Template Method) desenidir. Diğer soyut sınıf örnekleri: `BaseEntity` (`Id` ve `CreatedAtUtc` alanlarını paylaştırır) ve `AppException` (her hataya `Code` özelliğini verir). Çoklu arayüz örneği: düzeltilebilir bir kural DI'a hem `ICodeSmellDetector` hem `IRefactoringRule` olarak kaydedilir.
- **Dosya:** `RefactorIQ.Languages.CSharp/Refactoring/IRefactoringRule.cs`, `RefactorIQ.Languages.CSharp/Refactoring/FixableRuleBase.cs`, `RefactorIQ.Common/Entities/BaseEntity.cs`
- **Sınıf / metot:** `IRefactoringRule`, `FixableRuleBase.Detect`, `BaseEntity`

### S27. Generic Repository neden kullandın?

- **Kısa sözlü cevap:** Getir, listele, ekle, sil gibi işlemler her entity için aynı; bunları dört kez yazmamak için bir kez generic olarak yazdım. Özel sorgusu olan entity'nin repository'si generic olandan türeyip yalnızca kendi sorgusunu ekliyor.
- **Ayrıntı:** `IGenericRepository<TEntity>` bilerek küçüktür, yedi metodu vardır: `GetByIdAsync`, `ListAsync`, `AnyAsync`, `CountAsync`, `Add`, `Update`, `Remove`. `where TEntity : BaseEntity` kısıtı sayesinde yalnızca entity'lerle kullanılabilir. `AnalysisRepository`, `GenericRepository<Analysis>`'ten türer ve `GetOwnedWithDetailsAsync` ile `GetSummariesAsync` ekler. `SaveChanges` ve toplu silme (`DeleteAll` benzeri) metotları bilerek yoktur. Denetim kaydı ise generic repository'den türemez; çünkü yalnızca eklenebilir olmalıdır, güncelleme ve silme sunmaması gerekir. Ayrıntı: [04_REPOSITORY_PATTERN.md](04_REPOSITORY_PATTERN.md).
- **Dosya:** `RefactorIQ.DataAccess/Interfaces/IGenericRepository.cs`, `RefactorIQ.DataAccess/Concrete/GenericRepository.cs`, `RefactorIQ.DataAccess/Interfaces/IAuditLogRepository.cs`
- **Sınıf / metot:** `IGenericRepository<TEntity>`, `GenericRepository<TEntity>`, `LayerDependencyTests.Generic_repository_stays_small_and_has_no_bulk_delete`

### S28. Scoped ve Singleton farkı nedir? Hangisini nerede kullandın?

- **Kısa sözlü cevap:** Singleton uygulama boyunca tek nesnedir, Scoped her HTTP isteği için bir nesnedir. Durum tutmayan ya da herkesin paylaşması gereken sınıflar Singleton; isteğe ve DbContext'e bağlı olanlar Scoped.
- **Ayrıntı:** Singleton kayıtlar: `ILanguageRegistry → LanguageRegistry`, `IAnalysisRunner → AnalysisRunner` (analiz yuvalarını tutan semafor bütün isteklerce paylaşılmalıdır), `IPasswordHasher<User>`, `ITokenService → JwtTokenService` ve C# dil modülünün tamamı (detector'lar, kurallar, motor, doğrulayıcı). Scoped kayıtlar: bütün repository'ler, `IUnitOfWork`, Business servisleri, `ICurrentUser → HttpCurrentUser` ve `RefactorDbContext`. DbContext thread-safe değildir ve istek boyunca yapılan değişiklikleri izler, bu yüzden istekler arasında paylaşılamaz. Bu ayrımı `ExtensibilityTests.Stateless_parts_are_singletons_and_everything_per_request_is_scoped` denetler.
- **Dosya:** `RefactorIQ.Business/BusinessServiceCollectionExtensions.cs`, `RefactorIQ.Languages.CSharp/CSharpLanguageServiceCollectionExtensions.cs`, `RefactorIQ.WebApi/Program.cs`
- **Sınıf / metot:** `BusinessServiceCollectionExtensions.AddBusiness`, `CSharpLanguageServiceCollectionExtensions.AddCSharpLanguage`

### S29. SRP'yi projende nerede kullandın?

- **Kısa sözlü cevap:** Her sınıfın değişmesi için tek bir neden var. En açık örnek detector'lar: bir sınıf yalnızca bir kokuyu arıyor.
- **Ayrıntı:** Tek sorumluluk prensibi (Single Responsibility Principle) örnekleri: `LongMethodDetector` yalnızca RF004'ü, `MagicNumberDetector` yalnızca RF006'yı bulur. `AnalysesController` yalnızca HTTP'yi servis çağrısına çevirir; içinde iş kuralı ya da `try/catch` yoktur. `OwnedAnalysisReader` yalnızca "bu kullanıcı bu analize dokunabilir mi" sorusunu cevaplar. `CSharpCodeValidator` yalnızca doğrular, `UnitOfWork` yalnızca kaydeder, `GlobalExceptionHandler` yalnızca istisnayı HTTP cevabına çevirir, `RoslynMapper` yalnızca Roslyn tiplerini ortak modellere dönüştürür.
- **Dosya:** `RefactorIQ.Languages.CSharp/Detectors/LongMethodDetector.cs`, `RefactorIQ.Business/Services/OwnedAnalysisReader.cs`, `RefactorIQ.WebApi/Controllers/AnalysesController.cs`
- **Sınıf / metot:** `LongMethodDetector.Detect`, `OwnedAnalysisReader.GetAsync`

### S30. OCP'yi projende nasıl gösterirsin?

- **Kısa sözlü cevap:** Yeni bir kural ya da yeni bir dil eklemek için mevcut sınıfları değiştirmiyorum; yeni bir sınıf yazıp tek satırla kaydediyorum. Kodda kural numarasına ya da dil adına göre `switch` yok.
- **Ayrıntı:** Açık-kapalı prensibinin (Open/Closed Principle) üç dayanağı var: `CSharpCodeAnalyzer(IEnumerable<ICodeSmellDetector> detectors, ...)`, `CSharpRefactoringEngine(IEnumerable<IRefactoringRule> rules, ...)` ve `LanguageRegistry(IEnumerable<ILanguageProvider> providers)`. Kap, kayıtlı bütün gerçekleştirimleri liste olarak verir; sınıflar kaç tane olduğunu bilmez. Kanıtı testtedir: `A_new_rule_is_picked_up_after_one_registration` testi tek bir kayıt satırıyla yeni bir kuralın hem analizde hem katalogda göründüğünü gösterir. Dil modülü dışında `"csharp"` metninin geçmediğini de `SourceRuleTests` denetler.
- **Dosya:** `RefactorIQ.Languages.CSharp/Analysis/CSharpCodeAnalyzer.cs`, `RefactorIQ.Business/Services/LanguageRegistry.cs`, `RefactorIQ.Tests/Architecture/ExtensibilityTests.cs`
- **Sınıf / metot:** `CSharpCodeAnalyzer.AnalyzeCore`, `LanguageRegistry.GetRequired`, `ExtensibilityTests.A_new_rule_is_picked_up_after_one_registration`

### S31. LSP'yi nasıl sağladın?

- **Kısa sözlü cevap:** Bir arayüzü gerçekleştiren her sınıf aynı sözleşmeye uyuyor; birini diğerinin yerine koyduğumda çağıran kod farkı anlamıyor.
- **Ayrıntı:** Liskov yerine geçme prensibi (Liskov Substitution Principle) için sözleşme `ICodeSmellDetector` üzerindeki açıklamada yazılıdır: yan etki yok, "bir şey bulamadım" için istisna yok, sonuç yalnızca verilen bağlama bağlı. Analizör on iki detector'ı aynı döngüde, tiplerine bakmadan çalıştırır. `FixableRuleBase`'ten türeyen sekiz kural da motor tarafından aynı şekilde sürülür. En güçlü kanıt testtedir: `FakeLanguageProvider`, gerçek C# sağlayıcısının yanına ikinci bir `ILanguageProvider` olarak takılır ve kayıt, analiz, saklama ve önizleme uçtan uca çalışır.
- **Dosya:** `RefactorIQ.Languages.CSharp/Detectors/ICodeSmellDetector.cs`, `RefactorIQ.Tests/Support/FakeLanguageProvider.cs`
- **Sınıf / metot:** `ICodeSmellDetector` (sözleşme açıklaması), `ExtensibilityTests.A_new_language_works_end_to_end_after_one_registration`

### S32. ISP neden önemlidir? Projede nerede var?

- **Kısa sözlü cevap:** Bir sınıfı kullanmayacağı metotları gerçekleştirmeye zorlamamak için. Büyük tek bir arayüz yerine küçük ve amaca özel arayüzler kullandım.
- **Ayrıntı:** Arayüz ayrımı prensibi (Interface Segregation Principle) örnekleri: analiz, refactoring ve doğrulama üç ayrı arayüzdür (`ICodeAnalyzer`, `ICodeRefactorer`, `ICodeValidator`); yalnızca doğrulama yapan bir çağıran diğer ikisine bağlanmaz. `IRefactoringRule` yalnızca sekiz düzeltilebilir kural tarafından gerçekleştirilir; RF004–RF007 detector'ları yazamayacakları `CreateEdit` metodunu taşımak zorunda kalmaz. `IAuditLogRepository` yalnızca `AppendAsync` ve `GetPageAsync` sunar; güncelleme ve silme bilerek yoktur. `IGenericRepository<TEntity>` yedi metotla sınırlıdır.
- **Dosya:** `RefactorIQ.Common/Analysis/Contracts.cs`, `RefactorIQ.Languages.CSharp/Refactoring/IRefactoringRule.cs`, `RefactorIQ.DataAccess/Interfaces/IAuditLogRepository.cs`
- **Sınıf / metot:** `ICodeValidator`, `IRefactoringRule`, `IAuditLogRepository`

### S33. DIP ve DI aynı şey midir?

- **Kısa sözlü cevap:** Hayır. DIP bir tasarım prensibidir: "somut sınıfa değil soyutlamaya bağlan." DI ise o soyutlamanın gerçek nesnesini sınıfa ulaştırma tekniğidir. Biri hedef, diğeri araç.
- **Ayrıntı:** Bağımlılıkların tersine çevrilmesi (Dependency Inversion Principle) örneği: `ITokenService` ve `ICurrentUser` arayüzleri Business'ta tanımlıdır, ama gerçekleştirimleri (`JwtTokenService`, `HttpCurrentUser`) WebApi'dedir. Yani üst katman alt katmanın sözleşmesine uyar; bağımlılığın yönü tersine döner ve Business, JWT'yi de `HttpContext`'i de tanımaz. Aynı şekilde analiz sözleşmeleri Common'dadır, Roslyn'lu gerçekleştirim `Languages.CSharp` içindedir. DI tarafı ise kurucu enjeksiyonu ve `Program.cs` içindeki kayıtlardır: `builder.Services.AddSingleton<ITokenService, JwtTokenService>();`.
- **Dosya:** `RefactorIQ.Business/Interfaces/ITokenService.cs`, `RefactorIQ.WebApi/Infrastructure/JwtTokenService.cs`, `RefactorIQ.WebApi/Program.cs`
- **Sınıf / metot:** `ITokenService.CreateToken`, `JwtTokenService.CreateToken`, `Program.cs` içindeki `AddSingleton<ITokenService, JwtTokenService>()` satırı

### S34. Neden controller içerisinde DbContext kullanmadın?

- **Kısa sözlü cevap:** Controller'ın işi HTTP'yi çevirmek. DbContext'i orada kullansaydım iş kuralları, sahiplik kontrolü ve transaction sınırı her action'a dağılırdı ve katmanların anlamı kalmazdı.
- **Ayrıntı:** Altı controller'ın hepsi yalnızca `RefactorIQ.Business.Interfaces` altındaki arayüzleri alır; ne repository ne `RefactorDbContext` görür. Action'lar birkaç satırı geçmez: servisi çağırır, sonucu `Ok(...)`, `CreatedAtAction(...)` ya da `NoContent()` ile döndürür. Bu sayede sahiplik kuralı tek bir yerde (`OwnedAnalysisReader`) uygulanır, bir işlem tek `SaveChangesAsync` ile biter ve servisler web olmadan test edilebilir. Kural kağıt üzerinde kalmasın diye `Controllers_depend_only_on_business_interfaces` testi her controller'ın kurucu parametrelerini denetler.
- **Dosya:** `RefactorIQ.WebApi/Controllers/RefactoringController.cs`, `RefactorIQ.Tests/Architecture/LayerDependencyTests.cs`
- **Sınıf / metot:** `RefactoringController.Apply`, `LayerDependencyTests.Controllers_depend_only_on_business_interfaces`

### S35. Authentication ve Authorization farkı nedir?

- **Kısa sözlü cevap:** Authentication "sen kimsin" sorusudur, Authorization "buna iznin var mı" sorusudur. Bizde ilki JWT ile, ikincisi roller ve sahiplik kontrolüyle yapılıyor.
- **Ayrıntı:** Kimlik doğrulama (authentication): `AuthService.LoginAsync` parolayı doğrular ve token üretir; sonraki her istekte `AddJwtBearer` ile yapılandırılan ara katman token'ı doğrular. Token yoksa ya da geçersizse cevap 401 ve `auth.unauthenticated` kodudur. Yetkilendirme (authorization) üç düzeydedir: varsayılan politika her uç noktada giriş yapmış kullanıcı ister; `AdminLogsController` üzerindeki `[Authorize(Roles = nameof(UserRole.Admin))]` yalnızca yöneticiye izin verir (aksi hâlde 403, `auth.forbidden`); kayıt bazında sahiplik ise Business'ta `OwnedAnalysisReader` ile denetlenir. Arayüzdeki rota korumaları (`ProtectedRoute`, `RequireRole`) güvenlik değil, yalnızca kullanım kolaylığıdır. Ayrıntı: [09_SECURITY.md](09_SECURITY.md).
- **Dosya:** `RefactorIQ.WebApi/Program.cs`, `RefactorIQ.WebApi/Controllers/AdminLogsController.cs`, `RefactorIQ.Business/Services/OwnedAnalysisReader.cs`
- **Sınıf / metot:** `Program.cs` içindeki `AddJwtBearer(...)` ve `SetFallbackPolicy(...)`, `AdminLogsController`, `OwnedAnalysisReader.GetAsync`

### S36. JWT nedir? Projede nasıl kullanılıyor?

- **Kısa sözlü cevap:** JSON Web Token, sunucunun imzaladığı küçük bir kimlik kartıdır. Giriş yapınca veriyorum; istemci her istekte geri gönderiyor; sunucu imzayı doğrulayıp içindeki kullanıcıyı tanıyor. Sunucuda oturum tutmuyorum.
- **Ayrıntı:** Token'ı `JwtTokenService.CreateToken` üretir. İçine yalnızca üç bilgi konur: kullanıcı numarası (`sub`), kullanıcı adı (`name`) ve rol (`role`); e-posta ya da gizli bir şey konmaz. İmza HMAC-SHA256 iledir; anahtar User Secrets'tan gelir ve 32 bayttan kısaysa uygulama onu reddeder (`JwtOptions.GetKeyBytes`). Geçerlilik süresi 60 dakikadır. Doğrulamada yayıncı (issuer), hedef kitle (audience), süre ve imza anahtarı denetlenir. Arayüz token'ı `sessionStore.ts` ile saklar ve `http.ts` her isteğe `Authorization: Bearer ...` başlığını ekler.
- **Dosya:** `RefactorIQ.WebApi/Infrastructure/JwtTokenService.cs`, `RefactorIQ.WebApi/Infrastructure/JwtOptions.cs`, `RefactorIQ.WebApi/Program.cs`
- **Sınıf / metot:** `JwtTokenService.CreateToken`, `JwtOptions.GetKeyBytes`, `Program.cs` içindeki `TokenValidationParameters`

### S37. Kullanıcı şifreleri nasıl saklanıyor?

- **Kısa sözlü cevap:** Şifrenin kendisi hiçbir yerde saklanmıyor. Yalnızca tuzlanmış ve tekrarlı özetlenmiş hâli (hash) veritabanına yazılıyor; bunu .NET'in `PasswordHasher` sınıfı yapıyor.
- **Ayrıntı:** `AuthService.RegisterAsync` içinde `passwordHasher.HashPassword(user, request.Password)` çağrılır ve sonuç `User.PasswordHash` sütununa yazılır; algoritma tuzlu ve tekrarlı PBKDF2'dir. Girişte `VerifyHashedPassword` ile karşılaştırılır; sonuç `SuccessRehashNeeded` ise özet yenilenir. "Kullanıcı yok" ile "şifre yanlış" durumları aynı 401 cevabını ve aynı mesajı alır, böylece hangi kullanıcı adlarının var olduğu sızmaz. `PasswordHash` hiçbir DTO'da yoktur. Demo hesaplarının parolaları da kodda değildir; User Secrets'tan okunur ve `DemoAccountSeeder` tarafından aynı şekilde özetlenir.
- **Dosya:** `RefactorIQ.Business/Services/AuthService.cs`, `RefactorIQ.Common/Entities/User.cs`
- **Sınıf / metot:** `AuthService.RegisterAsync`, `AuthService.LoginAsync`, `AuthApiTests.Password_is_stored_only_as_a_salted_hash_and_never_returned`

### S38. Bir kullanıcı başka bir kullanıcının analizini görebilir mi?

- **Kısa sözlü cevap:** Hayır. Başkasının analiz numarasını denerse "bulunamadı" cevabı alır; yönetici bile başkasının analizini açamaz. Deneme ayrıca denetim kaydına yazılır.
- **Ayrıntı:** Kayıt bazında sahiplik (resource ownership) tek bir sınıfta uygulanır: `OwnedAnalysisReader.GetAsync`. Sorgu `AnalysisRepository.GetOwnedWithDetailsAsync` içinde `analysis.Id == id && analysis.UserId == userId` koşuluyla yapılır; kullanıcı numarası istemciden değil, doğrulanmış token'dan gelir. Analiz başkasına aitse 403 değil 404 döner; böylece saldırgan o numaranın var olduğunu bile öğrenemez. Aynı anda `UnauthorizedAccess` türünde bir denetim kaydı yazılır. Görüntüleme, önizleme, uygulama, geri alma, indirme ve silme işlemlerinin hepsi bu sınıftan geçer.
- **Dosya:** `RefactorIQ.Business/Services/OwnedAnalysisReader.cs`, `RefactorIQ.DataAccess/Concrete/AnalysisRepository.cs`, `RefactorIQ.Tests/Integration/OwnershipTests.cs`
- **Sınıf / metot:** `OwnedAnalysisReader.GetAsync`, `AnalysisRepository.GetOwnedWithDetailsAsync`, `OwnershipTests.Another_users_analysis_looks_like_it_does_not_exist_for_every_operation`

### S39. Syntax Tree nedir?

- **Kısa sözlü cevap:** Kaynak kodun ağaç biçimindeki hâlidir. Her `if`, her metot, her ifade bir düğümdür; boşluklar ve yorumlar bile ağaçta saklanır.
- **Ayrıntı:** Sözdizimi ağacını (syntax tree) `CSharpAnalysisContextFactory.Create` içinde `CSharpSyntaxTree.ParseText` üretir. Ağaç üç tür parçadan oluşur: düğümler (node), sözcükler (token) ve "trivia" denen boşluk, satır sonu ve yorumlar. Detector'lar `context.Root.DescendantNodes()` ile ağacı dolaşır; örneğin `RedundantIfElseRule.IsMatch` bir düğümün `else` dalı olan bir `IfStatementSyntax` olup olmadığına ve iki dalın zıt `true`/`false` değerlerini döndürüp döndürmediğine bakar. Ağaç değiştirilemezdir (immutable): bir düğümü değiştirmek yeni bir ağaç üretir, eskisi olduğu gibi kalır. `ToFullString()` metni bayt bayt geri verir. Ayrıntı: [07_ROSLYN.md](07_ROSLYN.md).
- **Dosya:** `RefactorIQ.Languages.CSharp/Analysis/CSharpAnalysisContextFactory.cs`, `RefactorIQ.Languages.CSharp/Refactoring/RedundantIfElseRule.cs`
- **Sınıf / metot:** `CSharpAnalysisContextFactory.Create`, `RedundantIfElseRule.IsMatch`

### S40. Semantic Model nedir?

- **Kısa sözlü cevap:** Sözdizimi ağacı kodun şeklini söyler; anlamsal model ise anlamını söyler: bu ifadenin tipi ne, bu `==` hangi operatör, bu çağrı hangi metoda gidiyor.
- **Ayrıntı:** Anlamsal model (semantic model) `CSharpAnalysisContext` kurucusunda `compilation.GetSemanticModel(tree)` ile alınır. Neden gerekli: `flag == true` ifadesi `bool` için de `bool?` için de aynı şekilde yazılır; ama `bool?` için karşılaştırmayı kaldırmak `null` durumunun anlamını değiştirir. Bunu yalnızca tip bilgisi ayırt eder. `BooleanExpressions.CheckPlainBoolean` bu yüzden `model.GetTypeInfo` ve `model.GetConversion` kullanır; `IsBuiltInOperator` ise `model.GetSymbolInfo` ile operatörün yerleşik mi kullanıcı tanımlı mı olduğuna bakar. Otomatik düzeltme kararı her zaman bu modele dayanır.
- **Dosya:** `RefactorIQ.Languages.CSharp/Analysis/CSharpAnalysisContext.cs`, `RefactorIQ.Languages.CSharp/Refactoring/Safety/BooleanExpressions.cs`
- **Sınıf / metot:** `CSharpAnalysisContext.Model`, `BooleanExpressions.CheckPlainBoolean`, `BooleanExpressions.IsBuiltInOperator`

### S41. Neden Regex kullanmadın?

- **Kısa sözlü cevap:** Regex kodu düz metin olarak görür; neyin yorum, neyin string, neyin hangi tipte olduğunu bilemez. Kodu derleyicinin gördüğü gibi görmek için Roslyn kullandım.
- **Ayrıntı:** `== true` kalıbı bir string'in ya da yorumun içinde de geçebilir; Regex bunu ayırt edemez. Asıl sorun güvenliktir: aynı metin `bool?`, `dynamic` ya da kendi `==` operatörünü tanımlayan bir tip için bambaşka anlam taşır ve bunu yalnızca anlamsal model bilir. Metin değiştirme ayrıca operatör önceliğini bozabilir. Bu yüzden analiz de dönüşüm de ağaç üzerinde yapılır. Kural testle korunur: `SourceRuleTests.Language_module_never_treats_code_as_plain_text`, C# modülünün kaynağında `Regex`, `.Replace(`, `NormalizeWhitespace` ve `Formatter.Format` geçmesini yasaklar.
- **Dosya:** `RefactorIQ.Tests/Architecture/SourceRuleTests.cs`, `RefactorIQ.Languages.CSharp/Refactoring/RedundantBooleanComparisonRule.cs`
- **Sınıf / metot:** `SourceRuleTests.Language_module_never_treats_code_as_plain_text`, `RedundantBooleanComparisonRule.Evaluate`

### S42. Her code smell otomatik düzeltilebilir mi?

- **Kısa sözlü cevap:** Hayır. On iki kuraldan sekizinin otomatik düzeltmesi var; onlarda bile güvenliği doğrulayamadığım durumda bulguyu raporlayıp koda dokunmuyorum.
- **Ayrıntı:** RF004–RF007 (uzun metot, uzun parametre listesi, sihirli sayı, derin iç içelik) bir tasarım kararı gerektirir: metodu nereden böleceğim, sabite ne ad vereceğim. Bunu bir araç güvenle veremez; bu detector'lar `FixDecision.Manual` döndürür ve gerekçe kodu `ManualRefactoringRequired` olur. RF001–RF003 için de karar üç değerlidir: `Safe`, `Unsafe` (nedeniyle birlikte) ya da `Manual`. Güvensiz sayılan durumlar `Samples/UnsafeRefactoringExample.cs` dosyasında örneklenmiştir: `bool?`, `dynamic`, kullanıcı tanımlı operatör, örtük dönüşüm, expression tree, ifadenin içindeki yorum, `[CallerArgumentExpression]`. Ekran görüntüsü: [08-unsafe-fixes-refused-en.png](screenshots/08-unsafe-fixes-refused-en.png).
- **Dosya:** `RefactorIQ.Languages.CSharp/Detectors/ICodeSmellDetector.cs`, `Samples/UnsafeRefactoringExample.cs`
- **Sınıf / metot:** `FixSafety`, `FixDecision`, `SampleCatalogTests.Unsafe_sample_reports_every_case_with_its_reason_and_fixes_none`

### S43. Hatalı kaynak kod yüklendiğinde ne olur?

- **Kısa sözlü cevap:** Sözdizimi hatası varsa hiçbir koku aramıyorum, yalnızca derleyici hatalarını gösteriyorum. Kod sözdizimi olarak doğru ama derlenmiyorsa kokuları buluyorum, fakat otomatik düzeltmeyi kapatıyorum.
- **Ayrıntı:** Sözdizimi hatasında Roslyn ağacı tahmin ederek kurar; tahmin edilmiş bir ağaç üzerindeki bulgu güvenilmez olurdu. Bu yüzden `CSharpCodeAnalyzer.AnalyzeCore` boş bulgu listesi ve `SourceStatus.SyntaxErrors` döndürür; analiz `InvalidSource` durumuyla, tanılarıyla birlikte saklanır (ekran görüntüsü: [09-invalid-syntax-en.png](screenshots/09-invalid-syntax-en.png)). Derleme hatasında bulgular gelir ama `IsAutoFixable` kapalıdır ve gerekçe `SourceHasCompilationErrors` olur; çünkü derlenmeyen kod değişiklikten sonra doğrulanamaz. Böyle bir analizde refactoring istenirse `RefactoringService.ComputeAsync` 409 ve `refactoring.unavailable` kodunu verir. Diğer bozuk girdiler de kontrollü hata alır: boş kod 400, çok büyük kod 413, aşırı iç içe kod 422, `.cs` olmayan dosya adı 400.
- **Dosya:** `RefactorIQ.Languages.CSharp/Analysis/CSharpCodeAnalyzer.cs`, `RefactorIQ.Business/Services/CodeAnalysisService.cs`, `RefactorIQ.Business/Services/RefactoringService.cs`
- **Sınıf / metot:** `CSharpCodeAnalyzer.AnalyzeCore`, `CSharpCodeAnalyzer.ToFinding`, `CodeAnalysisService.CreateAsync`

### S44. Transaction neden kullanılır? Unit of Work nedir?

- **Kısa sözlü cevap:** Birbirine bağlı kayıtlar ya hep birlikte yazılsın ya da hiç yazılmasın diye. Unit of Work bu "tek seferde kaydet" işini üstlenen sınıf: bir iş operasyonu tek bir kaydetme ve tek bir transaction demek.
- **Ayrıntı:** Bir analiz kaydedilirken `Analyses` satırı, ona bağlı `CodeSmells` satırları ve her birinin `RefactoringSuggestions` satırı birlikte yazılır. `CodeAnalysisService.CreateAsync` nesne grafiğini kurar, repository'ye ekler ve bir kez `unitOfWork.SaveChangesAsync` çağırır; EF Core bekleyen bütün değişiklikleri tek transaction içinde yazar, biri başarısız olursa hepsi geri alınır. İş birimi (Unit of Work) deseninin gereği olarak repository'ler `SaveChanges` çağırmaz; bunu `SourceRuleTests.Repositories_leave_saving_to_the_unit_of_work` denetler. Ayrıca açık bir `BeginTransaction` çağrısı yoktur; `SaveChanges`'in kendi transaction'ı yeterlidir.
- **Dosya:** `RefactorIQ.DataAccess/Concrete/UnitOfWork.cs`, `RefactorIQ.Business/Services/CodeAnalysisService.cs`, `RefactorIQ.Tests/Integration/RepositoryTests.cs`
- **Sınıf / metot:** `UnitOfWork.SaveChangesAsync`, `CodeAnalysisService.CreateAsync`, `RepositoryTests.One_save_is_one_transaction_a_failing_row_rolls_everything_back`

### S45. Audit log nedir? Neden ayrı bir DbContext ile yazılıyor?

- **Kısa sözlü cevap:** Kim, ne zaman, ne yaptı sorusunun kaydıdır: giriş, başarısız giriş, analiz, refactoring, yetkisiz erişim denemesi. Ayrı bir bağlamla yazıyorum ki asıl işlem başarısız olup geri alınsa bile kayıt kalsın.
- **Ayrıntı:** Denetim kaydı (audit log) olayları `AuditAction` enum'unda tanımlıdır. `AuditLogService.WriteAsync` hiçbir zaman istisna fırlatmaz: kayıt yazılamazsa hatayı loglar ama kullanıcının işlemini bozmaz. `AuditLogRepository.AppendAsync`, `IDbContextFactory` ile kendi kısa ömürlü DbContext'ini açar ve hemen kaydeder; bu, "repository kaydetmez" kuralının belgelenmiş tek istisnasıdır. Kayıtlara parola, token ya da kaynak kod yazılmaz. Kayıtları yalnızca yönetici, `GET /api/admin/logs` üzerinden görebilir (ekran görüntüsü: [16-admin-logs-en.png](screenshots/16-admin-logs-en.png)).
- **Dosya:** `RefactorIQ.Business/Services/AuditLogService.cs`, `RefactorIQ.DataAccess/Concrete/AuditLogRepository.cs`, `RefactorIQ.Common/Enums/Enums.cs`
- **Sınıf / metot:** `AuditLogService.WriteAsync`, `AuditLogRepository.AppendAsync`, `AuditAction`

### S46. Unit test ve integration test farkı nedir?

- **Kısa sözlü cevap:** Unit test tek bir parçayı, veritabanı ve HTTP olmadan dener. Integration test parçaları birlikte dener; bizde gerçek uygulama gerçek PostgreSQL üzerinde çalıştırılıyor.
- **Ayrıntı:** Birim testleri `RefactorIQ.Tests/Unit` altındadır: detector'lar, ilk üç kuralın güvenlik matrisi, beş yeni kuralın güvenli/güvensiz durumları, kural etkileşimleri, motor, determinizm ve idempotentlik. `CSharpTestHost`, C# modülünü uygulamadaki DI kaydının aynısıyla kurar. Entegrasyon testleri `RefactorIQ.Tests/Integration` altındadır: `IntegrationFixture`, `refactoriq_test` veritabanının şemasını silip migration'larla yeniden kurar ve `ApiFactory` ile gerçek `Program.cs`'i bellekte başlatır. EF InMemory ya da sahte veritabanı kullanılmaz. Yıkıcı işlemden önce `TestDatabaseGuard`, veritabanı adının `_test` ile bittiğini hem ayardan hem sunucuya sorarak doğrular. Testler `[Trait("Category", ...)]` ile ayrılır. Gerçek sonuçlar: [13_TEST_REPORT.md](13_TEST_REPORT.md).
- **Dosya:** `RefactorIQ.Tests/Support/CSharpTestHost.cs`, `RefactorIQ.Tests/Integration/Support/IntegrationFixture.cs`, `RefactorIQ.Tests/Integration/Support/TestDatabaseGuard.cs`
- **Sınıf / metot:** `CSharpTestHost.CreateProvider`, `IntegrationFixture.InitializeAsync`, `TestDatabaseGuard.EnsureTestDatabaseName`

### S47. Mimari testler ne işe yarıyor?

- **Kısa sözlü cevap:** Mimari kuralları dokümanda bırakmayıp testle zorunlu kılıyor. Biri Business'tan EF Core'a referans verirse ya da controller'a repository enjekte ederse test kırılıyor.
- **Ayrıntı:** Üç dosya vardır. `LayerDependencyTests` derlenmiş assembly'lerin referanslarına bakar: hangi katman neyi tanıyamaz, Roslyn'u yalnızca dil modülü mü biliyor, controller'lar yalnızca Business arayüzlerini mi alıyor, DTO'larda entity ya da `PasswordHash` var mı. `SourceRuleTests` kaynak metninde görülebilen kuralları denetler: `Emit` yok, dil modülünde `Regex` yok, repository'lerde `SaveChanges` yok, yerel saat yok, `.Result`/`.Wait()` yok, `appsettings.json` içinde sır yok. `ExtensibilityTests` genişleyebilirliği kanıtlar: yeni dil ve yeni kural tek kayıtla çalışır.
- **Dosya:** `RefactorIQ.Tests/Architecture/LayerDependencyTests.cs`, `RefactorIQ.Tests/Architecture/SourceRuleTests.cs`, `RefactorIQ.Tests/Architecture/ExtensibilityTests.cs`
- **Sınıf / metot:** `LayerDependencyTests.Layer_does_not_reference_what_it_must_not_know`, `SourceRuleTests.Production_code_never_executes_or_emits_code`

### S48. Playwright testleri neyi doğruluyor?

- **Kısa sözlü cevap:** Gerçek bir tarayıcıda, kullanıcının yaptığı gibi tıklayarak ana akışı uçtan uca deniyor: kayıt, giriş, dosya yükleme, analiz, önizleme, uygulama, geri alma, indirme, geçmiş ve yetki kontrolleri.
- **Ayrıntı:** Senaryolar `RefactorIQ.Presentation/e2e` altında üç dosyadadır: `auth.spec.ts`, `analysis.spec.ts`, `access.spec.ts`. Testler bilgisayarda kurulu Chrome'da (`channel: 'chrome'`) ve tek işçiyle (worker) sırayla koşar. `Scripts\Test.ps1` bu testler için 5081 portunda ayrı bir API örneği başlatır ve onu **test** veritabanına bağlar; demo verisine dokunulmaz. Böylece arayüz, API, iş kuralları ve PostgreSQL birlikte denenmiş olur.
- **Dosya:** `RefactorIQ.Presentation/playwright.config.ts`, `RefactorIQ.Presentation/e2e/analysis.spec.ts`, `Scripts/Test.ps1`
- **Sınıf / metot:** `analysis.spec.ts` içindeki `'8. the automatic fixes are applied from the preview; applying again changes nothing'` senaryosu

### S49. Arayüz iki dilli. Backend kullanıcının dilini nereden biliyor?

- **Kısa sözlü cevap:** Bilmiyor, bilmesine de gerek yok. Backend dilden bağımsız: kural numarası, hata kodu ve İngilizce bir yedek metin gönderiyor; çeviriyi arayüz kendi JSON dosyalarından yapıyor.
- **Ayrıntı:** Sözleşme şudur: bir bulgu `ruleId`, İngilizce `description` ve `messageArgs` taşır; bir hata `code` taşır (örneğin `analysis.not_found`); reddedilen bir düzeltme `reasonCode` taşır (örneğin `NullableOperand`). Arayüzde `useLabels.ts` bunları sırasıyla `rules:<RuleId>.message`, `errors:<code>` ve `reasons:<ReasonCode>` anahtarlarıyla çevirir; anahtar yoksa backend'in metnine düşer. Çeviriler `src/i18n/locales/en` ve `src/i18n/locales/tr` altındadır ve uygulamayla birlikte paketlenir. `npm run lint`, `scripts/check-i18n.mjs` ile iki dildeki anahtarların ve yer tutucuların birebir aynı olduğunu denetler.
- **Dosya:** `RefactorIQ.Presentation/src/i18n/useLabels.ts`, `RefactorIQ.Presentation/src/i18n/index.ts`, `RefactorIQ.Common/Errors/ErrorCodes.cs`
- **Sınıf / metot:** `useLabels` (`smellMessage`, `errorMessage`, `reason`), `ErrorCodes`, `ReasonCodes`

### S50. Bir hata olduğunda istemciye ne dönüyor?

- **Kısa sözlü cevap:** Her hata aynı biçimde dönüyor: RFC 7807 ProblemDetails, içinde sabit bir `code` ve izleme numarası. Stack trace asla dönmüyor.
- **Ayrıntı:** Beklenen hatalar `AppException`'dan türer ve bir `Code` taşır: `NotFoundException`, `ConflictException`, `RequestValidationException` gibi. Controller'larda `try/catch` yoktur; istisnalar tek bir yerde, `GlobalExceptionHandler.TryHandleAsync` içinde HTTP cevabına çevrilir ve durum kodu `StatusFor` metodunda belirlenir. `ApiProblem` cevaba `code` ve `traceId` alanlarını ekler. Beklenmeyen bir istisna loglanır, denetim kaydına `ApplicationError` olarak yazılır ve istemciye yalnızca genel bir 500 (`server.unexpected`) gider. Geçersiz istek gövdeleri de aynı biçimi kullanır.
- **Dosya:** `RefactorIQ.WebApi/Infrastructure/GlobalExceptionHandler.cs`, `RefactorIQ.WebApi/Infrastructure/ApiProblem.cs`, `RefactorIQ.Common/Errors/AppExceptions.cs`
- **Sınıf / metot:** `GlobalExceptionHandler.TryHandleAsync`, `GlobalExceptionHandler.StatusFor`, `ApiProblem.Create`

### S51. "Uzun metot" için 30 satır sınırı nerede tanımlı? Değiştirilebilir mi?

- **Kısa sözlü cevap:** Eşikler detector'ların içine gömülü değil; hepsi `AnalysisOptions` sınıfında ve ayar dosyasından okunuyor. Değiştirmek için kodu değil ayarı değiştiririm.
- **Ayrıntı:** `AnalysisOptions` içindeki varsayılanlar: `LongMethodMaxLines = 30`, `MaxParameters = 4`, `MaxNestingDepth = 3`, `MagicNumberAllowedValues = [-1, 0, 1]`. Kaynak sınırları da aynı yerdedir: `MaxSourceLength`, `AnalysisTimeoutSeconds`, `MaxConcurrentAnalyses`, `MaxFixedPointPasses`, `MaxFindings`. `Program.cs` bu sınıfı yapılandırmanın `Analysis` bölümüne bağlar; detector'lar değeri `IOptions<AnalysisOptions>` ile alır. Her detector'ın "sınır ayardan gelir" testi vardır (`Limit_comes_from_configuration`; RF006 için `Allowed_values_come_from_configuration`). Bu eşikler evrensel doğrular değil, açıklanabilir sezgisel değerlerdir.
- **Dosya:** `RefactorIQ.Common/Options/AnalysisOptions.cs`, `RefactorIQ.WebApi/appsettings.json`, `RefactorIQ.Languages.CSharp/Detectors/LongMethodDetector.cs`
- **Sınıf / metot:** `AnalysisOptions`, `LongMethodDetector` kurucusu (`_limit`), `LongMethodDetectorTests.Limit_comes_from_configuration`

### S52. Yeni bir detector eklemek isteseydin ne yapardın?

- **Kısa sözlü cevap:** Bir sınıf yazarım, bir satırla kaydederim, iki dil dosyasına metnini eklerim ve testini yazarım. Analizöre, servislere, veritabanına ve API'ye dokunmam.
- **Ayrıntı:** Adımlar: (1) `RefactorIQ.Languages.CSharp/Detectors` altında `ICodeSmellDetector`'ı gerçekleştiren bir sınıf: `Rule` özelliği kuralı tanıtır, `Detect` bulguları döndürür. (2) `AddCSharpLanguage()` içine `services.AddSingleton<ICodeSmellDetector, YeniDetector>();` satırı. (3) Arayüzde `locales/en/rules.json` ve `locales/tr/rules.json` dosyalarına `<RuleId>` metinleri. (4) Pozitif, negatif, sınır ve yanlış-pozitif testleri. Otomatik düzeltmesi de olacaksa sınıf `FixableRuleBase`'ten (ya da bir düğümü tek düğümle değiştiriyorsa `RefactoringRuleBase`'ten) türer ve `AddRefactoringRule<T>()` ile kaydedilir; doğrulama ve geri almayı motor kendiliğinden uygular.
- **Dosya:** `RefactorIQ.Languages.CSharp/CSharpLanguageServiceCollectionExtensions.cs`, `RefactorIQ.Languages.CSharp/Detectors/ICodeSmellDetector.cs`, `RefactorIQ.Tests/Architecture/ExtensibilityTests.cs`
- **Sınıf / metot:** `CSharpLanguageServiceCollectionExtensions.AddCSharpLanguage`, `ExtensibilityTests.A_new_rule_is_picked_up_after_one_registration`

### S53. Aynı kodu iki kere analiz edince ne olur?

- **Kısa sözlü cevap:** İki ayrı analiz kaydı oluşur ama içerikleri birebir aynıdır: aynı bulgular, aynı sırada, aynı konumlarda. İkisinin kaynak özeti de aynı çıkar.
- **Ayrıntı:** `CodeAnalysisService.CreateAsync` her istekte yeni bir `Analysis` satırı ekler; tekrar eden kodu birleştirmez. Ancak analiz deterministiktir: bulgular `(SpanStart, SpanLength, RuleId)` sırasına göre dizilir ve motorda saat, GUID ya da rastgelelik yoktur. `Analysis.SourceHash` sütunu kaynağın SHA-256 özetidir (`SourceText.Hash`), bu yüzden "aynı girdi" gözle de görülür. Benzer şekilde "tümünü uygula" işlemi ikinci kez yapıldığında hiçbir şey değişmez (ekran görüntüsü: [07-second-apply-no-changes-en.png](screenshots/07-second-apply-no-changes-en.png)).
- **Dosya:** `RefactorIQ.Business/Services/CodeAnalysisService.cs`, `RefactorIQ.Business/Mapping/SourceText.cs`, `RefactorIQ.Tests/Unit/Engine/DeterminismTests.cs`
- **Sınıf / metot:** `CodeAnalysisService.CreateAsync`, `SourceText.Hash`, `DeterminismTests.Repeated_runs_give_identical_results`

### S54. Testlerin gerçekten çalıştığını nasıl gösterirsin?

- **Kısa sözlü cevap:** `Scripts\Test.ps1` her şeyi tek komutla çalıştırıyor ve ham çıktıları tarih damgalı bir kanıt klasörüne yazıyor. Çalışmayan bir adım asla "geçti" diye raporlanmıyor.
- **Ayrıntı:** Adımlar sırasıyla: derleme (uyarılar hata sayılır), birim / entegrasyon / mimari testleri, arayüz için lint ve üretim derlemesi, git'in izlediği dosyalarda sır taraması ve Playwright uçtan uca testleri. Her adımın çıktısı `Evidence\<zaman damgası>\` altına yazılır; `summary.txt` her adımı `PASS`, `FAIL` ya da `NOT RUN` olarak listeler. Sayılar betikten değil, test koşucusunun kendi sonuç dosyasından (`.trx`) okunur. `-SkipBackend`, `-SkipFrontend` ve `-SkipE2E` anahtarlarıyla adım atlanabilir; atlanan adım `NOT RUN` görünür. Sonuçlar: [13_TEST_REPORT.md](13_TEST_REPORT.md).
- **Dosya:** `Scripts/Test.ps1`, `Evidence/`
- **Sınıf / metot:** `Test.ps1` içindeki `Invoke-TestCategory` ve `Invoke-SecretScan` fonksiyonları

---

## Zor sorular

![Refactoring akışı](diagrams/06-sequence-refactor.png)

### S55. Refactoring'in güvenli olduğunu nasıl kontrol ediyorsun?

- **Kısa sözlü cevap:** Dört kat denetim var. Önce ön koşulları anlamsal modelle denetliyorum; sonra her düzeltmeyi tek tek uygulayıp sözdizimi, yapı, anlam ve derleme açısından doğruluyorum; sonra bütün dosyayı bir kez daha derliyorum; en son servis, kaydetmeden önce sonucu motordan bağımsız olarak yeniden doğruluyor. Herhangi bir adım başarısız olursa o değişiklik tutulmuyor.
- **Ayrıntı:** (1) Tespit sırasında her kuralın `Evaluate` metodu `FixDecision.Safe`, `Unsafe` (nedeniyle) ya da `Manual` döndürür; dosya derlenmiyorsa güvenli bir düzeltme bile `SourceHasCompilationErrors` nedeniyle kapatılır (`CSharpCodeAnalyzer.ToFinding`). (2) Motorda `ApplyStep`, ön koşulları **o anki** ağacın anlamsal modeliyle yeniden değerlendirir, düğümü değiştirir ve `ValidateStep` üç denetim yapar: yazdırılan metin hatasız ayrıştırılmalı ve aynı ağaca geri dönmeli (`IsEquivalentTo`), `SemanticSafetyVerifier` önce/sonra anlık görüntüleri eşleşmeli, değişen üyenin derleyici tanılarında hata olmamalı. (3) Bütün adımlar bitince `CSharpCodeValidator.Validate` tüm dosyayı denetler; hata varsa hiçbir değişiklik tutulmaz. (4) `RefactoringService.ValidateIndependentlyAsync` son metni doğrulayıcıyla bir kez daha denetler; geçmezse 409 `refactoring.unavailable` döner, denetim kaydına `ValidationFailed` yazılır ve hiçbir şey saklanmaz. Bütün bunlar Roslyn tanılarıyla yapılır; kod çalıştırılmaz. İddia: "ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmış". Ayrıntı: [08_REFACTORING.md](08_REFACTORING.md).
- **Dosya:** `RefactorIQ.Languages.CSharp/Refactoring/CSharpRefactoringEngine.cs`, `RefactorIQ.Business/Services/RefactoringService.cs`
- **Sınıf / metot:** `CSharpRefactoringEngine.ApplyStep`, `CSharpRefactoringEngine.ValidateStep`, `RefactoringService.ValidateIndependentlyAsync`

### S56. Derleme başarısı davranışın korunduğunu kanıtlar mı?

- **Kısa sözlü cevap:** Hayır. Derleyici yalnızca kodun geçerli C# olduğunu söyler, eskisiyle aynı şeyi yaptığını söylemez. Bu yüzden derlemenin üstüne anlamsal karşılaştırma ekledim; ama o da bir denetimdir, kanıt değildir ve bunu açıkça söylüyorum.
- **Ayrıntı:** Testlerdeki kasıtlı bozuk kurallar farkı gösterir. `DropsMethodCallRule`, `Log() && flag` ifadesini `flag` yapar: sonuç sorunsuz derlenir ama bir metot çağrısı (yan etki) kaybolur; bunu derleyici değil `SemanticSafetyVerifier` yakalar ve adım `SemanticMismatch` ile geri alınır. Daha öğretici olanı `NeverConvergesRule`'dur: `1` sabitini `2` yapar; tip aynıdır, bağlanan sembol yoktur, kod derlenir; yani bütün denetimlerden geçer ve onu yalnızca pas sınırı durdurur. Bu, denetimlerin davranış eşdeğerliğini kanıtlamadığının dürüst örneğidir; bizim kurallarımız bu yüzden ayrıca dar ön koşullarla korunur. Test projesinde `BehaviourComparisonTests`, bizim yazdığımız örnek kodları önce ve sonra gerçekten çalıştırıp çıktıları karşılaştırır; bu yalnızca testte, yalnızca güvenilir örneklerle yapılır ve "kanıt değil, test" olarak işaretlidir. Uygulamanın kendisi kullanıcı kodunu hiç çalıştırmaz, üretim kodunda `Emit` yoktur. Bilinen bir açık da [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md) içindeki takma ad (aliasing) durumudur (bkz. T7).
- **Dosya:** `RefactorIQ.Languages.CSharp/Refactoring/Safety/SemanticSafetyVerifier.cs`, `RefactorIQ.Tests/Support/BrokenRules.cs`, `RefactorIQ.Tests/Unit/Behaviour/BehaviourComparisonTests.cs`
- **Sınıf / metot:** `RefactoringEngineTests.Fix_that_drops_a_method_call_is_rolled_back_as_a_semantic_mismatch`, `RefactoringEngineTests.Rule_that_never_converges_is_stopped_by_the_pass_limit`, `SourceRuleTests.Production_code_never_executes_or_emits_code`

### S57. SemanticSafetyVerifier önceki ve sonraki kodu nasıl karşılaştırıyor?

- **Kısa sözlü cevap:** Değişen kod parçasının derleyicinin gözündeki "anlamının" bir fotoğrafını çekiyor: değerinin tipi, dönüştürüldüğü tip ve sırasıyla bağlandığı bütün semboller. Değişiklikten önce ve sonra çekilen iki fotoğraf birebir aynı değilse düzeltme geri alınıyor.
- **Ayrıntı:** `Capture(node, model, ...)` bir `SemanticSnapshot` üretir. `ValueType` ve `ConvertedType`, düğümün ürettiği ifadenin (ifadenin kendisi ya da `return` edilen ifade) tipleridir. `BoundSymbols`, düğümün içindeki adlar, çağrılar, nesne oluşturmalar, indeksleyiciler, atamalar, `await` ve `++`/`--` ifadeleri için `Tür:TamNitelikliSembol` biçiminde, kaynak sırasıyla bir listedir. Karşılaştırma şudur:

  ```csharp
  public bool Matches(SemanticSnapshot other) =>
      ValueType == other.ValueType
      && ConvertedType == other.ConvertedType
      && BoundSymbols.SequenceEqual(other.BoundSymbols, StringComparer.Ordinal);
  ```

  Böylece bir çağrının düşmesi, iki kez yapılması, sırasının değişmesi ya da başka bir aşırı yüklemeye (overload) bağlanması yakalanır. "Önce" fotoğrafı eski ağacın modeliyle, "sonra" fotoğrafı yeni ağacın modeliyle ve işaretlenmiş (annotation) yeni düğüm üzerinden çekilir. Sınırı: yalnızca yeniden yazılan düğüm karşılaştırılır, çevresi değil.
- **Dosya:** `RefactorIQ.Languages.CSharp/Refactoring/Safety/SemanticSafetyVerifier.cs`, `RefactorIQ.Languages.CSharp/Refactoring/CSharpRefactoringEngine.cs`
- **Sınıf / metot:** `SemanticSafetyVerifier.Capture`, `SemanticSnapshot.Matches`, `CSharpRefactoringEngine.ValidateStep`

### S58. `bool? == true` neden sadeleştirilmiyor?

- **Kısa sözlü cevap:** Çünkü `bool?` üç değerlidir: `true`, `false` ve `null`. `maybe == true` aynı zamanda "null mı?" sorusunu da cevaplar; karşılaştırmayı silersem anlam değişir. Araç bunu bulgu olarak raporlar ama düzeltmez.
- **Ayrıntı:** `maybe` `null` iken `maybe == false` sonucu `false`'tur; `!maybe` ise "yükseltilmiş" (lifted) operatör yüzünden `null` olur. `var x = maybe == true;` satırında `x`'in tipi `bool`'dur; karşılaştırma silinirse `bool?` olur. Bu yüzden `BooleanExpressions.CheckPlainBoolean`, işlenenin tipine anlamsal modelden bakar:

  ```csharp
  if (type.OriginalDefinition.SpecialType == SpecialType.System_Nullable_T)
  ```

  ve `FixDecision.Unsafe(ReasonCodes.NullableOperand)` döndürür. Arayüz bu gerekçeyi `reasons:NullableOperand` anahtarıyla çevirip gösterir. Örnek `Samples/UnsafeRefactoringExample.cs` içindedir; test `Operands_that_are_not_plain_bool_are_reported_but_not_fixed` (`bool? maybe` satırı).
- **Dosya:** `RefactorIQ.Languages.CSharp/Refactoring/Safety/BooleanExpressions.cs`, `RefactorIQ.Tests/Unit/Rules/RedundantBooleanComparisonTests.cs`
- **Sınıf / metot:** `BooleanExpressions.CheckPlainBoolean`, `RedundantBooleanComparisonTests.Operands_that_are_not_plain_bool_are_reported_but_not_fixed`

### S59. Kullanıcı tanımlı operatör ve örtük dönüşüm neden düzeltmeyi engelliyor?

- **Kısa sözlü cevap:** Çünkü o durumda `==` ya da `!` derleyicinin bildiği basit işlem değil, kullanıcının yazdığı bir metottur; içinde ne yaptığını bilemem. Karşılaştırmayı silmek o metodun çağrısını silmek demektir.
- **Ayrıntı:** `RedundantBooleanComparisonRule.Evaluate` önce karşılaştırmanın kendisine bakar: anlamsal model `==`'yi bir `MethodKind.UserDefinedOperator`'a bağladıysa `UserDefinedOperator` gerekçesiyle durur. Sonra `CheckPlainBoolean` işlenenin tipini denetler: tip `bool` değilse ve kullanıcı tanımlı bir dönüşüm varsa `ImplicitConversion`, yoksa `UserDefinedOperator` gerekçesi verir; tip `bool` olsa bile dönüşümün `IsIdentity` olması, yani araya hiçbir dönüşüm girmemesi gerekir. En son `IsBuiltInOperator`, operatörün `MethodKind.BuiltinOperator` olduğunu doğrular. `Negate` da `!x`'i yalnızca `!` yerleşik operatörse `x`'e indirir. Testteki `Flag` ve `Convertible` tipleri bu iki durumu örnekler.
- **Dosya:** `RefactorIQ.Languages.CSharp/Refactoring/RedundantBooleanComparisonRule.cs`, `RefactorIQ.Languages.CSharp/Refactoring/Safety/BooleanExpressions.cs`
- **Sınıf / metot:** `RedundantBooleanComparisonRule.Evaluate`, `BooleanExpressions.CheckPlainBoolean`, `BooleanExpressions.IsBuiltInOperator`

### S60. CallerArgumentExpression ve expression tree neden ayrıca denetleniyor?

- **Kısa sözlü cevap:** İkisinde de kodun **metni ya da şekli** program tarafından görülebilir bir veridir. Metni değiştirirsem, derlenen kod aynı olsa bile programın gördüğü değer değişir.
- **Ayrıntı:** `[CallerArgumentExpression("condition")]` ile işaretlenmiş bir parametre, çağıranın yazdığı argümanın kaynak metnini string olarak alır; `Check(flag == true)` çağrısında bu metin `"flag == true"`'dur, düzeltme onu `"flag"` yapar ve örneğin bir hata mesajı değişir. `SyntaxGuards.IsObservedByCallerArgumentExpression` bunu sözdizimi ağacıyla değil işlem ağacıyla (`IOperation`, `IArgumentOperation`) arar; böylece parantezli argüman, uzantı metodu alıcısı ve indeksleyici argümanı da yakalanır. Expression tree'de ise lambda derlenmiş kod değil, çalışma anında incelenen bir veri yapısıdır (örneğin EF Core onu SQL'e çevirir); şekli değişirse üretilen sorgu değişebilir. `SyntaxGuards.IsInsideExpressionTree`, lambda'nın dönüştürüldüğü tip `System.Linq.Expressions.Expression`'dan türüyorsa ya da düğüm bir LINQ sorgu ifadesinin içindeyse "evet" der; ikincisi bilerek temkinlidir. Testler: `Comparison_captured_by_CallerArgumentExpression_is_not_fixed`, `Comparison_captured_through_any_argument_shape_is_not_fixed`, `Comparison_inside_an_expression_tree_is_not_fixed`, `Comparison_inside_a_lambda_stored_as_LambdaExpression_is_not_fixed`.
- **Dosya:** `RefactorIQ.Languages.CSharp/Refactoring/Safety/SyntaxGuards.cs`, `RefactorIQ.Tests/Unit/Rules/RedundantBooleanComparisonTests.cs`
- **Sınıf / metot:** `SyntaxGuards.IsObservedByCallerArgumentExpression`, `SyntaxGuards.IsInsideExpressionTree`

### S61. Düzeltmeler neden içten dışa uygulanıyor ve neden her adımda yeni bir anlamsal model kuruluyor?

- **Kısa sözlü cevap:** Bulgular iç içe olabilir: bir `if-else`'in içinde `flag == true` olabilir. İçtekini önce düzeltirsem dıştaki kural sade hâli görür. Her düzeltme ağacı değiştirdiği için eski ağacın anlamsal modeli artık yanlış bilgi verir; bu yüzden her adım yeni ağacın kendi modeliyle denetlenir.
- **Ayrıntı:** `ApplyPass` önce seçilen her düğüme benzersiz bir `SyntaxAnnotation` ekler; işaret düğümle birlikte yeni ağaca taşınır, böylece konumlar kaysa bile hedef bulunur. Sıralama `Span.End`, sonra `Span.Length`, sonra kural kimliğidir; iç düğüm dıştakinden önce ya da aynı yerde biter ve daha kısadır. Her adımda `contextFactory.WithRoot`, derlemeyi `ReplaceSyntaxTree` ile günceller ve `CSharpAnalysisContext` yeni ağacın `SemanticModel`'ini alır; `ApplyStep` düğümün hâlâ kalıba uyup uymadığını (`IsMatch`) ve ön koşulları (`Evaluate`) bu modelle yeniden sorar. Önceki bir adım düğümü ortadan kaldırdıysa sonuç `NoLongerApplicable` olur. Test: `if (flag == true) { return true; } else { return false; }` tek geçişte, önce RF001 sonra RF002 ile `return flag;` olur.
- **Dosya:** `RefactorIQ.Languages.CSharp/Refactoring/CSharpRefactoringEngine.cs`, `RefactorIQ.Languages.CSharp/Analysis/CSharpAnalysisContextFactory.cs`
- **Sınıf / metot:** `CSharpRefactoringEngine.ApplyPass`, `CSharpAnalysisContextFactory.WithRoot`, `RefactoringEngineTests.Overlapping_fixes_are_applied_inner_first_in_one_pass`

### S62. Bir refactoring başarısız olursa ne olur?

- **Kısa sözlü cevap:** Yalnızca o adım geri alınır, nedeni kaydedilir ve diğer düzeltmeler devam eder. Sonuç bütün olarak doğrulanamazsa hiçbir değişiklik tutulmaz; veritabanına da hiçbir şey yazılmaz.
- **Ayrıntı:** Geri alma için ayrı bir "undo" kodu yoktur; Roslyn ağaçları değiştirilemez olduğu için başarısız adımda eski bağlam olduğu gibi kullanılmaya devam eder:

  ```csharp
  // Otherwise 'context' is simply not replaced: trees are immutable, so this is the rollback.
  ```

  Adımın sonucu `FixStatus.Rejected` ve bir gerekçe kodudur: `StructuralValidationFailed`, `SemanticMismatch` ya da `CompilationValidationFailed`. Bütün adımlar bitince tüm dosya derlenmiyorsa uygulanmış adımların hepsi `Rejected` sayılır ve kaynak değişmeden döner. Servis katmanında bağımsız doğrulama da başarısız olursa 409 döner ve hiçbir şey saklanmaz. Kayıt sırasında başka bir istek araya girdiyse `UnitOfWork` 409 `concurrency.conflict` verir ve transaction geri alınır. Arayüz reddedilen her düzeltmeyi gerekçesiyle gösterir. Bunu `BrokenRules.cs` içindeki kasıtlı bozuk kurallar test eder: her biri "güvenli" der ve zararlı bir değişiklik üretir.
- **Dosya:** `RefactorIQ.Languages.CSharp/Refactoring/CSharpRefactoringEngine.cs`, `RefactorIQ.Tests/Support/BrokenRules.cs`, `RefactorIQ.Tests/Unit/Engine/RefactoringEngineTests.cs`
- **Sınıf / metot:** `CSharpRefactoringEngine.ApplyPass`, `RefactoringEngineTests.Fix_that_changes_operator_grouping_is_rolled_back_as_a_structural_failure`, `RefactoringEngineTests.Fix_that_breaks_code_outside_the_rewritten_member_is_stopped_by_the_final_compilation_check`

### S63. Sabit nokta (fixed point) ve pas sınırı nedir?

- **Kısa sözlü cevap:** "Tümünü uygula", düzeltilecek güvenli bir şey kalmayana kadar turlar hâlinde çalışır; o durum sabit noktadır. Bir kural yanlışlıkla sonsuza kadar değişiklik üretirse diye tur sayısının bir üst sınırı vardır: `MaxFixedPointPasses`, varsayılan 10.
- **Ayrıntı:** Bir düzeltme yeni bir koku doğurabilir: `return !(flag == false);` ilk turda `return !(!flag);` olur, ikinci turda RF003 onu `return flag;` yapar. `RefactorCore` döngüsü her turda adayları yeniden bulur; uygulanacak güvenli aday yoksa ya da turda hiçbir şey uygulanmadıysa durur. Sınıra ulaşılırsa döngü kesilir ve `ReachedFixedPoint`, hâlâ güvenli aday kalıp kalmadığına göre belirlenir; arayüz bunu dürüstçe gösterir. Seçili düzeltmeler (`Targets` dolu) tek tur çalışır. Kullanıcıya gösterilen `Passes`, yalnızca değişiklik yapan turların sayısıdır (D20). Testler: `Fix_that_creates_a_new_smell_is_followed_up_in_the_next_pass`, `Pass_limit_stops_the_loop_and_reports_that_the_fixed_point_was_not_reached`, `Rule_that_never_converges_is_stopped_by_the_pass_limit`.
- **Dosya:** `RefactorIQ.Languages.CSharp/Refactoring/CSharpRefactoringEngine.cs`, `RefactorIQ.Common/Options/AnalysisOptions.cs`
- **Sınıf / metot:** `CSharpRefactoringEngine.RefactorCore`, `AnalysisOptions.MaxFixedPointPasses`

### S64. Determinizm nedir? Nasıl sağladın?

- **Kısa sözlü cevap:** Aynı girdinin her zaman, her makinede aynı çıktıyı vermesidir. Bulguları sabit bir sıraya diziyorum, motorda saat, GUID ya da rastgelelik kullanmıyorum ve dil sürümünü sabitliyorum.
- **Ayrıntı:** Determinizm (determinism) için: bulgular `(SpanStart, SpanLength, RuleId)` sırasına göre dizilir (`CSharpCodeAnalyzer.AnalyzeCore`); motor kuralları kimliğe göre sıralı tutar (`rules.OrderBy(rule => rule.Rule.Id, StringComparer.Ordinal)`), dolayısıyla DI kayıt sırası sonucu etkilemez; derleme hataları da konum ve kimliğe göre dizilir. Ayrıştırma `LanguageVersion.CSharp14` ile sabittir. Makine `tr-TR` kültüründe çalıştığı için metin işlemleri kültürden bağımsızdır (`InvariantCulture`, `StringComparison.Ordinal`); bunu `SourceRuleTests.Text_is_never_cased_with_the_machine_culture` denetler. Testler: `DeterminismTests` içindeki `Repeated_runs_give_identical_results`, `A_fresh_module_instance_gives_the_same_result`, `Machine_culture_does_not_change_the_result`, `Detector_registration_order_does_not_change_the_result`.
- **Dosya:** `RefactorIQ.Languages.CSharp/Analysis/CSharpCodeAnalyzer.cs`, `RefactorIQ.Languages.CSharp/Analysis/CSharpAnalysisContextFactory.cs`, `RefactorIQ.Tests/Unit/Engine/DeterminismTests.cs`
- **Sınıf / metot:** `CSharpCodeAnalyzer.AnalyzeCore`, `CSharpRefactoringEngine.FindCandidates`, `DeterminismTests.Detector_registration_order_does_not_change_the_result`

### S65. İdempotentlik (idempotence) nedir? Testle nasıl gösteriyorsun?

- **Kısa sözlü cevap:** Bir işlemi iki kez yapmanın bir kez yapmakla aynı sonucu vermesidir: `Refactor(Refactor(x)) == Refactor(x)`. "Tümünü uygula" sabit noktaya kadar çalıştığı için ikinci çalıştırmada düzeltilecek bir şey kalmaz; bunu birim, entegrasyon ve uçtan uca testlerle gösteriyorum.
- **Ayrıntı:** `RefactoringEngineTests.Second_run_changes_nothing` dört farklı girdi için motoru iki kez çalıştırır ve şunları doğrular: ilk çalıştırma değiştirmiştir, ikincisi değiştirmemiştir, ikincide hiç düzeltme denemesi yoktur, tur sayısı 0'dır ve iki çıktı birebir aynıdır. API düzeyinde `RefactoringApiTests.Applying_everything_twice_changes_nothing_the_second_time` ve `Refactored_code_analysed_again_has_no_automatic_fix_left` aynı şeyi gerçek PostgreSQL ile doğrular; Playwright'taki 8. senaryo da tarayıcıda dener. Dürüst sınır: pas sınırına sabit noktadan önce ulaşılırsa (`ReachedFixedPoint = false`) ikinci çalıştırma yine bir şey değiştirebilir; bu durum sonuçta açıkça raporlanır.
- **Dosya:** `RefactorIQ.Tests/Unit/Engine/RefactoringEngineTests.cs`, `RefactorIQ.Tests/Integration/RefactoringApiTests.cs`
- **Sınıf / metot:** `RefactoringEngineTests.Second_run_changes_nothing`, `RefactoringApiTests.Applying_everything_twice_changes_nothing_the_second_time`

### S66. İyimser eşzamanlılık (optimistic concurrency) nasıl çalışıyor? `xmin` ve önizleme özeti ne işe yarıyor?

- **Kısa sözlü cevap:** Kilit tutmuyorum; kaydederken "okuduğumdan beri satır değişti mi?" diye bakıyorum. PostgreSQL her güncellemede `xmin` sistem sütununu değiştirdiği için onu sürüm numarası olarak kullanıyorum. Ayrıca önizleme bir özet taşıyor; kullanıcı eski bir önizlemeyi onaylarsa uygulama reddediliyor.
- **Ayrıntı:** `Analysis.Version` (`uint`) `AnalysisConfiguration` içinde `IsRowVersion()` ile eşlenir ve migration'da `xid` tipinde `xmin` sütunu olarak görünür. EF Core `UPDATE`/`DELETE` cümlesine `WHERE xmin = <okunan değer>` ekler; satır değişmişse hiçbir satır etkilenmez, `DbUpdateConcurrencyException` oluşur ve `UnitOfWork` bunu 409 `concurrency.conflict`'e çevirir. İş başlamadan önce `OwnedAnalysisReader.EnsureVersion` istemcinin gönderdiği `ExpectedVersion`'ı da karşılaştırır (uygulama, geri alma ve silmede zorunlu). `ApplyAsync` analiz satırının `UpdatedAtUtc`'sini de günceller; böylece yalnızca alt satırlar (bulgular, öneriler) değişse bile sürüm denetimi devreye girer. Önizleme özeti `SourceText.Hash($"{analysis.Id}:{analysis.Version}:{outcome.RefactoredSource}")` ile üretilir; uygulama sırasında yeniden hesaplanan özet farklıysa 409 `refactoring.stale_preview` döner. Arayüzde `isStaleStateError` bu iki 409'u tanır ve analizi yeniden yükler.
- **Dosya:** `RefactorIQ.Data/Configurations/AnalysisConfiguration.cs`, `RefactorIQ.DataAccess/Concrete/UnitOfWork.cs`, `RefactorIQ.Business/Services/RefactoringService.cs`
- **Sınıf / metot:** `RefactoringService.ApplyAsync`, `OwnedAnalysisReader.EnsureVersion`, `RefactoringApiTests.Two_simultaneous_applies_cannot_both_win`, `RefactoringApiTests.Requests_based_on_an_old_version_or_an_old_preview_are_refused_and_change_nothing`

### S67. Uygulama neden istemcinin gönderdiği koda güvenmiyor da her şeyi `OriginalCode`'dan yeniden hesaplıyor?

- **Kısa sözlü cevap:** Çünkü istemciden gelen her şey değiştirilebilir. Saklanan durum yalnızca değişmez orijinal kod ve hangi önerilerin uygulandığıdır; sonuç her işlemde sunucuda bu ikisinden yeniden üretilir. Böylece ne sahte kod enjekte edilebilir ne de eskimiş konumlar kullanılır.
- **Ayrıntı:** `RefactorRequest` yalnızca `Mode`, `SmellIds`, `ExpectedVersion` ve `PreviewHash` taşır; kod alanı yoktur. `RefactorAsync` her zaman `new RefactoringRequest(analysis.OriginalCode, targets)` kurar. Seçilen bulgu numaraları `ResolveSelection` içinde bu analizin otomatik düzeltilebilir bulgularıyla eşleştirilir; başka bir analize ait ya da düzeltilemez bir numara 400 `refactoring.invalid_selection` alır. Konumlar her zaman orijinal koddaki `(RuleId, SpanStart, SpanLength)` üçlüsüdür, bu yüzden önceki düzeltmeler onları kaydıramaz. Geri alma da bu sayede basittir: son uygulama grubunun (`CurrentBatch`) önerileri "bekliyor" durumuna döner ve kalanlarla kod orijinalden yeniden üretilir. Test: `Code_sent_by_the_client_is_never_used`, gövdeye `refactoredCode`, `previewCode` ve `originalCode` alanları ekler; hiçbiri kullanılmaz (D7).
- **Dosya:** `RefactorIQ.Business/Services/RefactoringService.cs`, `RefactorIQ.Common/Dtos/RefactoringDtos.cs`, `RefactorIQ.Tests/Integration/RefactoringApiTests.cs`
- **Sınıf / metot:** `RefactoringService.RefactorAsync`, `RefactoringService.ResolveSelection`, `RefactoringService.UndoAsync`, `RefactoringApiTests.Code_sent_by_the_client_is_never_used`

### S68. Denetim kaydı isteğin DbContext'ini kullansaydı ne bozulurdu?

- **Kısa sözlü cevap:** İki şey. Başarısız işlemlerin kaydı kaybolurdu, çünkü iş geri alınınca kayıt da onunla gider. Daha kötüsü, denetim kaydını yazmak için çağrılan kaydetme, yarıda kalmış iş değişikliklerini de erkenden veritabanına yazardı ve "bir işlem = bir transaction" kuralı bozulurdu.
- **Ayrıntı:** S45'teki kararın gerekçesi budur. Scoped `RefactorDbContext`, isteğin bütün repository'lerince paylaşılır ve yalnızca `UnitOfWork.SaveChangesAsync` ile kaydedilir. `RefactoringService.ApplyAsync`, hesaplamadan önce `RefactoringRequested` kaydını yazar; ortak bağlam kullanılsaydı bu kayıt için yapılan kaydetme, o ana kadar değişmiş entity'leri de yazardı. Bu yüzden `AuditLogRepository`, `IDbContextFactory<RefactorDbContext>` ile kendi kısa ömürlü bağlamını açar, yalnızca `AuditLogs.Add` yapar ve hemen kaydeder; fabrika `DataServiceCollectionExtensions` içinde `AddDbContextFactory` ile kaydedilir. `AuditLogService.WriteAsync` ayrıca isteğin iptal belirtecini kullanmaz (`CancellationToken.None`) ve hata fırlatmaz. Bu istisna testte de açıkça yazılıdır: `Repositories_leave_saving_to_the_unit_of_work`, `AuditLogRepository.cs`'yi bilerek dışarıda bırakır.
- **Dosya:** `RefactorIQ.DataAccess/Concrete/AuditLogRepository.cs`, `RefactorIQ.Business/Services/AuditLogService.cs`, `RefactorIQ.Data/DataServiceCollectionExtensions.cs`
- **Sınıf / metot:** `AuditLogRepository.AppendAsync`, `AuditLogService.WriteAsync`, `SourceRuleTests.Repositories_leave_saving_to_the_unit_of_work`

### S69. Captive dependency nedir? `ValidateScopes` ne işe yarıyor?

- **Kısa sözlü cevap:** Uzun ömürlü bir servisin kısa ömürlü bir servisi yakalayıp tutmasıdır; örneğin Singleton bir sınıfın Scoped bir DbContext'i kurucusunda alması. O DbContext ilk isteğin bitişinde atılır ama Singleton onu kullanmaya devam eder. `ValidateScopes` ve `ValidateOnBuild` bu hatayı çalışma anında değil, uygulama açılırken yakalar.
- **Ayrıntı:** Tutsak bağımlılık (captive dependency) bizde olsaydı, örneğin `AnalysisRunner` (Singleton) `IAnalysisRepository` (Scoped) alsaydı, bütün istekler aynı, thread-safe olmayan ve çoktan atılmış bir DbContext'i paylaşırdı. `Program.cs` şunu yapar:

  ```csharp
  options.ValidateScopes = true;
  options.ValidateOnBuild = true;
  ```

  `ValidateOnBuild` bütün kayıtların kurulabildiğini açılışta denetler; `ValidateScopes`, Scoped bir servisin kök sağlayıcıdan ya da bir Singleton üzerinden çözülmesini reddeder. Bu yüzden ömür hatası olan uygulama hiç açılmaz. Kural: durum tutmayan dil modülü, `LanguageRegistry` ve `AnalysisRunner` Singleton; DbContext'e ve isteğe bağlı her şey Scoped. Testler: `ExtensibilityTests.Stateless_parts_are_singletons_and_everything_per_request_is_scoped` ve `The_real_container_can_build_every_controller`.
- **Dosya:** `RefactorIQ.WebApi/Program.cs`, `RefactorIQ.Tests/Architecture/ExtensibilityTests.cs`
- **Sınıf / metot:** `Program.cs` içindeki `UseDefaultServiceProvider(...)`, `ExtensibilityTests.The_real_container_can_build_every_controller`

### S70. Analiz sınırlayıcısı neden Business'ta? Neden ASP.NET Core'un hız sınırlayıcı (rate limiter) ara katmanını kullanmadın?

- **Kısa sözlü cevap:** Çünkü Roslyn'un bazı aşamaları iptal isteğini dinlemiyor. Ara katman sınırlayıcı, istek zaman aşımına uğrayınca yuvayı boşaltır ama arkadaki iş bir işlemci çekirdeğini meşgul etmeye devam eder; böyle işler birikip sunucuyu kilitleyebilir. `AnalysisRunner` yuvayı ancak iş gerçekten bittiğinde bırakır.
- **Ayrıntı:** `AnalysisRunner` bir `SemaphoreSlim` tutar (`MaxConcurrentAnalyses`, varsayılan 4). Yuva yoksa beklemeden 429 `analysis.busy` verir:

  ```csharp
  if (!await _slots.WaitAsync(TimeSpan.Zero, cancellationToken))
  ```

  İş `Task.Run` ile çalışır ve yuva `finally` bloğunda, iş gerçekten bitince bırakılır. İstek iptali ile süre sınırı (`AnalysisTimeoutSeconds`, varsayılan 15) birleştirilmiş bir iptal belirteciyle işe verilir; iş iptali dinlemese bile cevap en geç süre sınırı artı 2 saniyede 408 `analysis.timeout` olarak döner. Singleton'dır çünkü yuvaları bütün istekler paylaşmalıdır. Business'tadır çünkü "güvenilmeyen girdiyi sınırlı kaynakla işle" bir iş kuralıdır ve her analizör, refactorer ve doğrulayıcı çağrısı bu kapıdan geçer (D19). Test: `AnalysisRunnerTests.Work_that_ignores_cancellation_times_out_but_keeps_its_slot_until_it_really_ends`.
- **Dosya:** `RefactorIQ.Business/Services/AnalysisRunner.cs`, `RefactorIQ.Business/Interfaces/IAnalysisRunner.cs`, `RefactorIQ.Tests/Unit/Business/AnalysisRunnerTests.cs`
- **Sınıf / metot:** `AnalysisRunner.RunAsync`, `AnalysisRunnerTests.Refuses_immediately_when_every_slot_is_busy`

### S71. `LargeStackRunner` ve `SourceNestingGuard` neden var?

- **Kısa sözlü cevap:** Roslyn'un ayrıştırıcısı özyinelemelidir (recursive). Çok derin iç içe parantez gibi kötü niyetli bir girdi yığını (stack) taşırabilir; `StackOverflowException` yakalanamaz ve bütün süreci öldürür. Bunu üç katmanlı bir savunmayla önlüyorum.
- **Ayrıntı:** (1) `SourceNestingGuard.EnsureWithinLimit`, Roslyn metni görmeden önce normal, köşeli ve süslü parantezlerin ve `<`/`>` işaretlerinin derinliğini basit bir karakter sayımıyla ölçer; sınır `MaxBracketNesting = 500`'dür, aşılırsa 422 `analysis.too_complex`. Bilerek ayrıştırıcı değildir: ucuz olmalı, kendisi özyineleme yapmamalı. (2) `LargeStackRunner.Run`, her Roslyn çağrısını 256 MB yığınlı ayrı bir thread'de çalıştırır (`private const int StackSizeBytes = 256 * 1024 * 1024;`); bellek yalnızca ayrılır, kullanıldıkça işlenir. Roslyn'un kendi koruması `InsufficientExecutionStackException` fırlatırsa bu da `SourceTooComplexException`'a çevrilir. (3) Ayrıştırmadan sonra `CSharpAnalysisContextFactory.EnsureWithinDepthLimit`, ağaç derinliğini açık bir yığınla (özyinelemesiz) ölçer; sınır `MaxSyntaxDepth = 250`. Sayılar ölçümle seçildi (D18). Test: `Input_that_would_overflow_the_parser_stack_is_rejected_without_crashing`.
- **Dosya:** `RefactorIQ.Languages.CSharp/Analysis/LargeStackRunner.cs`, `RefactorIQ.Languages.CSharp/Analysis/SourceNestingGuard.cs`, `RefactorIQ.Languages.CSharp/Analysis/CSharpAnalysisContextFactory.cs`
- **Sınıf / metot:** `LargeStackRunner.Run`, `SourceNestingGuard.EnsureWithinLimit`, `CSharpAnalysisContextFactory.Create`

### S72. PostgreSQL'de en az yetki ilkesini nasıl uyguladın? `--migrate` modu nedir?

- **Kısa sözlü cevap:** Üç ayrı rol var: şemayı yalnızca `refactoriq_migrator` değiştirebilir, uygulama çalışırken yalnızca veri okuyup yazabilen `refactoriq_app` ile bağlanır, testler de yalnızca kendi veritabanına erişebilen `refactoriq_test` ile çalışır. Hiçbiri süper kullanıcı değildir.
- **Ayrıntı:** En az yetki (least privilege) ilkesi `Scripts/sql/02-main-database-privileges.sql` içinde görülür: şemanın sahibi migrator'dır, `PUBLIC`'in şema hakları geri alınır ve app rolüne yalnızca `SELECT, INSERT, UPDATE, DELETE` ile dizi (sequence) kullanımı verilir. Migration'ları uygulayan ayrı bir başlatma modu vardır: `Program.cs` `--migrate` argümanını görürse `StartupTasks.MigrateAsync` çağrılır; bu metot `ConnectionStrings:Migrator` ile bağlanır, migration'ları uygular ve süreç çıkar. Normal açılışta `PrepareDatabaseAsync` yalnızca bekleyen migration var mı diye bakar, varsa çalışmayı reddeder. Yani çalışan uygulama hiçbir zaman şema değiştirme (DDL) hakkı taşımaz (D23). Gerçek kümede doğrulayan testler: `Application_role_cannot_change_the_schema`, `Runtime_and_test_roles_are_not_superusers`, `Test_role_cannot_connect_to_the_application_database`, `Application_role_cannot_connect_to_the_test_database`.
- **Dosya:** `Scripts/sql/02-main-database-privileges.sql`, `RefactorIQ.WebApi/Infrastructure/StartupTasks.cs`, `RefactorIQ.Tests/Integration/DatabaseRoleTests.cs`
- **Sınıf / metot:** `StartupTasks.MigrateAsync`, `StartupTasks.PrepareDatabaseAsync`, `DatabaseRoleTests.Application_role_cannot_change_the_schema`

### S73. Mimari testler assembly referanslarını nasıl denetliyor?

- **Kısa sözlü cevap:** Her katmanın derlenmiş DLL'ini alıp içinde kayıtlı referansları okuyor ve yasak listesiyle karşılaştırıyor. Yani `.csproj` dosyasına ya da `using` satırına değil, derleyicinin gerçekten ürettiği çıktıya bakıyor.
- **Ayrıntı:** `LayerDependencyTests`, her katmanı içindeki bilinen bir tip üzerinden bulur (örneğin `typeof(ILanguageRegistry).Assembly` Business'tır) ve referansları şu satırla okur: `assembly.GetReferencedAssemblies().Select(reference => reference.Name!).ToList();`. `ForbiddenReferences` tablosu her katman için yasak önekleri tutar; örneğin Business için `RefactorIQ.Data`, `Microsoft.CodeAnalysis`, `Microsoft.EntityFrameworkCore`, `Npgsql`, `Microsoft.AspNetCore`. `Project_references_form_the_agreed_chain_without_cycles` WebApi dışındaki her katmanın hangi RefactorIQ projelerine bağlı olduğunu birebir karşılaştırır, böylece döngü oluşamaz. Diğer testler yansıma (reflection) kullanır: controller kurucularının parametreleri yalnızca `RefactorIQ.Business.Interfaces` arayüzleri olmalı, controller'lar entity alıp döndürmemeli, DTO'larda entity ve `PasswordHash` olmamalı, generic repository yedi metotlu kalmalı.
- **Dosya:** `RefactorIQ.Tests/Architecture/LayerDependencyTests.cs`
- **Sınıf / metot:** `LayerDependencyTests.Layer_does_not_reference_what_it_must_not_know`, `LayerDependencyTests.Project_references_form_the_agreed_chain_without_cycles`, `LayerDependencyTests.ReferencesOf`

### S74. LSP'nin gerçekten sağlandığını `FakeLanguageProvider` ile nasıl gösterirsin?

- **Kısa sözlü cevap:** `FakeLanguageProvider` Roslyn kullanmayan, satırlarda "TODO" arayan uydurma bir dildir. Gerçek uygulamaya `ILanguageProvider` olarak takıldığında kayıt, analiz, saklama, önizleme ve dosya uzantısı denetimi hiçbir değişiklik olmadan çalışıyor. Çağıran kod hangi sağlayıcıyla konuştuğunu fark etmiyorsa Liskov ilkesi sağlanmış demektir.
- **Ayrıntı:** S31 ilkeyi anlatır; burada kanıtın nasıl kurulduğu önemlidir. `A_new_language_works_end_to_end_after_one_registration` testi gerçek `Program.cs`'i başlatır ve tek fark olarak `services.AddSingleton<ILanguageProvider, FakeLanguageProvider>()` ekler. Sonra HTTP üzerinden `/api/languages`, `/api/rules?language=fake`, `POST /api/analyses` ve önizleme çağrılır; `.cs` uzantılı dosya adı bu dil için 400 `analysis.invalid_file_name` alır, çünkü uzantılar da sağlayıcıdan gelir. Kayıt aynı `Analyses` tablosuna `Language = "fake"` ile yazılır. Sözleşmeyi bozan bir sağlayıcı örneğin "desteklemiyorum" diye `NotSupportedException` fırlatan bir `Refactorer` olurdu; `FakeLanguageProvider` bunun yerine "değişiklik yok" anlamına gelen geçerli bir `RefactoringOutcome` döndürür (`Changed: false`).
- **Dosya:** `RefactorIQ.Tests/Support/FakeLanguageProvider.cs`, `RefactorIQ.Tests/Architecture/ExtensibilityTests.cs`
- **Sınıf / metot:** `FakeLanguageProvider.Refactor`, `ExtensibilityTests.A_new_language_works_end_to_end_after_one_registration`

### S75. Business, WebApi'ye referans vermiyor. O hâlde giriş yapan kullanıcı için JWT'yi nasıl üretiyor?

- **Kısa sözlü cevap:** Üretmiyor; yalnızca "bana bir token ver" diyor. `ITokenService` arayüzü Business'ta tanımlı, gerçekleştirimi `JwtTokenService` WebApi'de. Bağımlılık yönü tersine dönmüş durumda: alt katman (WebApi'deki altyapı) üst katmanın sözleşmesine uyuyor.
- **Ayrıntı:** Bağımlılıkların tersine çevrilmesinin en net örneği budur (S33'ün devamı). `AuthService`, kurucusunda `ITokenService` alır ve token'ı ondan ister; JWT kütüphanesini, imzalama anahtarını ya da HTTP'yi tanımaz. JWT bir taşıma (transport) ayrıntısı olduğu için gerçekleştirim WebApi'dedir ve `Program.cs` bunu `builder.Services.AddSingleton<ITokenService, JwtTokenService>();` ile bağlar. Bir ayrıntı daha: `CreateToken` parametre olarak `User` entity'sini değil `UserDto`'yu alır (D28); böylece parola özeti taşıyan entity Business'tan, token servisine doğru bile çıkmaz. Aynı desen `ICurrentUser` / `HttpCurrentUser` için de geçerlidir.
- **Dosya:** `RefactorIQ.Business/Interfaces/ITokenService.cs`, `RefactorIQ.WebApi/Infrastructure/JwtTokenService.cs`, `RefactorIQ.Business/Services/AuthService.cs`
- **Sınıf / metot:** `ITokenService.CreateToken(UserDto user)`, `JwtTokenService.CreateToken`

### S76. Java desteği eklemek isteseydin neyi değiştirmen gerekirdi?

- **Kısa sözlü cevap:** Business, DataAccess, Data ve veritabanı şeması değişmez. Yeni bir `RefactorIQ.Languages.Java` projesi yazarım, `ILanguageProvider`'ı gerçekleştiririm ve `Program.cs`'e bir satır eklerim. Asıl iş, Java'yı ayrıştıracak bir kütüphane bulup kuralları ve güvenlik denetimlerini o dil için yeniden yazmaktır.
- **Ayrıntı:** Adımlar: (1) Yalnızca `RefactorIQ.Common`'a referans veren yeni proje. (2) `ILanguageProvider`: `LanguageDescriptor` (kimlik, görünen ad, Monaco editör dil kimliği, dosya uzantıları), kurallar, örnekler ve `ICodeAnalyzer`, `ICodeRefactorer`, `ICodeValidator` gerçekleştirimleri. Roslyn yalnızca C# ve VB içindir, Java için başka bir ayrıştırıcı gerekir. (3) `builder.Services.AddCSharpLanguage();` satırının yanına bir `AddJavaLanguage()`. (4) Arayüzde `rules.json` dosyalarına yeni kural metinleri. Değişmeyenler: `LanguageRegistry` sağlayıcıyı kimliğiyle bulur, `Analysis.Language` sütunu dili düz veri olarak saklar, arayüz dilleri ve editör kimliğini `GET /api/languages`'den okur. Dikkat edilmesi gereken: `LargeStackRunner` ve `SourceNestingGuard` C# modülüne özeldir (`internal`); Java modülü kendi kaynak korumalarını getirmelidir, `AnalysisRunner` ise her dil için zaten devrededir. Bugün yalnızca C# vardır ve başka dil için yer tutucu bulunmaz.
- **Dosya:** `RefactorIQ.Common/Analysis/Contracts.cs`, `RefactorIQ.WebApi/Program.cs`, `docs/ARCHITECTURE.md` (bölüm 6)
- **Sınıf / metot:** `ILanguageProvider`, `LanguageRegistry.GetRequired`, `ExtensibilityTests.A_new_language_works_end_to_end_after_one_registration`

### S77. Uygulamanın en önemli sınıfı hangisidir?

- **Kısa sözlü cevap:** `CSharpRefactoringEngine`. Projenin asıl iddiası "güvenli, deterministik ve idempotent refactoring"dir ve bu üç özelliğin hepsi bu sınıfta somutlaşır: sabit sıralama, tek tek doğrulanan adımlar, geri alma ve sabit nokta döngüsü.
- **Ayrıntı:** Motor yalnızca `IRefactoringRule` soyutlamasını tanır; yeni bir kural onu değiştirmeden eklenir. Kodun çalıştırılmadığı, yalnızca Roslyn tanılarıyla doğrulandığı yer de burasıdır. Onu kullanan tarafta en önemli sınıf `RefactoringService`'tir: sahiplik ve sürüm denetimini, önizleme özetini, bağımsız son doğrulamayı ve tek transaction'la kaydetmeyi yönetir. Hoca "katmanlar açısından" sorarsa: `CodeAnalysisService` ana kullanım senaryosunun, `OwnedAnalysisReader` ise güvenlik kuralının tek sahibidir.
- **Dosya:** `RefactorIQ.Languages.CSharp/Refactoring/CSharpRefactoringEngine.cs`, `RefactorIQ.Business/Services/RefactoringService.cs`
- **Sınıf / metot:** `CSharpRefactoringEngine.RefactorCore`, `RefactoringService.ApplyAsync`

### S78. Uygulamanın sınırlamaları nelerdir?

- **Kısa sözlü cevap:** Tek bir C# dosyasını analiz ediyor, dış paketleri çözmüyor, on iki kuraldan sekizini otomatik düzeltiyor (dördü yalnızca öneri veriyor) ve yalnızca localhost'ta çalışıyor. En önemlisi: davranış eşdeğerliği kanıtlanmıyor, ön koşullar ve anlamsal karşılaştırmayla denetleniyor.
- **Ayrıntı:** Bilinen diğer sınırlar: iptal edilemeyen derleyici işi yuvayı yeniden başlatmaya kadar tutabilir; JWT sunucu tarafında iptal edilemez; bulgu sayısı 2 000 ile sınırlıdır ve bu kesinti arayüzde gösterilmez; takma ad (aliasing) ve demet (tuple) adı durumları anlamsal karşılaştırmanın dışında kalır; bazı şekiller düzeltilebilir diye sunulup motorca reddedilir; geçmiş araması yalnızca ASCII harflerde büyük/küçük harf duyarsızdır; yüklenen dosya UTF-8 olmalıdır; analiz edilmemiş taslak sayfadan çıkınca kaybolur. Her birinin dürüst cevabı aşağıdaki "Tuzak sorular" bölümündedir; tam liste `docs/ARCHITECTURE.md` bölüm 7 ve [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md) içindedir.
- **Dosya:** `docs/ARCHITECTURE.md` (bölüm 7 "Current limits")
- **Sınıf / metot:** `AnalysisOptions` (sınır değerleri), `AnalysisResult.Truncated`

### S79. Bu projeyi ticari bir ürüne nasıl dönüştürebilirsin?

- **Kısa sözlü cevap:** Mimari buna hazır, ama bugünkü sürüm yerel, tek kullanıcılı bir araçtır. Ticari ürün için önce sınırlamaları kapatmak gerekir: analizi öldürülebilir ayrı bir süreçte çalıştırmak, token iptali, çok dosyalı analiz ve gerçek bir sunucu kurulumu.
- **Ayrıntı:** Bunlar **bugün yapılmamış** işlerdir, yalnızca yol haritasıdır: (1) İptal edilemeyen Roslyn işini ayrı bir işçi sürecinde çalıştırıp süre dolunca o süreci sonlandırmak (bugün `AnalysisRunner` yuvayı iş bitene kadar tutar). (2) Yenileme token'ları ve sunucu tarafında oturum iptali. (3) Çözüm (solution) düzeyinde, birden çok dosyalı ve NuGet referanslı analiz. (4) HTTPS, gerçek bir dağıtım ortamı ve gizli anahtar yönetimi. (5) Yeni kurallar ve yeni diller; ikisi de mimaride tek sınıf ve tek kayıtla eklenebilir (S52, S76). Ürünleşmeyi kolaylaştıran mevcut temeller: katmanlı yapı ve mimari testler, dilden bağımsız backend, rol ayrımı, denetim kaydı, ProblemDetails hata biçimi ve tek komutla test.
- **Dosya:** `docs/ARCHITECTURE.md` (bölüm 6 ve 7)
- **Sınıf / metot:** `AnalysisRunner`, `ILanguageProvider`

### S80. Hocanın GitHub örneğinden hangi kavramları kullandın?

- **Kısa sözlü cevap:** Kavramları aldım, kodu kopyalamadım. `Interfaces` / `Concrete` ayrımı, generic repository, açık generic DI kaydı, kurucu enjeksiyonu, DbContext ve DbSet, entity'lerin ortak projede durması, LINQ ve async/await, Swagger. Bazı yerlerde ders notlarındaki ilkeler gereği bilerek farklı yaptım.
- **Ayrıntı:** Farklı yapılanlar ve nedenleri: controller doğrudan repository çağırmaz, arada Business katmanı vardır; entity'ler API'ye çıkmaz, DTO'ya çevrilir; parola düz metin değil `PasswordHasher<User>` özetiyle saklanır; generic repository yedi metoda indirildi ve `DeleteAll` yok; repository'ler kaydetmez, `IUnitOfWork` kaydeder; veritabanı SQL Server değil PostgreSQL'dir; eşleme attribute yerine Fluent API ile yapılır. Hepsinin dosya karşılıkları ve hangi testle korunduğu [14_TEACHER_COMPARISON.md](14_TEACHER_COMPARISON.md) içindedir.
- **Dosya:** `RefactorIQ.DataAccess/DataAccessServiceCollectionExtensions.cs`, `RefactorIQ.DataAccess/Interfaces/IGenericRepository.cs`
- **Sınıf / metot:** `DataAccessServiceCollectionExtensions.AddDataAccess`, `IGenericRepository<TEntity>`

---

## Hoca koda işaret ederse

Bu bölümde hoca bir dosyayı açıp bir satırı gösterir. Önce satırı yüksek sesle oku, sonra "ne", "neden" ve "nerede kanıtlanıyor" sırasıyla anlat.

### K1. Açık generic repository kaydı

**Hoca şu dosyayı açıp şunu sorarsa:** `RefactorIQ.DataAccess/DataAccessServiceCollectionExtensions.cs` — "Bu satır ne demek?"

```csharp
services.AddScoped(typeof(IGenericRepository<>), typeof(GenericRepository<>));
```

**Söylenecek:** Bu açık generic (open generic) kayıttır: `IGenericRepository<Herhangi>` istendiğinde kap `GenericRepository<Herhangi>` üretir, her entity için ayrı satır yazmam gerekmez. `typeof` kullanılır çünkü `<>` içi boş bir tip, generic metot parametresi olarak yazılamaz. Ömrü Scoped'dur, çünkü repository isteğin DbContext'ini kullanır. Servisler ise genellikle bundan türeyen özel arayüzleri alır (`IAnalysisRepository` gibi); açık kayıt, özel sorgusu olmayan bir entity için ayrı sınıf yazmayı gereksiz kılar.

### K2. `[Authorize(Roles = ...)]`

**Hoca şu dosyayı açıp şunu sorarsa:** `RefactorIQ.WebApi/Controllers/AdminLogsController.cs` — "Bunu kim denetliyor?"

```csharp
[Authorize(Roles = nameof(UserRole.Admin))]
```

**Söylenecek:** Bu öznitelik, controller'daki her action için "giriş yapmış ve rolü Admin olan kullanıcı" şartını koyar; denetimi ASP.NET Core'un yetkilendirme ara katmanı, token içindeki `role` talebine (claim) bakarak yapar. `nameof(UserRole.Admin)` metni enum'dan aldığı için yazım hatası olamaz. Rolü olmayan kullanıcı 403 ve `auth.forbidden` alır; bunu `Program.cs` içindeki `OnForbidden` olayı ProblemDetails biçiminde yazar. Arayüzdeki `RequireRole` yalnızca menüyü gizler, güvenlik sunucudadır; test: `AdminAndAuditTests.Audit_log_is_for_administrators_only`.

### K3. Bir detector'ın `Detect` metodu

**Hoca şu dosyayı açıp şunu sorarsa:** `RefactorIQ.Languages.CSharp/Detectors/LongMethodDetector.cs` — "Bu metot adım adım ne yapıyor?"

**Söylenecek:** `Detect`, ortak analiz bağlamındaki ağacın bütün düğümlerini dolaşır ve `MethodLikeDeclaration.TryCreate` ile gövdesi olan metot benzeri bildirimleri seçer. `CountMeaningfulLines`, yalnızca süslü parantez olmayan bir token içeren satırları sayar; boş, yalnızca yorum ya da yalnızca süslü parantez olan satırlar sayılmaz. Sayı `_limit`'i aşarsa bir `DetectedSmell` eklenir; sınır kurucuda `IOptions<AnalysisOptions>`'tan okunur, koda gömülü değildir. Sonuç `FixDecision.Manual`'dır, çünkü uzun bir metodu nereden böleceğine araç karar veremez. Metot bağlamı değiştirmez, yan etkisi yoktur ve her döngüde iptal belirtecini denetler; `ICodeSmellDetector` sözleşmesi budur.

### K4. `UnitOfWork.SaveChangesAsync` içindeki `catch` blokları

**Hoca şu dosyayı açıp şunu sorarsa:** `RefactorIQ.DataAccess/Concrete/UnitOfWork.cs` — "Neden iki ayrı catch var?"

```csharp
catch (DbUpdateConcurrencyException)
```

```csharp
catch (DbUpdateException exception) when (exception.InnerException is DbException { SqlState: UniqueViolationSqlState })
```

**Söylenecek:** İlki, `xmin` sürüm denetimi tuttuğunda yani başka bir istek satırı önce değiştirdiğinde oluşur; ikincisi, iki istek aynı benzersiz değeri (örneğin aynı kullanıcı adını) aynı anda eklemeye çalıştığında PostgreSQL'in `23505` hata kodundan anlaşılır. İkisi de `ConcurrencyConflictException`'a, yani 409 `concurrency.conflict`'e çevrilir. SQL durum kodu Npgsql tipi yerine ADO.NET'in ortak `DbException` sınıfından okunur; böylece DataAccess Npgsql'e referans vermez. Diğer hatalar yakalanmaz, genel hata işleyicisine gider; `SaveChanges` zaten tek transaction olduğu için hata durumunda hiçbir şey yazılmaz.

### K5. `xmin` satır sürümü yapılandırması

**Hoca şu dosyayı açıp şunu sorarsa:** `RefactorIQ.Data/Configurations/AnalysisConfiguration.cs` — "`IsRowVersion` ne işe yarıyor?"

```csharp
builder.Property(analysis => analysis.Version).IsRowVersion();
```

**Söylenecek:** `Analysis.Version` bir `uint`'tir ve Npgsql sağlayıcısı bunu PostgreSQL'in `xmin` sistem sütununa eşler; migration'da `xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),` satırı olarak görünür. PostgreSQL bu değeri her güncellemede kendisi değiştirir, uygulama elle artırmaz. EF Core güncelleme ve silmeye `WHERE xmin = <okunan değer>` ekler; arada değişiklik olduysa hiçbir satır etkilenmez ve `UnitOfWork` 409 döndürür. Bu iyimser eşzamanlılıktır: kilit tutulmaz, çakışma kaydetme anında yakalanır.

### K6. Bir kuralın `Evaluate` metodu

**Hoca şu dosyayı açıp şunu sorarsa:** `RefactorIQ.Languages.CSharp/Refactoring/RedundantBooleanComparisonRule.cs` — "`IsMatch` varken `Evaluate` neden ayrı?"

```csharp
if (model.GetSymbolInfo(binary, cancellationToken).Symbol is IMethodSymbol { MethodKind: MethodKind.UserDefinedOperator })
```

**Söylenecek:** `IsMatch` yalnızca şekle bakar: "bu bir `==`/`!=` mi ve tam bir tarafı `true`/`false` mı?" `Evaluate` ise anlama bakar ve anlamsal model ister: kullanıcı tanımlı operatör, `dynamic`, `bool?`, örtük dönüşüm, ifadenin içinde yorum veya önişlemci yönergesi, expression tree ve `[CallerArgumentExpression]` durumlarını sırayla denetler. İlk başarısız denetim nedenini taşıyan bir `FixDecision.Unsafe(...)` döndürür; hepsi geçerse `FixDecision.Safe`. Bu ayrım sayesinde bulgu her durumda raporlanır, ama düzeltme yalnızca güvenli olduğu doğrulanınca sunulur. Motor aynı metodu her adımdan önce güncel ağacın modeliyle yeniden çağırır.

### K7. `AddSingleton` ile `AddScoped` satırları yan yana

**Hoca şu dosyayı açıp şunu sorarsa:** `RefactorIQ.Business/BusinessServiceCollectionExtensions.cs` — "Neden bazıları Singleton bazıları Scoped?"

```csharp
services.AddSingleton<IAnalysisRunner, AnalysisRunner>();
```

```csharp
services.AddScoped<ICodeAnalysisService, CodeAnalysisService>();
```

**Söylenecek:** Singleton olanlar durum tutmaz ya da tuttuğu durum herkes için ortak olmalıdır: `AnalysisRunner`'ın yuvaları bütün isteklerce paylaşılmazsa eşzamanlılık sınırı işe yaramaz. `LanguageRegistry` ve `PasswordHasher<User>` da durum tutmaz. Scoped olanlar isteğe aittir: `CodeAnalysisService`, isteğin repository'lerini, DbContext'ini ve o anki kullanıcıyı kullanır. Singleton'ın Scoped bir servisi yakalaması (captive dependency) açılışta `ValidateScopes` ile engellenir (S69).

### K8. `Program.cs` içindeki varsayılan (fallback) yetkilendirme politikası

**Hoca şu dosyayı açıp şunu sorarsa:** `RefactorIQ.WebApi/Program.cs` — "Controller'larda `[Authorize]` yokken uç noktalar nasıl korunuyor?"

```csharp
builder.Services.AddAuthorizationBuilder()
    .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());
```

**Söylenecek:** Varsayılan politika (fallback policy), üzerinde hiçbir yetkilendirme özniteliği olmayan her uç noktaya uygulanır ve giriş yapmış kullanıcı ister. Bu "varsayılan olarak güvenli" (secure by default) yaklaşımdır: yeni eklenen bir uç nokta unutulsa bile korumalıdır. Açık olması gerekenler bunu bilerek ve açıkça söyler: `register` ve `login` üzerinde `[AllowAnonymous]`, `/health` ve SPA'ya dönen yedek rota için `.AllowAnonymous()` vardır. Test: `AuthApiTests.Every_endpoint_requires_authentication`.

### K9. Bir Fluent API yapılandırma sınıfı

**Hoca şu dosyayı açıp şunu sorarsa:** `RefactorIQ.Data/Configurations/UserConfiguration.cs` — "Bu sınıfı kim çağırıyor, neden entity'de attribute yok?"

```csharp
builder.HasIndex(user => user.NormalizedUserName).IsUnique();
```

**Söylenecek:** Sınıf `IEntityTypeConfiguration<User>`'ı gerçekleştirir; `RefactorDbContext.OnModelCreating` içindeki `ApplyConfigurationsFromAssembly` onu otomatik bulur. Tablo adı, sütun uzunlukları, rolün metin olarak saklanması (`HasConversion<string>()`), `CK_Users_Role` kontrol kısıtı ve benzersiz indeksler burada tanımlıdır. Entity'de attribute olmamasının nedeni, `User` sınıfının Common'da durması ve Common'ın EF Core'a referans vermemesidir. Benzersizlik veritabanında uygulandığı için aynı anda yapılan iki kayıttan biri `23505` hatası alır ve `UnitOfWork` bunu 409'a çevirir.

### K10. `InitialCreate` migration'ı

**Hoca şu dosyayı açıp şunu sorarsa:** `RefactorIQ.Data/Migrations/20261213010107_InitialCreate.cs` — "Bunu sen mi yazdın, nasıl uygulanıyor?"

**Söylenecek:** Elle yazılmadı; Fluent yapılandırmalardan `dotnet ef migrations add InitialCreate` komutuyla üretildi ve depoya eklendi. `Up` beş tabloyu, yabancı anahtarları, indeksleri ve kısıtları kurar; `Down` hepsini ters sırayla kaldırır. Yanındaki `.Designer.cs` ve `RefactorDbContextModelSnapshot.cs`, EF Core'un bir sonraki migration'da farkı hesaplaması içindir. Uygulama sırasında migrator rolü kullanılır: `Scripts\Start.ps1` API'yi `--migrate` ile çalıştırır; normal açılış yalnızca eksik migration var mı diye bakar. Uygulanmış bir migration düzenlenmez; şema değişikliği yeni bir migration ile yapılır.

### K11. `RefactorIQ.Presentation/src/api/http.ts`

**Hoca şu dosyayı açıp şunu sorarsa:** "Arayüz API ile nasıl konuşuyor?"

```ts
const sessionEnded = response.status === 401 && Boolean(token);
```

**Söylenecek:** Bu dosya `fetch()`'i çağıran tek yerdir. `send` fonksiyonu oturumdaki token'ı `Authorization: Bearer ...` başlığı olarak ekler, gövdeyi JSON'a çevirir ve başarısız her cevabı sabit bir `code` taşıyan `ApiError`'a dönüştürür; sunucu kod göndermediyse `fallbackCode` durum koduna göre bir istemci kodu seçer. Token taşıyan bir istek 401 alırsa oturum bitmiş sayılır ve `AuthProvider`'ın kaydettiği işleyici kullanıcıyı çıkarır. `isStaleStateError`, iki eskimiş durum 409'unu (`concurrency.conflict`, `refactoring.stale_preview`) tanır.

### K12. Bir mimari test

**Hoca şu dosyayı açıp şunu sorarsa:** `RefactorIQ.Tests/Architecture/LayerDependencyTests.cs` — "Bu test neyi kanıtlıyor?"

```csharp
assembly.GetReferencedAssemblies().Select(reference => reference.Name!).ToList();
```

**Söylenecek:** Test, katmanların derlenmiş DLL'lerindeki referansları okur ve `ForbiddenReferences` tablosundaki yasak öneklerle karşılaştırır. Örneğin Business, `Microsoft.EntityFrameworkCore`'a ya da `Microsoft.CodeAnalysis`'e referans verirse `Layer_does_not_reference_what_it_must_not_know` kırılır. Böylece "katmanlar yalnızca klasör adı değil" iddiası her test çalıştırmasında yeniden doğrulanır. Aynı dosyada controller kurucularının yalnızca Business arayüzleri aldığı ve DTO'larda `PasswordHash` bulunmadığı da denetlenir (S73).

### K13. Bir servisin birincil kurucu (primary constructor) yazımı

**Hoca şu dosyayı açıp şunu sorarsa:** `RefactorIQ.Business/Services/CodeAnalysisService.cs` — "Kurucu nerede, alanlar nerede?"

```csharp
public class CodeAnalysisService(
    ILanguageRegistry languages,
    IAnalysisRunner runner,
    IAnalysisRepository analyses,
    IUnitOfWork unitOfWork,
    IAuditLogService audit,
    ICurrentUser currentUser,
    IOptions<AnalysisOptions> options) : ICodeAnalysisService
```

**Söylenecek:** Bu C# 12 ile gelen birincil kurucu yazımıdır: parametreler sınıf adının yanında yazılır ve sınıfın bütün üyelerinden kullanılabilir. Eski yazımdaki "kurucu + `private readonly` alan + atama" üçlüsünün kısa hâlidir; DI kabı için hiçbir fark yoktur, yine kurucu enjeksiyonudur. Bir fark var: parametreler `readonly` alan değildir; projede yeniden atanmazlar. Yalnızca bir kez hesaplanması gereken değer ayrı alana alınır: `private readonly int _maxSourceLength = options.Value.MaxSourceLength;`. Parametrelerin hepsi arayüzdür; `Business_services_receive_abstractions_never_concrete_repositories_or_a_db_context` testi bunu denetler.

### K14. `AnalysisMapper`

**Hoca şu dosyayı açıp şunu sorarsa:** `RefactorIQ.Business/Mapping/AnalysisMapper.cs` — "Neden AutoMapper kullanmadın, bu sınıf neden static?"

```csharp
CanUndo: analysis.CurrentBatch > 0,
```

**Söylenecek:** Eşleme elle yazıldı çünkü açık ve açıklanabilir; hangi alanın dışarı çıktığı tek bakışta görülür (D17). Sınıf static'tir çünkü durum tutmaz ve bağımlılığı yoktur; enjekte edilecek bir şey yoktur. `ToDetail` entity'den DTO üretirken türetilmiş alanları da hesaplar (`CanUndo`, `AppliedCount`) ve bulguları `Ordered` ile deterministik sıraya koyar. `ToEntity` bir bulgudan, önerisiyle birlikte tek bir kümeyi (aggregate) kurar; `Truncate` görünen metinleri sütun boyuna keser ki güvenilmeyen girdi veritabanı sınırını 500 hatasına çeviremesin (D29). Entity'ler Business'tan dışarı çıkmaz; API yalnızca bu DTO'ları görür.

---

## Tuzak sorular

Bu soruların dürüst cevabı bir sınırlamadır. Sınırlamayı saklamak yerine adını koymak, nedenini ve nerede belgelendiğini söylemek en güvenli yoldur. Kaynak: `docs/ARCHITECTURE.md` bölüm 7 ve [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md).

### T1. "Refactoring'den sonra programın aynı davrandığını kanıtladın, değil mi?"

**Dürüst cevap:** Hayır, kanıtlamadım ve kanıtladığımı iddia etmiyorum. Düzeltmeler ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmıştır; bu güçlü bir denetimdir ama matematiksel bir kanıt değildir. Testteki `NeverConvergesRule`, `1`'i `2` yapan ve bütün denetimlerden geçen bir kuraldır; bu yüzden kurallarımızı dar ön koşullarla sınırladım (S56). Kullanıcı kodu hiç çalıştırılmaz.

### T2. "Kötü niyetli bir kod gönderip sunucuyu kilitleyebilir miyim?"

**Dürüst cevap:** Kısmen evet. Çok derin iç içe lambdalarda aşırı yükleme çözümü üstel zaman alıyor ve Roslyn orada iptali dinlemiyor. Kullanıcı süre sınırından sonra 408 alıyor, ama yuva iş gerçekten bitene kadar dolu kalıyor; dört böyle istek, uygulama yeniden başlatılana kadar analizin 429 vermesine yol açabiliyor. Süreç çökmüyor; analiz gerektirmeyen uç noktalar (giriş, geçmiş) bu yuvaları beklemediği için cevap vermeye devam ediyor. Yerel, tek kullanıcılı bir araç için bunu kabul ettim; gerçek çözüm öldürülebilir ayrı bir işçi süreci olurdu.

### T3. "Kendi kodunu kendi aracınla analiz etsen temiz çıkar mı?"

**Dürüst cevap:** Hayır. Araç kendi kodunda da birkaç Uzun Metot (RF004) ve Uzun Parametre Listesi (RF005) bulgusu raporlar. Bu eşikler evrensel doğru değil, `AnalysisOptions` içinde ayarlanabilen sezgisel değerlerdir (`LongMethodMaxLines = 30`, `MaxParameters = 4`). Detector'ların kapsamında da bilinen boşluklar var: örneğin RF005 birincil kurucu (primary constructor) parametrelerini saymaz, bu yüzden yedi parametreli `CodeAnalysisService` raporlanmaz. Bulguları bilerek saklamadım; bir uyarı, her zaman düzeltilmesi gereken bir hata demek değildir.

### T4. "Bir kullanıcıyı devre dışı bırakırsam erişimi hemen kesilir mi?"

**Dürüst cevap:** Hemen değil. Devre dışı hesap girişte ve `/api/auth/me` çağrısında reddedilir (`AuthService.LoginAsync`, `AuthService.GetCurrentUserAsync`), ama daha önce verilmiş bir JWT diğer uç noktalarda süresi dolana kadar, en fazla 60 dakika geçerli kalır. Projede yenileme token'ı ve sunucu tarafında token iptal listesi yoktur. JWT durumsuz (stateless) olduğu için bu bilinen bir ödünleşimdir.

### T5. "Bütün bir çözümü (solution) ya da NuGet paketi kullanan bir projeyi analiz edebilir mi?"

**Dürüst cevap:** Hayır. Her analiz tek bir C# dosyasıdır; derleme yalnızca yerel .NET çalışma zamanı kütüphanelerine ve SDK'nın örtük `using`'lerine göre yapılır, dış paket çözülmez. Bu yüzden başka dosyadaki tiplere ya da NuGet paketlerine dayanan kod derleme hatası verir; o durumda kokular yine bulunur ama otomatik düzeltme `SourceHasCompilationErrors` nedeniyle kapatılır. Çok dosyalı analiz kapsam dışıydı.

### T6. "100 000 bulgu üreten bir dosya gönderirsem hepsi saklanır mı?"

**Dürüst cevap:** Hayır. Bir analiz için en fazla `AnalysisOptions.MaxFindings` (varsayılan 2 000) bulgu saklanır. Analizör kesintiyi `AnalysisResult.Truncated` ile bildirir, ama bu bayrak veritabanına yazılmaz ve arayüzde gösterilmez; kullanıcı listenin kesildiğini göremez. Test: `RefactoringEngineTests.Number_of_findings_is_capped_and_the_result_says_so`.

### T7. "Anlamsal karşılaştırma her hatayı yakalar mı?"

**Dürüst cevap:** Hayır, bildiğim bir açık var. `F(x == true)` → `F(x)` gibi bir düzeltme, çağrılan metot argümanı `in` referansıyla alıyorsa ya da bir struct alıcısı aynı değişkeni değiştiriyorsa davranışı değiştirebilir (takma ad, aliasing); bir demet (tuple) içinde de çıkarılan eleman adı değişebilir. `SemanticSafetyVerifier` yalnızca yeniden yazılan düğümü karşılaştırdığı için bu durumlar yakalanmaz. Belgelenmiş bir sınırdır; düzeltmesi, karşılaştırmanın düğümün kullanıldığı bağlamı da kapsamasıdır.

### T8. "Geçmişte Türkçe harfle arama yapınca doğru çalışıyor mu?"

**Dürüst cevap:** Tam değil. Geçmiş araması büyük/küçük harfe yalnızca ASCII harflerde duyarsızdır; örneğin büyük `Ş` ile başlayan bir dosya adı küçük `ş` ile aranırsa bulunamayabilir. Nedeni, projeye ait PostgreSQL kümesinin `C` yerel ayarıyla (locale) çalışması ve bu ayarda `lower()`'ın yalnızca ASCII harfleri küçültmesidir. Sorgu, DataAccess'in Npgsql'e bağlanmaması için sağlayıcıdan bağımsız `EF.Functions.Like` ve `ToLower` ile yazılmıştır (D25).

---

## Hocaya nasıl anlatırım?

Cevaba her zaman kısa sözlü cevapla başla, sonra hemen ilgili dosyayı açıp sınıfı ya da testi göster; "kodda burada, testi de bu" demek ezberden çok daha ikna edicidir. Zor sorularda önce kavramı bir cümleyle tanımla (örneğin "idempotentlik: iki kez yapmak bir kez yapmakla aynıdır"), sonra projedeki somut örneğini ver. Güvenlik ve doğruluk sorularında iddiayı asla büyütme: "ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmış" cümlesinin dışına çıkma. Bir sınırlama sorulursa savunmaya geçmeden adını koy, nedenini söyle ve `docs/ARCHITECTURE.md` bölüm 7'yi göster; bilinen ve belgelenmiş bir sınır, gizlenmiş bir hatadan her zaman daha iyi görünür.
