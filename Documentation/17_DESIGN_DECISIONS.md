# 17 — Tasarım Kararları (D1–D29)

## Bu doküman ne işe yarar?

`docs/ARCHITECTURE.md` dosyasının 3. bölümünde kayıtlı 29 mimari kararı (D1–D29) Türkçe anlatır ve konularına göre gruplar. Her karar için dört şey yazılıdır: ne kararlaştırıldı, neden, hangi yol seçilmedi ve kodda nerede görülür. Hoca "neden böyle yaptınız?" diye sorduğunda açılacak sayfa budur.

Numaralar `docs/ARCHITECTURE.md` ile aynıdır; burada konu sırasına göre dizildikleri için atlayarak ilerler. "Seçilmeyen yol", o kararın doğal alternatifidir; ölçümle reddedilenler (D18, D19) ayrıca belirtilmiştir.

| Konu | Kararlar |
|---|---|
| 1. Katmanlar | D1, D2, D10, D11, D15, D17, D27, D28 |
| 2. Dil modülü | D3, D4, D5, D6 |
| 3. Refactoring güvenliği | D7, D8, D9, D20 |
| 4. Veritabanı | D12, D13, D14, D23, D25 |
| 5. Güvenlik ve güvenilmeyen girdi | D18, D19, D21, D22, D24, D29 |
| 6. Betikler ve çalıştırma | D16, D26 |

---

## 1. Katmanlar

### D1 — Klasik N-katmanlı mimari
- **Karar:** `Common ← Data ← DataAccess ← Business ← WebApi`. Business projesi DataAccess'e başvurur, ama yalnızca `RefactorIQ.DataAccess.Interfaces` altındaki arayüzleri kullanır.
- **Gerekçe:** Ders notlarındaki ve hocanın örneğindeki yapıyla aynıdır; anlatması kolaydır.
- **Seçilmeyen yol:** Depo arayüzlerini Business'a taşıyıp bağımlılık yönünü ters çeviren Onion / Clean Architecture. Ders kapsamının dışında ek kavram getirirdi.
- **Kodda:** `RefactorIQ.Business/RefactorIQ.Business.csproj`; testler: `LayerDependencyTests.Project_references_form_the_agreed_chain_without_cycles` ve `Business_services_receive_abstractions_never_concrete_repositories_or_a_db_context`.

### D2 — Varlıklar Common'da sade sınıf, eşleme Data'da Fluent API
- **Karar:** Varlıklar (entity) `RefactorIQ.Common/Entities` altında öznitelik taşımayan sade sınıflardır (POCO). Tablo eşlemesi `RefactorIQ.Data/Configurations` altındaki `IEntityTypeConfiguration` sınıflarındadır.
- **Gerekçe:** Business, EF Core'a başvurmadan varlıkları kullanır; Common hiçbir pakete bağlanmaz. Hocanın örneğindeki `Common/Model` yerleşimiyle de uyumludur.
- **Seçilmeyen yol:** Varlık üzerinde Data Annotations (Common'u EF Core'a bağlardı) ya da varlıkları Data projesine koymak (Business'ın Data'ya başvurması gerekirdi).
- **Kodda:** `RefactorIQ.Common/Entities/Analysis.cs`, `RefactorIQ.Data/Configurations/AnalysisConfiguration.cs`, `RefactorDbContext.OnModelCreating`.

### D17 — Varlıklar API'den çıkmaz; eşleyiciler elle yazılır
- **Karar:** Controller'lar yalnızca DTO alır ve döndürür. Varlık → DTO dönüşümü elle yazılmış statik metotlardır.
- **Gerekçe:** `PasswordHash` gibi alanlar yanlışlıkla sızamaz; dönüşümün her satırı okunup açıklanabilir.
- **Seçilmeyen yol:** AutoMapper. Bu boyutta bir projede "sihirli" eşleme, açıklanması gereken ek bir bağımlılıktır.
- **Kodda:** `RefactorIQ.Business/Mapping/AnalysisMapper.cs`, `AuthService.ToDto`; testler: `LayerDependencyTests.Controllers_never_accept_or_return_database_entities`, `Data_transfer_objects_contain_no_entity_and_no_password_hash`.

### D28 — `ITokenService.CreateToken` varlık değil `UserDto` alır
- **Karar:** Belirteç (token) servisi `User` varlığını hiç görmez.
- **Gerekçe:** Parola özetini taşıyan varlık Business katmanından dışarı, WebApi'deki belirteç servisine bile çıkmaz.
- **Seçilmeyen yol:** `CreateToken(User user)`. Bağımsız inceleme aşamasında bu imza DTO alacak biçimde değiştirildi.
- **Kodda:** `RefactorIQ.Business/Interfaces/ITokenService.cs`, `JwtTokenService.CreateToken`, `AuthService.ToResponse`.

### D15 — Kimlik doğrulamanın üç parçası üç katmanda
- **Karar:** JWT üretimi WebApi'de (`JwtTokenService : ITokenService`), kayıt/giriş senaryosu Business'ta (`AuthService`), kullanıcının saklanması DataAccess'te (`UserRepository`).
- **Gerekçe:** Her iş, sahibi olan katmanda durur: JWT bir HTTP/taşıma ayrıntısıdır, "parola doğru mu, hesap etkin mi" bir iş kuralıdır, sorgu ise veri erişimidir.
- **Seçilmeyen yol:** Ders notundaki "DataAccess (Log, Authentication, Authorization)" ifadesini kelimesi kelimesine uygulayıp hepsini DataAccess'e koymak. DataAccess'te kalan kısım, bu kavramların *saklama* tarafıdır (`UserRepository`, `AuditLogRepository`).
- **Kodda:** `RefactorIQ.WebApi/Infrastructure/JwtTokenService.cs`, `HttpCurrentUser.cs`, `RefactorIQ.Business/Services/AuthService.cs`. Ayrıntı: [09_SECURITY.md](09_SECURITY.md).

### D27 — Parola özeti Business'ta, `Microsoft.Extensions.Identity.Core` paketiyle
- **Karar:** `PasswordHasher<User>` Business katmanında kullanılır.
- **Gerekçe:** Tipin ad alanı tarihsel nedenle `Microsoft.AspNetCore.Identity`'dir, ama paket HTTP, MVC ya da barındırma kodu içermez. Business'ın ASP.NET Core çatısına referansı yoktur; mimari testi `using` satırına değil assembly referansına bakar.
- **Seçilmeyen yol:** Parola özetlemeyi WebApi'ye taşımak (iş kuralı sunum tarafına kayardı) ya da kendi özet algoritmamızı yazmak.
- **Kodda:** `RefactorIQ.Business/RefactorIQ.Business.csproj`, `BusinessServiceCollectionExtensions.AddBusiness`; test: `LayerDependencyTests.Layer_does_not_reference_what_it_must_not_know`.

### D10 — İstisnalar kararlı bir `Code` taşır; tek yerde HTTP'ye çevrilir
- **Karar:** Beklenen her hata `AppException` türevidir ve `analysis.timeout` gibi değişmeyen bir kod taşır. `GlobalExceptionHandler` bunları RFC 7807 ProblemDetails yanıtına çevirir.
- **Gerekçe:** Hata biçimi her uç noktada aynıdır; controller'larda `try/catch` yoktur; arayüz hatayı koda bakarak çevirir.
- **Seçilmeyen yol:** Her controller'da ayrı hata yakalama ve serbest metinli iletiler.
- **Kodda:** `RefactorIQ.Common/Errors/AppExceptions.cs`, `ErrorCodes.cs`, `GlobalExceptionHandler.StatusFor`, `ApiProblem.cs`.

### D11 — Backend arayüz dilinden bağımsız
- **Karar:** Backend yalnızca kimlik, kod ve İngilizce varsayılan metin gönderir (`ruleId`, hata `code`'u, `ReasonCodes`). Çeviri arayüzde yapılır; anahtar yoksa backend metni gösterilir.
- **Gerekçe:** Yeni bir arayüz dili eklemek yalnızca JSON dosyası eklemektir; backend'e dokunulmaz.
- **Seçilmeyen yol:** Backend'de dil kaynak dosyaları tutup isteğin diline göre çeviri yapmak.
- **Kodda:** `RefactorIQ.Presentation/src/i18n/useLabels.ts`, `src/i18n/locales/en` ve `tr` klasörleri; backend tarafında `ErrorCodes`, `ReasonCodes`, `RuleDescriptor`.

---

## 2. Dil modülü

### D3 — Ayrı `RefactorIQ.Languages.CSharp` projesi
- **Karar:** Roslyn'e dokunan her şey tek bir projededir; üretim projeleri içinde `Microsoft.CodeAnalysis.CSharp` paketine başvuran yalnızca odur.
- **Gerekçe:** "Çekirdek Roslyn'e bağımlı değil" cümlesi bir iddia olmaktan çıkar, testin kanıtlayabildiği assembly düzeyinde bir olgu olur. Bir dil = bir proje + bir kayıt satırı.
- **Seçilmeyen yol:** Roslyn kodunu Business içinde bir klasöre koymak.
- **Kodda:** `RefactorIQ.Languages.CSharp/RefactorIQ.Languages.CSharp.csproj`; test: `LayerDependencyTests.Roslyn_is_known_to_the_csharp_language_module_only`.

### D4 — Dil sözleşmeleri `Common/Analysis` altında
- **Karar:** `ILanguageProvider`, `ICodeAnalyzer`, `ICodeRefactorer`, `ICodeValidator` ve bunların kullandığı sade modeller Common'dadır.
- **Gerekçe:** Dil modülü yalnızca Common'a başvurur; servislere ya da depolara ulaşması derleme düzeyinde olanaksızdır.
- **Seçilmeyen yol:** Sözleşmeleri Business'a koymak; dil modülünün Business'a referans vermesi gerekirdi.
- **Kodda:** `RefactorIQ.Common/Analysis/Contracts.cs`, `Models.cs`.

### D5 — Dil sağlayıcısı sözlükten bulunur
- **Karar:** `LanguageRegistry`, DI kabının verdiği `IEnumerable<ILanguageProvider>` listesinden kimliğe göre bir sözlük kurar.
- **Gerekçe:** Açık/Kapalı ilkesi (OCP): yeni dil eklemek var olan hiçbir sınıfı değiştirmez. Bilinmeyen kimlik `UnsupportedLanguageException` → HTTP 400 `language.unsupported` olur.
- **Seçilmeyen yol:** Servislerde `switch (language)` ya da `if (language == "csharp")` zincirleri.
- **Kodda:** `RefactorIQ.Business/Services/LanguageRegistry.cs`; testler: `SourceRuleTests.No_layer_outside_the_language_module_mentions_a_language_id`, `ExtensibilityTests.A_new_language_works_end_to_end_after_one_registration`.

```csharp
    public ILanguageProvider GetRequired(string languageId) =>
        !string.IsNullOrWhiteSpace(languageId) && _providersById.TryGetValue(languageId.Trim(), out var provider)
            ? provider
            : throw new UnsupportedLanguageException(languageId ?? string.Empty);
```

### D6 — Dedektörler ve kurallar Strateji (Strategy) nesneleri
- **Karar:** Her koku bir `ICodeSmellDetector`, düzeltilebilen sekiz kural ayrıca bir `IRefactoringRule` sınıfıdır (düzeltmesini `CodeEdit` ile tarif eder). Analizör ve motor bunları `IEnumerable<…>` olarak alır.
- **Gerekçe:** Yeni kural = yeni sınıf + bir kayıt satırı (OCP); her sınıfın tek sorumluluğu vardır (SRP); yalnızca tespit eden kurallar yeniden yazma metotlarını taşımak zorunda kalmaz (ISP).
- **Seçilmeyen yol:** Bütün kuralları tek bir analizör sınıfında kural kimliğine göre dallandırmak; ya da yansıma (reflection) ile eklenti yüklemek.
- **Kodda:** `Detectors/ICodeSmellDetector.cs`, `Refactoring/IRefactoringRule.cs`, `CSharpCodeAnalyzer`, `CSharpRefactoringEngine`, `CSharpLanguageServiceCollectionExtensions.AddCSharpLanguage`; test: `ExtensibilityTests.A_new_rule_is_picked_up_after_one_registration`. Ayrıntı: [06_SOLID.md](06_SOLID.md).

---

## 3. Refactoring güvenliği

### D7 — Sonuç her zaman değişmez `OriginalCode`'dan yeniden hesaplanır
- **Karar:** Saklanan durum "özgün kod + uygulanmış öneriler kümesi"dir. Önizleme, uygulama ve geri alma, düzeltilmiş kodu her seferinde özgün koddan sunucuda yeniden üretir.
- **Gerekçe:** Eskimiş konum bilgisi diye bir şey kalmaz; geri alma, kümeden bir grubu çıkarıp yeniden hesaplamaktır; sonuç deterministiktir; istemci kod enjekte edemez.
- **Seçilmeyen yol:** `RefactoredCode`'u yerinde düzenlemek ya da istemcinin gönderdiği kodu kaydetmek.
- **Kodda:** `RefactoringService.ComputeAsync`, `RefactorAsync`, `UndoAsync`; `Analysis.OriginalCode`.

### D8 — Tek seferde bir düzeltme, her adımda taze anlam modeli
- **Karar:** Hedef düğümler `SyntaxAnnotation` ile işaretlenir; düzeltmeler içten dışa, birer birer uygulanır. Her adımda ön koşullar o anki ağacın anlam modelinde yeniden değerlendirilir, sonuç doğrulanır.
- **Gerekçe:** İlk düzeltmeden sonra konumlar kayar; işaret düğümle birlikte taşınır. Ağaçlar değişmez (immutable) olduğu için başarısız adımı geri almak, eski ağacı elde tutmaktan ibarettir.
- **Seçilmeyen yol:** Bütün düzeltmeleri baştaki konumlara göre tek geçişte uygulamak.
- **Kodda:** `CSharpRefactoringEngine.ApplyPass`, `ApplyStep`, `ValidateStep`; `CSharpAnalysisContextFactory.WithRoot`. Ayrıntı: [08_REFACTORING.md](08_REFACTORING.md).

`RefactorIQ.Languages.CSharp/Refactoring/CSharpRefactoringEngine.cs` (geri alma bu kadar sadedir):

```csharp
            if (result.Status == FixStatus.Applied)
            {
                context = nextContext; // keep the change
                appliedCount++;
            }
            // Otherwise 'context' is simply not replaced: trees are immutable, so this is the rollback.
```

### D9 — Doğrulama yalnızca derleyici tanılarıyla; `Emit` yok, çalıştırma yok
- **Karar:** "Derleniyor" demek, derleyici ön yüzünün hata bildirmemesi demektir. Kullanıcı kodu hiçbir zaman bir assembly'ye dönüştürülmez ve çalıştırılmaz.
- **Gerekçe:** Kullanıcı kodu güvenilmeyen veridir.
- **Seçilmeyen yol:** Kodu derleyip çalıştırarak önce/sonra çıktısını karşılaştırmak. Bu yalnızca test projesinde, bizim yazdığımız sabit örnekler için yapılır (`RefactorIQ.Tests/Unit/Behaviour/TrustedFixtureRunner.cs`).
- **Kodda:** `CSharpCodeValidator`, `CSharpAnalysisContextFactory.Create`; test: `SourceRuleTests.Production_code_never_executes_or_emits_code`. Bu kararın sonucu olan sınır: [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md).

### D20 — `Passes` = en az bir düzeltme uygulayan tur sayısı
- **Karar:** Hiçbir şey değişmediyse değer 0'dır.
- **Gerekçe:** Kullanıcıya gösterilen sayı "kod kaç turda değişti" anlamına gelir, "motor kaç kez baktı" değil. İkinci "tümünü uygula" çağrısında 0 görünmesi idempotent davranışı da görünür kılar.
- **Seçilmeyen yol:** Döngünün her dönüşünü saymak.
- **Kodda:** `CSharpRefactoringEngine.RefactorCore` (`passesWithChanges`), `RefactoringService` içindeki `Plan.Passes`.

---

## 4. Veritabanı

### D12 — Bir iş işlemi = bir `SaveChangesAsync`; depolar kaydetmez
- **Karar:** Depolar yalnızca ekler, değiştirir, sorgular. İş işleminin sonunda servis bir kez `IUnitOfWork.SaveChangesAsync` çağırır. Denetim kayıtları kendi kısa ömürlü `DbContext`'inde yazılır.
- **Gerekçe:** Analiz + bulgular + öneriler ya birlikte yazılır ya hiç yazılmaz. Denetim kaydı ise, anlattığı işlem geri alınsa bile kalmalıdır.
- **Seçilmeyen yol:** Her depo metodunda `SaveChanges` (hocanın örneğindeki sade biçim; bkz. [14_TEACHER_COMPARISON.md](14_TEACHER_COMPARISON.md)).
- **Kodda:** `IUnitOfWork`, `UnitOfWork`, `AuditLogRepository.AppendAsync`, `DataServiceCollectionExtensions.AddRefactorIqData` (`AddDbContextFactory`); test: `SourceRuleTests.Repositories_leave_saving_to_the_unit_of_work`.

### D13 — İyimser eşzamanlılık (optimistic concurrency): `xmin` + `expectedVersion`
- **Karar:** `Analyses` satırının sürümü PostgreSQL'in `xmin` sistem sütunudur. Uygula, geri al ve sil istekleri istemcinin son gördüğü sürümü taşır; eskiyse HTTP 409 döner ve hiçbir şey yazılmaz. Önizleme ayrıca bir `previewHash` üretir; uygulanacak sonuç önizlemeyle uyuşmuyorsa 409 `refactoring.stale_preview` döner.
- **Gerekçe:** İki sekmeden ya da iki istekten gelen eşzamanlı işlemler durumu bozamaz.
- **Seçilmeyen yol:** Satırı kilitlemek (kötümser kilit) ya da "son yazan kazanır".
- **Kodda:** `AnalysisConfiguration`, `Analysis.Version`, `OwnedAnalysisReader.EnsureVersion`, `UnitOfWork.SaveChangesAsync`, `RefactorRequest.ExpectedVersion`, `AnalysesController.Delete`.

`RefactorIQ.Data/Configurations/AnalysisConfiguration.cs`:

```csharp
        // Optimistic concurrency: PostgreSQL changes the system column "xmin" on every update of a row.
        // EF Core adds "WHERE xmin = <value read earlier>" to UPDATE and DELETE; if another request
        // changed the row in the meantime, nothing is written and the caller receives HTTP 409.
        builder.Property(analysis => analysis.Version).IsRowVersion();
```

### D14 — Ayrı PostgreSQL kümesi (port 5433) ve üç ayrı rol
- **Karar:** Proje kendi kümesini `%LOCALAPPDATA%\RefactorIQ\pgdata` altında kurar. `refactoriq_migrator` şemanın sahibidir, `refactoriq_app` yalnızca satır okur/yazar, `refactoriq_test` yalnızca test veritabanının sahibidir.
- **Gerekçe:** En az yetki ilkesi; kullanıcının 5432'deki diğer kümesinden ve test veritabanından yalıtım.
- **Seçilmeyen yol:** Var olan kümeyi kullanmak ya da her şeye süper kullanıcıyla bağlanmak.
- **Kodda:** `Scripts/Setup.ps1`, `Scripts/sql/01-roles-and-databases.sql`, `02-main-database-privileges.sql`, `03-test-database-privileges.sql`, `Scripts/RefactorIQ.Common.ps1` içindeki `Assert-OwnCluster`; test: `RefactorIQ.Tests/Integration/DatabaseRoleTests.cs`. Ayrıntı: [03_DATABASE.md](03_DATABASE.md).

### D23 — `--migrate` kipi: şemayı değiştiren ayrı, kısa bir çalıştırma
- **Karar:** API `--migrate` argümanıyla başlatılınca migrator bağlantısıyla migration'ları uygular ve çıkar. Olağan açılışta yalnızca "bekleyen migration var mı" diye bakılır; varsa uygulama başlamayı reddeder.
- **Gerekçe:** Çalışan uygulama hiçbir zaman şema değiştirme (DDL) yetkisi taşımaz.
- **Seçilmeyen yol:** Her açılışta uygulamanın kendi bağlantısıyla `Migrate()` çağırmak.
- **Kodda:** `Program.cs`, `StartupTasks.MigrateAsync`, `StartupTasks.PrepareDatabaseAsync`, `RefactorIQ.Data/DatabaseMigrator.cs`.

### D25 — DataAccess yalnızca sağlayıcıdan bağımsız EF Core API'lerini kullanır
- **Karar:** Geçmiş araması `EF.Functions.Like` + `ToLower` ile yapılır; benzersizlik ihlali ADO.NET'in `DbException.SqlState` değerinden okunur.
- **Gerekçe:** "DataAccess, Npgsql'e başvurmaz" kuralı doğru kalır.
- **Seçilmeyen yol:** Npgsql'e özgü `ILike`. Bedeli bilinen bir sınırdır: arama yalnızca ASCII harflerde büyük/küçük harf duyarsızdır.
- **Kodda:** `AnalysisRepository.GetSummariesAsync`, `UnitOfWork.SaveChangesAsync`, `RefactorIQ.DataAccess/RefactorIQ.DataAccess.csproj`.

---

## 5. Güvenlik ve güvenilmeyen girdi

### D18 — Ayrıştırıcının yığın taşmasına karşı iki katmanlı koruma
- **Karar:** (1) `SourceNestingGuard`, ayrıştırmadan önce ham metindeki parantez ve açılı parantez iç içeliğini düz bir karakter sayımıyla ölçer (`MaxBracketNesting = 500`). (2) `LargeStackRunner`, her Roslyn girişini 256 MB yığınlı ayrı bir iş parçacığında çalıştırır. Ayrıştırmadan sonra `MaxSyntaxDepth = 250` üçüncü denetimdir.
- **Gerekçe:** Roslyn'in ayrıştırıcısı bazı iç içe yapılarda korumasız özyineleme yapar; oluşan `StackOverflowException` yakalanamaz ve bütün süreci öldürür.
- **Seçilmeyen yol (ölçülerek):** Yalnızca büyük yığın yetmedi; daha yüksek bir iç içelik sınırı da ayrıştırma süresini kabul edilemeyecek kadar uzattı. Ölçümler `docs/ARCHITECTURE.md` D18'de kayıtlıdır.
- **Kodda:** `Analysis/SourceNestingGuard.cs`, `Analysis/LargeStackRunner.cs`, `CSharpAnalysisContextFactory.Create`, `AnalysisOptions`. Aşılırsa: HTTP 422 `analysis.too_complex`.

### D19 — Eşzamanlılık ve süre sınırı Business'taki `AnalysisRunner`'da
- **Karar:** Aynı anda en çok `MaxConcurrentAnalyses` (4) analiz çalışır; fazlası hemen 429 `analysis.busy` alır. `AnalysisTimeoutSeconds` (15) aşılırsa 408 `analysis.timeout` döner. Yuva (slot), iş **gerçekten** bitince bırakılır.
- **Gerekçe:** Bazı derleyici aşamaları iptal isteğini dikkate almaz. Yuva istek bitince bırakılsaydı, terk edilmiş işler arka planda birikip işlemciyi tüketirdi.
- **Seçilmeyen yol (ölçülerek):** ASP.NET Core'un ara katman (middleware) hız sınırlayıcısı; istek zaman aşımına uğradığında yuvayı bırakır, iş ise sürer.
- **Kodda:** `RefactorIQ.Business/Services/AnalysisRunner.cs`, `IAnalysisRunner`; `CodeAnalysisService` ve `RefactoringService` her Roslyn çağrısını `runner.RunAsync` içinden yapar.

### D21 — Sahiplik kuralı tek sınıfta: `OwnedAnalysisReader`
- **Karar:** "Bu kullanıcı bu analize dokunabilir mi?" sorusu yalnızca burada yanıtlanır. Başkasının kaydı 404 döner ve `UnauthorizedAccess` denetim kaydı yazılır. Yanındaki statik `EnsureVersion` eskimiş yazmaları reddeder.
- **Gerekçe:** Geçmiş ve refactoring servisleri denetimi unutamaz. 403 yerine 404 dönmek, hangi kimliklerin var olduğunu sızdırmaz.
- **Seçilmeyen yol:** Her serviste `UserId` karşılaştırmasını yeniden yazmak; ya da denetimi yalnızca arayüzdeki rota korumalarına bırakmak.
- **Kodda:** `OwnedAnalysisReader.GetAsync`, `IOwnedAnalysisReader`, `AnalysisRepository.GetOwnedWithDetailsAsync`.

### D22 — Varsayılan yetkilendirme politikası: oturum açmış kullanıcı
- **Karar:** Açıkça `[AllowAnonymous]` denmeyen her uç nokta kimlik doğrulaması ister.
- **Gerekçe:** Varsayılan olarak güvenli: yeni eklenen bir uç nokta unutulsa bile korumalıdır.
- **Seçilmeyen yol:** Her controller'a tek tek `[Authorize]` yazmak.
- **Kodda:** `Program.cs`; anonim olanlar: `AuthController.Register`, `AuthController.Login`, `/health` ve tek sayfa uygulamasının kabuğunu veren `MapFallback`.

```csharp
// Secure by default: every endpoint requires a signed-in user unless it explicitly allows anonymous access.
builder.Services.AddAuthorizationBuilder()
    .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());
```

### D24 — Merkezî paket yönetimi ve geçişli bağımlılığın sabitlenmesi
- **Karar:** Bütün NuGet sürümleri `Directory.Packages.props` içinde bir kez yazılır; geçişli (transitive) sabitleme açıktır ve `Microsoft.Bcl.Cryptography` 10.0.16'ya sabitlenmiştir.
- **Gerekçe:** JwtBearer 10.0.16'nın getirdiği 10.0.2 sürümü için yayımlanmış bir güvenlik duyurusu vardır (GHSA-jhxf-6qff-p2jg).
- **Seçilmeyen yol:** Sürümleri her `.csproj` dosyasına ayrı ayrı yazmak ve geçişli bağımlılığı olduğu gibi bırakmak.
- **Kodda:** `Directory.Packages.props`.

### D29 — Gösterim metinleri sütun boyuna kesilir; NUL karakteri reddedilir
- **Karar:** Bulgunun gösterim metinleri (`Description`, `SuggestedSnippet`) veritabanı sütun boyuna kısaltılır. NUL karakteri içeren kaynak 400 ile reddedilir.
- **Gerekçe:** Güvenilmeyen girdi, bir veritabanı sınırını HTTP 500'e çevirememelidir. Düzeltmenin kendisi her zaman `OriginalCode`'dan yeniden hesaplandığı için kısaltılmış gösterim metni sonucu değiştiremez.
- **Seçilmeyen yol:** Veritabanı hatasının genel 500 olarak dönmesine razı olmak.
- **Kodda:** `AnalysisMapper.ToEntity`, `CodeAnalysisService.CreateAsync`.

---

## 6. Betikler ve çalıştırma

### D16 — Sunum kipinde tek süreç, tek port; geliştirme kipinde Vite
- **Karar:** `Scripts\Start.ps1` arayüzü derleyip API'nin `wwwroot` klasörüne kopyalar; Kestrel hem API'yi hem arayüzü `http://localhost:5080` üzerinden sunar. `-Dev` ile API geliştirme ortamında, Vite geliştirme sunucusu `http://localhost:5173` üzerinde çalışır ve `/api` isteklerini API'ye vekil (proxy) olarak iletir.
- **Gerekçe:** Sunumda tek komut, tek adres; CORS sürprizi yok.
- **Seçilmeyen yol:** Sunumda da iki ayrı süreç ve iki port.
- **Kodda:** `Scripts/Start.ps1`, `Scripts/RefactorIQ.Common.ps1` içindeki `Publish-Spa`, `Program.cs` (`UseStaticFiles`, `MapFallback`, yalnızca geliştirme ortamında `UseCors`), `RefactorIQ.Presentation/vite.config.ts`.

### D26 — Kümenin süper kullanıcı parolası depo dışında, şifreli
- **Karar:** Ayrı kümenin yerel süper kullanıcı parolası, geçerli Windows kullanıcısı için DPAPI ile şifrelenmiş olarak depo dışında tutulur ve uygulamaya hiç verilmez. `Setup.ps1` rol parolalarını `psql`'e ortam değişkenleriyle aktarır.
- **Gerekçe:** Parola hiçbir dosyada, komut satırında, günlükte ya da commit'te düz metin olarak görünmez.
- **Seçilmeyen yol:** Parolayı bir betik dosyasına ya da komut satırı argümanına yazmak.
- **Kodda:** `Scripts/Setup.ps1`, `Scripts/sql/01-roles-and-databases.sql` (`\getenv`). Uygulamanın kendi gizli ayarları .NET User Secrets'tadır; `appsettings.json` yalnızca boş yer tutucular içerir.

---

## Hocaya nasıl anlatırım?

"Her mimari kararımızı numarasıyla ve gerekçesiyle kaydettik; `docs/ARCHITECTURE.md` içinde D1'den D29'a kadar duruyor. Kararların çoğu aynı soruya verilmiş cevaptır: bu kural kâğıtta mı kalacak, yoksa kod onu zorlayacak mı? Örneğin 'çekirdek Roslyn'i tanımaz' demek yerine Roslyn'i ayrı bir projeye koyduk ve bunu bir mimari testi denetliyor. Güvenlik tarafındaki kararların ikisi ölçüme dayanıyor: ayrıştırıcının yığın taşması ve iptal edilemeyen derleyici işleri yüzünden analiz sınırlarını ara katmana değil Business'taki `AnalysisRunner`'a koyduk. Veritabanında da çalışan uygulama şema değiştiremiyor; migration ayrı bir rolle, ayrı bir çalıştırmada uygulanıyor. Hangi kararı sorarsanız, seçmediğimiz yolu ve kodda nerede görüldüğünü gösterebilirim."
