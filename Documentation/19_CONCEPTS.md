# 19 — Kavramlar Sözlüğü: Her Kavram Bu Projede Nerede?

## Bu doküman ne işe yarar?

Hocanın sorabileceği her temel kavramı önce sade bir Türkçe tanımla, sonra **RefactorIQ'nun gerçek kodundaki yeriyle** anlatır. Amaç ezber değil: ekranda açılan dosyada "bu kavram işte şu satırlarda" diyebilmektir. Kavramların derin anlatımı diğer dokümanlardadır; burada her başlık kısa tutulmuş ve ilgili dokümana bağlantı verilmiştir.

Dosya dosya açıklama için [20_FILE_GUIDE.md](20_FILE_GUIDE.md), akış anlatımı için [10_CODE_WALKTHROUGH.md](10_CODE_WALKTHROUGH.md), soru-cevap provası için [11_EXAM_QUESTIONS.md](11_EXAM_QUESTIONS.md) dosyasına bakın.

---

## A. Nesne yönelimli programlama

### 1. Sınıf (Class)

Sınıf, veriyi (alan/özellik) ve o veriyle çalışan davranışı (metot) tek bir tür altında toplayan kalıptır; kendi başına bellekte yer tutmaz, nesnelerin nasıl olacağını tarif eder.

**Bu projede nerede?** Kural olarak her `.cs` dosyasında tek bir public sınıf bulunur; küçük ilişkili arayüzler, kayıtlar ve istisnalar ise `Contracts.cs`, `Models.cs`, `AppExceptions.cs` gibi tek bir özellik dosyasında toplanır. İki uç örnek: `RefactorIQ.Common/Entities/User.cs` içindeki `User` yalnızca veri taşır; `RefactorIQ.Business/Services/CodeAnalysisService.cs` içindeki `CodeAnalysisService` ise veri tutmaz, bir kullanım senaryosunu (`CreateAsync`) yürütür.

### 2. Nesne (Object)

Nesne, bir sınıftan çalışma anında üretilen somut örnektir. Sınıf "kullanıcı nasıl bir şeydir?" sorusunu, nesne "şu anda kayıt olan kullanıcı"yı karşılar.

**Bu projede nerede?** Nesneler iki yolla doğar: (1) veri nesnelerini kod `new` ile üretir, (2) servis nesnelerini bağımlılık enjeksiyonu kabı (DI container) üretir — `new CodeAnalysisService(...)` satırı kodda hiç yoktur. Birinci yolun örneği, `RefactorIQ.Business/Services/AuthService.cs`, `AuthService.RegisterAsync`:

```csharp
        var user = new User
        {
            UserName = userName,
            NormalizedUserName = normalizedUserName,
            Email = email,
            NormalizedEmail = normalizedEmail,
            Role = UserRole.User, // a role can never be chosen by the person registering
            CreatedAtUtc = DateTime.UtcNow
        };
```

### 3. Arayüz (Interface)

Arayüz bir **sözleşmedir**: "bu türü uygulayan sınıf şu üyeleri sunmak zorundadır" der, nasıl yapılacağını söylemez. Çağıran taraf yalnızca sözleşmeyi bilir; arkadaki sınıf değişse de çağıran kod değişmez.

**Bu projede nerede?** Kural motorunun sözleşmesi `RefactorIQ.Languages.CSharp/Detectors/ICodeSmellDetector.cs` dosyasındadır:

```csharp
public interface ICodeSmellDetector
{
    RuleDescriptor Rule { get; }

    IReadOnlyList<DetectedSmell> Detect(CSharpAnalysisContext context);
}
```

Projedeki diğer arayüz grupları: `RefactorIQ.Common/Analysis/Contracts.cs` (dil sözleşmeleri), `RefactorIQ.DataAccess/Interfaces/` (repository'ler ve `IUnitOfWork`), `RefactorIQ.Business/Interfaces/` (servisler, `ICurrentUser`, `ITokenService`).

### 4. Soyut sınıf (Abstract class)

Soyut sınıf, doğrudan `new` ile örneklenemeyen, **bir kısmı yazılmış bir kısmı alt sınıfa bırakılmış** taban sınıftır. Ortak kod tek yerde durur, farklılaşan adımlar `abstract` üyelerle alt sınıflara zorunlu kılınır.

**Bu projede nerede?** `RefactorIQ.Languages.CSharp/Refactoring/FixableRuleBase.cs`:

```csharp
public abstract class FixableRuleBase : IRefactoringRule
{
    public abstract RuleDescriptor Rule { get; }

    public abstract bool IsMatch(SyntaxNode node);

    public abstract FixDecision Evaluate(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken);

    public abstract CodeEdit CreateEdit(SyntaxNode node, SemanticModel model);

    protected abstract (string Message, IReadOnlyDictionary<string, string> Args) Describe(SyntaxNode node);
```

Bu beş üyenin altında, gövdesi yazılmış tek metot `Detect` durur: ağaçtaki düğümleri gezer, `IsMatch` → `IsSmell` → `Evaluate` → `Describe` → (güvenliyse) `CreateEdit` sırasını işletir. Bu, Şablon Metot (Template Method) desenidir. Sekiz düzeltme kuralının hepsi bu sınıftan türer; bir düğümü tek bir düğümle değiştiren dördü, araya giren ikinci soyut sınıf `RefactoringRuleBase` üzerinden (o da `CreateEdit`'i `CreateReplacement` cinsinden bir kez yazar). Diğer soyut sınıflar: `RefactorIQ.Common/Entities/BaseEntity.cs` (`Id`, `CreatedAtUtc`) ve `RefactorIQ.Common/Errors/AppExceptions.cs` içindeki `AppException`.

**Arayüz mü, soyut sınıf mı? Bizim iki örneğimizle karşılaştırma**

| Soru | Arayüz: `ICodeSmellDetector` | Soyut sınıf: `FixableRuleBase` |
|---|---|---|
| Ne söyler? | Yalnızca "ne yapılacak": `Rule` ve `Detect` | "Ne yapılacak" + ortak kısmın "nasıl yapılacağı": `Detect` döngüsü hazır |
| Gövde ve durum | Gövde yok, alan yok (C# varsayılan gövdeye izin verir; projede kullanılmıyor) | `Detect` gövdeli, beş üye `abstract` |
| Çoklu kullanım | Bir sınıf birden çok arayüz uygulayabilir (`AnalysisRunner : IAnalysisRunner, IDisposable`) | Bir sınıf tek bir taban sınıftan türeyebilir |
| Kimler kullanıyor? | Dört "yalnızca tespit" dedektörü doğrudan, sekiz düzeltilebilir kural dolaylı olarak | Yalnızca sekiz düzeltilebilir kural (RF001–RF003, RF008–RF012) |
| Neden bu seçim? | Dedektörlerin ortak **kodu** yok, yalnızca ortak **sözleşmesi** var | Üç kuralın tespit döngüsü birebir aynı; tekrar etmemek (DRY) için tabana alındı |

Kısa cevap: *ortak sözleşme gerekiyorsa arayüz, ortak kod da gerekiyorsa soyut sınıf.* Bizde ikisi birlikte kullanılır: `FixableRuleBase` de bir arayüzü (`IRefactoringRule`) uygular.

### 5. Kalıtım (Inheritance)

Kalıtım, bir sınıfın başka bir sınıfın üyelerini devralıp üzerine ekleme yapmasıdır ("... bir tür ...dır" ilişkisi).

**Bu projede nerede?** `RefactorIQ.DataAccess/Concrete/AnalysisRepository.cs`:

```csharp
public class AnalysisRepository(RefactorDbContext context) : GenericRepository<Analysis>(context), IAnalysisRepository
```

`AnalysisRepository`, yedi temel metodu `GenericRepository<Analysis>`'ten devralır ve yalnızca kendine özgü iki sorguyu ekler. Diğer zincirler: `User`, `Analysis`, `CodeSmell`, `RefactoringSuggestion`, `AuditLog` → `BaseEntity`; `UnsupportedLanguageException` → `RequestValidationException` → `AppException`; `DoubleNegationRule` → `RefactoringRuleBase`. Arayüzler de kalıtım yapar: `IRefactoringRule : ICodeSmellDetector`.

### 6. Çok biçimlilik (Polymorphism)

Aynı çağrının, nesnenin gerçek türüne göre farklı davranmasıdır. Çağıran kod `detector.Detect(...)` yazar; hangi `Detect`'in çalışacağına çalışma anında nesnenin türü karar verir.

**Bu projede nerede?** `RefactorIQ.Languages.CSharp/Analysis/CSharpCodeAnalyzer.cs`, `AnalyzeCore`:

```csharp
        var findings = _detectors
            .SelectMany(detector => detector.Detect(context).Select(smell => ToFinding(detector, smell, context, validation.CompilationValid)))
            .OrderBy(finding => finding.Location.SpanStart)
            .ThenBy(finding => finding.Location.SpanLength)
            .ThenBy(finding => finding.RuleId, StringComparer.Ordinal)
            .ToList();
```

`_detectors` listesinde on iki farklı sınıf vardır; analizci hiçbirinin adını bilmez. Kodda `if (ruleId == "RF004")` gibi bir dal yoktur — çok biçimlilik bunu gereksiz kılar.

### 7. Kapsülleme (Encapsulation)

Bir sınıfın iç durumunu dışarıdan gizleyip yalnızca kontrollü üyeler üzerinden erişime açmasıdır (`private`, `protected`, `internal`, salt-okunur özellikler).

**Bu projede nerede?** `RefactorIQ.Business/Services/AnalysisRunner.cs` içindeki `_slots` (`private readonly SemaphoreSlim`) dışarıdan görülmez; tek giriş `RunAsync`'tir. `RefactorIQ.Business/Services/LanguageRegistry.cs` sözlüğünü (`_providersById`) gizler; dışarıya yalnızca salt-okunur `Providers` listesini ve `GetRequired` metodunu açar. `RefactorIQ.Languages.CSharp/Analysis/CSharpAnalysisContext.cs` sınıfının kurucusu `internal`, özellikleri yalnızca `get`'tir: bağlam oluştuktan sonra değiştirilemez. Dürüst not: entity sınıfları EF Core'un doldurabilmesi için `public set` kullanır; `Analysis.OriginalCode`'un değişmezliğini setter değil, servis kodu ve testler korur.

### 8. Soyutlama (Abstraction)

Ayrıntıyı gizleyip yalnızca işe yarayan özü göstermektir. Kapsülleme "nasıl gizlerim?", soyutlama "neyi göstermem yeter?" sorusudur.

**Bu projede nerede?** İş katmanı Roslyn'in varlığından habersizdir; gördüğü tek şey `RefactorIQ.Common/Analysis/Contracts.cs` içindeki `ILanguageProvider`'dır. Aynı şekilde servisler "isteği kim yaptı?" sorusunu `HttpContext`'ten değil, `RefactorIQ.Business/Interfaces/ICurrentUser.cs` soyutlamasından öğrenir.

### 9. Kurucu (Constructor) ve birincil kurucu (primary constructor)

Kurucu, nesne oluşturulurken bir kez çalışan ve nesneyi geçerli bir başlangıç durumuna getiren özel metottur. Bu projede kurucuların asıl görevi **bağımlılıkları almak**tır.

**Bu projede nerede?** Klasik biçim, `RefactorIQ.Business/Services/LanguageRegistry.cs`:

```csharp
    public LanguageRegistry(IEnumerable<ILanguageProvider> providers)
    {
        Providers = providers.OrderBy(provider => provider.Language.Id, StringComparer.Ordinal).ToList();
        _providersById = Providers.ToDictionary(provider => provider.Language.Id, StringComparer.OrdinalIgnoreCase);
    }
```

Sınıfların çoğu ise C#'ın birincil kurucu yazımını kullanır: parametreler sınıf adının yanında yazılır ve gövdenin her yerinde kullanılabilir. Örnek: `public class UnitOfWork(RefactorDbContext context) : IUnitOfWork`. Kalıtımda parametre tabana da aktarılır: `GenericRepository<Analysis>(context)`. `AppException`'ın kurucusu `protected`'tır; böylece yalnızca alt sınıflar çağırabilir.

---

## B. C# dili

### 10. `record`

`record`, **değer eşitliği** olan ve varsayılan olarak değiştirilemeyen veri türüdür: iki kaydın tüm alanları eşitse kayıtlar eşittir. Tek satırda tanımlanır, `with` ifadesiyle değiştirilmiş kopyası alınır.

**Bu projede nerede?** Tüm DTO'lar (`RefactorIQ.Common/Dtos/`) ve analiz modelleri (`RefactorIQ.Common/Analysis/Models.cs`) `sealed record`'dur:

```csharp
public sealed record FixTarget(string RuleId, int SpanStart, int SpanLength);
```

Değer eşitliği gerçekten kullanılır: `RefactoringService.ComputeAsync` bulguları `FixTarget` anahtarlı sözlüğe koyar ve yeni oluşturduğu bir `FixTarget` ile arar. `with` örneği `CSharpRefactoringEngine.RefactorCore` içindedir (`fix with { Status = FixStatus.Rejected, ... }`). Entity'ler ise bilerek `class`'tır: EF Core onları kimlikleriyle (Id) izler.

### 11. Genel türler (Generic types)

Tür parametresi alan sınıf, arayüz veya metotlardır; aynı kod farklı türler için tür güvenliğini kaybetmeden yeniden kullanılır.

**Bu projede nerede?** `RefactorIQ.Common/Dtos/AnalysisDtos.cs`:

```csharp
public sealed record PagedResult<T>(IReadOnlyList<T> Items, int Page, int PageSize, int TotalCount);
```

Aynı kayıt hem analiz geçmişi (`PagedResult<AnalysisSummaryDto>`) hem denetim kayıtları (`PagedResult<AuditLogDto>`) için kullanılır. Kısıtlı (constraint) örnek: `IGenericRepository<TEntity> where TEntity : BaseEntity` — yalnızca entity'ler için repository üretilebilir. Genel metot örneği: `IAnalysisRunner.RunAsync<T>`.

### 12. LINQ (Language Integrated Query)

Koleksiyonları ve veritabanı sorgularını aynı metot zinciriyle (`Where`, `Select`, `OrderBy`, `GroupBy`…) yazmayı sağlayan dil özelliğidir. `IEnumerable` üzerinde bellekte çalışır; `IQueryable` üzerinde EF Core tarafından SQL'e çevrilir.

**Bu projede nerede?** SQL'e çevrilen örnek, `RefactorIQ.DataAccess/Concrete/CodeSmellRepository.cs`, `CountByRuleAsync`:

```csharp
        var groups = await Set
            .Where(smell => smell.Analysis.UserId == userId)
            .GroupBy(smell => smell.RuleId)
            .Select(group => new { group.Key, Count = group.Count() })
            .ToListAsync(cancellationToken);
```

Gruplama ve sayma veritabanında yapılır; geriye kural başına tek satır gelir. Bellekte çalışan LINQ örneği 6. başlıktaki `SelectMany … OrderBy … ThenBy` zinciridir. Sorgu, `ToListAsync` gibi sonlandırıcı bir çağrıya kadar çalışmaz (ertelenmiş yürütme).

### 13. Lambda ifadeleri (Lambda expressions)

Adı olmayan, yerinde yazılan küçük fonksiyondur: `parametre => ifade`.

**Bu projede nerede?** İki farklı kullanım vardır. (1) **Temsilci (delegate)** olarak — çalıştırılacak kod, `CodeAnalysisService.CreateAsync`:

```csharp
            result = await runner.RunAsync(token => provider.Analyzer.Analyze(source, token), cancellationToken);
```

(2) **İfade ağacı (expression tree)** olarak — çalıştırılmaz, EF Core tarafından okunup SQL'e çevrilir: `IGenericRepository.AnyAsync(Expression<Func<TEntity, bool>> predicate, ...)` ve onu çağıran `users.AnyAsync(user => user.NormalizedUserName == normalizedUserName, cancellationToken)`. Bu ayrım refactoring güvenliğinde de önemlidir: ifade ağacının içindeki kod "veri" olduğu için kurallar oraya dokunmaz (`SyntaxGuards.IsInsideExpressionTree`).

### 14. `async` / `await`

Uzun süren giriş-çıkış işlemlerinde (veritabanı, ağ) iş parçacığını bekletmeden çalışmayı sağlar. `await` görülen yerde metot "duraklar", iş parçacığı başka isteklere hizmet eder, sonuç gelince kaldığı yerden devam eder.

**Bu projede nerede?** Zincir uçtan uca asenkrondur: `AnalysesController.Create` → `CodeAnalysisService.CreateAsync` → `UnitOfWork.SaveChangesAsync` → EF Core. Asenkron metotların adı `Async` ile biter. `.Result` / `.Wait()` ile bloke eden çağrı yoktur; bunu `RefactorIQ.Tests/Architecture/SourceRuleTests.cs` içindeki `Async_code_is_never_blocked` testi denetler. Roslyn analizi G/Ç değil işlemci işidir ve senkrondur (`ICodeAnalyzer.Analyze`); onu `AnalysisRunner.RunAsync` `Task.Run` ile arka plana alıp beklenebilir hale getirir.

### 15. `Task`

"İleride tamamlanacak iş"i temsil eden nesnedir. `Task` sonuç döndürmeyen, `Task<T>` `T` türünde sonuç döndüren işi ifade eder; `await` bu nesneyi bekler.

**Bu projede nerede?** `ICodeAnalysisService.CreateAsync` → `Task<AnalysisDetailDto>`; `IAuditLogService.WriteAsync` → `Task`; `GlobalExceptionHandler.TryHandleAsync` → `ValueTask<bool>` (çerçevenin `IExceptionHandler` sözleşmesi böyle ister). `Task.Run` yalnızca `AnalysisRunner`'da, işlemci yoğun analizi istek iş parçacığından ayırmak için kullanılır.

### 16. `CancellationToken`

Devam eden bir işe "artık gerek kalmadı, dur" demenin standart yoludur. Token metottan metoda parametre olarak taşınır; iş uygun noktalarda token'a bakıp kendini sonlandırır.

**Bu projede nerede?** Her asenkron controller eylemi ASP.NET Core'dan bir `CancellationToken` alır (istemci bağlantıyı keserse tetiklenir) ve onu servise, servis de repository'ye aktarır. `RefactorIQ.Business/Services/AnalysisRunner.cs` buna süre sınırını ekler:

```csharp
        // Cancelled by the caller (request aborted) or by the time limit, whichever comes first.
        var limit = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        limit.CancelAfter(TimeSpan.FromSeconds(_timeoutSeconds));
```

Dedektörler döngülerinde `context.CancellationToken.ThrowIfCancellationRequested()` çağırır. Bilinçli istisna: `AuditLogService.WriteAsync` `CancellationToken.None` kullanır, çünkü olay gerçekleşmiştir ve kaydı düşülmelidir. Sınır: Roslyn'in bazı aşamaları iptale bakmaz; ayrıntı [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md) dosyasındadır.

---

## C. Tasarım

### 17. Bağımlılık enjeksiyonu (Dependency Injection, DI)

Bir sınıfın ihtiyaç duyduğu nesneleri kendisinin `new` ile üretmesi yerine **dışarıdan, kurucu parametresi olarak almasıdır**. Nesneleri üretip dağıtan parçaya kap (container) denir.

**Bu projede nerede?** Her katman kendi kayıtlarını bir uzantı metodunda yapar; `RefactorIQ.WebApi/Program.cs` bunları çağırır:

```csharp
builder.Services.AddRefactorIqData(connectionString);
builder.Services.AddDataAccess();
builder.Services.AddBusiness();
builder.Services.AddCSharpLanguage(); // a further language = one more line like this
```

Ömürler: durum tutmayan dedektör, kural, dil sağlayıcı, `LanguageRegistry` ve `AnalysisRunner` **Singleton**; servisler, repository'ler, `UnitOfWork` ve `DbContext` **Scoped** (istek başına bir örnek). `Program.cs` içindeki `ValidateScopes` ve `ValidateOnBuild` ayarları, bir Singleton'ın Scoped servis yakalaması gibi hataları uygulama açılırken yakalar. Ayrıntı: [05_DEPENDENCY_INJECTION.md](05_DEPENDENCY_INJECTION.md).

### 18. Bağımlılıkların tersine çevrilmesi (Dependency Inversion)

SOLID'in "D"sidir: üst düzey kod (iş kuralları) alt düzey ayrıntıya (veritabanı, HTTP, Roslyn) değil, **soyutlamaya** bağlı olmalıdır; ayrıntı da o soyutlamayı uygular.

**Bu projede nerede?** `ITokenService` arayüzü Business'ta tanımlıdır, uygulaması `JwtTokenService` ise WebApi'dedir: JWT bir taşıma ayrıntısıdır, iş katmanı onu bilmez. Aynı desen: `ICurrentUser` (Business) ← `HttpCurrentUser` (WebApi); `ILanguageProvider` (Common) ← `CSharpLanguageProvider` (Languages.CSharp). **DI ile farkı:** Dependency Inversion bir *ilke*dir ("soyutlamaya bağlan"); Dependency Injection o soyutlamayı sınıfa ulaştırmanın *tekniği*dir.

### 19. Genel repository (Generic Repository)

Tüm entity'ler için ortak olan temel veri işlemlerini tek bir genel sınıfta toplamaktır; her entity için aynı `GetById`/`Add`/`Remove` kodunu tekrar yazmamak içindir.

**Bu projede nerede?** `RefactorIQ.DataAccess/Interfaces/IGenericRepository.cs` yalnızca yedi metot içerir: `GetByIdAsync`, `ListAsync`, `AnyAsync`, `CountAsync`, `Add`, `Update`, `Remove`. `SaveChanges` ve "hepsini sil" türü metot bilerek yoktur. Tek uygulama `RefactorIQ.DataAccess/Concrete/GenericRepository.cs`'tir ve açık genel tür olarak kaydedilir (`DataAccessServiceCollectionExtensions.AddDataAccess`):

```csharp
        services.AddScoped(typeof(IGenericRepository<>), typeof(GenericRepository<>));
```

### 20. Repository deseni (Repository Pattern)

Veri erişimini iş kurallarından ayıran ara katmandır: servis "sahibine ait analizi getir" der, bunun hangi sorguyla yapıldığını bilmez.

**Bu projede nerede?** Özel sorgular özel repository'lerdedir. `RefactorIQ.DataAccess/Concrete/UserRepository.cs`:

```csharp
public class UserRepository(RefactorDbContext context) : GenericRepository<User>(context), IUserRepository
{
    public Task<User?> FindByLoginAsync(string normalizedLogin, CancellationToken cancellationToken) =>
        Set.FirstOrDefaultAsync(
            user => user.NormalizedUserName == normalizedLogin || user.NormalizedEmail == normalizedLogin,
            cancellationToken);
}
```

Servisler `IQueryable` görmez; controller'lar repository'ye hiç dokunmaz. `IAuditLogRepository` genel arayüzden bilerek türemez: denetim kaydı yalnızca eklenir, güncellenmez ve silinmez. Ayrıntı: [04_REPOSITORY_PATTERN.md](04_REPOSITORY_PATTERN.md).

![Servisler ve repository'ler](diagrams/03-class-services-repositories.png)

### 21. İş birimi (Unit of Work)

Bir iş operasyonunda yapılan tüm değişikliklerin **tek seferde, tek işlem (transaction) olarak** kaydedilmesini sağlayan nesnedir: ya hepsi yazılır ya hiçbiri.

**Bu projede nerede?** Repository'ler kaydetmez; servis işin sonunda bir kez `IUnitOfWork.SaveChangesAsync` çağırır. `RefactorIQ.DataAccess/Concrete/UnitOfWork.cs`:

```csharp
        try
        {
            // SaveChanges wraps all pending changes in one transaction: everything is written or nothing is.
            return await context.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            // The row version (xmin) no longer matches: another request changed or deleted the row first.
            throw new ConcurrencyConflictException();
        }
```

Örnek: bir analiz, bulguları ve önerileriyle birlikte tek `SaveChangesAsync` ile yazılır (`CodeAnalysisService.CreateAsync`). `UnitOfWork` ayrıca veritabanı hatalarını uygulamanın kendi istisnasına çevirir; böylece iş katmanı EF Core türü görmez.

### 22. Strateji deseni (Strategy Pattern)

Aynı işi yapan birbirinin yerine geçebilir algoritmaları ortak bir arayüzün arkasına koyup çalışma anında seçmek ya da hepsini sırayla çalıştırmaktır.

**Bu projede nerede?** Her kod kokusu bir stratejidir. Kayıtlar `RefactorIQ.Languages.CSharp/CSharpLanguageServiceCollectionExtensions.cs` dosyasındadır:

```csharp
        // Rules with an automatic fix.
        services.AddRefactoringRule<RedundantBooleanComparisonRule>();
        services.AddRefactoringRule<RedundantIfElseRule>();
        services.AddRefactoringRule<DoubleNegationRule>();

        // Detection-only rules.
        services.AddSingleton<ICodeSmellDetector, LongMethodDetector>();
        services.AddSingleton<ICodeSmellDetector, LongParameterListDetector>();
        services.AddSingleton<ICodeSmellDetector, MagicNumberDetector>();
        services.AddSingleton<ICodeSmellDetector, DeepNestingDetector>();
```

`CSharpCodeAnalyzer` bunları `IEnumerable<ICodeSmellDetector>`, `CSharpRefactoringEngine` ise `IEnumerable<IRefactoringRule>` olarak alır. Düzeltilebilir bir kural tek nesnedir ama iki arayüzden görünür (`AddRefactoringRule<TRule>`). Yeni kural = yeni sınıf + bir kayıt satırı. Aynı fikir dil düzeyinde de vardır: `ILanguageProvider` her programlama dili için bir stratejidir.

![Analiz motorunun sınıfları](diagrams/02-class-analysis-engine.png)

### 23. Veri aktarım nesnesi (DTO, Data Transfer Object)

Katmanlar ya da ağ üzerinden taşınmak için tasarlanmış, davranışı olmayan düz veri nesnesidir. Amaç, iç modeli (entity) dış dünyaya açmamaktır.

**Bu projede nerede?** `RefactorIQ.Common/Dtos/AuthDtos.cs`:

```csharp
/// <summary>Public view of a user. Never contains the password hash.</summary>
public sealed record UserDto(int Id, string UserName, string Email, string Role);
```

`User` entity'sinde `PasswordHash` vardır, `UserDto`'da yoktur. Dönüşümler elle yazılmıştır: `RefactorIQ.Business/Mapping/AnalysisMapper.cs` ve `AuthService.ToDto`. Controller'ların entity alıp döndürmediğini mimari testler denetler (`LayerDependencyTests.Controllers_never_accept_or_return_database_entities`).

### 24. Varlık (Entity)

Veritabanında bir satıra karşılık gelen ve kimliği (birincil anahtar) olan sınıftır.

**Bu projede nerede?** `RefactorIQ.Common/Entities/` klasöründe beş entity vardır: `User`, `Analysis`, `CodeSmell`, `RefactoringSuggestion`, `AuditLog`; hepsi `BaseEntity`'den türer. Bunlar sade sınıflardır (POCO): üzerlerinde EF Core özniteliği yoktur, eşleme `RefactorIQ.Data/Configurations/` altında Fluent API ile yapılır. Tablolar ve ilişkiler: [03_DATABASE.md](03_DATABASE.md).

---

## D. Veri erişimi

### 25. `DbContext`

EF Core'un veritabanıyla konuşan ana sınıfıdır: bağlantıyı yönetir, yüklenen entity'lerdeki değişiklikleri izler ve `SaveChanges` ile bunları SQL'e çevirir.

**Bu projede nerede?** `RefactorIQ.Data/RefactorDbContext.cs`. Sınıf yalnızca modeli tarif eder; sorgular repository'lerdedir. `OnModelCreating` tek satırdır: `ApplyConfigurationsFromAssembly` ile `Configurations/` klasöründeki sınıfları yükler. Ömrü Scoped'dur: bir HTTP isteği = bir `DbContext` = bir iş birimi. Kayıt `RefactorIQ.Data/DataServiceCollectionExtensions.cs` içindeki `AddRefactorIqData` metodundadır.

### 26. `DbSet`

`DbContext` içinde bir entity türünün (bir tablonun) sorgulanabilir koleksiyonudur.

**Bu projede nerede?** `RefactorIQ.Data/RefactorDbContext.cs`:

```csharp
    public DbSet<Analysis> Analyses => Set<Analysis>();
```

Beş `DbSet` vardır: `Users`, `Analyses`, `CodeSmells`, `RefactoringSuggestions`, `AuditLogs`. Genel repository aynı şeye tür parametresiyle ulaşır: `GenericRepository<TEntity>.Set` → `Context.Set<TEntity>()`.

### 27. Göç (Migration)

Veritabanı şemasındaki değişikliklerin sürümlenmiş C# dosyaları olarak tutulmasıdır; şema, koddan üretilir (Code First) ve her ortamda aynı adımlarla kurulur.

**Bu projede nerede?** `RefactorIQ.Data/Migrations/` altında tek göç vardır: `InitialCreate` (beş tablo, yabancı anahtarlar, dizinler). Göçü `RefactorIQ.Data/DatabaseMigrator.cs` uygular. Uygulama `--migrate` argümanıyla başlatılırsa (`StartupTasks.MigrateAsync`) şema sahibi rolle göçleri uygular ve kapanır; normal açılışta ise `StartupTasks.PrepareDatabaseAsync` yalnızca bekleyen göç var mı diye bakar, varsa başlamayı reddeder. Yeni göç komutu: `dotnet ef migrations add <Name> --project RefactorIQ.Data --startup-project RefactorIQ.Data`.

### 28. PostgreSQL

Açık kaynaklı ilişkisel veritabanı yönetim sistemidir.

**Bu projede nerede?** Projeye özel bir küme (cluster) `%LOCALAPPDATA%\RefactorIQ\pgdata` altında, 5433 portunda çalışır. Üç rol vardır: `refactoriq_migrator` (şema sahibi, yalnızca göç), `refactoriq_app` (çalışma anı, yalnızca veri işlemleri), `refactoriq_test` (yalnızca `refactoriq_test` veritabanı). PostgreSQL'e özgü kullanılan özellikler: iyimser eşzamanlılık için `xmin` sistem sütunu (`AnalysisConfiguration` → `IsRowVersion()`), `jsonb` sütunlar (`DiagnosticsJson`, `MessageArgsJson`) ve `CK_Users_Role` denetim kısıtı. Bellek içi veritabanı ya da SQLite hiçbir yerde kullanılmaz; testler de gerçek PostgreSQL'de çalışır. Ayrıntı: [03_DATABASE.md](03_DATABASE.md).

### 29. Npgsql

.NET için PostgreSQL sürücüsü ve onun EF Core sağlayıcısıdır; EF Core'un ürettiği sorguları PostgreSQL'in anlayacağı biçimde gönderir.

**Bu projede nerede?** `UseNpgsql` çağrısı yalnızca `RefactorIQ.Data` projesindedir (`DataServiceCollectionExtensions`, `DatabaseMigrator`). `RefactorIQ.DataAccess` Npgsql'e başvurmaz: `UnitOfWork`, "benzersiz değer ihlali" hatasını PostgreSQL türüyle değil, ADO.NET'in genel `DbException.SqlState` değeriyle (`23505`) tanır. Bu kuralı `LayerDependencyTests` denetler. Test projesi ise şemayı sıfırlamak için `NpgsqlConnection`'ı doğrudan kullanır.

---

## E. Web API

### 30. Denetleyici (Controller)

HTTP isteğini karşılayan sınıftır: isteği okur, ilgili servisi çağırır, sonucu HTTP yanıtına çevirir. İş kuralı içermez.

**Bu projede nerede?** `RefactorIQ.WebApi/Controllers/` altında altı controller vardır. `AnalysesController.Create`:

```csharp
    public async Task<ActionResult<AnalysisDetailDto>> Create(CreateAnalysisRequest request, CancellationToken cancellationToken)
    {
        var created = await analysis.CreateAsync(request, cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }
```

İki satır: servisi çağır, 201 dön. `try/catch` yoktur (hatalar `GlobalExceptionHandler`'da), `DbContext` ya da repository yoktur. Controller kurucularının yalnızca `RefactorIQ.Business.Interfaces` altındaki arayüzleri aldığını `LayerDependencyTests.Controllers_depend_only_on_business_interfaces` testi doğrular.

### 31. REST API

Kaynakların (analiz, kural, kullanıcı) adreslerle, işlemlerin HTTP metotlarıyla ifade edildiği, her isteğin kendi kimlik bilgisini taşıdığı (durumsuz) web servisi tarzıdır.

**Bu projede nerede?** Kaynak adresleri: `/api/analyses`, `/api/analyses/{id}`, `/api/analyses/{id}/smells`, `/api/rules`, `/api/languages`, `/api/dashboard`, `/api/admin/logs`. Sunucu oturum tutmaz; her istek JWT taşır. Dürüst not: `/api/analyses/{id}/refactor/preview`, `/apply` ve `/undo` kaynak değil **işlem** adresleridir ve `POST` ile çağrılır; çünkü istemci yeni kodu göndermez, sunucudan bir hesaplama ister. Uç noktaların tam listesi: [15_API_REFERENCE.md](15_API_REFERENCE.md).

### 32. HTTP metotları ve durum kodları

Metot isteğin niyetini, durum kodu sonucun türünü söyler. Projede yalnızca üç metot kullanılır; `PUT` ve `PATCH` yoktur.

| Metot | Bu projede anlamı | Örnek |
|---|---|---|
| `GET` | Okur, hiçbir şeyi değiştirmez | `GET /api/analyses/{id}` |
| `POST` | Yeni kayıt oluşturur ya da bir işlem başlatır | `POST /api/analyses`, `POST /api/auth/login` |
| `DELETE` | Siler | `DELETE /api/analyses/{id}?version=...` |

| Kod | Ne zaman döner? |
|---|---|
| 200 / 201 / 204 | Başarılı okuma / kayıt oluşturuldu (analiz, kullanıcı kaydı) / silindi, gövde yok |
| 400 | Geçersiz istek, desteklenmeyen dil, boş kaynak (`RequestValidationException`) |
| 401 / 403 | Oturum yok ya da kimlik bilgisi yanlış / rol yetersiz (yönetici sayfası) |
| 404 | Kayıt yok **ya da başkasına ait** (`NotFoundException`) |
| 408 / 429 | Analiz süre sınırını aştı / tüm analiz yuvaları dolu |
| 409 | Çakışma: eski sürüm, eskimiş önizleme, alınmış kullanıcı adı (`ConflictException`) |
| 413 / 422 | Kaynak çok büyük / çok derin iç içe, güvenle analiz edilemez |
| 500 | Beklenmeyen hata; istemciye ayrıntı verilmez |

İstisna türü → durum kodu eşlemesi tek yerdedir: `GlobalExceptionHandler.StatusFor`. Tüm hata yanıtları `code` alanı taşıyan ProblemDetails biçimindedir (`ApiProblem`).

### 33. Swagger (OpenAPI)

API'nin uç noktalarını, parametrelerini ve yanıt türlerini makinece okunur biçimde belgeleyen standart (OpenAPI) ve onu tarayıcıda denenebilir sayfaya çeviren araçtır.

**Bu projede nerede?** `Program.cs` içinde `AddSwaggerGen`, `UseSwagger` ve `UseSwaggerUI` çağrıları (Swashbuckle paketi). Controller eylemlerindeki `[ProducesResponseType]` öznitelikleri belgeye yansır; `AddSecurityDefinition("bearer", ...)` sayesinde sayfadaki "Authorize" düğmesine token yapıştırılıp korumalı uç noktalar denenebilir. Adres: `http://localhost:5080/swagger`.

![Swagger arayüzü](screenshots/17-swagger.png)

### 34. Ara katman (Middleware)

Her HTTP isteğinin sırayla içinden geçtiği işlem hattı (pipeline) parçalarıdır; her parça isteği işler ve bir sonrakine devreder. **Sıra önemlidir.**

**Bu projede nerede?** `Program.cs`, `var app = builder.Build();` satırından sonrası. Sıra: `UseExceptionHandler` → güvenlik başlıklarını ekleyen satır içi `app.Use(...)` → `UseDefaultFiles` / `UseStaticFiles` (derlenmiş React uygulaması) → `UseSwagger` / `UseSwaggerUI` → yalnızca geliştirme ortamında `UseCors` → ardından:

```csharp
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();
app.MapHealthChecks("/health").AllowAnonymous();
```

Hata yakalayıcı en başta olduğu için sonraki her katmandaki hatayı görür; kimlik doğrulama yetkilendirmeden önce gelir, çünkü "kim?" bilinmeden "yapabilir mi?" sorulamaz.

---

## F. Güvenlik

### 35. Kimlik doğrulama (Authentication)

"Sen kimsin?" sorusunun cevabıdır: kullanıcının iddia ettiği kişi olduğunun doğrulanması.

**Bu projede nerede?** Giriş: `AuthService.LoginAsync` kullanıcıyı `IUserRepository.FindByLoginAsync` ile bulur, parolayı `IPasswordHasher<User>.VerifyHashedPassword` ile doğrular (veritabanında yalnızca tuzlanmış özet durur), başarılıysa token üretir. "Kullanıcı yok" ile "parola yanlış" aynı hatayı döndürür. Sonraki her istekte token'ı `Program.cs` içindeki `AddJwtBearer` ayarları doğrular. Akış diyagramı ve ayrıntı: [09_SECURITY.md](09_SECURITY.md).

### 36. Yetkilendirme (Authorization)

"Bunu yapmaya iznin var mı?" sorusunun cevabıdır; kimlik doğrulandıktan sonra sorulur.

**Bu projede nerede?** Üç düzeyde: (1) Varsayılan olarak her uç nokta oturum ister — `Program.cs`:

```csharp
// Secure by default: every endpoint requires a signed-in user unless it explicitly allows anonymous access.
builder.Services.AddAuthorizationBuilder()
    .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());
```

Yalnızca `[AllowAnonymous]` ile işaretlenenler (kayıt, giriş, `/health`, tek sayfa uygulamanın kabuğu) açıktır. (2) Rol: `AdminLogsController` üzerinde `[Authorize(Roles = nameof(UserRole.Admin))]`. (3) Kaynak sahipliği: `OwnedAnalysisReader.GetAsync` bir analizi yalnızca sahibine verir; başkasının kimliği 404 döner ve denetim kaydına yazılır. Yönetici de başkasının analizini açamaz. Ön yüzdeki rota korumaları (`ProtectedRoute`, `RequireRole`) güvenlik değil, kullanım kolaylığıdır.

### 37. JWT (JSON Web Token)

Sunucunun imzaladığı, içinde kullanıcıya ait birkaç bilgi (claim) ve son kullanma zamanı taşıyan metindir. Sunucu oturum saklamaz; imzayı doğrulaması yeterlidir.

**Bu projede nerede?** Üretim: `RefactorIQ.WebApi/Infrastructure/JwtTokenService.cs`, `CreateToken` — üç claim (`sub` = kullanıcı Id, `name`, `role`), HMAC-SHA256 imza, süre `JwtOptions.LifetimeMinutes`. Doğrulama: `Program.cs` içindeki `TokenValidationParameters` (yayıncı, hedef kitle, süre ve imza anahtarı denetlenir). Okuma: `HttpCurrentUser`. İmza anahtarı kaynak kodda değil, .NET User Secrets'ta durur. Ön yüz token'ı `src/auth/sessionStore.ts` ile saklar ve `src/api/http.ts` her isteğe `Authorization: Bearer` başlığı olarak ekler. Sınır: yenileme token'ı ve sunucu tarafında iptal yoktur.

### 38. Günlükleme (Logging) ve denetim kaydı (audit log)

Günlük, geliştiricinin sorun çözmek için okuduğu teknik kayıttır. Denetim kaydı ise "kim, ne zaman, ne yaptı?" sorusuna cevap veren, veritabanında saklanan iş kaydıdır.

**Bu projede nerede?** Teknik günlük için .NET'in `ILogger` soyutlaması kullanılır (`GlobalExceptionHandler`, `AuditLogService`, `StartupTasks`). Denetim kaydı `AuditLogs` tablosudur; olay türleri `AuditAction` enum'undadır. `RefactorIQ.Business/Services/AuditLogService.cs`, `WriteAsync` her olayı iki yere yazar:

```csharp
        logger.Log(
            success ? LogLevel.Information : LogLevel.Warning,
            "Audit {Action} success={Success} user={UserName} entity={EntityType}/{EntityId} trace={TraceId}",
            action, success, entry.UserName, entityType, entityId, entry.TraceId);
```

`AuditLogRepository.AppendAsync` kaydı kendi kısa ömürlü `DbContext`'iyle yazar; böylece asıl işlem başarısız olup geri alınsa bile kayıt kalır. `WriteAsync` hata fırlatmaz: günlük sorunu kullanıcının işlemini bozmamalıdır. Parola, token ve kaynak kod hiçbir kayda yazılmaz. Yönetici kayıtları `GET /api/admin/logs` üzerinden görür.

![Yönetici denetim kayıtları](screenshots/16-admin-logs-en.png)

### 39. SOLID

Beş nesne yönelimli tasarım ilkesinin baş harfleridir. Her biri için tek cümle ve tek örnek; tam anlatım [06_SOLID.md](06_SOLID.md) dosyasındadır.

- **S — Tek sorumluluk (Single Responsibility):** bir sınıfın değişmek için tek nedeni olur; `LongMethodDetector` yalnızca RF004'ü bilir.
- **O — Açık/kapalı (Open/Closed):** yeni davranış mevcut kodu değiştirmeden eklenir; `CSharpCodeAnalyzer`, `IEnumerable<ICodeSmellDetector>` aldığı için yeni kuralda değişmez.
- **L — Liskov yerine geçme (Liskov Substitution):** her uygulama aynı sözleşmeye uyar; testlerdeki `FakeLanguageProvider` gerçek sağlayıcının yerine uçtan uca çalışır.
- **I — Arayüz ayrımı (Interface Segregation):** küçük arayüzler; `ICodeAnalyzer`, `ICodeRefactorer`, `ICodeValidator` ayrıdır ve `IRefactoringRule`'u yalnızca sekiz düzeltilebilir kural uygular.
- **D — Bağımlılıkların tersine çevrilmesi (Dependency Inversion):** 18. başlık.

---

## G. Kod analizi

### 40. Sözdizim ağacı (Syntax Tree)

Kaynak kodun, derleyicinin dil bilgisi kurallarına göre ayrıştırdığı ağaç biçimindeki gösterimidir. Roslyn'in ağacı **tam sadakatlidir**: boşluklar ve yorumlar dahil her karakter ağaçta durur, ağaç metne çevrilince özgün metin aynen çıkar.

**Bu projede nerede?** `RefactorIQ.Languages.CSharp/Analysis/CSharpAnalysisContextFactory.cs`, `Create` metodu `CSharpSyntaxTree.ParseText` ile ağacı üretir. Ağaç değiştirilemez (immutable): bir düzeltme eski ağacı bozmaz, yeni bir ağaç üretir. Motorun "geri alma"sı tam olarak budur — başarısız adımda eski ağaç tutulmaya devam eder (`CSharpRefactoringEngine.ApplyPass`). Kod metin olarak hiç işlenmez; Regex ve `string.Replace` dil modülünde yasaktır (`SourceRuleTests`).

### 41. Sözdizim düğümü (Syntax Node)

Ağacın her bir yapı taşıdır: bir sınıf bildirimi, bir metot, bir `if` deyimi, bir `==` ifadesi. Düğümlerin altında belirteçler (token) ve onlara bağlı boşluk/yorumlar (trivia) bulunur.

**Bu projede nerede?** RF001'in "bu düğüm bana göre mi?" sorusu, `RefactorIQ.Languages.CSharp/Refactoring/RedundantBooleanComparisonRule.cs`:

```csharp
    public override bool IsMatch(SyntaxNode node) =>
        node is BinaryExpressionSyntax binary
        && (binary.IsKind(SyntaxKind.EqualsExpression) || binary.IsKind(SyntaxKind.NotEqualsExpression))
        // Exactly one literal: "true == false" is a constant expression, not this smell.
        && (BooleanExpressions.IsBooleanLiteral(binary.Left, out _) ^ BooleanExpressions.IsBooleanLiteral(binary.Right, out _));
```

Dedektörler düğümleri `context.Root.DescendantNodes()` ile gezer. Düzeltme sırasında konumlar kaydığı için motor hedef düğümleri `SyntaxAnnotation` ile işaretler; işaret düğümle birlikte yeni ağaca taşınır.

### 42. Anlamsal model (Semantic Model)

Sözdizim ağacı "kod nasıl yazılmış?" sorusunu, anlamsal model "kod ne anlama geliyor?" sorusunu cevaplar: bir ifadenin türü, bir adın hangi değişkeni ya da metodu gösterdiği, hangi aşırı yüklemenin (overload) seçildiği, hangi dönüşümün uygulandığı.

**Bu projede nerede?** `CSharpAnalysisContext.Model`. Güvenlik kararları onunla verilir; `RefactorIQ.Languages.CSharp/Refactoring/Safety/BooleanExpressions.cs`, `CheckPlainBoolean`:

```csharp
        if (type.OriginalDefinition.SpecialType == SpecialType.System_Nullable_T)
        {
            // "flag == true" on bool? also answers "is it null?", so removing the comparison changes the meaning.
            return FixDecision.Unsafe(ReasonCodes.NullableOperand);
        }
```

`flag == true` metin olarak hep aynı görünür; `flag`'in `bool` mu `bool?` mı olduğunu yalnızca anlamsal model bilir. Bu yüzden salt metin ya da salt sözdizimle güvenli düzeltme yapılamaz.

### 43. Roslyn

Microsoft'un açık kaynaklı C# derleyici platformudur (`Microsoft.CodeAnalysis.CSharp` paketi). Derleyiciyi kütüphane olarak kullanmayı sağlar: ayrıştırma, anlamsal analiz, tanılama (diagnostic) ve ağaç dönüştürme.

**Bu projede nerede?** Yalnızca `RefactorIQ.Languages.CSharp` projesinde. Roslyn türleri (`SyntaxNode`, `SemanticModel`…) bu projenin dışına çıkmaz; sınırda `RefactorIQ.Languages.CSharp/Analysis/RoslynMapper.cs` onları `SourceLocation`, `SourceDiagnostic` gibi dilden bağımsız modellere çevirir. Bunun bir derleme (assembly) gerçeği olduğunu `LayerDependencyTests.Roslyn_is_known_to_the_csharp_language_module_only` kanıtlar. Ayrıntı: [07_ROSLYN.md](07_ROSLYN.md).

### 44. Derleme (Compilation)

Roslyn'de `Compilation`, bir ya da daha çok sözdizim ağacı ile başvurulan kütüphanelerin birleşimidir; anlamsal model ve derleme hataları ondan elde edilir. **Derleme nesnesi oluşturmak, çalıştırılabilir dosya üretmek değildir.**

**Bu projede nerede?** `CSharpAnalysisContextFactory.Create`:

```csharp
        var compilation = CSharpCompilation.Create(
            assemblyName: "RefactorIQ.UserCode",
            syntaxTrees: [tree, ImplicitUsings],
            references: references.References,
            options: new CSharpCompilationOptions(outputKind, allowUnsafe: true));
```

Başvurular yalnızca yerel .NET çalışma zamanı derlemeleridir (`MetadataReferenceProvider`); NuGet paketi çözülmez. Üretim kodu `Emit` çağırmaz ve kullanıcı kodu hiçbir zaman çalıştırılmaz: doğrulama yalnızca tanılamalara bakar (`CSharpCodeValidator`). Bunu `SourceRuleTests.Production_code_never_executes_or_emits_code` denetler. (Test projesindeki `TrustedFixtureRunner` yalnızca bizim yazdığımız sabit örnekleri çalıştırır; uygulamanın parçası değildir.)

### 45. Kod kokusu (Code smell)

Çalışan ama okunması, değiştirilmesi ya da test edilmesi zor olan kod yapısıdır. Hata değildir; tasarımın iyileştirilebileceğine dair işarettir.

**Bu projede nerede?** On iki kural: RF001 Gereksiz Boolean Karşılaştırması, RF002 Gereksiz If-Else, RF003 Çift Olumsuzlama, RF008 Kullanılmayan Yerel Değişken, RF009 Gereksiz Else, RF010 Gereksiz Tür Dönüşümü, RF011 Kullanılmayan Using Yönergesi, RF012 Gereksiz Parantez (tespit + otomatik düzeltme); RF004 Uzun Metot, RF005 Uzun Parametre Listesi, RF006 Sihirli Sayı, RF007 Derin İç İçelik (yalnızca tespit ve öneri). Eşikler `RefactorIQ.Common/Options/AnalysisOptions.cs` içindedir, dedektörlere gömülü değildir. Bir bulgu motor içinde `DetectedSmell`, katmanlar arasında `CodeSmellFinding`, veritabanında `CodeSmell` olarak yaşar.

![Bulgular ekranı](screenshots/04-analyzer-findings-en.png)

### 46. Yeniden düzenleme (Refactoring)

Kodun dışarıdan gözlenen davranışını değiştirmeden iç yapısını iyileştirmektir.

**Bu projede nerede?** `RefactorIQ.Languages.CSharp/Refactoring/CSharpRefactoringEngine.cs`. Her düzeltme tek tek uygulanır: ön koşullar güncel anlamsal modelde yeniden denetlenir → düğüm değiştirilir → sonuç doğrulanır (sözdizim ve yapısal gidiş-dönüş, öncesi/sonrası anlamsal karşılaştırma, derleyici hatası yok) → biri başarısızsa adım geri alınır ve nedeni kaydedilir. Projenin iddiası davranış eşdeğerliğinin kanıtlandığı **değildir**; iddia şudur: düzeltmeler **ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmış**tır. Ayrıntı: [08_REFACTORING.md](08_REFACTORING.md).

### 47. Belirlenimcilik (Determinism)

Aynı girdinin her zaman, her makinede aynı çıktıyı vermesidir.

**Bu projede nerede?** Bulgular `(SpanStart, SpanLength, RuleId)` sırasıyla dizilir (6. başlıktaki kod); kurallar motor içinde kimliğe göre sıralanır; dil sürümü sabittir (`CSharpAnalysisContextFactory.ParseOptions`); derleyici iletileri `InvariantCulture` ile alınır (`RoslynMapper.ToDiagnostic`). Motorun içinde saat, GUID ya da rastgelelik yoktur. Kanıt: `RefactorIQ.Tests/Unit/Engine/DeterminismTests.cs` — tekrarlı çalıştırma, `tr-TR` dahil farklı kültürler ve ters kayıt sırası aynı sonucu vermek zorundadır.

### 48. Eşgüçlülük (Idempotence)

Bir işlemi iki kez uygulamanın bir kez uygulamakla aynı sonucu vermesidir: `Refactor(Refactor(x)) == Refactor(x)`.

**Bu projede nerede?** "Tümünü uygula" modu, düzeltilecek bir şey kalmayana kadar tur atar (sabit nokta); tur sayısı `AnalysisOptions.MaxFixedPointPasses` ile sınırlıdır. Bu yüzden ikinci çalıştırma hiçbir şey değiştirmez. `RefactorIQ.Tests/Unit/Engine/RefactoringEngineTests.cs`, `Second_run_changes_nothing`:

```csharp
        var first = RefactorAll(InMethod(body));

        var second = RefactorAll(first.RefactoredSource);

        Assert.True(first.Changed);
        Assert.False(second.Changed);
        Assert.Empty(second.Fixes);
        Assert.Equal(0, second.Passes);
        Assert.Equal(first.RefactoredSource, second.RefactoredSource);
```

![İkinci uygulamada değişiklik yok](screenshots/07-second-apply-no-changes-en.png)

---

## H. Test

Sayılar ve sonuçlar bu dokümanda verilmez; gerçek çalıştırma kanıtları [13_TEST_REPORT.md](13_TEST_REPORT.md) dosyasındadır. Tüm testler `Scripts\Test.ps1` ile çalıştırılır.

### 49. Birim testi (Unit test)

Tek bir sınıfı ya da küçük bir parçayı, dış sistemler (veritabanı, ağ) olmadan sınayan hızlı testtir.

**Bu projede nerede?** `RefactorIQ.Tests/Unit/` (xUnit; `[Trait("Category", "Unit")]`). `RefactorIQ.Tests/Unit/Rules/RedundantBooleanComparisonTests.cs`:

```csharp
    [InlineData("return flag != true;", "return !flag;")]
    [InlineData("return true != flag;", "return !flag;")]
    public void Every_comparison_shape_is_detected_and_fixed(string before, string after)
    {
        var source = InMethod(before);

        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.True(finding.IsAutoFixable);
        Assert.Equal(InMethod(after), RefactorAll(source).RefactoredSource);
    }
```

`[Theory]` + `[InlineData]` aynı testi farklı girdilerle çalıştırır. `RefactorIQ.Tests/Support/CSharpTestHost.cs` dil modülünü gerçek DI kaydıyla (`AddCSharpLanguage`) kurar; testler elle birleştirilmiş nesneleri değil üretimdeki bağlantıları sınar.

### 50. Bütünleştirme testi (Integration test)

Birden çok katmanın birlikte ve gerçek altyapıyla doğru çalıştığını sınar.

**Bu projede nerede?** `RefactorIQ.Tests/Integration/`. `RefactorIQ.Tests/Integration/Support/ApiFactory.cs`:

```csharp
public sealed class ApiFactory : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder) => builder.UseEnvironment("Testing");
}
```

Gerçek `Program.cs`, gerçek DI kabı ve gerçek işlem hattı bellekte başlatılır; veritabanı gerçek PostgreSQL'deki `refactoriq_test`'tir. `IntegrationFixture` şemayı silip göçlerle yeniden kurar; `TestDatabaseGuard` bunu yalnızca adı `_test` ile biten veritabanında yapmaya izin verir. Örnek: `OwnershipTests` başka kullanıcının analizine yapılan her isteğin 404 döndüğünü ve denetim kaydına yazıldığını sınar.

### 51. Mimari testi (Architecture test)

Kodun davranışını değil **yapısını** sınar: katman bağımlılıkları, yasak başvurular, proje kuralları. Böylece mimari kurallar belge değil, kırılınca kızaran testler olur.

**Bu projede nerede?** `RefactorIQ.Tests/Architecture/LayerDependencyTests.cs`:

```csharp
    [Fact]
    public void Roslyn_is_known_to_the_csharp_language_module_only()
    {
        var layersThatKnowRoslyn = Assemblies
            .Where(pair => ReferencesOf(pair.Value).Any(reference => Matches(reference, Roslyn)))
            .Select(pair => pair.Key);

        Assert.Equal(["Languages.CSharp"], layersThatKnowRoslyn);
    }
```

Aynı klasörde `SourceRuleTests` (kaynak metinde yasak kalıplar: `.Emit(`, Regex, dil kimliğinin dil modülü dışında geçmesi…) ve `ExtensibilityTests` (yeni dil ve yeni kural yalnızca kayıtla ekleniyor mu, DI ömürleri doğru mu) bulunur.

### 52. Uçtan uca test (End-to-end test)

Uygulamayı gerçek bir kullanıcı gibi, tarayıcı üzerinden baştan sona sınar.

**Bu projede nerede?** `RefactorIQ.Presentation/e2e/` altında Playwright testleri: `auth.spec.ts`, `analysis.spec.ts`, `access.spec.ts`. `RefactorIQ.Presentation/playwright.config.ts` dosyasına göre testler yerel Chrome'da, test veritabanına bağlı ayrı bir API örneğine (5081 portu) karşı tek işçiyle çalışır; bu örneği `Scripts\Test.ps1` hazırlar. Testler yalnızca ekrana değil, sunucunun gerçekten sakladığı veriye de bakar (`storedAnalysis` yardımcı fonksiyonu).

---

## Hocaya nasıl anlatırım?

"Projede her kavramın somut bir karşılığı var. Arayüz dediğimde `ICodeSmellDetector`'ı, soyut sınıf dediğimde `FixableRuleBase`'i gösteririm: dedektörlerin yalnızca sözleşmesi ortak olduğu için arayüz, sekiz düzeltme kuralının tespit döngüsü de ortak olduğu için soyut sınıf kullandık. Bağımlılık enjeksiyonu teknik, bağımlılıkların tersine çevrilmesi ilkedir; örneğin `ITokenService` iş katmanında tanımlı, JWT'yi bilen `JwtTokenService` ise Web API'de. Veri tarafında repository sorguyu, `UnitOfWork` işlemi (transaction) sahiplenir; servis bir operasyonda tek kez `SaveChangesAsync` çağırır. Analiz tarafında sözdizim ağacı kodun biçimini, anlamsal model anlamını verir; güvenli düzeltme kararını anlamsal modelle veririz ve kullanıcı kodunu hiçbir zaman çalıştırmayız. Davranışın aynı kaldığını kanıtladığımızı söylemiyoruz; düzeltmelerimiz ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmıştır."
