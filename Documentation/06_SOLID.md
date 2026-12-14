# 06 — SOLID Prensipleri: Gerçek Kod Üzerinden

## Bu doküman ne işe yarar?

SOLID bu projede notlandırılan bir gereksinimdir; bu doküman beş prensibin her birini RefactorIQ'nun **gerçek** sınıflarında, dosya yolu ve kısa alıntılarla gösterir. Her örnekte "prensip burada çiğnenseydi ne olurdu?" sorusu da yanıtlanır; böylece sınıf ekranda açıkken neden öyle yazıldığını anlatabilirsiniz. Sonda dürüst bir özeleştiri bölümü ve sözlü sınav için tek sayfalık bir kopya kâğıdı vardır.

Katmanların genel yapısı için [02_ARCHITECTURE.md](02_ARCHITECTURE.md), depo deseni için [04_REPOSITORY_PATTERN.md](04_REPOSITORY_PATTERN.md), kayıtlar ve yaşam süreleri için [05_DEPENDENCY_INJECTION.md](05_DEPENDENCY_INJECTION.md) dosyasına bakın; burada tekrar edilmezler.

![Analiz motorunun sınıf diyagramı](diagrams/02-class-analysis-engine.png)

## 1. S — Tek Sorumluluk Prensibi (Single Responsibility Principle)

Bir sınıfın değişmesi için yalnızca tek bir neden olmalıdır. "Tek metot" demek değildir; "tek konu" demektir: sınıfı kim, hangi gerekçeyle değiştirmek ister sorusunun tek cevabı olmalıdır.

### 1.1 Her kod kokusu (code smell) için ayrı bir dedektör sınıfı

`RefactorIQ.Languages.CSharp/Detectors/` klasöründe dört dedektör vardır: `LongMethodDetector` (RF004), `LongParameterListDetector` (RF005), `MagicNumberDetector` (RF006), `DeepNestingDetector` (RF007). Otomatik düzeltilebilen sekiz kural `RefactorIQ.Languages.CSharp/Refactoring/` altındadır: `RedundantBooleanComparisonRule` (RF001), `RedundantIfElseRule` (RF002), `DoubleNegationRule` (RF003), `UnusedLocalVariableRule` (RF008), `RedundantElseRule` (RF009), `RedundantCastRule` (RF010), `UnusedUsingDirectiveRule` (RF011), `RedundantParenthesesRule` (RF012). On iki kural, on iki sınıf.

`RefactorIQ.Languages.CSharp/Detectors/LongMethodDetector.cs`:

```csharp
/// <summary>RF004 - reports methods whose body has more meaningful lines than the configured limit.</summary>
public sealed class LongMethodDetector(IOptions<AnalysisOptions> options) : ICodeSmellDetector
{
    private readonly int _limit = options.Value.LongMethodMaxLines;
```

Bu sınıf yalnızca "uzun metot" tanımı değişirse değişir. Eşik değeri bile sınıfın içinde değildir; `RefactorIQ.Common/Options/AnalysisOptions.cs` dosyasından gelir.

**Çiğnenseydi:** On iki kuralın tamamı tek bir `CodeSmellDetector.DetectAll` metodunda olurdu. Sihirli sayı kuralındaki bir düzeltme uzun metot kuralını bozabilir, her kuralın testi diğerlerinin kurulumunu taşımak zorunda kalırdı.

### 1.2 Denetleyiciler (controller) yalnızca HTTP çevirisi yapar

`RefactorIQ.WebApi/Controllers/RefactoringController.cs`:

```csharp
    [HttpPost("apply")]
    [ProducesResponseType<RefactoringResultDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<RefactoringResultDto>> Apply(int id, RefactorRequest request, CancellationToken cancellationToken) =>
        Ok(await refactoring.ApplyAsync(id, request, cancellationToken));
```

Altı denetleyicinin tümü aynı kalıptadır: isteği al, Business arayüzünü çağır, HTTP durum koduna çevir. İçlerinde `try/catch` yoktur, çünkü hataları HTTP yanıtına çevirmek başka bir sınıfın tek işidir: `RefactorIQ.WebApi/Infrastructure/GlobalExceptionHandler.cs`. En "kalabalık" eylem `AnalysesController.Download`'dır; o da yalnızca sorgu parametresini `CodeVersion` enum'una çevirir ve dosya yanıtı üretir. Bağımlılık tarafı testle korunur: `RefactorIQ.Tests/Architecture/LayerDependencyTests.cs` içindeki `Controllers_depend_only_on_business_interfaces` her denetleyicinin kurucusunda yalnızca Business arayüzü bulunduğunu denetler.

**Çiğnenseydi:** Denetleyici `RefactorDbContext`'i alır, sahiplik denetimini, Roslyn çağrısını ve `SaveChanges`'i kendisi yapardı. Aynı iş kuralı ikinci bir uç noktada gerektiğinde kopyalanır, HTTP olmadan test edilemezdi.

### 1.3 `AnalysisMapper`: yalnızca dönüştürme

`RefactorIQ.Business/Mapping/AnalysisMapper.cs` statik bir sınıftır; veritabanı varlığı (entity) → DTO (`ToDetail`, `ToDto`) ve bulgu → varlık (`ToEntity`) dönüşümlerini yapar. Veritabanına gitmez, karar vermez, kayıt tutmaz. Analiz varlıklarının API'ye yalnızca DTO olarak çıkması kuralı böylece tek bir yerde uygulanır (kullanıcı için aynı işi `AuthService.ToDto` yapar; `PasswordHash` hiçbir DTO'da yoktur).

**Çiğnenseydi:** Her servis kendi DTO'sunu elle kurardı; bir sütun eklendiğinde üç servis birden değişirdi ve birinin unutulması sessiz bir hataya dönüşürdü.

### 1.4 `OwnedAnalysisReader`: "bu kullanıcı bu analize dokunabilir mi?"

`RefactorIQ.Business/Services/OwnedAnalysisReader.cs`:

```csharp
        if (await analyses.AnyAsync(candidate => candidate.Id == id, cancellationToken))
        {
            await audit.WriteAsync(
                AuditAction.UnauthorizedAccess, false, "Attempt to access an analysis of another user.", nameof(Analysis), id);
        }

        // "Not found" in both cases: the caller cannot find out which ids exist for other users.
        throw new NotFoundException(ErrorCodes.AnalysisNotFound, "The analysis was not found.");
```

Kaynak sahipliği kuralı yalnızca bu sınıftadır; `AnalysisHistoryService` ve `RefactoringService` analizi hep onun üzerinden okur (`reader.GetAsync`). Güvenlik yönü için bkz. [09_SECURITY.md](09_SECURITY.md).

**Çiğnenseydi:** Sahiplik denetimi her servis metodunda ayrı ayrı yazılırdı; yeni eklenen bir metotta unutulması, başka kullanıcının analizini açan bir güvenlik açığı olurdu.

Aynı prensibin diğer görünür örnekleri: `CSharpCodeValidator` (yalnızca doğrulama), `AnalysisRunner` (yalnızca eşzamanlılık ve süre sınırı), `UnitOfWork` (yalnızca kaydetme ve veritabanı hatasını uygulama hatasına çevirme).

## 2. O — Açık/Kapalı Prensibi (Open/Closed Principle)

Bir modül genişlemeye açık, değişikliğe kapalı olmalıdır. Yeni bir davranış, mevcut ve test edilmiş sınıfın kaynak kodu açılmadan, yeni bir sınıf eklenerek kazandırılabilmelidir.

Bu projede bunun aracı Strateji desenidir (Strategy pattern): her kural aynı arayüzü uygulayan bir nesnedir ve motorlara `IEnumerable<…>` olarak enjekte edilir.

### 2.1 `CSharpCodeAnalyzer(IEnumerable<ICodeSmellDetector>)`

`RefactorIQ.Languages.CSharp/Analysis/CSharpCodeAnalyzer.cs`:

```csharp
        // Sorting makes the result independent of detector registration order (determinism).
        var findings = _detectors
            .SelectMany(detector => detector.Detect(context).Select(smell => ToFinding(detector, smell, context, validation.CompilationValid)))
            .OrderBy(finding => finding.Location.SpanStart)
            .ThenBy(finding => finding.Location.SpanLength)
            .ThenBy(finding => finding.RuleId, StringComparer.Ordinal)
            .ToList();
```

Analizci hiçbir somut dedektörün adını bilmez; kayıtlı olanların hepsini dolaşır. Yeni kural = yeni sınıf + `RefactorIQ.Languages.CSharp/CSharpLanguageServiceCollectionExtensions.cs` içinde tek satır. Düzeltilebilir kurallar aynı dosyada `AddRefactoringRule<TRule>` ile, yalnızca tespit yapanlar şöyle kaydedilir:

```csharp
        // Detection-only rules.
        services.AddSingleton<ICodeSmellDetector, LongMethodDetector>();
        services.AddSingleton<ICodeSmellDetector, LongParameterListDetector>();
        services.AddSingleton<ICodeSmellDetector, MagicNumberDetector>();
        services.AddSingleton<ICodeSmellDetector, DeepNestingDetector>();
```

**Çiğnenseydi** analizci şöyle görünürdü (bu kod projede **yoktur**, karşı örnektir):

```csharp
switch (ruleId)
{
    case "RF004": findings.AddRange(DetectLongMethods(root)); break;
    case "RF005": findings.AddRange(DetectLongParameterLists(root)); break;
    // her yeni kural için bu sınıf yeniden açılır, yeniden test edilir
}
```

### 2.2 `CSharpRefactoringEngine(IEnumerable<IRefactoringRule>)`

`RefactorIQ.Languages.CSharp/Refactoring/CSharpRefactoringEngine.cs` kuralları kurucusundan alır ve yalnızca `IRefactoringRule` üyelerini çağırır (`Rule`, `Detect`, `IsMatch`, `Evaluate`, `CreateEdit`). Ön koşulun yeniden denetlenmesi, doğrulama ve geri alma motorun işidir; yeni bir düzeltme kuralı bunları bedavaya alır. Motorun adım adım çalışması [08_REFACTORING.md](08_REFACTORING.md) dosyasındadır.

**Çiğnenseydi:** Motorun içinde `if (rule is DoubleNegationRule) … else if (rule is RedundantIfElseRule) …` zinciri olurdu; dördüncü kural, en riskli sınıfın (kodu yeniden yazan sınıfın) değiştirilmesi demek olurdu.

### 2.3 `LanguageRegistry`: dil kimliği üzerinde `if` yok

`RefactorIQ.Business/Services/LanguageRegistry.cs`:

```csharp
    public LanguageRegistry(IEnumerable<ILanguageProvider> providers)
    {
        Providers = providers.OrderBy(provider => provider.Language.Id, StringComparer.Ordinal).ToList();
        _providersById = Providers.ToDictionary(provider => provider.Language.Id, StringComparer.OrdinalIgnoreCase);
    }

    public IReadOnlyList<ILanguageProvider> Providers { get; }

    public ILanguageProvider GetRequired(string languageId) =>
        !string.IsNullOrWhiteSpace(languageId) && _providersById.TryGetValue(languageId.Trim(), out var provider)
            ? provider
            : throw new UnsupportedLanguageException(languageId ?? string.Empty);
```

Dil seçimi bir sözlük aramasıdır. `SourceRuleTests.No_layer_outside_the_language_module_mentions_a_language_id` testi, dil modülü dışındaki hiçbir katmanda `"csharp"` metninin geçmediğini kaynak dosyaları tarayarak denetler. Bugün yalnızca C# kayıtlıdır (`Program.cs` içinde tek `AddCSharpLanguage()` çağrısı); başka dil için yer tutucu sağlayıcı yoktur.

**Çiğnenseydi:** `CodeAnalysisService` içinde `if (request.Language == "csharp") … else if (… == "java") …` bulunurdu; ikinci dil Business katmanının değiştirilmesini gerektirirdi.

### 2.4 Kanıt: `RefactorIQ.Tests/Architecture/ExtensibilityTests.cs`

Bu iddia testle kanıtlanır; "kayıt eklemek yeterli" cümlesi sözde kalmaz.

- `A_new_rule_is_picked_up_after_one_registration`: testin içinde tanımlı `EmptyClassDetector` (kural kimliği `TX10`) tek bir `AddSingleton<ICodeSmellDetector, EmptyClassDetector>()` kaydıyla eklenir; kural kataloğunda görünür ve bulgu üretir, varsayılan kural kümesi değişmez.
- `A_new_language_works_end_to_end_after_one_registration`: gerçek uygulamaya tek bir kayıt eklenir ve yeni dil `/api/languages`, `/api/rules`, `/api/analyses` ve önizleme uç noktalarında çalışır; sonuç aynı tablolara, aynı şemayla yazılır.

```csharp
        await using var factory = fixture.Factory.WithWebHostBuilder(builder =>
            builder.ConfigureTestServices(services => services.AddSingleton<ILanguageProvider, FakeLanguageProvider>()));
```

Düzeltme kuralı tarafındaki eş test: `RefactorIQ.Tests/Unit/Engine/RefactoringEngineTests.cs` → `New_rule_is_picked_up_by_registration_alone`. Sonuçlar için [13_TEST_REPORT.md](13_TEST_REPORT.md).

## 3. L — Liskov Yerine Geçme Prensibi (Liskov Substitution Principle)

Bir arayüzün her uygulaması, o arayüzü kullanan kodu bozmadan diğerinin yerine geçebilmelidir. Mesele kalıtım değil **sözleşmedir**: ön koşullar, dönen değerin biçimi, hata davranışı ve yan etkiler her uygulamada aynı olmalıdır.

### 3.1 `ICodeSmellDetector` sözleşmesi açıkça yazılıdır

`RefactorIQ.Languages.CSharp/Detectors/ICodeSmellDetector.cs`:

```csharp
/// <summary>
/// Strategy interface: one implementation per code smell. The analyzer receives all registered
/// detectors and never knows the concrete classes, so a new rule is added without changing it (Open/Closed).
/// Contract every implementation must honour (Liskov): no side effects, no exceptions for "nothing found",
/// results depend only on the context, and returned spans lie inside the analysed tree.
/// </summary>
public interface ICodeSmellDetector
{
    RuleDescriptor Rule { get; }

    IReadOnlyList<DetectedSmell> Detect(CSharpAnalysisContext context);
}
```

On iki uygulamanın hepsi buna uyar: bir şey bulamayınca boş liste döner, istisna fırlatmaz (tek istisna iptal isteğidir: `ThrowIfCancellationRequested`); ortak durum tutmaz. Otomatik düzeltmesi olmayan dedektör "desteklemiyorum" diye hata vermez, bulguyu `FixDecision.Manual` ile işaretler. Analizcinin hiçbir yerinde `if (detector is …)` yoktur. `RefactorIQ.Tests/Unit/Engine/DeterminismTests.cs` içindeki `Detector_registration_order_does_not_change_the_result` testi dedektörlerin kayıt sırasını ters çevirir ve sonucun aynı kaldığını gösterir.

**Çiğnenseydi:** Bir dedektör bulgu yokken `null` döndürse ya da `NotSupportedException` fırlatsa, analizci o dedektöre özel bir `try/catch` ya da tür denetimi eklemek zorunda kalırdı; bu da OCP'yi bozardı.

### 3.2 `FakeLanguageProvider`, C# sağlayıcısının yerine uçtan uca geçer

`RefactorIQ.Tests/Support/FakeLanguageProvider.cs` Roslyn kullanmayan, içinde `TODO` geçen satırları raporlayan küçük bir "dil"dir (yalnızca test projesindedir, uygulamada yoktur). Aynı servisler, aynı depolar, aynı tablolar onunla da çalışır. Düzeltme yapamaz ama sözleşmeyi bozmaz:

```csharp
    public RefactoringOutcome Refactor(RefactoringRequest request, CancellationToken cancellationToken) =>
        new(request.Source, Changed: false, Fixes: [], Passes: 0, ReachedFixedPoint: true, Valid);
```

"Yapamıyorum" bir istisna değil, geçerli bir sonuçtur (`Changed: false`). Bu yüzden `RefactoringService` dilin ne olduğunu sormadan `Refactorer.Refactor` çağırabilir.

**Çiğnenseydi:** `Refactor` içinde `throw new NotImplementedException()` olsaydı, `RefactoringService` çağrıdan önce `if (provider is CSharpLanguageProvider)` diye sormak zorunda kalırdı.

### 3.3 Depolar ve bilinçli bir "kalıtmama" kararı

`AnalysisRepository`, `GenericRepository<Analysis>` sınıfından türer; yeni sorgular ekler ama yedi temel metodun davranışını değiştirmez, dolayısıyla `IGenericRepository<Analysis>` beklenen her yerde kullanılabilir. Denetim kaydı ise yalnızca eklenebilir (append-only) olmalıdır; `Update` ve `Remove` sözleşmesini dürüstçe yerine getiremez. Bu yüzden `RefactorIQ.DataAccess/Interfaces/IAuditLogRepository.cs` genel depo arayüzünü **bilerek** genişletmez.

**Çiğnenseydi:** `AuditLogRepository : GenericRepository<AuditLog>` olur, `Remove` metodu ya denetim izini silmeye izin verir ya da `NotSupportedException` fırlatırdı. İkisi de Liskov ihlalidir.

Motor tarafındaki ek güvence: `RefactorIQ.Tests/Support/BrokenRules.cs` içindeki kasıtlı hatalı kurallar "güvenli" dedikleri hâlde zararlı yeniden yazım üretir; motor kurala güvenmek yerine her adımı kendisi doğrular ve geri alır.

## 4. I — Arayüz Ayrımı Prensibi (Interface Segregation Principle)

Hiçbir sınıf kullanmadığı metotlara bağımlı olmaya zorlanmamalıdır. Büyük ve "her şeyi yapan" tek arayüz yerine küçük ve amaca özel arayüzler tercih edilir.

### 4.1 `ICodeAnalyzer` / `ICodeRefactorer` / `ICodeValidator`

`RefactorIQ.Common/Analysis/Contracts.cs`:

```csharp
public interface ICodeAnalyzer
{
    AnalysisResult Analyze(string source, CancellationToken cancellationToken);
}

/// <summary>Applies automatic refactorings. Must be deterministic and idempotent.</summary>
public interface ICodeRefactorer
{
    RefactoringOutcome Refactor(RefactoringRequest request, CancellationToken cancellationToken);
}

/// <summary>Checks that source code is syntactically valid and compiles, without executing it.</summary>
public interface ICodeValidator
{
    ValidationReport Validate(string source, CancellationToken cancellationToken);
}
```

Üç iş, üç arayüz, her birinde tek metot. Bu üç motordan `CodeAnalysisService` yalnızca `provider.Analyzer`'ı, `RefactoringService` yalnızca `Refactorer` ve `Validator`'ı kullanır. `ILanguageProvider` bu üçünü tek arayüzde eritmez, üç ayrı özellik olarak sunar.

**Çiğnenseydi:** Tek bir `ICodeEngine { Analyze; Refactor; Validate; }` olurdu; yalnızca doğrulama yapan bir sınıf yeniden yazma metoduna da bağımlı kalır, yalnızca analiz yapabilen bir dil modülü boş metotlar yazmak zorunda kalırdı.

### 4.2 Yedi metotluk `IGenericRepository<TEntity>`

`RefactorIQ.DataAccess/Interfaces/IGenericRepository.cs` yalnızca şu yedi üyeyi içerir: `GetByIdAsync`, `ListAsync`, `AnyAsync`, `CountAsync`, `Add`, `Update`, `Remove`. `SaveChanges` yoktur (o iş `IUnitOfWork`'tedir), toplu silme yoktur. Varlığa özel sorgular kendi küçük arayüzlerindedir: örneğin `IUserRepository` yalnızca `FindByLoginAsync` ekler. Bu sınır testle korunur: `LayerDependencyTests.Generic_repository_stays_small_and_has_no_bulk_delete`.

**Çiğnenseydi:** Arayüze `DeleteAll`, `ExecuteSql`, `GetAllWithEverything` gibi metotlar eklenirdi; her depo bunları uygulamak, her servis de hiç kullanmayacağı tehlikeli metotları görmek zorunda kalırdı.

### 4.3 `IRefactoringRule`, dedektör sözleşmesini yalnızca düzeltilebilir kurallar için genişletir

`RefactorIQ.Languages.CSharp/Refactoring/IRefactoringRule.cs`:

```csharp
public interface IRefactoringRule : ICodeSmellDetector
{
    /// <summary>Purely syntactic test: does this node have the shape the rule looks for?</summary>
    bool IsMatch(SyntaxNode node);

    /// <summary>
    /// Semantic preconditions: is rewriting this node safe, or unsafe (and why)? The engine calls this again on a
    /// fresh semantic model right before the fix, so a node that is no longer a smell must not be reported as safe.
    /// </summary>
    FixDecision Evaluate(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken);

    /// <summary>Describes the fix for this node. Must be pure: same input, same output, nothing else touched.</summary>
    CodeEdit CreateEdit(SyntaxNode node, SemanticModel model);
}
```

RF001–RF003 ve RF008–RF012 bu arayüzü uygular; RF004–RF007 yalnızca `ICodeSmellDetector`'ı. `CodeEdit`, düzeltmenin biçimini taşıyan küçük bir kayıttır (tek düğüm, birkaç deyim ya da silme); ayrıntısı [22_ADVANCED_RULES.md](22_ADVANCED_RULES.md) bölüm 2'dedir. `AddRefactoringRule<TRule>` aynı nesneyi iki arayüz altında kaydeder: analizci onu dedektör olarak, motor kural olarak görür.

**Çiğnenseydi:** `ICodeSmellDetector` içinde `CreateEdit` de olurdu ve `LongMethodDetector` onu `throw new NotSupportedException()` ile "uygulamak" zorunda kalırdı. Bu aynı anda hem ISP hem LSP ihlalidir.

Diğer küçük arayüzler: `IOwnedAnalysisReader` ve `ITokenService` tek metotludur; `IAuditLogRepository` iki metotludur (`AppendAsync`, `GetPageAsync`); `ICurrentUser` dört salt okunur özellikten oluşur.

## 5. D — Bağımlılıkların Tersine Çevrilmesi Prensibi (Dependency Inversion Principle)

Üst düzey iş kuralları alt düzey ayrıntılara (veritabanı, Roslyn, HTTP) değil, soyutlamalara bağımlı olmalıdır. Ayrıntılar soyutlamaya uyar, soyutlama ayrıntıya değil.

> **Karıştırmayın.** Bağımlılıkların tersine çevrilmesi (Dependency Inversion) bir **tasarım prensibidir**: "soyutlamaya bağlı ol". Bağımlılık enjeksiyonu (Dependency Injection) bu soyutlamaları sınıfa ulaştıran **tekniktir**: burada ASP.NET Core kapsayıcısı üzerinden kurucu enjeksiyonu (constructor injection). Ayrıntısı [05_DEPENDENCY_INJECTION.md](05_DEPENDENCY_INJECTION.md) dosyasındadır.

### 5.1 Servisler depo arayüzlerine ve `ILanguageRegistry`'ye bağlıdır

`RefactorIQ.Business/Services/RefactoringService.cs`:

```csharp
public class RefactoringService(
    IOwnedAnalysisReader reader,
    ILanguageRegistry languages,
    IAnalysisRunner runner,
    IUnitOfWork unitOfWork,
    IAuditLogService audit) : IRefactoringService
```

Beş parametrenin beşi de arayüzdür. Servis Roslyn'i tanımaz; dil modülüne yalnızca sözleşme üzerinden ulaşır (aynı dosyada `RefactorAsync`):

```csharp
        var refactorer = languages.GetRequired(analysis.Language).Refactorer;
        var request = new RefactoringRequest(analysis.OriginalCode, targets);
        return runner.RunAsync(token => refactorer.Refactor(request, token), cancellationToken);
```

Bu bir alışkanlık değil, derlenmiş derlemeler üzerinde denetlenen bir kuraldır: `LayerDependencyTests.Business_services_receive_abstractions_never_concrete_repositories_or_a_db_context` ve `Roslyn_is_known_to_the_csharp_language_module_only`. Business projesinin `RefactorIQ.Languages.CSharp` projesine başvurusu yoktur; sözleşmeler `RefactorIQ.Common/Analysis` içindedir ve iki taraf da oraya bağlıdır.

**Çiğnenseydi:** Servis `new AnalysisRepository(new RefactorDbContext(...))` ve `new CSharpRefactoringEngine(...)` yazardı; Business katmanı EF Core'a ve Roslyn'e doğrudan bağlanır, veritabanı ve derleyici olmadan test edilemezdi.

### 5.2 `ITokenService`: arayüz Business'ta, uygulama WebApi'de

`RefactorIQ.Business/Interfaces/ITokenService.cs`:

```csharp
/// <summary>Issues the access token after a successful login. Implemented in the Web API (JWT).</summary>
public interface ITokenService
{
    AccessToken CreateToken(UserDto user);
}
```

"Tersine çevirme" en net burada görülür. `AuthService` (Business) bir belirteç (token) ister ama JWT'yi bilmez. JWT bir HTTP ayrıntısıdır ve uygulaması `RefactorIQ.WebApi/Infrastructure/JwtTokenService.cs` içindedir. Derleme zamanında ok WebApi → Business yönündedir; çalışma zamanında çağrı Business → WebApi yönüne gider. Bağlama bileşim kökünde (composition root), `RefactorIQ.WebApi/Program.cs` içinde yapılır:

```csharp
builder.Services.AddScoped<ICurrentUser, HttpCurrentUser>();
builder.Services.AddSingleton<ITokenService, JwtTokenService>();
```

Aynı kalıp `ICurrentUser` için de geçerlidir: Business "isteği kim yapıyor?" diye sorar, `HttpContext`'i yalnızca `HttpCurrentUser` bilir. Ayrıca `CreateToken` varlığı değil `UserDto`'yu alır; parola özeti Business'tan dışarı çıkmaz.

**Çiğnenseydi:** `AuthService` JWT kütüphanesini ve `IHttpContextAccessor`'ı doğrudan kullanırdı; Business katmanı ASP.NET Core'a bağımlı hâle gelir ve `LayerDependencyTests` kırılırdı.

### 5.3 `IOwnedAnalysisReader`

`AnalysisHistoryService` ve `RefactoringService` somut `OwnedAnalysisReader` sınıfını değil `IOwnedAnalysisReader` arayüzünü alır; kayıt `RefactorIQ.Business/BusinessServiceCollectionExtensions.cs` içindedir (`AddScoped<IOwnedAnalysisReader, OwnedAnalysisReader>()`). `OwnedAnalysisReader`'ın kendisi de yalnızca arayüzlere bağlıdır: `IAnalysisRepository`, `ICurrentUser`, `IAuditLogService`.

**Çiğnenseydi:** Servisler okuyucuyu `new` ile kurar, onun bağımlılıklarını da kendi kurucularında taşımak zorunda kalırdı; sahiplik kuralı değiştiğinde iki servis de değişirdi.

### 5.4 Yaşam süreleri (kısaca)

Durum tutmayan parçalar (dedektörler, kurallar, dil sağlayıcısı, `LanguageRegistry`, `AnalysisRunner`, `JwtTokenService`) Singleton; isteğe bağlı çalışanlar (servisler, depolar, `UnitOfWork`, `RefactorDbContext`, `HttpCurrentUser`) Scoped'dur. Transient kayıt kullanılmamıştır. Singleton bir sınıfın Scoped bir servisi yakalaması `Program.cs`'teki `ValidateScopes = true` ve `ValidateOnBuild = true` ayarlarıyla açılışta yakalanır; kayıtların yaşam sürelerini ise `ExtensibilityTests.Stateless_parts_are_singletons_and_everything_per_request_is_scoped` sınar.

## 6. DRY, KISS, YAGNI

**DRY (Don't Repeat Yourself — kendini tekrar etme).** Sekiz düzeltme kuralının bulgu arama döngüsü aynıdır; bu döngü bir kez, `RefactorIQ.Languages.CSharp/Refactoring/FixableRuleBase.cs` içindeki `Detect` metodunda yazılmıştır (Şablon Metot / Template Method). Somut kural yalnızca `IsMatch`, `Evaluate`, `CreateEdit` ve `Describe` adımlarını verir; bir düğümü tek bir düğümle değiştiren kurallar (RF001–RF003, RF012) ara sınıf `RefactoringRuleBase` sayesinde yalnızca `CreateReplacement` yazar. Benzer biçimde `MethodLikeDeclaration` "metot gibi davranan düğüm" tanımını `LongMethodDetector` ve `DeepNestingDetector` için tek yerde tutar; `RefactorIQ.Languages.CSharp/Refactoring/Safety/` klasöründeki `SyntaxGuards` ve `BooleanExpressions` kuralların ortak güvenlik sorularını barındırır.

**KISS (Keep It Simple — basit tut).** Motorda "geri alma" için ayrı bir mekanizma yoktur. Roslyn ağaçları değişmezdir (immutable); başarısız adımda eski ağaç elde tutulur, o kadar. `CSharpRefactoringEngine.ApplyPass` içindeki yorum bunu tek cümleyle söyler: adım başarısızsa `context` değiştirilmez, geri alma budur. Aynı anlayışla eşleme elle yazılmıştır (`AnalysisMapper`), AutoMapper yoktur; `LanguageRegistry` bir sözlükten ibarettir.

**YAGNI (You Aren't Gonna Need It — ihtiyacın olmayacak).** İkinci uygulaması olmayan sınıfa arayüz eklenmemiştir: `CSharpAnalysisContextFactory`, `MetadataReferenceProvider` ve `SampleCatalog` somut sınıf olarak kaydedilir. Mimari başka dillere açıktır ama yalnızca C# uygulanmıştır; "ileride lazım olur" diye yer tutucu sağlayıcı yazılmamıştır. CQRS, MediatR, mikroservis gibi yapılar da bilinçli olarak yoktur ([17_DESIGN_DECISIONS.md](17_DESIGN_DECISIONS.md)).

## 7. Dürüst notlar

Kod kusursuz değildir; hocanın bulabileceği noktaları önce biz söyleyelim. Doğrulanmış kısıtların tam listesi [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md) ve `docs/ARCHITECTURE.md` bölüm 7'dedir.

- **`RefactoringService` en büyük sınıftır.** Elle yazılmış üretim kodundaki en uzun dosyadır (yalnızca otomatik üretilen migration dosyaları daha uzundur) ve SRP açısından en çok tartışılabilecek yerdir: önizleme / uygulama / geri alma akışlarının yanında durum geçişlerini (`RecordFixes`) ve doğrulama raporunun biçimlendirilmesini (`ToValidation`) de içerir. Daha fazla bölünmemesinin gerekçesi koddan okunur: üç genel metot aynı durum modelini (değişmeyen `OriginalCode` + uygulanmış öneriler kümesi) ve aynı özel yardımcıları (`ComputeAsync`, `RefactorAsync`, `AppliedSmells`, `ToTarget`, `CurrentCode`) paylaşır. Gerçekten ayrı bir sorumluluk olan her şey zaten dışarı alınmıştır: sahiplik → `OwnedAnalysisReader`, yeniden yazma ve adım doğrulaması → `CSharpRefactoringEngine`, kaynak sınırları → `AnalysisRunner`, DTO dönüşümü → `AnalysisMapper`. Kalan parçaları ayırmak, tek tüketicisi olan sınıflar ve ikinci uygulaması olmayan arayüzler üretirdi (YAGNI). Bu, ayrı bir karar kaydı olarak yazılmış değildir; "mevcut bir ihtiyaç olmadan arayüz/katman ekleme" proje kuralının sonucudur. Hoca itiraz ederse dürüst cevap: ilk ayrılacak adaylar `ToValidation` ve `RecordFixes`'tir.
- **Araç kendi kodunda da bulgu üretir.** `docs/ARCHITECTURE.md` bölüm 7'ye göre RefactorIQ kendi kaynak kodunda 2 Uzun Metot (RF004) ve 8 Uzun Parametre Listesi (RF005) bulgusu verir. Dedektör ölçütüne göre buna giren örnekler: `CSharpRefactoringEngine.RefactorCore` (sabit nokta döngüsü, 30 anlamlı satır eşiğinin üstünde), `AuditLogService.WriteAsync` (yedi parametre) ve `CSharpRefactoringEngine.ApplyStep` (beş parametre; eşik dört). Bunlar gizlenmemiştir; eşikler `AnalysisOptions` içinde ayarlanabilir sezgisel değerlerdir, evrensel doğrular değildir.
- **RF005 birincil kurucuları (primary constructor) saymaz.** `CodeAnalysisService` yedi, `AuthService` ve `AnalysisHistoryService` altışar bağımlılık alır; dedektör bunları ölçmediği için yukarıdaki sayıya girmezler. Çok bağımlılık, sınıfın fazla iş yaptığının işareti olabilir; burada her biri ayrı bir arayüzdür ve servis onları yalnızca sırayla çağırır, yine de meşru bir eleştiri noktasıdır.
- **Klasik N katman, "soğan" mimarisi değil.** Depo arayüzleri Business'ta değil `RefactorIQ.DataAccess/Interfaces` içindedir ve Business projesi DataAccess projesine başvurur (`docs/ARCHITECTURE.md`, karar D1). Servisler yalnızca arayüzleri adlandırır ve bu testle denetlenir; ama proje başvurusunun yönü tersine çevrilmemiştir. Tam tersine çevirme yalnızca `ITokenService`, `ICurrentUser` ve dil sözleşmelerinde vardır.
- **Her şey arayüz arkasında değil.** `CSharpLanguageProvider` kendi modülündeki somut sınıfları (`CSharpCodeAnalyzer`, `CSharpRefactoringEngine`, `CSharpCodeValidator`) alır; soyutlama modül sınırındadır (`ILanguageProvider`). `AnalysisMapper` ve `OwnedAnalysisReader.EnsureVersion` statiktir ve doğrudan çağrılır; bağımlılığı olmayan saf işlevlerdir.
- **"Hiç `switch` yok" demeyin.** Kural kimliği ve dil kimliği üzerinde `switch`/`if` zinciri yoktur. Ancak başka `switch` kullanımları vardır: örneğin `MethodLikeDeclaration.TryCreate`, `LongParameterListDetector.Detect`, `DeepNestingDetector.HeaderSpan` ve `MagicNumberDetector` sözdizimi düğümünün **türü** üzerinde, `GlobalExceptionHandler.StatusFor` istisnanın türü üzerinde, `RefactoringService.ComputeAsync` ise isteğin iki değerli kipi (`all` / `selected`) üzerinde `switch` kullanır. Bunlar genişleme noktası değildir.
- **Küçük bir DRY borcu.** `(SpanStart, SpanLength, RuleId)` sıralaması dört yerde yazılıdır: `CSharpCodeAnalyzer`, `CSharpRefactoringEngine.FindCandidates`, `AnalysisMapper.Ordered` ve `AnalysisRepository.GetOwnedWithDetailsAsync`. Dördü farklı katmanda ve farklı türler üzerinde çalıştığı (bulgu, aday, varlık, SQL sorgusu) için ortaklaştırılmamıştır.
- **Davranışsal eşdeğerlik kanıtlanmış değildir.** SOLID bir tasarım kalitesidir, doğruluk kanıtı değil. Düzeltmeler için projenin iddiası yalnızca şudur: "ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmış".

## 8. Sözlü sınav kopya kâğıdı

| Prensip | Gösterilecek dosya | Söylenecek cümle |
|---|---|---|
| SRP | `RefactorIQ.Languages.CSharp/Detectors/LongMethodDetector.cs` | "Bir dedektör tek bir kokuyu bulur; bu sınıf yalnızca uzun metot tanımı değişirse değişir, eşik bile `AnalysisOptions`'tan gelir." |
| SRP | `RefactorIQ.WebApi/Controllers/RefactoringController.cs` | "Denetleyici yalnızca HTTP'yi servis çağrısına çevirir; iş kuralı, veritabanı ve `try/catch` içermez." |
| SRP | `RefactorIQ.Business/Services/OwnedAnalysisReader.cs` | "Sahiplik kuralı tek sınıftadır; hiçbir servis bu denetimi unutamaz, yabancı kimlik 404 alır ve denetim kaydına yazılır." |
| OCP | `RefactorIQ.Languages.CSharp/Analysis/CSharpCodeAnalyzer.cs` | "Analizci `IEnumerable<ICodeSmellDetector>` alır; yeni kural, yeni sınıf ve tek kayıt satırıdır, bu dosya açılmaz." |
| OCP | `RefactorIQ.Business/Services/LanguageRegistry.cs` | "Dil seçimi sözlük aramasıdır; hiçbir yerde `if (language == \"csharp\")` yoktur ve bunu bir test tarar." |
| OCP | `RefactorIQ.Tests/Architecture/ExtensibilityTests.cs` | "Bu iddia testlidir: sahte bir dil ve yeni bir kural yalnızca kayıt eklenerek uçtan uca çalışıyor." |
| LSP | `RefactorIQ.Languages.CSharp/Detectors/ICodeSmellDetector.cs` | "Sözleşme yorumda yazılı: yan etki yok, 'bulamadım' için istisna yok. Yedi uygulama da uyduğu için analizcide tür denetimi yok." |
| LSP | `RefactorIQ.Tests/Support/FakeLanguageProvider.cs` | "Düzeltme yapamayan sağlayıcı istisna fırlatmaz, 'değişmedi' sonucu döner; bu yüzden C# sağlayıcısının yerine geçebilir." |
| ISP | `RefactorIQ.Common/Analysis/Contracts.cs` | "Analiz, yeniden yazma ve doğrulama üç ayrı tek metotlu arayüzdür; yalnızca doğrulayan sınıf diğer ikisini görmez." |
| ISP | `RefactorIQ.DataAccess/Interfaces/IGenericRepository.cs` | "Genel depo yedi metottur; `SaveChanges` ve toplu silme yoktur, bir mimari test bu sayıyı sabit tutar." |
| ISP | `RefactorIQ.Languages.CSharp/Refactoring/IRefactoringRule.cs` | "Yeniden yazma metotları yalnızca düzeltilebilen sekiz kuraldadır; diğer dört dedektör boş metot taşımaz." |
| DIP | `RefactorIQ.Business/Services/RefactoringService.cs` | "Kurucudaki beş parametrenin beşi de arayüz; servis EF Core'u da Roslyn'i de tanımaz." |
| DIP | `RefactorIQ.Business/Interfaces/ITokenService.cs` + `RefactorIQ.WebApi/Infrastructure/JwtTokenService.cs` | "Arayüzün sahibi Business, uygulaması WebApi; bağımlılığın yönü tersine çevrilmiştir, bağlama `Program.cs`'tedir." |
| DI ≠ DIP | `RefactorIQ.WebApi/Program.cs` | "DIP prensiptir: soyutlamaya bağlan. DI tekniktir: kapsayıcı o soyutlamayı kurucudan verir." |
| DRY | `RefactorIQ.Languages.CSharp/Refactoring/FixableRuleBase.cs` | "Sekiz kuralın ortak arama döngüsü Şablon Metot ile bir kez yazıldı." |
| Özeleştiri | `RefactorIQ.Business/Services/RefactoringService.cs` | "En büyük sınıfımız bu; sahiplik, motor ve eşleme dışarı alındı, kalanını bölmek tek tüketicili sınıflar üretirdi." |

Daha fazla soru-cevap için [11_EXAM_QUESTIONS.md](11_EXAM_QUESTIONS.md), sınıfların tek tek gezintisi için [10_CODE_WALKTHROUGH.md](10_CODE_WALKTHROUGH.md).

## Hocaya nasıl anlatırım?

"Hocam, SOLID'i slayttan değil koddan göstereyim. Her kod kokusunun ayrı bir dedektör sınıfı var ve denetleyiciler yalnızca HTTP çevirisi yapıyor; bu tek sorumluluk. Analizci ve düzeltme motoru kuralları `IEnumerable` olarak alıyor, dil seçimi `LanguageRegistry`'deki bir sözlük; yani yeni kural ya da yeni dil, mevcut sınıf değiştirilmeden tek kayıtla ekleniyor ve `ExtensibilityTests` bunu sahte bir dil ile uçtan uca kanıtlıyor. Bütün dedektörler aynı sözleşmeye uyuyor: bulamayınca boş liste dönüyor, istisna fırlatmıyor; bu yüzden biri diğerinin yerine geçebiliyor. Arayüzler küçük: analiz, yeniden yazma ve doğrulama ayrı, genel depo yedi metot. Servisler yalnızca arayüzlere bağlı; `ITokenService` arayüzü Business'ta, JWT uygulaması WebApi'de duruyor ve bu kurallar mimari testlerle denetleniyor. Kusursuz değil: `RefactoringService` en büyük sınıfımız ve araç kendi kodunda da uzun metot ile uzun parametre listesi bulguları veriyor; bunları belgeledik, gizlemedik."
