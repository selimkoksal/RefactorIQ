# 05 — Bağımlılık enjeksiyonu (Dependency Injection)

## Bu doküman ne işe yarar?

RefactorIQ'da hiçbir servis ihtiyaç duyduğu nesneyi `new` ile kendisi oluşturmaz; nesneleri ASP.NET Core'un kapsayıcısı (DI container) kurar ve kuruculara (constructor) verir. Bu doküman o kayıtların nerede yapıldığını, her birinin ömrünün (lifetime) neden öyle seçildiğini ve bu düzenin sistemi nasıl genişletilebilir ve test edilebilir kıldığını anlatır. İlkenin SOLID içindeki yeri [06_SOLID.md](06_SOLID.md), katmanların kendisi [02_ARCHITECTURE.md](02_ARCHITECTURE.md) dokümanındadır.

## 1. İlke ile teknik aynı şey değildir

Hocaların sevdiği ayrım şudur:

- **Bağımlılıkların tersine çevrilmesi (Dependency Inversion Principle, DIP)** bir *tasarım ilkesidir*: üst düzey kod alt düzey ayrıntıya değil, soyutlamaya bağlı olmalıdır. `AuthService` "PostgreSQL'e EF Core ile giden `UserRepository`"ye değil, `IUserRepository` arayüzüne bağlıdır.
- **Bağımlılık enjeksiyonu (Dependency Injection, DI)** bir *tekniktir*: sınıf, bağımlılığını kendisi yaratmaz; dışarıdan verilir. Bu projede hep kurucu üzerinden verilir.
- **Kapsayıcı (DI container)** bir *araçtır*: "kim `IUserRepository` isterse ona `UserRepository` ver" kayıtlarını tutar ve nesne ağacını kendisi kurar.

İlke kapsayıcı olmadan da uygulanabilir. Kanıtı testlerdedir: `RefactorIQ.Tests/Unit/Business/AnalysisRunnerTests.cs`, `AnalysisRunner`'ı kapsayıcı kullanmadan, kurucusuna elle bir `IOptions<AnalysisOptions>` vererek oluşturur.

## 2. Kurucu enjeksiyonu ve birincil kurucu sözdizimi

`RefactorIQ.Business/Services/AuthService.cs`
```csharp
public class AuthService(
    IUserRepository users,
    IUnitOfWork unitOfWork,
    IPasswordHasher<User> passwordHasher,
    ITokenService tokenService,
    IAuditLogService audit,
    ICurrentUser currentUser) : IAuthService
{
```

Sınıf adının hemen ardındaki parantez **birincil kurucudur (primary constructor)**; C# 12 ile gelen bir sözdizimidir. Derleyici bu parametreleri alan bir kurucu üretir ve parametreler sınıfın bütün metotlarında doğrudan kullanılabilir (`users.AnyAsync(...)`, `unitOfWork.SaveChangesAsync(...)`). Eski yazımdaki `private readonly IUserRepository _users;` alanı ve kurucu gövdesindeki `_users = users;` ataması yazılmaz; anlam aynıdır, tören azalır. Bilmeniz gereken tek fark: birincil kurucu parametresi `readonly` değildir; kodda hiçbirine yeniden atama yapılmaz.

Kodda bu sözdiziminin üç biçimini görürsünüz:

| Biçim | Örnek | Ne zaman |
|---|---|---|
| Parametre doğrudan kullanılır | `AuthService`, `OwnedAnalysisReader`, bütün denetleyiciler | Çoğu sınıf |
| Parametre bir özelliği ya da alanı başlatır | `GenericRepository` içinde `protected RefactorDbContext Context { get; } = context;`, `CodeAnalysisService` içinde `_maxSourceLength = options.Value.MaxSourceLength` | Türeyen sınıfa açılacaksa ya da değer bir kez hesaplanacaksa |
| Klasik kurucu | `LanguageRegistry` | Kurucuda iş yapılıyorsa (sağlayıcıları sıralayıp sözlüğe koyar) |

`AuthService`'in altı parametresinin altısı da arayüzdür. Sınıf, parolanın hangi algoritmayla özetlendiğini, belirtecin (token) JWT olduğunu, kullanıcının HTTP isteğinden okunduğunu bilmez. Denetleyiciler de aynı kurala uyar: `AuthController(IAuthService auth)`. `RefactorIQ.Tests/Architecture/LayerDependencyTests.cs` içindeki `Controllers_depend_only_on_business_interfaces` testi, her denetleyicinin kurucusunda yalnızca `RefactorIQ.Business.Interfaces` ad alanından arayüzler bulunduğunu denetler.

## 3. Bileşim kökü: `Program.cs`

**Bileşim kökü (composition root)**, uygulamada soyutlamaların somut sınıflara bağlandığı tek yerdir. Bütün katmanları tanıyan tek proje `RefactorIQ.WebApi`, tek dosya `Program.cs`'tir:

`RefactorIQ.WebApi/Program.cs`
```csharp
// ---- layers (each layer registers its own services)
builder.Services.AddRefactorIqData(connectionString);
builder.Services.AddDataAccess();
builder.Services.AddBusiness();
builder.Services.AddCSharpLanguage(); // a further language = one more line like this

// ---- web
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUser, HttpCurrentUser>();
builder.Services.AddSingleton<ITokenService, JwtTokenService>();
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddProblemDetails();
```

Her katman kendi kayıtlarını kendi **genişletme metodunda (extension method)** yapar; `Program.cs` yalnızca dört satırla onları çağırır. Böylece `Program.cs` kısa kalır ve bir katmana sınıf eklendiğinde yalnızca o katmanın dosyası değişir. "Web" başlığındaki iki bağlama dikkat edin: `ICurrentUser` ve `ITokenService` arayüzleri `Business`'ta tanımlıdır, gerçekleştirimleri ise `WebApi`'dedir (`HttpCurrentUser`, `JwtTokenService`), çünkü HTTP bağlamı ve JWT birer web ayrıntısıdır. Bağımlılığın yönü burada gerçekten tersine çevrilmiştir.

Aynı dosyada iki ayar sınıfı da yapılandırmadan bağlanır: `Configure<AnalysisOptions>` (`Analysis` bölümü) ve `Configure<JwtOptions>` (`Jwt` bölümü). Sınıflar bunları `IOptions<T>` olarak alır; eşik değerleri bu yüzden kodun içine gömülü değildir.

## 4. Katman katman kayıtlar

**`AddRefactorIqData`** — `RefactorIQ.Data/DataServiceCollectionExtensions.cs`

- `AddDbContextFactory<RefactorDbContext>(options => options.UseNpgsql(connectionString))`: tek çağrı iki şeyi kaydeder. `RefactorDbContext`'in kendisi Scoped olur (istek başına bir örnek); `IDbContextFactory<RefactorDbContext>` ise kendi kısa ömürlü bağlamına ihtiyaç duyan tek yer olan `AuditLogRepository` içindir.
- `AddHealthChecks().AddDbContextCheck<RefactorDbContext>("database")`: `/health` adresinin veritabanına gerçekten ulaşılıp ulaşılmadığını bildirmesini sağlar.

**`AddDataAccess`** — `RefactorIQ.DataAccess/DataAccessServiceCollectionExtensions.cs`

Hepsi Scoped: açık generic `IGenericRepository<>` → `GenericRepository<>`, ardından `IUserRepository`, `IAnalysisRepository`, `ICodeSmellRepository`, `IRefactoringSuggestionRepository`, `IAuditLogRepository` ve `IUnitOfWork`, her biri aynı adlı somut sınıfına.

**`AddBusiness`** — `RefactorIQ.Business/BusinessServiceCollectionExtensions.cs`

- Singleton: `ILanguageRegistry` → `LanguageRegistry`, `IAnalysisRunner` → `AnalysisRunner`, `IPasswordHasher<User>` → `PasswordHasher<User>`.
- Scoped: `IOwnedAnalysisReader`, `IAuditLogService`, `IAuthService`, `ICodeAnalysisService`, `IAnalysisHistoryService`, `IRefactoringService`, `IDashboardService`, `IRuleCatalogService`, `IDemoAccountSeeder`; her biri `Services` klasöründeki aynı adlı sınıfa.

**`AddCSharpLanguage`** — `RefactorIQ.Languages.CSharp/CSharpLanguageServiceCollectionExtensions.cs`

Hepsi Singleton:

- Altyapı: `MetadataReferenceProvider`, `CSharpAnalysisContextFactory`, `SampleCatalog`.
- Otomatik düzeltmesi olan sekiz kural, `AddRefactoringRule<T>` ile: `RedundantBooleanComparisonRule`, `RedundantIfElseRule`, `DoubleNegationRule`, `UnusedLocalVariableRule`, `RedundantElseRule`, `RedundantCastRule`, `UnusedUsingDirectiveRule`, `RedundantParenthesesRule`.
- Yalnızca tespit eden dört dedektör, `ICodeSmellDetector` olarak: `LongMethodDetector`, `LongParameterListDetector`, `MagicNumberDetector`, `DeepNestingDetector`.
- `CSharpCodeValidator`, `CSharpCodeAnalyzer`, `CSharpRefactoringEngine` ve hepsini dışarıya tek kapıdan sunan `ILanguageProvider` → `CSharpLanguageProvider`.

Düzeltebilen bir kural hem dedektördür hem düzeltme kuralıdır. İki arayüzden de **aynı nesnenin** görünmesi için kayıt şöyle yapılır:

`RefactorIQ.Languages.CSharp/CSharpLanguageServiceCollectionExtensions.cs`
```csharp
    public static IServiceCollection AddRefactoringRule<TRule>(this IServiceCollection services)
        where TRule : class, IRefactoringRule
    {
        services.AddSingleton<TRule>();
        services.AddSingleton<ICodeSmellDetector>(provider => provider.GetRequiredService<TRule>());
        services.AddSingleton<IRefactoringRule>(provider => provider.GetRequiredService<TRule>());
        return services;
    }
```

İlk satır sınıfı kendi tipiyle kaydeder; öteki iki satır "bu arayüz istenirse o tek örneği ver" der. Üç ayrı `AddSingleton<Arayüz, Sınıf>` yazılsaydı aynı kuraldan üç ayrı nesne oluşurdu.

## 5. Ömürler: Singleton, Scoped, Transient

| Ömür | Anlamı | Bu projede |
|---|---|---|
| **Singleton** | Uygulama boyunca tek örnek; bütün istekler paylaşır | Durum tutmayan ya da durumu bilerek paylaşılan sınıflar |
| **Scoped** | Her HTTP isteği için bir örnek; istek bitince atılır | `DbContext` ve ona dayanan her şey |
| **Transient** | Her istendiğinde yeni örnek | Projenin kendi kayıtlarında **yoktur** |

**Scoped olanlar ve nedeni.** `RefactorDbContext` iş parçacığı güvenli (thread-safe) değildir ve okuduğu varlıkları izler; bu yüzden bir isteğe özgü olmalıdır. Repository'ler ve `UnitOfWork` aynı isteğin **aynı** bağlam örneğini paylaşmalıdır ki "bir iş operasyonu = bir transaction" kuralı çalışsın (bkz. [04_REPOSITORY_PATTERN.md](04_REPOSITORY_PATTERN.md), bölüm 6). Servisler repository'lere ve `ICurrentUser`'a bağlı oldukları için onlar da Scoped'dur. `HttpCurrentUser` o isteğin doğrulanmış JWT'sini okur; doğası gereği isteğe aittir.

**Singleton olanlar ve nedeni.**

- Dedektörler, kurallar, motor, doğrulayıcı, `CSharpLanguageProvider` ve `LanguageRegistry` istekten isteğe değişen durum tutmaz: aynı girdi her zaman aynı çıktıyı verir. Her istekte yeniden oluşturmak boşa iştir.
- `MetadataReferenceProvider` .NET çalışma zamanı derlemelerinin başvurularını ilk kullanımda bir kez yükler (`Lazy`) ve paylaşır; istek başına yeniden yüklemek pahalı olurdu.
- `AnalysisRunner` Singleton olmak **zorundadır**: eşzamanlı analiz sayısını sınırlayan `SemaphoreSlim` onun içindedir. Scoped olsaydı her istek kendi sayacını alır ve sınır hiçbir şeyi sınırlamazdı.
- `PasswordHasher<User>` ve `JwtTokenService` durum tutmaz; yalnızca ayarlarını okurlar.

**Transient neden yok?** Her enjeksiyonda taze bir örnek gerektiren, hem durum tutan hem paylaşılmaması gereken bir sınıf bu projede yoktur. Gereksiz yere eklenmemiştir.

Bu seçimler belgede kalmaz, testle korunur: `RefactorIQ.Tests/Architecture/ExtensibilityTests.cs` içindeki `Stateless_parts_are_singletons_and_everything_per_request_is_scoped` testi kayıt listesini okuyup `DataAccess` arayüzlerinin tamamının Scoped, dil modülündeki kayıtların tamamının Singleton olduğunu doğrular.

## 6. Açık generic kayıt

`RefactorIQ.DataAccess/DataAccessServiceCollectionExtensions.cs`
```csharp
        services.AddScoped(typeof(IGenericRepository<>), typeof(GenericRepository<>));
```

**Açık generic (open generic)**, tip parametresi henüz doldurulmamış generic tiptir: `IGenericRepository<>`. Bu tek satır kapsayıcıya şunu söyler: "Kim `IGenericRepository<X>` isterse, X ne olursa olsun `GenericRepository<X>` oluştur." Her varlık için ayrı satır yazmak gerekmez. Tip adı derleme zamanında bilinmediği için `AddScoped<TArayüz, TSınıf>()` biçimi kullanılamaz; `typeof(...)` biçimi bu yüzden vardır. Dürüst not: servisler bugün özel arayüzleri (`IUserRepository` gibi) ister, bu açık kaydı doğrudan kullanan bir üretim sınıfı yoktur; ayrıntısı [04_REPOSITORY_PATTERN.md](04_REPOSITORY_PATTERN.md), bölüm 8'dedir.

## 7. `ValidateScopes`, `ValidateOnBuild` ve "tutsak bağımlılık"

**Tutsak bağımlılık (captive dependency)**, uzun ömürlü bir nesnenin kısa ömürlü bir nesneyi kurucusunda alıp sonsuza dek elinde tutmasıdır. Bu projeden bir örnekle düşünün: Singleton olan `LanguageRegistry` kurucusunda Scoped olan `IAnalysisRepository` isteseydi, o repository ve içindeki `RefactorDbContext` uygulama kapanana kadar yaşardı. Bütün istekler aynı bağlamı paylaşır, iş parçacığı güvenli olmayan nesne aynı anda kullanılır, izlenen varlıklar birikir ve hata ancak yük altında, rastgele ortaya çıkardı.

`RefactorIQ.WebApi/Program.cs`
```csharp
// Catches lifetime mistakes (e.g. a Singleton that captures a Scoped service) at start-up instead of at run time.
builder.Host.UseDefaultServiceProvider(options =>
{
    options.ValidateScopes = true;
    options.ValidateOnBuild = true;
});
```

- **`ValidateScopes`**: Scoped bir servisin Singleton'a enjekte edilmesini ya da kök sağlayıcıdan (istek kapsamı olmadan) çözülmesini istisnayla durdurur.
- **`ValidateOnBuild`**: `builder.Build()` çağrıldığında kayıtlı servislerin gerçekten kurulabilir olduğunu denetler. Eksik bir kayıt ilk isteği beklemez, açılışta ortaya çıkar.

ASP.NET Core bu iki denetimi varsayılan olarak yalnızca Development ortamında açar. Burada açıkça `true` verildiği için, sunumda kullanılan Release kipinde de geçerlidir.

Kodda bu kurala uymak için bilinçli yazılmış iki yer vardır:

- `GlobalExceptionHandler` çerçeve tarafından Singleton olarak kaydedilir, ama Scoped olan `IAuditLogService`'e ihtiyacı vardır. Onu kurucusunda almaz; hata anında `httpContext.RequestServices.GetRequiredService<IAuditLogService>()` ile **o isteğin** kapsamından ister.
- `StartupTasks.PrepareDatabaseAsync` bir HTTP isteğinin dışında çalışır, yani hazır bir kapsam yoktur. Bu yüzden `app.Services.CreateAsyncScope()` ile kendi kapsamını açar; `RefactorDbContext` ve `IDemoAccountSeeder`'ı oradan alır.

`ExtensibilityTests.The_real_container_can_build_every_controller` testi de gerçek kapsayıcıyla her denetleyiciyi tek tek kurdurur.

## 8. `IEnumerable<T>` enjeksiyonu: genişleyebilirliğin anahtarı

Aynı arayüze birden çok sınıf kaydedilirse, kurucusunda `IEnumerable<Arayüz>` isteyen sınıf **hepsini** alır. Sistemin eklentiye açık olmasını sağlayan mekanizma budur:

| Alan sınıf | Aldığı | Sonuç |
|---|---|---|
| `CSharpCodeAnalyzer` | `IEnumerable<ICodeSmellDetector>` | On iki kuralın hiçbirini tanımadan çalıştırır |
| `CSharpRefactoringEngine` | `IEnumerable<IRefactoringRule>` | Düzeltebilen sekiz kuralı alır |
| `CSharpLanguageProvider` | `IEnumerable<ICodeSmellDetector>` | Kural kataloğunu dedektörlerden üretir |
| `LanguageRegistry` | `IEnumerable<ILanguageProvider>` | Dil kimliğinden sağlayıcıya sözlük kurar |

`RefactorIQ.Business/Services/LanguageRegistry.cs`
```csharp
    public LanguageRegistry(IEnumerable<ILanguageProvider> providers)
    {
        Providers = providers.OrderBy(provider => provider.Language.Id, StringComparer.Ordinal).ToList();
        _providersById = Providers.ToDictionary(provider => provider.Language.Id, StringComparer.OrdinalIgnoreCase);
    }
```

Kodun hiçbir yerinde `if (language == "csharp")` ya da kural kimliği üzerinde `switch` yoktur. Yeni bir kural eklemek = bir sınıf yazmak + `AddCSharpLanguage` içine bir satır. Yeni bir dil eklemek = `ILanguageProvider` gerçekleştiren bir proje + `Program.cs`'e bir `Add…Language()` satırı. `CSharpCodeAnalyzer`, `LanguageRegistry` ve servisler değişmez; **açık/kapalı ilkesi (Open/Closed)** tam olarak budur. Bugün yalnızca C# sağlayıcısı vardır; başka dil için yer tutucu sınıf yoktur.

## 9. Testler bir kaydı nasıl ekler ya da değiştirir?

DI'ın ikinci büyük getirisi test edilebilirliktir. Projede sahte nesne (mock) kütüphanesi yoktur; elle yazılmış küçük sahte sınıflar kayıtla devreye sokulur. Bütünleşme testleri gerçek `Program.cs`'i bellekte başlatır (`ApiFactory : WebApplicationFactory<Program>`); `ConfigureTestServices` ise uygulamanın kendi kayıtlarından **sonra** çalışan bir kanca sunar.

**Ekleme** — `RefactorIQ.Tests/Architecture/ExtensibilityTests.cs`
```csharp
        await using var factory = fixture.Factory.WithWebHostBuilder(builder =>
            builder.ConfigureTestServices(services => services.AddSingleton<ILanguageProvider, FakeLanguageProvider>()));
```

`RefactorIQ.Tests/Support/FakeLanguageProvider.cs`, Roslyn kullanmayan ve içinde `TODO` geçen satırları raporlayan uydurma bir "dil"dir. Tek satırlık kayıtla gerçek uygulamaya ikinci sağlayıcı olarak eklenir; C# yerinde durur. `LanguageRegistry` `IEnumerable` aldığı için ikisini de görür ve test, `GET /api/languages` yanıtında `csharp` ile `fake`'in birlikte geldiğini, analizin aynı tablolara aynı şemayla kaydedildiğini doğrular. Hiçbir servis, repository ya da tablo değişmemiştir.

**Değiştirme** — `RefactorIQ.Tests/Integration/PlatformTests.cs`
```csharp
        await using var factory = fixture.Factory.WithWebHostBuilder(builder =>
            builder.ConfigureTestServices(services => services.AddScoped<IDashboardService, FailingDashboardService>()));
```

Tek bir örnek istendiğinde kapsayıcı aynı arayüz için **son** kaydı verir. Test kaydı sonradan eklendiğinden `DashboardController` gerçek `DashboardService` yerine her çağrıda istisna fırlatan `FailingDashboardService`'i alır; böylece "beklenmeyen hata istemciye iç ayrıntı sızdırmadan 500 olarak dönüyor mu?" sorusu sınanır. Aynı mekanizmanın iki yüzü: `IEnumerable` isteyen hepsini, tek örnek isteyen sonuncuyu alır.

İki yardımcı daha vardır. `RefactorIQ.Tests/Support/CSharpTestHost.cs` birim testleri için küçük bir kapsayıcı kurar ve `AddCSharpLanguage()`'i çağırır; testler elle dizilmiş nesneleri değil, üretimdeki kaydın aynısını sınar ve isterlerse araya ek bir dedektör kaydedebilirler. `IntegrationFixture` ise servis değil **yapılandırma** değiştirir: ortam değişkenleriyle uygulamayı test veritabanına yönlendirir (bkz. [03_DATABASE.md](03_DATABASE.md), bölüm 10).

## 10. Özet tablo: arayüz → sınıf → ömür → neden

| Bu arayüz / tip | Hangi sınıf | Ömür | Neden |
|---|---|---|---|
| `RefactorDbContext` | kendisi | Scoped | İstek başına bir iş birimi; iş parçacığı güvenli değil |
| `IDbContextFactory<RefactorDbContext>` | EF Core'un fabrikası | Singleton | Durumsuz; denetim kaydı için kısa ömürlü bağlam üretir |
| `IGenericRepository<>` | `GenericRepository<>` | Scoped | İsteğin bağlamını kullanır (açık generic kayıt) |
| `IUserRepository` | `UserRepository` | Scoped | İsteğin bağlamını kullanır |
| `IAnalysisRepository` | `AnalysisRepository` | Scoped | İsteğin bağlamını kullanır |
| `ICodeSmellRepository` | `CodeSmellRepository` | Scoped | İsteğin bağlamını kullanır |
| `IRefactoringSuggestionRepository` | `RefactoringSuggestionRepository` | Scoped | İsteğin bağlamını kullanır |
| `IAuditLogRepository` | `AuditLogRepository` | Scoped | Katmanın öteki kayıtlarıyla aynı; bağlamını fabrikadan kendisi açar |
| `IUnitOfWork` | `UnitOfWork` | Scoped | Repository'lerle aynı bağlamı kaydetmek zorunda |
| `ILanguageRegistry` | `LanguageRegistry` | Singleton | Açılışta kurulan, değişmeyen sözlük |
| `IAnalysisRunner` | `AnalysisRunner` | Singleton | Eşzamanlılık yuvaları bütün isteklerce paylaşılmalı |
| `IPasswordHasher<User>` | `PasswordHasher<User>` | Singleton | Durumsuz |
| `IOwnedAnalysisReader` | `OwnedAnalysisReader` | Scoped | Repository'ye ve o anki kullanıcıya bağlı |
| `IAuditLogService` | `AuditLogService` | Scoped | O anki kullanıcıya (`ICurrentUser`) bağlı |
| `IAuthService` | `AuthService` | Scoped | Repository ve iş birimi kullanır |
| `ICodeAnalysisService` | `CodeAnalysisService` | Scoped | Repository ve iş birimi kullanır |
| `IAnalysisHistoryService` | `AnalysisHistoryService` | Scoped | Repository ve iş birimi kullanır |
| `IRefactoringService` | `RefactoringService` | Scoped | İş birimi ve sahiplik okuyucusu kullanır |
| `IDashboardService` | `DashboardService` | Scoped | Repository'leri ve o anki kullanıcıyı kullanır |
| `IRuleCatalogService` | `RuleCatalogService` | Scoped | Katmanın öteki servisleriyle aynı (yalnızca `ILanguageRegistry` kullanır) |
| `IDemoAccountSeeder` | `DemoAccountSeeder` | Scoped | Repository ve iş birimi kullanır |
| `ICodeSmellDetector` (on iki kayıt) | sekiz kural + dört dedektör | Singleton | Durumsuz strateji nesneleri |
| `IRefactoringRule` (üç kayıt) | `RedundantBooleanComparisonRule`, `RedundantIfElseRule`, `DoubleNegationRule` | Singleton | Dedektör kaydıyla aynı nesne |
| `ILanguageProvider` | `CSharpLanguageProvider` | Singleton | Durumsuz; içindeki her parça Singleton |
| `CSharpCodeAnalyzer`, `CSharpRefactoringEngine`, `CSharpCodeValidator` | kendileri | Singleton | İstek durumu tutmazlar |
| `MetadataReferenceProvider`, `CSharpAnalysisContextFactory`, `SampleCatalog` | kendileri | Singleton | Pahalı yükleme bir kez yapılır ve paylaşılır |
| `ICurrentUser` | `HttpCurrentUser` | Scoped | O isteğin JWT'sini okur |
| `ITokenService` | `JwtTokenService` | Singleton | Durumsuz; yalnızca `IOptions<JwtOptions>` okur |
| `IExceptionHandler` | `GlobalExceptionHandler` | Singleton (çerçeve belirler) | Scoped servisi kurucudan değil istek kapsamından alır |

## Hocaya nasıl anlatırım?

"Dependency Inversion ilkedir: servislerim somut sınıflara değil arayüzlere bağlıdır. Dependency Injection tekniktir: bu arayüzleri kurucudan alırım; kodda gördüğünüz parantezli sınıf tanımı C#'ın birincil kurucu sözdizimidir. Bağlamaların yapıldığı tek yer `Program.cs`'tir; her katman kendi kayıtlarını `AddRefactorIqData`, `AddDataAccess`, `AddBusiness` ve `AddCSharpLanguage` metotlarında yapar. `DbContext`, repository'ler ve servisler Scoped'dur, çünkü bir istek tek bir iş birimidir; dedektörler, kurallar ve `LanguageRegistry` durum tutmadığı için, `AnalysisRunner` ise eşzamanlılık sınırını paylaşmak zorunda olduğu için Singleton'dır. `ValidateScopes` ve `ValidateOnBuild` açık olduğundan bir Singleton'ın Scoped bir servisi tutsak alması açılışta hata verir. Yeni bir kural ya da dil eklemek tek bir kayıt satırıdır, çünkü analizci ve kayıt defteri `IEnumerable` olarak hepsini alır; testte sahte bir dil sağlayıcısını tek satırla gerçek uygulamaya ekleyerek bunu kanıtlıyorum."
