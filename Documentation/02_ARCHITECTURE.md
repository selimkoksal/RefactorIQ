# 02 — Mimari

## Bu doküman ne işe yarar?

RefactorIQ'nun katmanlı mimarisini (N-tier architecture) gerçek projeler üzerinden anlatır: hangi proje neye sahip, hangi projeyi asla referans etmez, bir HTTP isteği çalışma anında hangi sınıflardan geçer ve bu kuralları hangi testler korur. Yedi diyagramın nasıl okunacağı da buradadır. Hoca kodu açıp "Bu katman neden burada?" diye sorduğunda cevabın tamamı bu sayfada olmalıdır.

İngilizce mühendislik kaynağı [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) dosyasıdır; oradaki D1–D29 kararlarının Türkçe açıklaması [17_DESIGN_DECISIONS.md](17_DESIGN_DECISIONS.md) içindedir.

## 1. Büyük resim

Uygulama tamamen `localhost` üzerinde çalışan, katmanlı tek parça (layered monolith) bir sistemdir. Tarayıcıdaki React uygulaması HTTP üzerinden ASP.NET Core Web API ile konuşur; Web API işi Business servislerine devreder; Business servisleri verilere depo (repository) arayüzleri, kod analizine ise dil sağlayıcısı (language provider) arayüzü üzerinden ulaşır.

![RefactorIQ katman mimarisi](diagrams/01-architecture.png)

**Nasıl okunur:** Kutular .NET projeleridir (Presentation bir npm projesidir). Düz oklar derleme zamanı proje referanslarını (`<ProjectReference>`), kesikli oklar çalışma anındaki iletişimi gösterir: tarayıcı → React, React → Web API (HTTP + JSON), Data → PostgreSQL (EF Core + Npgsql) ve Business → C# modülü. Son ok bilinçli olarak kesiklidir: Business, `RefactorIQ.Languages.CSharp` projesini **referans etmez**; C# modülüne yalnızca `Common` içindeki `ILanguageProvider` arayüzü üzerinden, çalışma anında ulaşır. Web API'den Data, DataAccess ve C# modülüne giden oklar, bileşim kökünün (composition root) bu katmanların `Add...` kayıt metotlarını çağırdığını gösterir. Her diyagramın yanında Mermaid kaynağı (`.mmd`) ve vektörel bir kopyası (`.svg`) da bulunur; örneğin `diagrams/01-architecture.mmd` ve `diagrams/01-architecture.svg`.

Derleme zamanı referans zinciri (`.csproj` dosyalarından doğrulanmıştır):

```
Common ← Data ← DataAccess ← Business ← WebApi (composition root)
Common ← Languages.CSharp ←────────────── WebApi
Tests → WebApi (ve onun üzerinden hepsi)      Presentation: yalnızca HTTP
```

`RefactorIQ.WebApi.csproj` beş projeyi doğrudan referans eder: Business, Languages.CSharp, DataAccess, Data ve Common. `RefactorIQ.Tests.csproj` yalnızca WebApi'yi referans eder; diğer projeler ona geçişli (transitive) olarak gelir. Döngüsel referans yoktur.

## 2. Projeler: neye sahip, neyi bilmez?

| Proje | Sahip olduğu şeyler | Asla referans etmediği şeyler |
|---|---|---|
| `RefactorIQ.Common` | Varlık sınıfları (entity, POCO) `Entities/`, enum'lar `Enums/`, DTO'lar `Dtos/`, hata tipleri `Errors/`, ayarlar `Options/AnalysisOptions.cs`, dilden bağımsız analiz sözleşmeleri `Analysis/Contracts.cs` ve `Analysis/Models.cs` | Hiçbir paket, hiçbir başka proje |
| `RefactorIQ.Data` | `RefactorDbContext`, `Configurations/` içindeki Fluent API eşlemeleri, `Migrations/`, `DatabaseMigrator`, `DataServiceCollectionExtensions` | DataAccess, Business, WebApi, Roslyn |
| `RefactorIQ.DataAccess` | `Interfaces/` (ör. `IGenericRepository<TEntity>`, `IAnalysisRepository`, `IUnitOfWork`) ve `Concrete/` (ör. `GenericRepository<TEntity>`, `AnalysisRepository`, `UnitOfWork`) | Business, WebApi, Roslyn, Npgsql |
| `RefactorIQ.Business` | `Services/` (ör. `CodeAnalysisService`, `RefactoringService`, `AuthService`, `LanguageRegistry`, `AnalysisRunner`, `OwnedAnalysisReader`), `Interfaces/` (ör. `ICodeAnalysisService`, `ILanguageRegistry`, `ITokenService`, `ICurrentUser`), `Mapping/AnalysisMapper.cs` | EF Core, Npgsql, Roslyn, ASP.NET Core, Data |
| `RefactorIQ.Languages.CSharp` | Roslyn'e dair her şey: `CSharpAnalysisContext`, dedektörler, refactoring kuralları, `CSharpRefactoringEngine`, `CSharpCodeValidator`, `CSharpLanguageProvider` | Business, DataAccess, Data, WebApi |
| `RefactorIQ.WebApi` | 6 controller (`Controllers/`), JWT ve hata işleme altyapısı (`Infrastructure/`), `Program.cs` içindeki bağımlılık enjeksiyonu (DI) kayıtları | Roslyn, Npgsql (iş mantığı da burada yazılmaz) |

Paket referansları da bu tabloyu destekler: Common'da hiç paket yoktur; Data, EF Core ile birlikte `Npgsql.EntityFrameworkCore.PostgreSQL` kullanan tek katmandır; DataAccess yalnızca `Microsoft.EntityFrameworkCore` paketini kullanır; Business yalnızca `Microsoft.Extensions.Identity.Core` paketini (`PasswordHasher<User>` için) kullanır; Roslyn paketi `Microsoft.CodeAnalysis.CSharp` yalnızca `RefactorIQ.Languages.CSharp` (ve test projesi) içindedir.

`PasswordHasher<User>` tipinin isim alanı tarihsel nedenle `Microsoft.AspNetCore.Identity` olsa da paket HTTP, MVC veya barındırma (hosting) kodu içermez; mimari test `using` satırlarına değil derlenmiş derleme (assembly) referanslarına bakar (docs/ARCHITECTURE.md, D27).

### 2.1 Klasör yapısı

```text
RefactorIQ.Common/            Analysis/  Dtos/  Entities/  Enums/  Errors/  Options/
RefactorIQ.Data/              Configurations/  Migrations/  RefactorDbContext.cs  DatabaseMigrator.cs
                              DesignTimeDbContextFactory.cs  DataServiceCollectionExtensions.cs
RefactorIQ.DataAccess/        Interfaces/  Concrete/  DataAccessServiceCollectionExtensions.cs
RefactorIQ.Business/          Interfaces/  Services/  Mapping/  BusinessServiceCollectionExtensions.cs
RefactorIQ.Languages.CSharp/  Analysis/  Detectors/  Refactoring/  Samples/
                              CSharpLanguageProvider.cs  CSharpLanguageServiceCollectionExtensions.cs
RefactorIQ.WebApi/            Controllers/  Infrastructure/  Program.cs  appsettings.json
RefactorIQ.Presentation/src/  api/  app/  auth/  components/  hooks/  i18n/  pages/  styles/  utils/
RefactorIQ.Tests/             Unit/  Integration/  Architecture/  Support/
```

Bir projenin klasörüne bakmak, o katmanın sorumluluğunu söyler: örneğin DataAccess'te yalnızca `Interfaces/` ve `Concrete/` vardır; iş kuralı içeren tek bir sınıf yoktur.

### 2.2 Kayıt ve nesne ömürleri

Her katman kendi servislerini kendi uzantı metoduyla kaydeder; `Program.cs` bunları yalnızca sırayla çağırır:

```csharp
// ---- layers (each layer registers its own services)
builder.Services.AddRefactorIqData(connectionString);
builder.Services.AddDataAccess();
builder.Services.AddBusiness();
builder.Services.AddCSharpLanguage(); // a further language = one more line like this
```

Ömürler (lifetime) katmanın doğasına göre seçilmiştir:

| Ömür | Ne kayıtlı | Neden |
|---|---|---|
| Singleton | `ILanguageRegistry`, `IAnalysisRunner`, `IPasswordHasher<User>` (`AddBusiness`); C# modülündeki her şey (`AddCSharpLanguage`); `ITokenService` (`Program.cs`) | Durum tutmazlar; `AnalysisRunner` ise eşzamanlılık yuvalarını tüm istekler arasında paylaşmak zorundadır |
| Scoped | Bütün use-case servisleri ve `IOwnedAnalysisReader`, `IAuditLogService` (`AddBusiness`); bütün depolar ve `IUnitOfWork` (`AddDataAccess`); `ICurrentUser` (`Program.cs`) | Bir HTTP isteği = bir `RefactorDbContext` = bir iş birimi |

`RefactorDbContext`, `AddRefactorIqData` içinde `AddDbContextFactory` ile kaydedilir; aynı fabrika `AuditLogRepository`'nin kendi kısa ömürlü bağlamını açmasını sağlar. Ayrıntı: [05_DEPENDENCY_INJECTION.md](05_DEPENDENCY_INJECTION.md).

## 3. Neden böyle? Dört soru, dört cevap

### 3.1 Business neden yalnızca DataAccess arayüzlerini bilir?

Bağımlılığın tersine çevrilmesi ilkesi (Dependency Inversion Principle) gereği: üst seviye politika (iş kuralları) alt seviye ayrıntıya (EF Core sorguları) değil, soyutlamaya bağlı olmalıdır. Örneğin `CodeAnalysisService` kurucusunda `IAnalysisRepository` ve `IUnitOfWork` alır; `AnalysisRepository` veya `RefactorDbContext` almaz. Sonuçlar:

- Business derlemesi EF Core'u hiç referans etmez. Veritabanı hataları bile Business'a EF tipi olarak ulaşmaz: `UnitOfWork.SaveChangesAsync`, `DbUpdateConcurrencyException` ve benzersizlik ihlalini (SQL durumu `23505`) yakalayıp uygulamanın kendi `ConcurrencyConflictException` tipine çevirir.
- Servisler sahte (fake) arayüzlerle birim testine (unit test) tabi tutulabilir.
- Depo sınıfları `SaveChanges` çağırmaz; bir iş operasyonu = bir `IUnitOfWork.SaveChangesAsync` = bir işlem (transaction). Tek bilinçli istisna `AuditLogRepository`'dir: denetim kaydı, iş operasyonu geri alınsa bile kalsın diye `IDbContextFactory<RefactorDbContext>` ile açılan kendi kısa ömürlü bağlamına yazar.

Dikkat: SDK projelerinde proje referansları geçişlidir; yani Business kaynak kodu teknik olarak `RefactorDbContext` tipini görebilir. Bunu engelleyen şey disiplin değil, bölüm 6'daki mimari testlerdir: Business derlemesinde `RefactorIQ.Data` veya EF Core referansı belirirse test kırılır.

### 3.2 Varlıklar (entity) neden Common içinde?

`User`, `Analysis`, `CodeSmell`, `RefactoringSuggestion` ve `AuditLog` sınıfları özniteliksiz (attribute) düz C# nesneleridir (POCO) ve hepsi `BaseEntity`'den (`Id`, `CreatedAtUtc`) türer. Tablo, sütun uzunluğu, indeks ve ilişki bilgileri Data katmanındaki `Configurations/*Configuration.cs` dosyalarında Fluent API ile verilir. Böylece Business varlıklarla çalışabilir ama EF Core'a bağımlı olmaz; varlıklar Data içinde olsaydı Business, Data'yı referans etmek zorunda kalırdı (docs/ARCHITECTURE.md, D2). Varlıklar API sınırını geçmez: controller'lar yalnızca `Common/Dtos` içindeki DTO'ları alır ve döndürür, `PasswordHash` hiçbir DTO'da yoktur.

### 3.3 Roslyn modülü neden ayrı bir proje?

"Çekirdek Roslyn'e bağımlı değildir" cümlesi bir klasör kuralı olarak kalsaydı kolayca bozulurdu. Ayrı proje olunca bu, test edilebilir bir derleme gerçeğine dönüşür (D3). `RefactorIQ.Languages.CSharp` yalnızca Common'ı referans eder; servislere ve depolara ulaşamaz. Dışarıya tek yüzü `CSharpLanguageProvider : ILanguageProvider` sınıfıdır. Business, dili `LanguageRegistry.GetRequired(languageId)` ile bulur; bilinmeyen bir kimlik `UnsupportedLanguageException` fırlatır (HTTP 400, `language.unsupported`). Yeni bir dil = yeni bir `RefactorIQ.Languages.<X>` projesi + `Program.cs` içinde bir `Add<X>Language()` satırı; Business, DataAccess, Data ve veritabanı şeması değişmez.

### 3.4 Data ile DataAccess farkı

İki proje adı benzer ama soruları farklıdır:

- **Data — "Veritabanı neye benziyor?"** `RefactorDbContext` ve onun beş `DbSet`'i (`Users`, `Analyses`, `CodeSmells`, `RefactoringSuggestions`, `AuditLogs`), Fluent eşlemeler, göç dosyaları (migrations) ve `DatabaseMigrator`. Npgsql sağlayıcısını bilen tek katmandır.
- **DataAccess — "Veriye nasıl soru sorulur?"** Depo arayüzleri ve sınıfları, `IUnitOfWork`. 7 metotlu `IGenericRepository<TEntity>` ortak işlemleri bir kez yazar (`GetByIdAsync`, `ListAsync`, `AnyAsync`, `CountAsync`, `Add`, `Update`, `Remove`); tabloya özel sorgular ilgili depodadır (ör. `IAnalysisRepository.GetOwnedWithDetailsAsync`). Yalnızca sağlayıcıdan bağımsız EF Core API'leri kullanılır; bu yüzden DataAccess, Npgsql'e referans vermez (D25).

Kısaca: Data şemayı, DataAccess sorguları yönetir. Ayrıntı için [03_DATABASE.md](03_DATABASE.md) ve [04_REPOSITORY_PATTERN.md](04_REPOSITORY_PATTERN.md).

## 4. View katmanı = WebApi + Presentation

Ders anlatımındaki "View" katmanı burada iki projeden oluşur:

- **`RefactorIQ.Presentation`** (React 19 + TypeScript + Vite, Monaco editör, react-i18next ile EN/TR): Bütün HTTP çağrıları `src/api/http.ts` üzerinden geçer. Veritabanına hiçbir zaman doğrudan bağlanmaz; ön yüzdeki rota korumaları (route guard) yalnızca kullanıcı deneyimi içindir, güvenlik sunucudadır.
- **`RefactorIQ.WebApi`**: Controller'lar yalnızca HTTP'yi çevirir: isteği alır, bir Business arayüzünü çağırır, sonucu HTTP cevabına dönüştürür. Örneğin `AnalysesController.Create`, `ICodeAnalysisService.CreateAsync` sonucunu `CreatedAtAction` ile 201 olarak döndürür. Kimlik doğrulama (JWT Bearer), yetkilendirme (geri dönüş politikası (fallback policy): kimliği doğrulanmış kullanıcı), `GlobalExceptionHandler` ile RFC 7807 ProblemDetails, Swagger ve DI kayıtları da buradadır.

Demo modunda (`Scripts\Start.ps1`) Release derlemesi API, derlenmiş SPA'yı aynı porttan sunar: `http://localhost:5080`. Geliştirme modunda (`Scripts\Start.ps1 -Dev`) Vite `http://localhost:5173` üzerinde çalışır; `Program.cs` yalnızca bu adres için `DevClient` adlı CORS politikasını tanımlar.

## 5. Bir isteğin çalışma anındaki yolu

Kullanıcı **Analyze** düğmesine bastığında (`POST /api/analyses`):

1. React, `src/api/analyses.ts` → `http.ts` üzerinden JWT'li isteği gönderir.
2. ASP.NET Core ara katmanı (middleware) belirteci doğrular; `AnalysesController.Create`, `ICodeAnalysisService.CreateAsync` metodunu çağırır.
3. `CodeAnalysisService`: `ICurrentUser` ile kullanıcıyı, `ILanguageRegistry.GetRequired` ile dil sağlayıcısını bulur; boş kaynak, boyut sınırı (`MaxSourceLength`), NUL karakteri ve dosya adını denetler; `IAuditLogService.WriteAsync(AnalysisStarted)` yazar.
4. Analiz `IAnalysisRunner.RunAsync` içinde çalışır (eşzamanlılık yuvası ve süre sınırı; dolu ise 429 `analysis.busy`, süre aşılırsa 408 `analysis.timeout`).
5. `CSharpCodeAnalyzer.Analyze`, işi `LargeStackRunner` üzerinde yürütür: `CSharpAnalysisContextFactory.Create` önce `SourceNestingGuard` denetimini yapar, sonra kodu bir kez ayrıştırır; sözdizimi hatası yoksa kayıtlı on iki dedektörün her biri aynı bağlam üzerinde `Detect` çağrılır ve bulgular `(SpanStart, SpanLength, RuleId)` sırasına dizilir.
6. Servis sonucu `AnalysisMapper.ToEntity` ile `CodeSmell` + `RefactoringSuggestion` varlıklarına çevirir, `IAnalysisRepository.Add` ile ekler ve `IUnitOfWork.SaveChangesAsync` ile tek işlemde kaydeder.
7. `AnalysisCompleted` denetim kaydı ayrı bağlamda yazılır; `AnalysisMapper.ToDetail` bir `AnalysisDetailDto` üretir; controller 201 Created döndürür.

Kullanıcı kodu bu yolun hiçbir yerinde çalıştırılmaz; doğrulama yalnızca Roslyn tanılamalarıyla (diagnostics) yapılır ve üretim kodunda `Emit` çağrısı yoktur.

## 6. Kuralları testler korur

Katmanlar yalnızca klasör adı değildir: `RefactorIQ.Tests/Architecture` klasöründeki üç test sınıfı (`[Trait("Category", "Architecture")]`) kuralları derlenmiş kod ve kaynak metin üzerinde denetler.

- **`LayerDependencyTests`** — derleme referanslarını inceler:
  - `Layer_does_not_reference_what_it_must_not_know`: Bölüm 2'deki "asla" sütununu her katman için kontrol eder.
  - `Roslyn_is_known_to_the_csharp_language_module_only`: Roslyn'i yalnızca `Languages.CSharp` bilebilir.
  - `Project_references_form_the_agreed_chain_without_cycles`: zincirin kendisini doğrular.
  - `Controllers_depend_only_on_business_interfaces`: 6 controller'ın her kurucu parametresi `RefactorIQ.Business.Interfaces` içinde bir arayüz olmalıdır.
  - `Business_services_receive_abstractions_never_concrete_repositories_or_a_db_context`, `Controllers_never_accept_or_return_database_entities`, `Generic_repository_stays_small_and_has_no_bulk_delete`.
- **`ExtensibilityTests`** — açık/kapalı ilkesini (Open/Closed Principle) uygulamada gösterir: `A_new_language_works_end_to_end_after_one_registration` (test projesindeki `FakeLanguageProvider` tek kayıtla uçtan uca çalışır), `A_new_rule_is_picked_up_after_one_registration`, `Stateless_parts_are_singletons_and_everything_per_request_is_scoped`.
- **`SourceRuleTests`** — kaynak metin kuralları: `Production_code_never_executes_or_emits_code`, `No_layer_outside_the_language_module_mentions_a_language_id`, `Repositories_leave_saving_to_the_unit_of_work`.

Zincir testinin gövdesi (`LayerDependencyTests.cs`):

```csharp
        Assert.Empty(Projects("Common"));
        Assert.Equal(["RefactorIQ.Common"], Projects("Data"));
        Assert.Equal(["RefactorIQ.Common", "RefactorIQ.Data"], Projects("DataAccess"));
        Assert.Equal(["RefactorIQ.Common", "RefactorIQ.DataAccess"], Projects("Business"));
        Assert.Equal(["RefactorIQ.Common"], Projects("Languages.CSharp"));
```

Ayrıca `Program.cs`, servis sağlayıcıyı `ValidateScopes = true` ve `ValidateOnBuild = true` ile kurar: bir Singleton'ın Scoped bir servisi yakalaması gibi ömür (lifetime) hataları uygulama açılırken yakalanır. Testlerin gerçek sonuçları için: [13_TEST_REPORT.md](13_TEST_REPORT.md).

## 7. Diyagramlar

Tüm diyagramlar `Documentation/diagrams/` klasöründedir. Her PNG'nin yanında düzenlenebilir Mermaid kaynağı (`.mmd`) ve sunumda net görünen `.svg` dışa aktarımı aynı adla durur.

### 7.1 Analiz motoru sınıf diyagramı

![Analiz motoru sınıf diyagramı](diagrams/02-class-analysis-engine.png)

**Nasıl okunur:** Soldan sağa okunur. `LanguageRegistry`, kayıtlı tüm `ILanguageProvider` nesnelerini `IEnumerable` olarak alır. `ILanguageProvider` üç küçük arayüz sunar (`ICodeAnalyzer`, `ICodeRefactorer`, `ICodeValidator`); C# karşılıkları `CSharpCodeAnalyzer`, `CSharpRefactoringEngine` ve `CSharpCodeValidator`'dır. Analizci on iki `ICodeSmellDetector` alır; bunların sekizi (RF001–RF003 ve RF008–RF012) aynı zamanda `IRefactoringRule`'dur ve ortak `FixableRuleBase` sınıfından türer (bir düğümü tek bir düğümle değiştiren dördü, onun alt sınıfı `RefactoringRuleBase` üzerinden), dördü (RF004–RF007) yalnızca dedektördür. Motor yalnızca sekiz `IRefactoringRule` alır; her kural düzeltmesini bir `CodeEdit` ile tarif eder. `<|..` arayüz gerçekleştirme, `<|--` kalıtım, `o--` enjekte edilen koleksiyon, `..>` kullanım ilişkisidir. Herkes Roslyn verisine tek bir `CSharpAnalysisContext` üzerinden ulaşır.

### 7.2 Servis ve depo sınıf diyagramı

![Servisler ve depolar](diagrams/03-class-services-repositories.png)

**Nasıl okunur:** Diyagram okunabilir kalsın diye yalnızca analiz, refactoring ve giriş yolunu gösterir (diğer controller ve servisler aynı kalıbı izler). Soldan sağa: controller → Business arayüzü → servis sınıfı → servisin kurucusunda aldığı arayüzler → depo arayüzleri → depo sınıfları → `RefactorDbContext`. Her ok gerçek bir kurucu parametresine veya kalıtıma karşılık gelir; örneğin `RefactoringService` kurucusu `IOwnedAnalysisReader`, `ILanguageRegistry`, `IAnalysisRunner`, `IUnitOfWork` ve `IAuditLogService` alır. `AnalysisRepository` ve `UserRepository` hem `GenericRepository<TEntity>`'den türer hem kendi arayüzlerini gerçekleştirir. Ayrıntı: [05_DEPENDENCY_INJECTION.md](05_DEPENDENCY_INJECTION.md).

### 7.3 Varlık-ilişki (ER) diyagramı

![ER diyagramı](diagrams/04-er-diagram.png)

**Nasıl okunur:** Beş PostgreSQL tablosu ve sütun tipleri gösterilir; `PK` birincil anahtar, `FK` yabancı anahtar, `UK` benzersiz indekstir. `Users ||--o{ Analyses` "bir kullanıcının sıfır veya çok analizi vardır" demektir. `AuditLogs.UserId` boş olabilir (`|o`), çünkü başarısız bir giriş bilinen bir kullanıcıya ait olmayabilir. `Analyses` tablosundaki `xmin` sistem sütunu, `Analysis.Version` özelliğine eşlenen iyimser eşzamanlılık (optimistic concurrency) belirtecidir. Ayrıntı: [03_DATABASE.md](03_DATABASE.md).

### 7.4 Analiz sıralı diyagramı

![Analiz akışı](diagrams/05-sequence-analyze.png)

**Nasıl okunur:** Bölüm 5'teki adımların zaman çizelgesidir; yukarıdan aşağı okunur, numaralar mesaj sırasıdır. `alt` bloğu sözdizimi hatası olan ve olmayan iki yolu ayırır; `loop` bloğu her dedektörün aynı bağlamla çağrıldığını gösterir. Analiz, bulgular ve öneriler tek `SaveChangesAsync` çağrısıyla yazılır; denetim kaydı (`AuditLogs`) ayrı bir bağlamla yazılır.

### 7.5 Refactoring sıralı diyagramı

![Refactoring akışı](diagrams/06-sequence-refactor.png)

**Nasıl okunur:** İki bölümdür. **A — Önizleme** veritabanına hiçbir şey yazmaz: motor her zaman `OriginalCode`'dan başlar, her aday düzeltmeyi tek tek uygular ve her adımı üç kez doğrular (yapı, anlam karşılaştırması, derleyici); başarısız adımda önceki değişmez (immutable) ağaç tutulur, yani geri alma budur. **B — Uygulama** sonucu sunucuda yeniden hesaplar, `PreviewHash` ve sürüm (`xmin`) uymuyorsa 409 döner, değişen kodu doğrulayıcıyla bağımsız olarak bir kez daha denetler ve tek işlemde kaydeder. Ayrıntı: [08_REFACTORING.md](08_REFACTORING.md).

### 7.6 Giriş sıralı diyagramı

![Giriş ve kimliği doğrulanmış istek](diagrams/07-sequence-login.png)

**Nasıl okunur:** **A** bölümünde `AuthService.LoginAsync`, kullanıcıyı `FindByLoginAsync` ile bulur, parolayı `PasswordHasher` ile doğrular ve `JwtTokenService` imzalı bir JWT üretir; bilinmeyen kullanıcı ve yanlış parola aynı 401 cevabını alır. **B** bölümü sonraki her isteği gösterir: JWT Bearer ara katmanı yayıncı (issuer), hedef kitle (audience), süre ve imza anahtarını doğrular; `HttpCurrentUser`, `sub` talebinden (claim) kullanıcı kimliğini okur. Ayrıntı: [09_SECURITY.md](09_SECURITY.md).

## 8. Hocaya nasıl anlatırım?

1. **Zinciri çizin:** "Common ← Data ← DataAccess ← Business ← WebApi; Common ← Languages.CSharp ← WebApi. Döngü yok." Sonra `RefactorIQ.Business.csproj` dosyasını açıp yalnızca DataAccess ve Common referanslarını gösterin.
2. **DIP'i tek bir kurucuyla gösterin:** `CodeAnalysisService` kurucusunu açın; parametrelerin hepsi arayüzdür (`ILanguageRegistry`, `IAnalysisRunner`, `IAnalysisRepository`, `IUnitOfWork`, ...). "Business EF Core'u bilmiyor; veritabanı hatası bile `UnitOfWork` içinde bizim istisnamıza çevriliyor."
3. **Data ile DataAccess farkı:** "Data şemayı (`RefactorDbContext`, migration), DataAccess sorguları (repository, unit of work) yönetir."
4. **Roslyn sınırı:** "Roslyn yalnızca `RefactorIQ.Languages.CSharp` içinde; Business C#'ı `ILanguageProvider` üzerinden tanır. Yeni dil = yeni proje + bir kayıt satırı."
5. **Kanıt:** `LayerDependencyTests` dosyasını açıp `Roslyn_is_known_to_the_csharp_language_module_only` ve `Controllers_depend_only_on_business_interfaces` testlerini gösterin: "Kural bozulursa build değil test kırılır; mimari kâğıtta değil kodda."
6. **View katmanı:** "WebApi + Presentation birlikte View'dır; controller yalnızca HTTP'yi çevirir, React yalnızca `http.ts` üzerinden API ile konuşur."
