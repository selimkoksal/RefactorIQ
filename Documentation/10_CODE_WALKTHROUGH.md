# 10 — Kod Turu (Code Walkthrough)

## Bu doküman ne işe yarar?

Bu doküman RefactorIQ'nun kaynak kodunu **akış akış** gezdirir: bir istek hangi dosyadan girer, hangi sınıfın hangi metodundan geçer, nerede biter. Amaç ezber değil; her adımın **ne işe yaradığını** ve neden o katmanda durduğunu anlamaktır. Hoca ekranda herhangi bir sınıfı açtığında "bu sınıf şu akışın şu adımıdır" diyebilmeniz için yazılmıştır.

Okuma önerisi: bir bölümü okurken adı geçen dosyayı IDE'de açın. Satır numarası bilerek verilmemiştir; `Sınıf.Metot` adıyla arayın. Mimarinin genel resmi [02_ARCHITECTURE.md](02_ARCHITECTURE.md), dosya dosya rehber [20_FILE_GUIDE.md](20_FILE_GUIDE.md) içindedir.

| # | Akış | # | Akış |
|---|---|---|---|
| 1 | `Program.cs` nasıl çalışır? | 9 | Refactoring önerisi nasıl oluşur? |
| 2 | DI kayıtları ne işe yarar? | 10 | Dönüşümün güvenliği nasıl denetlenir? |
| 3 | Giriş (login) akışı | 11 | PostgreSQL'e kayıt nasıl yazılır? |
| 4 | Analyze butonu: frontend | 12 | Repository nasıl çalışır? |
| 5 | İstek hangi controller'a gider? | 13 | Sonuç frontend'e nasıl döner? |
| 6 | Controller hangi servisi çağırır? | 14 | Başkasının verisi neden görülemez? |
| 7 | Roslyn kodu nasıl ayrıştırır? | 15 | Yeni kural / yeni dil nasıl eklenir? |
| 8 | Detector'lar nasıl çalışır? | 16 | Preview → Apply → Undo |

---

## 1. Uygulama başlatıldığında `Program.cs` nasıl çalışır?

Dosya: `RefactorIQ.WebApi/Program.cs`. Bu dosya projenin **kompozisyon köküdür (composition root)**: bütün katmanları tanıyan ve arayüzleri (interface) somut sınıflara bağlayan tek yer burasıdır. Dört aşamada çalışır.

### 1.1 Yapılandırma (configuration) sırası

`WebApplication.CreateBuilder(args)` ASP.NET Core'un varsayılan kaynaklarını yükler; ilk kaynak `RefactorIQ.WebApi/appsettings.json` dosyasıdır. Bu dosyada sırlar **boş** durur (`ConnectionStrings:Default`, `ConnectionStrings:Migrator`, `Jwt:SigningKey`, `Seed:AdminPassword`, `Seed:DemoPassword`); sır olmayan ayarlar (adres `http://localhost:5080`, `Jwt:Issuer`, `Analysis` eşikleri) doludur. Ardından kod iki kaynak daha ekler:

`RefactorIQ.WebApi/Program.cs`
```csharp
builder.Configuration.AddUserSecrets<Program>(optional: true);
builder.Configuration.AddEnvironmentVariables(); // an environment variable wins over the secret store

if (args.Contains("--migrate"))
{
    return await StartupTasks.MigrateAsync(builder.Configuration);
}
```

**Neden böyle?** Yapılandırmada *sonra eklenen kaynak kazanır*. Sıra `appsettings.json` → .NET User Secrets → ortam değişkenleri olduğu için gerçek bağlantı cümlesi ve JWT anahtarı depoya (repository) hiç girmeden User Secrets'tan okunur; gerekirse bir ortam değişkeni onu ezer. User Secrets normalde yalnızca `Development` ortamında yüklenir; burada açıkça eklendiği için `Scripts\Start.ps1`'in varsayılan (Production) kipinde de çalışır.

### 1.2 `--migrate` kipi ve `StartupTasks`

Dosya: `RefactorIQ.WebApi/Infrastructure/StartupTasks.cs`.

- `StartupTasks.MigrateAsync`: uygulama `--migrate` argümanıyla başlatılırsa `ConnectionStrings:Migrator` (şema sahibi `refactoriq_migrator` rolü) ile `DatabaseMigrator.MigrateAsync` çağrılır, bekleyen EF Core göçleri (migration) uygulanır ve süreç **çıkar**. Web sunucusu hiç açılmaz. `Scripts\Setup.ps1` ve `Scripts\Start.ps1` bu kipi kullanır.
- `StartupTasks.PrepareDatabaseAsync`: normal başlatmada `builder.Build()` sonrasında çalışır. `DatabaseMigrator.GetPendingMigrationsAsync` ile bekleyen göç var mı diye **yalnızca sorar**; varsa kritik günlük (log) yazar ve uygulama başlamaz. Ayrıca `Seed:AdminPassword` ve `Seed:DemoPassword` yapılandırılmışsa `IDemoAccountSeeder.SeedAsync` ile demo hesaplarını oluşturur.

**Neden böyle?** Çalışan uygulama `refactoriq_app` rolüyle bağlanır; bu rol şemayı değiştiremez. Şema değişikliği ayrı bir kipte, ayrı bir rolle yapılır (en az yetki ilkesi). Ayrıntı: [03_DATABASE.md](03_DATABASE.md).

### 1.3 Servis kayıtları

`builder.Services` üzerinde sırasıyla şunlar kaydedilir:

1. **Seçenekler (options):** `Configure<AnalysisOptions>` ve `Configure<JwtOptions>` — yapılandırma bölümleri tipli sınıflara bağlanır.
2. **Katmanlar:** her katman kendi kayıtlarını kendi uzantı metodunda yapar (bkz. bölüm 2).
3. **Web'e özgü servisler:** `ICurrentUser → HttpCurrentUser` (Scoped), `ITokenService → JwtTokenService` (Singleton), `GlobalExceptionHandler`, `AddProblemDetails`.
4. **Controller'lar:** `AddControllers().ConfigureApiBehaviorOptions(...)` — geçersiz istek gövdesi (model doğrulama hatası) da diğer hatalarla aynı biçimde, `validation.failed` koduyla döner.
5. **Kestrel sınırı:** istek gövdesi en çok 2 MB.
6. **Kimlik doğrulama (authentication):** `AddJwtBearer` — veren (issuer), hedef kitle (audience), süre ve imza anahtarı doğrulanır; `MapInboundClaims = false` ile `sub`, `name`, `role` talep (claim) adları olduğu gibi kalır.
7. **Yetkilendirme (authorization):**

`RefactorIQ.WebApi/Program.cs`
```csharp
builder.Services.AddAuthorizationBuilder()
    .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());
```

   **Neden böyle?** "Varsayılan olarak güvenli": üzerinde hiçbir öznitelik (attribute) olmayan bir endpoint bile oturum ister. Açık olması gerekenler tek tek `[AllowAnonymous]` ile işaretlenir (`register`, `login`, `/health`, SPA yedek rotası).
8. **CORS** (yalnızca `http://localhost:5173` için bir ilke), **Swagger**, ve `ValidateScopes` + `ValidateOnBuild` — bir Singleton'ın Scoped servisi yakalaması gibi yaşam süresi hataları çalışma anında değil, **açılışta** yakalanır.

### 1.4 Ara katman (middleware) sırası ve neden önemli olduğu

`app.Use...` çağrılarının sırası, isteğin geçtiği sıradır:

| Sıra | Çağrı | Görevi | Neden bu sırada? |
|---|---|---|---|
| 1 | `UseExceptionHandler()` | Fırlayan her istisnayı `GlobalExceptionHandler`'a verir | En dışta olmalı ki sonraki her adımın hatasını yakalasın |
| 2 | Satır içi `app.Use(...)` | `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` başlıkları | `Response.OnStarting` ile yanıt gönderilmeden hemen önce eklenir; çünkü istisna işleyici önceden eklenmiş başlıkları temizler ve hata yanıtları da bu başlıkları taşımalıdır |
| 3 | `UseDefaultFiles()`, `UseStaticFiles()` | `wwwroot` içindeki derlenmiş React uygulamasını sunar | Kimlik doğrulamadan önce: giriş sayfası token olmadan yüklenebilmelidir |
| 4 | `UseSwagger()`, `UseSwaggerUI()` | `/swagger` | — |
| 5 | `UseCors(...)` | Yalnızca `Development` ortamında (Vite geliştirme sunucusu) | Release kipinde arayüz aynı adresten sunulduğu için gerekmez |
| 6 | `UseAuthentication()` | JWT'yi doğrular, `HttpContext.User`'ı doldurur | Yetkilendirmeden **önce** olmak zorunda |
| 7 | `UseAuthorization()` | `[Authorize]`, `[AllowAnonymous]` ve yedek ilkeyi uygular | Kimin istediğini bilmeden karar veremez |
| 8 | `MapControllers()`, `MapHealthChecks("/health")`, `MapFallback(...)` | Uç noktalar | `MapFallback`: `/api` dışındaki GET isteklerine `index.html` (React'in istemci tarafı rotaları), geri kalanına `server.not_found` kodlu 404 |

`/health` uç noktasının arkasındaki denetim `RefactorIQ.Data/DataServiceCollectionExtensions.cs` içinde `AddHealthChecks().AddDbContextCheck<RefactorDbContext>("database")` ile kaydedilir; yani "sağlıklı" yanıtı veritabanına gerçekten ulaşılabildiğini gösterir.

---

## 2. Dependency Injection kayıtları ne işe yarar?

Bağımlılık enjeksiyonu (Dependency Injection, DI) sayesinde hiçbir sınıf bağımlılığını `new` ile kendisi üretmez; kurucusunda (constructor) **arayüz** ister, kap (container) somut nesneyi verir. `Program.cs` içinde dört satır dört katmanı kaydeder:

`RefactorIQ.WebApi/Program.cs`
```csharp
builder.Services.AddRefactorIqData(connectionString);
builder.Services.AddDataAccess();
builder.Services.AddBusiness();
builder.Services.AddCSharpLanguage(); // a further language = one more line like this
```

| Uzantı metodu | Dosya | Kaydettikleri | Yaşam süresi |
|---|---|---|---|
| `AddRefactorIqData` | `RefactorIQ.Data/DataServiceCollectionExtensions.cs` | `RefactorDbContext` + `IDbContextFactory`, sağlık denetimi | Scoped (istek başına bir `DbContext`) |
| `AddDataAccess` | `RefactorIQ.DataAccess/DataAccessServiceCollectionExtensions.cs` | repository'ler, `IUnitOfWork` | Scoped |
| `AddBusiness` | `RefactorIQ.Business/BusinessServiceCollectionExtensions.cs` | kullanım senaryosu servisleri (Scoped); `ILanguageRegistry`, `IAnalysisRunner`, `IPasswordHasher<User>` (Singleton) | karışık |
| `AddCSharpLanguage` | `RefactorIQ.Languages.CSharp/CSharpLanguageServiceCollectionExtensions.cs` | detector'lar, kurallar, analyzer, engine, validator, `ILanguageProvider` | Singleton (durumsuz) |

Bu turda en sık göreceğiniz sonuç şudur: repository'ler ve `UnitOfWork` Scoped olduğu için **aynı istekte aynı `RefactorDbContext` örneğini** paylaşırlar; bölüm 11'deki "tek işlem (transaction)" bunun üzerine kuruludur. Yaşam sürelerinin gerekçesi ve `IEnumerable<T>` enjeksiyonu [05_DEPENDENCY_INJECTION.md](05_DEPENDENCY_INJECTION.md) içinde anlatılır; kayıtların doğruluğunu `RefactorIQ.Tests/Architecture/ExtensibilityTests.cs` içindeki `Stateless_parts_are_singletons_and_everything_per_request_is_scoped` testi denetler.

---

## 3. Kullanıcı giriş yaptığında hangi sınıflar çalışır?

![Giriş akışı sıra diyagramı](diagrams/07-sequence-login.png)

![Giriş ekranı](screenshots/01-login-en.png)

**Tarayıcı tarafı**

1. `RefactorIQ.Presentation/src/pages/Login/LoginPage.tsx` — `handleSubmit` önce `validateLogin` ile alanları istemcide denetler (boş alan gibi), sonra `submit` → `signIn.run(...)` çağırır. `signIn`, `useAuth()`'tan gelen `login` fonksiyonunu saran `useAction` kancasıdır (düğmedeki yükleniyor durumu buradan gelir).
2. `src/auth/AuthProvider.tsx` — `login` = `signIn(await authApi.login(request))`.
3. `src/api/auth.ts` — `login`: `http.post<AuthResponse>('/api/auth/login', request)`.
4. `src/api/http.ts` — `send`: projede `fetch()` çağıran **tek** yer. Henüz oturum olmadığı için `Authorization` başlığı eklenmez.

**Sunucu tarafı**

5. `RefactorIQ.WebApi/Controllers/AuthController.cs` — `AuthController.Login`, `[AllowAnonymous]`. `LoginRequest` üzerindeki doğrulama öznitelikleri (`[Required]`, `[StringLength]`, denetim karakteri yasağı) `[ApiController]` sayesinde otomatik çalışır. Metot tek satırdır: `auth.LoginAsync(request, cancellationToken)`.
6. `RefactorIQ.Business/Services/AuthService.cs` — `AuthService.LoginAsync`:

`RefactorIQ.Business/Services/AuthService.cs`
```csharp
        var login = request.UserNameOrEmail.Trim();
        var user = await users.FindByLoginAsync(Normalize(login), cancellationToken);

        var verification = user is null
            ? PasswordVerificationResult.Failed
            : passwordHasher.VerifyHashedPassword(user, user.PasswordHash, request.Password);
```

   - `Normalize` = `ToUpperInvariant()`. **Neden?** Geliştirme makinesi `tr-TR` kültüründedir; kültüre bağlı büyük harfe çevirme `i` harfini `İ` yapar ve karşılaştırmayı bozardı.
   - `RefactorIQ.DataAccess/Concrete/UserRepository.cs` — `UserRepository.FindByLoginAsync`: `NormalizedUserName` **veya** `NormalizedEmail` eşleşen kullanıcıyı getirir.
   - `IPasswordHasher<User>.VerifyHashedPassword`: girilen parolayı saklanan özetle (hash) karşılaştırır. Düz parola hiçbir yerde saklanmaz.
   - Kullanıcı yoksa da parola yanlışsa da **aynı** istisna fırlar: `InvalidCredentialsException` → 401 `auth.invalid_credentials`. **Neden?** Yanıt, hangi bilginin yanlış olduğunu söylemez; böylece kullanıcı adı tahmini yapılamaz. Öncesinde `LoginFailed` denetim kaydı (audit log) yazılır.
   - Hesap pasifse (`IsActive == false`) 401 `auth.account_disabled`.
   - Başarılıysa `LastLoginAtUtc` güncellenir, `unitOfWork.SaveChangesAsync` çağrılır, `LoginSucceeded` kaydı yazılır.
7. `AuthService.ToResponse` → önce `ToDto(user)` ile `UserDto` üretir, sonra `tokenService.CreateToken(dto)`. **Neden DTO?** Parola özetini taşıyan `User` varlığı (entity) Business katmanından dışarı çıkmaz; token servisine bile.
8. `RefactorIQ.WebApi/Infrastructure/JwtTokenService.cs` — `JwtTokenService.CreateToken`: üç talep (`sub` = kullanıcı Id, `name`, `role`), `Jwt:LifetimeMinutes` kadar süre, HMAC-SHA256 imza. **Neden WebApi'de?** JWT bir taşıma (HTTP) ayrıntısıdır; Business yalnızca `ITokenService` soyutlamasını bilir.

**Tekrar tarayıcı**

9. `AuthProvider.signIn` → `applySession(toSession(response))`: oturum hem React durumuna (state) hem `src/auth/sessionStore.ts` içindeki `setSession` ile belleğe ve `localStorage`'a (`refactoriq.session` anahtarı) yazılır. `sessionStore` React'ten bağımsız düz bir modüldür; **neden?** `http.ts` her istekte token'ı buradan okuyabilsin diye.
10. `src/auth/GuestRoute.tsx` — `isAuthenticated` artık `true` olduğundan `<Navigate>` ile kullanıcıyı asıl istediği sayfaya yönlendirir. `LoginPage` kendisi hiç yönlendirme yapmaz.

Sonraki her istekte `http.ts` token'ı ekler; sunucuda `HttpCurrentUser` (`RefactorIQ.WebApi/Infrastructure/HttpCurrentUser.cs`) doğrulanmış token'ın `sub` talebinden `UserId`'yi okur. Sunucu token taşıyan bir isteğe 401 dönerse `http.ts` → `unauthorizedHandler` → `AuthProvider` oturumu siler ve "oturum süresi doldu" bildirimi gösterir. Güvenlik tarafının tamamı: [09_SECURITY.md](09_SECURITY.md).

---

## 4. Analyze butonuna basıldığında frontend ne yapar?

![Kaynak kod girilmiş Analyzer ekranı](screenshots/03-analyzer-source-en.png)

1. `src/pages/Analyzer/AnalyzerPage.tsx` — sayfa açılınca `getLanguages` (`GET /api/languages`) ile desteklenen dilleri API'den sorar; dil listesi kodda sabit değildir. Geri kalan her şey `AnalyzerWorkspace` bileşenindedir.
2. `src/pages/Analyzer/toolbar/AnalyzerToolbar.tsx` — araç çubuğu bir `<form>`'dur; **Analyze** düğmesi `type="submit"`. `handleSubmit` yalnızca `canAnalyze` doğruysa `onAnalyze()` çağırır (kod boşsa veya 200 000 karakteri aşıyorsa düğme pasiftir ve nedenini ipucu olarak gösterir).
3. `src/pages/Analyzer/AnalyzerWorkspace.tsx` — `onAnalyze={() => void workspace.analyze(language.id)}`.
4. `src/pages/Analyzer/useAnalyzerWorkspace.ts` — ekranın durumunu tutan kanca (hook). Adres neyin gösterileceğini belirler: `/analyzer` = taslak (draft), `/analyzer/:id` = kayıtlı analiz. `analyze` fonksiyonu:

`RefactorIQ.Presentation/src/pages/Analyzer/useAnalyzerWorkspace.ts`
```ts
      const analysis = await createAnalysis({
        language: languageId,
        fileName: draft.fileName.trim() || null,
        sourceCode: draft.code,
      });
      entry.store(analysis);
      void navigate(paths.analysis(analysis.id));
```

   Çift tıklamaya karşı `isAnalyzing` bayrağı vardır; hata olursa `toast.apiError(error)` çevrilmiş mesajı gösterir.
5. `src/api/analyses.ts` — `createAnalysis`: `http.post<AnalysisDetailDto>('/api/analyses', request)`.
6. `src/api/http.ts` — `send` Bearer token'ı ekler:

`RefactorIQ.Presentation/src/api/http.ts`
```ts
  const headers = new Headers({ Accept: 'application/json' });
  const token = getSession()?.token;
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
```

**Neden tek bir `http.ts`?** Token ekleme, JSON'a çevirme, hatayı `code` alanı olan bir `ApiError`'a dönüştürme ve 401'de oturumu kapatma tek yerde durur; hiçbir sayfa bunları tekrar yazmaz (DRY). İstemcideki boş/uzun kod denetimi yalnızca kullanıcı deneyimi içindir; asıl denetim sunucudadır (bölüm 6).

---

## 5. API isteği hangi controller'a gider?

`POST /api/analyses` isteği bölüm 1.4'teki ara katmanlardan geçer: JWT doğrulanır, yedek yetkilendirme ilkesi oturum ister (token yoksa `OnChallenge` olayı 401 `auth.unauthenticated` yazar). Sonra yönlendirme (routing) eşleşir:

- Dosya: `RefactorIQ.WebApi/Controllers/AnalysesController.cs`
- `[Route("api/analyses")]` + `[HttpPost]` → `AnalysesController.Create`
- `[ApiController]`: gövde `CreateAnalysisRequest` kaydına (record) bağlanır ve öznitelikleri denetlenir (`Language` zorunlu ve en çok 32 karakter, `FileName` en çok 200, `SourceCode` zorunlu). Geçersizse metot hiç çalışmaz, 400 `validation.failed` döner.

Aynı controller'daki diğer eylemler: `List` (GET), `Get` (GET `{id:int}`), `GetSmells`, `Delete`, `Download`. Tüm uç noktalar: [15_API_REFERENCE.md](15_API_REFERENCE.md).

## 6. Controller hangi Business servisini çağırır?

`RefactorIQ.WebApi/Controllers/AnalysesController.cs`
```csharp
    public async Task<ActionResult<AnalysisDetailDto>> Create(CreateAnalysisRequest request, CancellationToken cancellationToken)
    {
        var created = await analysis.CreateAsync(request, cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }
```

Controller yalnızca HTTP'yi servis çağrısına çevirir: `try/catch` yok, `DbContext` yok, repository yok. `analysis` alanı kurucudan gelen `ICodeAnalysisService`'tir. **Neden böyle?** İş kuralı controller'da olsaydı HTTP olmadan test edilemezdi ve SRP bozulurdu; bu kuralı `RefactorIQ.Tests/Architecture/LayerDependencyTests.cs` içindeki `Controllers_depend_only_on_business_interfaces` testi korur.

`RefactorIQ.Business/Services/CodeAnalysisService.cs` — `CodeAnalysisService.CreateAsync` denetimleri **şu sırayla** yapar:

| # | Adım | Başarısızsa |
|---|---|---|
| 1 | `currentUser.RequireUserId()` — kimin istediği token'dan okunur | 401 `auth.unauthenticated` |
| 2 | `languages.GetRequired(request.Language)` — `LanguageRegistry` dil modülünü bulur | 400 `language.unsupported` |
| 3 | Kaynak boş mu? | 400 `analysis.source_empty` |
| 4 | `source.Length > MaxSourceLength` (`AnalysisOptions`, varsayılan 200 000) | 413 `analysis.source_too_large` |
| 5 | `source.Contains('\0')` — PostgreSQL `text` sütunu NUL karakteri saklayamaz | 400 `validation.failed` |
| 6 | `SourceText.NormalizeFileName` — dizin kısmı atılır, uzantı dilin kabul ettiği uzantı olmalı, olağan dışı karakterler `_` olur | 400 `analysis.invalid_file_name` |
| 7 | `audit.WriteAsync(AuditAction.AnalysisStarted, ...)` | (denetim kaydı asla istisna fırlatmaz) |
| 8 | `runner.RunAsync(token => provider.Analyzer.Analyze(source, token), ...)` | 429 `analysis.busy`, 408 `analysis.timeout`, 422 `analysis.too_complex`; ayrıca `AnalysisFailed` kaydı |
| 9 | `CreateEntity` → `analyses.Add` → `unitOfWork.SaveChangesAsync` | (bölüm 11) |
| 10 | `AnalysisCompleted` kaydı, `AnalysisMapper.ToDetail(analysis)` | — |

Dikkat edilecek üç tasarım noktası:

- **Servis Roslyn bilmez.** Sadece `ILanguageProvider.Analyzer` (`ICodeAnalyzer`) arayüzünü çağırır. `RefactorIQ.Business` projesinin Roslyn'e başvurusu (reference) yoktur.
- **`IAnalysisRunner`** (`RefactorIQ.Business/Services/AnalysisRunner.cs`): güvenilmeyen girdi üzerinde çalışan işlemci-yoğun işi sınırlar. `SemaphoreSlim` ile aynı anda en çok `MaxConcurrentAnalyses` analiz; boş yer yoksa beklemeden 429. `CancelAfter(AnalysisTimeoutSeconds)` ile süre sınırı; aşılırsa 408. Yuva (slot), iş **gerçekten bittiğinde** `finally` içinde bırakılır.
- **Hata → HTTP eşlemesi tek yerde:** servisler `AppException` türevleri fırlatır; `RefactorIQ.WebApi/Infrastructure/GlobalExceptionHandler.cs` içindeki `StatusFor` bunları durum koduna çevirir, `ApiProblem` RFC 7807 biçiminde `code` ve `traceId` alanlarıyla yazar. Beklenmeyen istisnada istemciye yalnızca genel bir 500 gider; yığın izi (stack trace) gitmez.

![Analiz akışı sıra diyagramı](diagrams/05-sequence-analyze.png)

---

## 7. Roslyn kaynak kodu nasıl parse eder?

Buradan itibaren `RefactorIQ.Languages.CSharp` projesindeyiz — Roslyn tiplerinin görünebildiği **tek** proje. Giriş noktası `Analysis/CSharpCodeAnalyzer.cs`:

1. `CSharpCodeAnalyzer.Analyze` → `LargeStackRunner.Run(() => AnalyzeCore(...))`. `Analysis/LargeStackRunner.cs` işi 256 MB yığınlı (stack) ayrı bir iş parçacığında çalıştırır. **Neden?** Roslyn'in ayrıştırıcısı özyinelemelidir; çok derin iç içe girdide `StackOverflowException` oluşur, bu istisna yakalanamaz ve **bütün süreci** öldürür.
2. `AnalyzeCore` → `contextFactory.Create(source, cancellationToken)`. Dosya: `Analysis/CSharpAnalysisContextFactory.cs`.

`RefactorIQ.Languages.CSharp/Analysis/CSharpAnalysisContextFactory.cs`
```csharp
        SourceNestingGuard.EnsureWithinLimit(source, _options.MaxBracketNesting);

        var tree = CSharpSyntaxTree.ParseText(SourceText.From(source), ParseOptions, cancellationToken: cancellationToken);
        var root = (CompilationUnitSyntax)tree.GetRoot(cancellationToken);
        EnsureWithinDepthLimit(root);
```

   - `SourceNestingGuard.EnsureWithinLimit` (`Analysis/SourceNestingGuard.cs`): Roslyn metni görmeden **önce** parantez iç içeliğini düz karakter sayımıyla ölçer; sınır aşılırsa `SourceTooComplexException` (422). Bu bir ayrıştırıcı değildir, yalnızca "analiz et / reddet" kararı verir.
   - `CSharpSyntaxTree.ParseText`: metni **sözdizimi ağacına (syntax tree)** çevirir. `ParseOptions` dil sürümünü `LanguageVersion.CSharp14` olarak sabitler; aynı girdi her zaman aynı ağacı üretsin diye (determinizm).
   - `EnsureWithinDepthLimit`: gerçek ağacın derinliğini `MaxSyntaxDepth` ile karşılaştırır; açık bir `Stack<>` kullandığı için kendisi yığın taşıramaz.
3. Derleme (compilation) nesnesi kurulur:

`RefactorIQ.Languages.CSharp/Analysis/CSharpAnalysisContextFactory.cs`
```csharp
        var compilation = CSharpCompilation.Create(
            assemblyName: "RefactorIQ.UserCode",
            syntaxTrees: [tree, ImplicitUsings],
            references: references.References,
            options: new CSharpCompilationOptions(outputKind, allowUnsafe: true));
```

   - `references.References` (`Analysis/MetadataReferenceProvider.cs`): yalnızca yerel .NET çalışma zamanının kendi derlemeleri (assembly); kullanıcı kodu bu uygulamanın veya üçüncü taraf paketlerin tiplerine bağlanamaz.
   - `ImplicitUsings`: `global using System;` vb. içeren ikinci küçük ağaç; yapıştırılan modern C# kodu `using` satırları olmadan da derlensin diye.
   - `outputKind`: üst düzey deyim (top-level statement) varsa konsol uygulaması, yoksa kitaplık.
   - **`Emit` çağrılmaz.** Derleme nesnesi yalnızca tanılama (diagnostic) ve anlam bilgisi almak için vardır; kullanıcı kodu hiçbir zaman çalıştırılmaz.
4. `Analysis/CSharpAnalysisContext.cs` — kurucu `Root`, `Model` (`compilation.GetSemanticModel(tree)` — **anlamsal model (semantic model)**: "bu ifade hangi tipte, bu çağrı hangi metoda bağlanıyor?" sorularını yanıtlar), `SyntaxErrors` ve tembel (lazy) hesaplanan `CompilationErrors` alanlarını doldurur. Bağlam değişmezdir (immutable); kod değişirse yeni bağlam kurulur.
5. `CSharpCodeValidator.Validate(context)` (`Analysis/CSharpCodeValidator.cs`): sözdizimi hatası varsa `ValidationReport(false, false, ...)`; yoksa derleme hatalarına bakar. `AnalyzeCore` sözdizimi geçersizse **hiç bulgu üretmeden** `SourceStatus.SyntaxErrors` döner. **Neden?** Roslyn hatalı kodda ağacı tahmin ederek tamamlar; tahmin edilmiş ağaç üzerindeki bulgular güvenilmez olurdu.

**Bir kez ayrıştır, herkese paylaştır:** on iki detector da aynı `CSharpAnalysisContext` nesnesini alır. Roslyn kavramlarının ayrıntısı: [07_ROSLYN.md](07_ROSLYN.md).

---

## 8. Detector'lar nasıl çalışır?

Sözleşme: `RefactorIQ.Languages.CSharp/Detectors/ICodeSmellDetector.cs` — iki üye: `RuleDescriptor Rule` (kural kataloğunda görünen statik bilgi) ve `IReadOnlyList<DetectedSmell> Detect(CSharpAnalysisContext context)`. Bu bir **Strateji (Strategy)** arayüzüdür: bir kod kokusu (code smell) = bir sınıf.

`CSharpCodeAnalyzer` kurucusunda `IEnumerable<ICodeSmellDetector>` alır; somut sınıfların hiçbirini tanımaz. `AnalyzeCore` hepsini çalıştırıp sonucu sıralar:

`RefactorIQ.Languages.CSharp/Analysis/CSharpCodeAnalyzer.cs`
```csharp
        var findings = _detectors
            .SelectMany(detector => detector.Detect(context).Select(smell => ToFinding(detector, smell, context, validation.CompilationValid)))
            .OrderBy(finding => finding.Location.SpanStart)
            .ThenBy(finding => finding.Location.SpanLength)
            .ThenBy(finding => finding.RuleId, StringComparer.Ordinal)
            .ToList();
```

**Neden sıralama?** Sonuç, detector'ların DI'a kayıt sırasından bağımsız olur: aynı girdi her zaman aynı sırada aynı bulguları verir.

### 8.1 Bir detector'ı satır satır okuyalım: `MagicNumberDetector` (RF006)

Dosya: `RefactorIQ.Languages.CSharp/Detectors/MagicNumberDetector.cs`.

- **Kurucu:** `IOptions<AnalysisOptions>` alır ve `MagicNumberAllowedValues` dizisini (varsayılan −1, 0, 1) `_allowedValues` alanına koyar. Eşik değeri detector içine gömülü değildir, yapılandırmadan gelir.
- **`Rule`:** kimlik `RF006`, ad, kategori, önem derecesi, açıklama, öneri, `SupportsAutoFix: false`, önce/sonra örneği. Kural Kataloğu sayfası bu bilgiyi gösterir.
- **`Detect`:**

`RefactorIQ.Languages.CSharp/Detectors/MagicNumberDetector.cs`
```csharp
        foreach (var literal in context.Root.DescendantNodes().OfType<LiteralExpressionSyntax>())
        {
            context.CancellationToken.ThrowIfCancellationRequested();
            if (!literal.IsKind(SyntaxKind.NumericLiteralExpression))
            {
                continue;
            }

            // "-5" is a unary minus applied to the literal 5; treat both together as one number.
            var isNegated = literal.Parent is PrefixUnaryExpressionSyntax parent && parent.IsKind(SyntaxKind.UnaryMinusExpression);
            ExpressionSyntax number = isNegated ? (ExpressionSyntax)literal.Parent! : literal;
            var value = Convert.ToDouble(literal.Token.Value, CultureInfo.InvariantCulture) * (isNegated ? -1 : 1);

            if (_allowedValues.Contains(value) || IsSelfExplainingContext(number))
            {
                continue;
            }
```

  1. `context.Root.DescendantNodes()` ağacın bütün düğümlerini dolaşır; `OfType<LiteralExpressionSyntax>()` yalnızca sabit değer (literal) düğümlerini bırakır. Metin araması veya Regex **yoktur**; bir dize (string) içindeki `"42"` bu yüzden yanlışlıkla yakalanmaz.
  2. Her turda iptal belirteci (cancellation token) denetlenir: süre sınırı dolarsa döngü hemen kesilir.
  3. Sayısal olmayan sabitler (`"metin"`, `true`, `null`) atlanır.
  4. C#'ta `-5` tek bir sabit değil, `5` sabitine uygulanmış tekli eksi işlecidir; ikisi tek sayı sayılır ve değer `InvariantCulture` ile hesaplanır.
  5. İzin verilen değerler ve "kendini açıklayan bağlamlar" atlanır.
  6. Kalanlar için `DetectedSmell` üretilir: düğüm, konum (`Span`), İngilizce mesaj, mesaj argümanları (`value`) ve `FixDecision.Manual`.
- **`IsSelfExplainingContext`:** sayıya zaten ad veren bağlamları tanır: `int timeout = 30;` gibi bir değişken, alan veya özellik ilk değeri; `enum` üyesi; öznitelik argümanı; parametre varsayılan değeri; `const` yerel değişken; `const` ya da `static readonly` alan; `GetHashCode` gövdesi. Bunlar **yanlış pozitifleri (false positive)** engeller.

Bu detector yalnızca sözdizimine bakar, anlamsal modele ihtiyaç duymaz. Bilinen kapsam sınırı (ör. ifade gövdeli özellikler muaf değildir) [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md) içinde listelenir.

### 8.2 `DeepNestingDetector` (RF007): bir `CSharpSyntaxWalker`

Dosya: `RefactorIQ.Languages.CSharp/Detectors/DeepNestingDetector.cs`. Derinlik ölçmek için düz bir döngü yetmez; "şu an kaç seviye içerideyim?" bilgisini taşımak gerekir. Bunun için iç sınıf `NestingWalker`, Roslyn'in **ziyaretçi (visitor)** taban sınıfı `CSharpSyntaxWalker`'dan türer:

- `Detect`, metot benzeri her düğüm (`MethodLikeDeclaration.TryCreate`: metot, kurucu, yerel fonksiyon, işleç, erişimci) ve her üst düzey deyim (`GlobalStatementSyntax`) için **yeni** bir `NestingWalker(_limit)` oluşturur. **Neden yeni?** Detector Singleton'dır; sayaç gibi durumları kendi alanında tutsaydı eşzamanlı istekler birbirini bozardı.
- `VisitIfStatement`, `VisitForStatement`, `VisitForEachStatement`, `VisitWhileStatement`, `VisitDoStatement`, `VisitSwitchStatement`, `VisitTryStatement` → hepsi `Nest(...)` çağırır.
- `else if` aynı kararın başka dalıdır; derinliği artırmaz. `VisitLocalFunctionStatement` içeri girmez: yerel fonksiyon ayrı bir metot gibi sıfırdan ölçülür.
- `Nest`: `_depth++`; derinlik tam `limit + 1` olduğunda o deyimi **bir kez** kaydeder, çocukları gezer, sonra kaydı içeride ulaşılan en derin seviyeyle günceller; çıkarken `_depth--`.
- `HeaderSpan`: bulgu bütün gövdeyi değil yalnızca başlığı (ör. `if (x > 0)`) işaretler; editördeki dalgalı çizgi kısa kalır.

---

## 9. Refactoring önerisi nasıl oluşturulur?

Otomatik düzeltilebilen sekiz kural (RF001–RF003 ve RF008–RF012) hem detector hem de düzeltme kuralıdır; bu bölüm RF001 örneğiyle ilerler, beş yeni kural [22_ADVANCED_RULES.md](22_ADVANCED_RULES.md) içindedir. Sözleşme: `RefactorIQ.Languages.CSharp/Refactoring/IRefactoringRule.cs` — `ICodeSmellDetector`'a üç metot ekler: `IsMatch` (salt sözdizimsel: "düğüm aradığım biçimde mi?"), `Evaluate` (anlamsal ön koşullar: "değiştirmek güvenli mi, değilse neden?") ve `CreateEdit` (düzeltmeyi bir `CodeEdit` olarak tarif eder; saf fonksiyon). Bir düğümü tek bir düğümle değiştiren kurallar `RefactoringRuleBase`'ten türer ve bunun yerine yalnızca `CreateReplacement` yazar. Yalnızca tespit yapan dört detector bu metotları taşımak zorunda kalmaz (ISP).

Ortak tespit döngüsü `Refactoring/FixableRuleBase.cs` içinde bir kez yazılmıştır (**Şablon Metot / Template Method**):

`RefactorIQ.Languages.CSharp/Refactoring/FixableRuleBase.cs`
```csharp
        foreach (var node in context.Root.DescendantNodes().Where(IsMatch))
        {
            context.CancellationToken.ThrowIfCancellationRequested();
            if (!IsSmell(node, context.Model, context.CancellationToken))
            {
                continue;
            }

            var decision = Evaluate(node, context.Model, context.CancellationToken);
            var (message, args) = Describe(node);
            var suggestedText = decision.Safety == FixSafety.Safe
                ? CreateEdit(node, context.Model).DisplayText
                : null;
            smells.Add(new DetectedSmell(node, node.Span, message, args, decision, suggestedText));
        }
```

Önerinin yolculuğu, RF001 (`Refactoring/RedundantBooleanComparisonRule.cs`) üzerinden:

1. **`IsMatch`** — düğüm bir `==` veya `!=` ikili ifadesi mi ve **tam olarak bir** tarafı `true`/`false` sabiti mi?

`RefactorIQ.Languages.CSharp/Refactoring/RedundantBooleanComparisonRule.cs`
```csharp
    public override bool IsMatch(SyntaxNode node) =>
        node is BinaryExpressionSyntax binary
        && (binary.IsKind(SyntaxKind.EqualsExpression) || binary.IsKind(SyntaxKind.NotEqualsExpression))
        // Exactly one literal: "true == false" is a constant expression, not this smell.
        && (BooleanExpressions.IsBooleanLiteral(binary.Left, out _) ^ BooleanExpressions.IsBooleanLiteral(binary.Right, out _));
```

2. **`Evaluate`** → `FixDecision`: `Safe` ya da `Unsafe(nedenKodu)` (bölüm 10).
3. **`CreateReplacement`** — `x == true` ve `x != false` değeri korur → `x`; diğer iki bileşim tersler → `BooleanExpressions.Negate` ile `!x`. Karşılaştırmanın başındaki ve sonundaki boşluk/yorum (trivia) aynen yeni düğüme taşınır. Formatter ya da `NormalizeWhitespace` kullanılmaz; dokunulmayan metin bayt bayt korunur.
4. Güvenliyse yeni düğümün metni `DetectedSmell.SuggestedText` olur; **güvenli değilse öneri metni üretilmez**.
5. `CSharpCodeAnalyzer.ToFinding` Roslyn nesnesini dilden bağımsız `CodeSmellFinding` kaydına çevirir (sınır: `Analysis/RoslynMapper.cs`). Burada bir kural daha uygulanır: `isAutoFixable = isSafe && compiles`. Dosya derlenmiyorsa güvenli görünen düzeltme de sunulmaz, neden kodu `SourceHasCompilationErrors` olur; çünkü sonuç sonradan doğrulanamaz.
6. `RefactorIQ.Business/Mapping/AnalysisMapper.cs` — `AnalysisMapper.ToEntity` her bulgu için bir `CodeSmell` ve ona bağlı bir `RefactoringSuggestion` kurar: `Kind` = `Automatic` / `Manual`; `AppliedStatus` = `Pending` (uygulanabilir) / `Advisory` (yalnızca tavsiye); `ValidationStatus` = `NotValidated` / `Unavailable` (kaynak derlenmiyorsa).

Yalnızca tespit yapan kurallarda (RF004–RF007) karar `FixDecision.Manual`'dır; öneri, `RuleDescriptor.Suggestion` metnidir (ör. "Introduce Named Constant") ve araç hiçbir şeyi kendisi değiştirmez. Kuralların tek tek anlatımı: [08_REFACTORING.md](08_REFACTORING.md).

---

## 10. Dönüşümün güvenliği nasıl kontrol edilir?

Projenin iddiası şudur ve bundan fazlası değildir: her düzeltme **ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmış**tır. Bu bir denetimdir; davranış eşdeğerliğinin **kanıtı değildir**. Başarılı derleme de tek başına davranışın korunduğunu göstermez. Dört katman vardır:

### 10.1 Ön koşullar: `Evaluate`

`RedundantBooleanComparisonRule.Evaluate` sırayla şunları sorar; ilk "hayır" bir neden koduyla (`RefactorIQ.Common/Errors/ErrorCodes.cs` içindeki `ReasonCodes`) döner:

| Denetim | Yardımcı | Neden kodu | Neden tehlikeli? |
|---|---|---|---|
| `==` kullanıcı tanımlı işleç mi? | `model.GetSymbolInfo` | `UserDefinedOperator` | Tipin kendi `==` işleci bambaşka bir şey yapabilir |
| İşlenenin tipi çözülemiyor | `BooleanExpressions.CheckPlainBoolean` | `OperandTypeUnresolved` | Bilinmeyen tip hakkında karar verilemez |
| İşlenen `dynamic` | aynı | `DynamicOperand` | Bağlama çalışma anında yapılır |
| İşlenen `bool?` | aynı | `NullableOperand` | `flag == true`, "null mı?" sorusunu da yanıtlar; kaldırmak anlamı değiştirir |
| Örtük / kullanıcı tanımlı dönüşüm var | aynı | `ImplicitConversion` | Dönüşüm metodu yan etki taşıyabilir |
| İfadenin **içinde** yorum veya önişlemci yönergesi | `SyntaxGuards.HasInteriorCommentOrDirective` | `ContainsCommentOrDirective` | Yeniden yazmak onu silmek ya da taşımak zorunda kalırdı |
| İfade ağacı (expression tree) veya LINQ sorgusu içinde | `SyntaxGuards.IsInsideExpressionTree` | `InsideExpressionTree` | Kodun biçimi çalışma anında incelenen veridir |
| `[CallerArgumentExpression]` ile yakalanıyor | `SyntaxGuards.IsObservedByCallerArgumentExpression` | `CallerArgumentExpression` | Program, argümanın kaynak metnini görür |

Hepsi `Microsoft.CodeAnalysis` anlamsal modeliyle yanıtlanır; metne bakarak tahmin yoktur. Güvenli değilse bulgu yine **raporlanır**, nedeni gösterilir, ama düzeltme sunulmaz:

![Güvensiz düzeltmelerin reddedildiği ekran](screenshots/08-unsafe-fixes-refused-en.png)

### 10.2 Motorun adım doğrulaması ve geri alma (rollback)

Dosya: `RefactorIQ.Languages.CSharp/Refactoring/CSharpRefactoringEngine.cs`.

- `RefactorCore`: sözdizimi veya derleme hatası olan kaynağı hiç değiştirmez (`Unchanged`). Sonra geçiş (pass) döngüsü: `FindCandidates` adayları sabit sırada bulur; "seçilenleri uygula" tek geçiştir, "tümünü uygula" hiçbir güvenli aday kalmayana kadar (sabit nokta / fixed point) ve en çok `MaxFixedPointPasses` kez döner.
- `ApplyPass`: ilk düzeltme uygulandığı anda konumlar kayar. Bu yüzden her hedef düğüme benzersiz bir `SyntaxAnnotation` iliştirilir; etiket düğümle birlikte yeni ağaca taşınır. Örtüşen düzeltmelerde **içteki** önce uygulanır.
- `ApplyStep` — tek bir düzeltmenin tamamı:

`RefactorIQ.Languages.CSharp/Refactoring/CSharpRefactoringEngine.cs`
```csharp
        var decision = rule.Evaluate(node, context.Model, cancellationToken);
        if (decision.Safety != FixSafety.Safe)
        {
            return (context, Result(FixStatus.Rejected, decision.ReasonCode, node.ToString(), null));
        }

        var edit = rule.CreateEdit(node, context.Model);

        // A removal leaves no value behind, so there is no value type to compare in that case.
        IReadOnlyList<SyntaxNode> valueNodes = edit.Replacement.Count == 0 ? [] : [node];
        var before = SemanticSafetyVerifier.Capture(valueNodes, edit.Preserved, context.Model, cancellationToken);

        var stepAnnotation = new SyntaxAnnotation(StepAnnotationKind);
        var newRoot = ApplyEdit(context.Root, node, edit, stepAnnotation);
        if (newRoot is null)
        {
            return (context, Result(FixStatus.Rejected, ReasonCodes.StructuralValidationFailed, node.ToString(), null));
        }

        var candidateContext = contextFactory.WithRoot(context, newRoot);
        var failure = ValidateStep(candidateContext, stepAnnotation, before, cancellationToken);
        return failure is null
            ? (candidateContext, Result(FixStatus.Applied, null, node.ToString(), edit.DisplayText))
            : (context, Result(FixStatus.Rejected, failure, node.ToString(), null));
```

  Ön koşullar **güncel ağacın taze anlamsal modeli** üzerinde yeniden değerlendirilir (önceki bir düzeltme durumu değiştirmiş olabilir). `contextFactory.WithRoot` yeni ağaç için derlemeyi günceller; eski düğümler ve eski model asla yeniden kullanılmaz.
- `ValidateStep` üç denetim yapar ve ilk başarısızlığın neden kodunu döndürür:
  1. **Yapı:** yeni ağacın metni yeniden ayrıştırılır; hata olmamalı ve `IsEquivalentTo` ile aynı ağaca dönmelidir. Bu, `!(a && b)` anlamındaki bir ağacın `!a && b` diye yazdırılması gibi öncelik hatalarını yakalar → `StructuralValidationFailed`.
  2. **Anlam:** `Refactoring/Safety/SemanticSafetyVerifier.cs` — `Capture`, düğümün değer tipini, dönüştürüldüğü tipi ve içinde bağlanan bütün simgeleri (okunan değişkenler, çağrılan metotlar ve aşırı yüklemeleri, atamalar, `++`/`--`, `await`) kaynak sırasıyla toplar. Önce ve sonra anlık görüntüleri eşleşmelidir → aksi hâlde `SemanticMismatch`.

`RefactorIQ.Languages.CSharp/Refactoring/Safety/SemanticSafetyVerifier.cs`
```csharp
    public bool Matches(SemanticSnapshot other) =>
        ValueType == other.ValueType
        && ConvertedType == other.ConvertedType
        && BoundSymbols.SequenceEqual(other.BoundSymbols, StringComparer.Ordinal);
```

  3. **Derleyici:** değişikliği içeren üyede (member) hata tanılaması olmamalıdır → `CompilationValidationFailed`.
- **Geri alma nasıl yapılır?** Hiçbir şey "geri sarılmaz". Roslyn ağaçları değişmezdir; adım başarısızsa `ApplyPass` içindeki `context` değişkeni yeni ağaçla **değiştirilmez**, o kadar. Reddedilen adım, nedeni ile birlikte `FixResult` olarak kaydedilir.

### 10.3 Son kapı ve servis tarafındaki bağımsız doğrulama

- `RefactorCore` sonunda dosyanın **tamamını** bir kez daha doğrular (`CSharpCodeValidator.Validate(context)`). Bütün dosya artık derlenmiyorsa hiçbir değişiklik tutulmaz: uygulanmış görünen düzeltmeler `Rejected` yapılır ve özgün kaynak döner.
- `RefactoringService.ValidateIndependentlyAsync` (bölüm 16): veritabanına yazmadan önce son metin, onu üreten motordan bağımsız olarak dilin `ICodeValidator`'ı ile bir kez daha denetlenir (derinlemesine savunma).

Bu katmanların her birini `RefactorIQ.Tests/Unit/Engine/RefactoringEngineTests.cs` sınar; örneğin `Fix_that_drops_a_method_call_is_rolled_back_as_a_semantic_mismatch`, `Fix_that_changes_operator_grouping_is_rolled_back_as_a_structural_failure`, `Fix_that_breaks_the_compilation_is_rolled_back` ve `Second_run_changes_nothing` (idempotans). Anlık görüntü yalnızca yeniden yazılan düğümü karşılaştırdığı için yakalanmayan bilinen durumlar vardır; dürüst liste [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md) içindedir.

---

## 11. PostgreSQL'e kayıt nasıl yazılır?

Bölüm 6'daki adım 9'a dönüyoruz. Analiz bitti, elimizde dilden bağımsız bir `AnalysisResult` var.

`RefactorIQ.Business/Services/CodeAnalysisService.cs`
```csharp
        var analysis = CreateEntity(userId, provider, fileName, source, result, stopwatch.ElapsedMilliseconds);
        analyses.Add(analysis);
        await unitOfWork.SaveChangesAsync(cancellationToken); // analysis + findings + suggestions in one transaction
```

1. **`CodeAnalysisService.CreateEntity`** bir `Analysis` varlığı kurar (`RefactorIQ.Common/Entities/Analysis.cs`): `UserId` (token'dan), `FileName`, `Language`, `OriginalCode` (bir daha **asla** değiştirilmez), `SourceHash` (SHA-256), `Status`, `SourceStatus`, `DiagnosticsJson`, `LineCount`, `DurationMs`, zaman damgaları (UTC). Her bulgu için `AnalysisMapper.ToEntity` çağrılır ve dönen `CodeSmell` (içinde bir `RefactoringSuggestion` ile) `analysis.CodeSmells` koleksiyonuna eklenir. Sonuç bellekte üç seviyeli bir nesne grafiğidir.
2. **`IAnalysisRepository.Add(analysis)`** yalnızca kökü ekler; EF Core grafiği kendisi izler ve çocukların yabancı anahtarlarını (`AnalysisId`, `CodeSmellId`) kendisi doldurur. Bu noktada veritabanına **hiçbir şey gitmemiştir**.
3. **`UnitOfWork.SaveChangesAsync`** (`RefactorIQ.DataAccess/Concrete/UnitOfWork.cs`) `context.SaveChangesAsync` çağırır. EF Core bekleyen bütün değişiklikleri **tek bir işlem (transaction)** içinde gönderir. Sırası özetle şöyledir (tablo ve sütun adları `RefactorIQ.Data/Configurations/` altındaki Fluent API sınıflarından ve ilk göçten gelir):
   - işlem başlar;
   - `Analyses` tablosuna bir satır eklenir; veritabanının ürettiği `Id` ve satır sürümü (`xmin`) geri okunur;
   - `CodeSmells` tablosuna her bulgu için bir satır (`AnalysisId` ile);
   - `RefactoringSuggestions` tablosuna her öneri için bir satır (`CodeSmellId` ile);
   - işlem onaylanır (commit). Herhangi bir satır başarısız olursa **hiçbiri** yazılmaz.
4. Değerler SQL metnine yapıştırılmaz, **parametre** olarak gider; kullanıcının kaynak kodu SQL olarak yorumlanamaz. Enum'lar okunur metin olarak saklanır (`HasConversion<string>()`), `MessageArgsJson` ve `DiagnosticsJson` sütunları `jsonb` tipindedir.
5. Kaydetme bittiğinde aynı `analysis` nesnesinin `Id` ve `Version` alanları doludur; `AnalysisMapper.ToDetail(analysis)` bu yüzden veritabanını yeniden sorgulamadan DTO üretebilir.

**Denetim kayıtları ayrı yazılır.** `AuditLogService.WriteAsync` → `AuditLogRepository.AppendAsync` (`RefactorIQ.DataAccess/Concrete/AuditLogRepository.cs`), `IDbContextFactory` ile **kendi kısa ömürlü `DbContext`'ini** açar ve hemen kaydeder. **Neden?** Asıl iş başarısız olup geri alınsa bile "denendi ve başarısız oldu" kaydı kalmalıdır. Bir analiz isteği bu yüzden üç ayrı işlem içerir: `AnalysisStarted` kaydı, asıl kayıt, `AnalysisCompleted` kaydı.

Tablolar, ilişkiler ve roller: [03_DATABASE.md](03_DATABASE.md) (ER diyagramı orada).

## 12. Repository nasıl çalışır?

- **Arayüzler** `RefactorIQ.DataAccess/Interfaces/`, **somut sınıflar** `RefactorIQ.DataAccess/Concrete/` altındadır. Business yalnızca arayüzleri görür.
- `GenericRepository<TEntity>` (`Concrete/GenericRepository.cs`) yedi temel işlemi bir kez yazar: `GetByIdAsync`, `ListAsync`, `AnyAsync`, `CountAsync`, `Add`, `Update`, `Remove`. `Add` yalnızca `Set.Add(entity)`'dir — varlığı EF Core'un **değişiklik izleyicisine (change tracker)** "eklenecek" diye not eder.
- `AnalysisRepository : GenericRepository<Analysis>, IAnalysisRepository` buna analize özgü iki sorgu ekler: `GetOwnedWithDetailsAsync` (bölüm 14) ve `GetSummariesAsync` (geçmiş listesi; büyük kod sütunlarını yüklememek için veritabanında izdüşüm (projection) yapar, sayfalar, arama metnindeki `%` ve `_` karakterlerini kaçışlar).
- **Repository'ler `SaveChanges` çağırmaz.** Kaydetme tek kapıdan geçer:

`RefactorIQ.DataAccess/Concrete/UnitOfWork.cs`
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

**Neden böyle?** (1) Bir iş operasyonu = bir `SaveChangesAsync` = bir işlem; yarım kayıt oluşamaz. (2) `UnitOfWork`, EF Core'a özgü istisnaları uygulamanın kendi istisnasına (`ConcurrencyConflictException` → 409) çevirir; Business katmanı hiçbir EF Core tipi görmez. (3) Repository ve `UnitOfWork` Scoped olduğu için aynı istekte **aynı `RefactorDbContext`**'i paylaşırlar — repository'nin not ettiği değişikliği `UnitOfWork` bu sayede kaydedebilir.

Kanıtlayan testler (`RefactorIQ.Tests/Integration/RepositoryTests.cs`, gerçek PostgreSQL test veritabanı üzerinde): `Repository_changes_reach_the_database_only_through_the_unit_of_work` ve `One_save_is_one_transaction_a_failing_row_rolls_everything_back`. Desenin tamamı: [04_REPOSITORY_PATTERN.md](04_REPOSITORY_PATTERN.md).

---

## 13. Sonuç frontend'e nasıl döner?

**Sunucudan çıkış**

1. `AnalysisMapper.ToDetail` varlığı `AnalysisDetailDto`'ya çevirir (`RefactorIQ.Common/Dtos/AnalysisDtos.cs`): kimlik, dosya adı, durumlar, `OriginalCode`, `RefactoredCode`, derleyici tanılamaları, sıralı `Smells` listesi (her biri önerileriyle), `AppliedCount`, `CanUndo`, `Version`. Enum'lar metne çevrilir. **Varlık API'den dışarı çıkmaz**; `LayerDependencyTests.Controllers_never_accept_or_return_database_entities` bunu denetler.
2. `AnalysesController.Create` → `CreatedAtAction(...)`: **201 Created**, `Location` başlığında yeni analizin adresi, gövdede DTO'nun JSON hâli (alan adları camelCase: `originalCode`, `smells`, `messageArgs`…).

**Tarayıcıya giriş**

3. `src/api/http.ts` — `readJson` gövdeyi ayrıştırır; `createAnalysis` bir `AnalysisDetailDto` döndürür (TypeScript karşılığı `src/api/types.ts`).
4. `useAnalyzerWorkspace.analyze` → `entry.store(analysis)`: `src/pages/Analyzer/useAnalysisEntry.ts` analizi durumda saklar; ardından `navigate('/analyzer/<id>')`. Sunucunun az önce döndürdüğü nesne doğrudan saklandığı için aynı analiz ikinci kez istenmez.
5. `AnalyzerWorkspace` yeniden çizilir: `SummaryStrip` (özet), `SourceNotice` (sözdizimi/derleme hatası uyarısı), `ActionsBar` (önizle, tümünü uygula, geri al, indir, sil), `EditorPanes` (kod) ve `FindingsPanel` (bulgu kartları).
6. **Monaco işaretleri (marker):**

`RefactorIQ.Presentation/src/pages/Analyzer/AnalyzerWorkspace.tsx`
```ts
    return [
      ...analysis.smells.map((smell) => smellToMarker(smell, labels.smellMessage(smell))),
      ...analysis.diagnostics.map(diagnosticToMarker),
    ];
```

   `src/components/editor/markers.ts` — `smellToMarker` bulgunun 1 tabanlı satır/sütun aralığını ve önem derecesini editör işaretine çevirir (High/Medium → uyarı, Low → bilgi, Info → ipucu; **hata** rengi yalnızca derleyici tanılamalarına ayrılmıştır). `src/components/editor/CodeEditor.tsx` içindeki `useEffect`, `monaco.editor.setModelMarkers` ile dalgalı çizgileri çizer.

![Bulguların listelendiği Analyzer ekranı](screenshots/04-analyzer-findings-en.png)

**Kural metinlerinin çevirisi**

Arka uç arayüz dilinden bağımsızdır: bulgu `ruleId` + İngilizce `description` + `messageArgs` taşır. Çeviri tarayıcıda yapılır:

`RefactorIQ.Presentation/src/i18n/useLabels.ts`
```ts
    smellMessage(smell) {
      return lookup('rules', `${smell.ruleId}.message`, smell.messageArgs) ?? smell.description;
    },
```

`rules:RF006.message` anahtarı `src/i18n/locales/en/rules.json` içinde `"The number {{value}} has no name explaining its meaning."`, `tr/rules.json` içinde Türkçesidir; `{{value}}` yer tutucusu `messageArgs` ile doldurulur. Anahtar yoksa arka ucun İngilizce metnine düşülür. Aynı mantık `ruleText` (`rules.<RuleId>.name|description|rationale|suggestion|detection`), `errorMessage` (`errors.<code>`) ve `reason` (`reasons.<ReasonCode>`) için de geçerlidir. **Neden böyle?** Yeni bir arayüz dili eklemek yalnızca JSON dosyası eklemektir; arka uca dokunulmaz.

![Aynı ekranın Türkçe arayüzü](screenshots/14-analyzer-applied-tr.png)

---

## 14. Bir kullanıcı başka kullanıcının verisini neden göremez?

Kısa yanıt: çünkü kayıtlı bir analize dokunan **her** servis metodu tek bir sınıftan geçer ve o sınıf sorguya kullanıcı kimliğini kendisi ekler.

1. **Kullanıcı kimliği istemciden alınmaz.** `HttpCurrentUser.UserId`, sunucunun imzasını doğruladığı JWT'nin `sub` talebinden okunur. URL'de, gövdede veya sorgu dizesinde "userId" diye bir alan yoktur; sahte kimlik gönderilecek bir yer yoktur.
2. **Tek karar noktası:** `RefactorIQ.Business/Services/OwnedAnalysisReader.cs`.

`RefactorIQ.Business/Services/OwnedAnalysisReader.cs`
```csharp
        var userId = currentUser.RequireUserId();
        var analysis = await analyses.GetOwnedWithDetailsAsync(id, userId, cancellationToken);
        if (analysis is not null)
        {
            return analysis;
        }

        if (await analyses.AnyAsync(candidate => candidate.Id == id, cancellationToken))
        {
            await audit.WriteAsync(
                AuditAction.UnauthorizedAccess, false, "Attempt to access an analysis of another user.", nameof(Analysis), id);
        }

        // "Not found" in both cases: the caller cannot find out which ids exist for other users.
        throw new NotFoundException(ErrorCodes.AnalysisNotFound, "The analysis was not found.");
```

3. **Sahiplik, veritabanı sorgusunun parçasıdır.** `AnalysisRepository.GetOwnedWithDetailsAsync` koşulu `analysis.Id == id && analysis.UserId == userId` şeklindedir. Başkasının satırı belleğe hiç yüklenmez; "önce getir, sonra kontrol et" yoktur.
4. **403 değil 404.** Yabancı kimlik için de, hiç var olmayan kimlik için de yanıt aynıdır: 404 `analysis.not_found`. Saldırgan hangi kimliklerin var olduğunu bile öğrenemez. Fark yalnızca sunucu tarafındadır: kayıt gerçekten varsa `UnauthorizedAccess` denetim kaydı yazılır ve yönetici bunu Admin Logs ekranında görür.
5. **Kimler kullanıyor?** `AnalysisHistoryService` (`GetAsync`, `GetSmellsAsync`, `DeleteAsync`, `GetDownloadAsync`) ve `RefactoringService` (`PreviewAsync`, `ApplyAsync`, `UndoAsync`) — hepsi ilk satırda `reader.GetAsync(...)` çağırır. Kural tek yerde olduğu için birinde unutulamaz.
6. **Listeler ve istatistikler:** `AnalysisHistoryService.GetPageAsync` ve `DashboardService.GetAsync` sorgularına `currentUser.RequireUserId()` değerini verir; sorgular yalnızca bu kullanıcının satırlarını süzer (ör. `AnalysisRepository.GetSummariesAsync` içinde `Where(analysis => analysis.UserId == userId)`, bulgu sayımlarında `smell.Analysis.UserId == userId`).
7. **Yönetici de istisna değildir:** `Admin` rolü denetim kayıtlarını okur (`AdminLogsController`, `[Authorize(Roles = nameof(UserRole.Admin))]`), başkasının kodunu değil.
8. **Frontend korumaları güvenlik değildir.** `ProtectedRoute` ve `RequireRole` yalnızca neyin çizileceğine karar verir; kararı her istekte API verir.

**Kanıtlayan testler**

- `RefactorIQ.Tests/Integration/OwnershipTests.cs`:
  - `Another_users_analysis_looks_like_it_does_not_exist_for_every_operation` — ikinci kullanıcı yedi işlemin hepsini dener (getir, bulgular, indir, önizle, uygula, geri al, sil); hepsi 404 döner, analiz değişmemiştir ve her deneme için bir `UnauthorizedAccess` kaydı vardır.
  - `An_id_that_exists_for_nobody_is_not_reported_as_an_intrusion`, `Lists_and_statistics_never_include_other_users_data`, `Even_an_administrator_cannot_open_another_users_analysis`.
- `RefactorIQ.Tests/Integration/RepositoryTests.cs`: `Analysis_with_details_is_returned_only_to_its_owner_with_ordered_findings`.
- Playwright, `RefactorIQ.Presentation/e2e/access.spec.ts`: `12b. a user cannot open the analysis of another user` (tarayıcıda hata durumu görünür, API 404 döner) ve `13. the administrator sees the audit log, including a refused access attempt`.

Gerçek sonuçlar için: [13_TEST_REPORT.md](13_TEST_REPORT.md).

---

## 15. Yeni bir code smell kuralı nasıl eklenir?

Örnek: "üyesi olmayan boş sınıf" kuralı. Dört adım; **mevcut hiçbir sınıf değişmez** (Açık/Kapalı İlkesi, OCP).

**Adım 1 — Yeni sınıf.** `RefactorIQ.Languages.CSharp/Detectors/` altına `ICodeSmellDetector` uygulayan bir sınıf yazın: `Rule` özelliği bir `RuleDescriptor` döndürür (yeni, benzersiz bir kural kimliği ile), `Detect` ağacı gezip `DetectedSmell` listesi döndürür ve otomatik düzeltme olmadığı için `FixDecision.Manual` kullanır. Eşik gerekiyorsa `AnalysisOptions`'a bir özellik ekleyip kurucuda `IOptions<AnalysisOptions>` isteyin; sayıyı sınıfa gömmeyin. Sözleşme gereği yan etki yok, "bir şey bulunamadı" için istisna yok.

**Adım 2 — Tek kayıt satırı.** `RefactorIQ.Languages.CSharp/CSharpLanguageServiceCollectionExtensions.cs` içindeki `AddCSharpLanguage` metoduna mevcut satırların yanına bir satır:

`RefactorIQ.Languages.CSharp/CSharpLanguageServiceCollectionExtensions.cs`
```csharp
        // Detection-only rules.
        services.AddSingleton<ICodeSmellDetector, LongMethodDetector>();
        services.AddSingleton<ICodeSmellDetector, LongParameterListDetector>();
        services.AddSingleton<ICodeSmellDetector, MagicNumberDetector>();
        services.AddSingleton<ICodeSmellDetector, DeepNestingDetector>();
```

**Adım 3 — Metinler.** `RefactorIQ.Presentation/src/i18n/locales/en/rules.json` ve `tr/rules.json` dosyalarına kural kimliği altında `name`, `description`, `rationale`, `suggestion`, `detection`, `message` ve `safety` anahtarlarını ekleyin. `message` içindeki `{{yerTutucu}}` adları `DetectedSmell.MessageArgs` anahtarlarıyla aynı olmalıdır. `npm run lint`, `scripts/check-i18n.mjs` ile EN ve TR dosyalarının aynı anahtarlara ve aynı yer tutuculara sahip olduğunu denetler. (Çeviri eklenmezse arayüz arka ucun İngilizce metnini gösterir; ama proje kuralı iki dili de ister.)

**Adım 4 — Birim testleri.** `RefactorIQ.Tests/Unit/Detectors/` altına pozitif, negatif, sınır ve yanlış-pozitif durumlarını yazın; `RefactorIQ.Tests/Support/CSharpTestHost.cs` gerçek DI kayıtlarıyla bir sağlayıcı kurar (`FindingsOf(source, ruleId)`).

**Neden başka hiçbir yere dokunulmuyor?** `CSharpCodeAnalyzer` ve `CSharpLanguageProvider` `IEnumerable<ICodeSmellDetector>` alır; yeni sınıf kendiliğinden listeye girer. `CSharpLanguageProvider.Rules` bu listeden üretildiği için kural, `GET /api/rules` yanıtında ve Kural Kataloğu sayfasında da kendiliğinden görünür. Veritabanında `RuleId` düz metin sütunudur; şema değişmez.

**Bunu kanıtlayan test:** `RefactorIQ.Tests/Architecture/ExtensibilityTests.cs` — `A_new_rule_is_picked_up_after_one_registration`. Test dosyasının içinde tanımlı `EmptyClassDetector` adlı tam bir kural, yalnızca tek bir kayıtla eklenir:

`RefactorIQ.Tests/Architecture/ExtensibilityTests.cs`
```csharp
        var provider = CSharpTestHost.CreateProvider(
            configureServices: services => services.AddSingleton<ICodeSmellDetector, EmptyClassDetector>());

        var result = provider.Analyzer.Analyze("public class Empty { }\npublic class Full { public int Value; }\n", CancellationToken.None);

        Assert.Contains(provider.Rules, rule => rule.Id == EmptyClassDetector.RuleId); // shows up in the rule catalogue
```

Test, yeni kuralın katalogda göründüğünü, boş sınıfı bulduğunu ve varsayılan kural kümesinin değişmediğini doğrular.

**Otomatik düzeltmeli bir kural** için `FixableRuleBase`'ten türetip `IsMatch`, `Evaluate`, `CreateEdit`, `Describe` metotlarını (düzeltme bir düğümü tek bir düğümle değiştiriyorsa `RefactoringRuleBase`'ten türetip `CreateEdit` yerine `CreateReplacement` metodunu) yazarsınız ve `services.AddRefactoringRule<TKural>()` ile kaydedersiniz; motor adım doğrulamasını ve geri almayı kendiliğinden uygular. Burada asıl iş, [08_REFACTORING.md](08_REFACTORING.md) içindeki güvenlik matrisinin tamamını testle kapatmaktır.

**Yeni bir dil üç cümlede:** Yalnızca `RefactorIQ.Common`'a başvuran yeni bir `RefactorIQ.Languages.<X>` projesi açılır ve `ILanguageProvider` (dil tanımı, kurallar, örnekler, `ICodeAnalyzer`, `ICodeRefactorer`, `ICodeValidator`) o dilin kendi ayrıştırıcısıyla uygulanır. `Program.cs`'e `AddCSharpLanguage()` satırının yanına bir `Add<X>Language()` satırı eklenir; `LanguageRegistry` yeni sağlayıcıyı `IEnumerable<ILanguageProvider>` içinden kendiliğinden bulur. Business, DataAccess, Data ve veritabanı şeması değişmez — `ExtensibilityTests.A_new_language_works_end_to_end_after_one_registration` testi bunu Roslyn kullanmayan `RefactorIQ.Tests/Support/FakeLanguageProvider.cs` ile uçtan uca gösterir. (Bugün yalnızca C# uygulanmıştır; başka dil için yer tutucu yoktur.)

---

## 16. Preview → Apply → Undo akışı

![Refactoring akışı sıra diyagramı](diagrams/06-sequence-refactor.png)

Temel fikir (`RefactorIQ.Business/Services/RefactoringService.cs` sınıf açıklamasından): saklanan durum = **değişmez özgün kod + uygulanmış öneriler kümesi**. Dönüştürülmüş kod yerinde düzenlenmez ve istemciden **asla** alınmaz; her işlem onu `OriginalCode`'dan yeniden hesaplar. İstek gövdesinde (`RefactorRequest`: `Mode`, `SmellIds`, `ExpectedVersion`, `PreviewHash`) kod veya konum alanı yoktur.

### 16.1 Önizleme (preview) — hiçbir şey kaydedilmez

1. `ActionsBar` içindeki önizleme bağlantısı (`/analyzer/:id/preview?mode=all`) veya bir bulgu kartındaki önizleme düğmesi (`?smells=<id>`) → `src/pages/RefactorPreview/RefactorPreviewPage.tsx` → `PreviewContent`.
2. `PreviewContent.load`: önce `getAnalysis`, sonra `previewRefactoring(id, { mode, smellIds, expectedVersion: analysis.version })`.
3. `RefactoringController.Preview` (`RefactorIQ.WebApi/Controllers/RefactoringController.cs`, rota `api/analyses/{id:int}/refactor/preview`) → `RefactoringService.PreviewAsync`:
   - `reader.GetAsync` — sahiplik (bölüm 14);
   - `OwnedAnalysisReader.EnsureVersion(..., required: false)`;
   - `ComputeAsync` — kaynak derlenmiyorsa 409 `refactoring.unavailable`; hedefler belirlenir (`all` → sabit noktaya kadar hepsi; `selected` → daha önce uygulananlar + şimdi seçilenler, her biri `FixTarget(RuleId, SpanStart, SpanLength)`); `RefactorAsync`, motoru `IAnalysisRunner` üzerinden **`analysis.OriginalCode`** ile çalıştırır;
   - `PreviewHash` = SHA-256(`analizId:sürüm:sonuçKod`) — önizlemeyi bu analiz sürümüne ve tam olarak bu sonuca bağlar.
4. Yanıt `RefactoringPreviewDto`: `CurrentCode`, `PreviewCode`, düzeltme listesi, doğrulama raporu, `Version`, `PreviewHash`. `SaveChanges` çağrılmaz. Doğrulama raporu yalnızca gerçekten çalışan denetimleri bildirir; çalışmayan aşama `NotRun` olarak görünür.

![Önizleme: fark görünümü](screenshots/05-preview-diff-en.png)

### 16.2 Uygulama (apply) — sürüm denetimi ve 409

5. `PreviewContent.handleApply` → `applyRefactoring(id, { mode, smellIds, expectedVersion: preview.version, previewHash: preview.previewHash })` → `RefactoringController.Apply` → `RefactoringService.ApplyAsync`:
   - `reader.GetAsync` (sahiplik), ardından `EnsureVersion(..., required: true)`: sürüm gönderilmemişse 400; gönderilen sürüm `analysis.Version`'dan farklıysa `ConcurrencyConflictException` → **409 `concurrency.conflict`**.
   - `RefactoringRequested` denetim kaydı.
   - **Sunucuda yeniden hesaplama** ve önizleme karşılaştırması:

`RefactorIQ.Business/Services/RefactoringService.cs`
```csharp
        var plan = await ComputeAsync(analysis, request, cancellationToken);
        if (request.PreviewHash is not null && !string.Equals(request.PreviewHash, plan.Hash, StringComparison.Ordinal))
        {
            throw new ConflictException(
                ErrorCodes.StalePreview, "The preview no longer matches what would be applied. Create a new preview.");
        }
```

     Kullanıcının onayladığı önizleme ile şimdi uygulanacak şey aynı değilse **409 `refactoring.stale_preview`**.
   - `ValidateIndependentlyAsync` (bölüm 10.3); başarısızsa hiçbir şey saklanmaz.
   - `RecordFixes`: `CurrentBatch++` (bu uygulamada yapılan her şey birlikte geri alınabilsin diye), `RefactoredCode` yazılır; uygulanan öneriler `Applied` / `Passed` / `AppliedBatch`, bulgu `Fixed`; reddedilenler `Rejected` / `Failed` / `FailureReason` olur.
   - `analysis.UpdatedAtUtc = DateTime.UtcNow` → `unitOfWork.SaveChangesAsync` → `RefactoringApplied` (veya `RefactoringRejected`) denetim kaydı.
6. **İki katmanlı eşzamanlılık koruması (iyimser eşzamanlılık / optimistic concurrency):**
   - *Uygulama katmanı:* yukarıdaki `EnsureVersion` karşılaştırması.
   - *Veritabanı katmanı:* `Analysis.Version`, PostgreSQL'in her güncellemede değişen `xmin` sistem sütununa eşlenmiştir (`RefactorIQ.Data/Configurations/AnalysisConfiguration.cs`, `IsRowVersion()`). EF Core `UPDATE` deyimine "sürüm hâlâ okuduğum değer mi?" koşulunu ekler; aynı anda gelen iki istekten ikincisi sıfır satır günceller → `DbUpdateConcurrencyException` → `UnitOfWork` → 409. `UpdatedAtUtc`'ye dokunulmasının nedeni budur: analiz satırı güncellenince sürüm denetimi bulguları ve önerileri de kapsar.
7. Tarayıcıda `src/hooks/useFailureToast.ts` iki 409'u tanır (`isStaleStateError`), "ekrandaki veri güncel değildi" uyarısı gösterir ve `true` döndürür; çağıran sayfa (`PreviewContent`, `useAnalysisActions`) bunun üzerine veriyi yeniden yükler.

Analyzer ekranındaki "tümünü uygula" ve bulgu kartındaki "uygula" düğmeleri aynı uç noktayı `src/pages/Analyzer/useAnalysisActions.ts` üzerinden çağırır; orada kullanıcı bir önizlemeyi onaylamadığı için `previewHash` gönderilmez, yalnızca `expectedVersion` gönderilir.

![Düzeltmeler uygulandıktan sonra](screenshots/06-analyzer-applied-en.png)

### 16.3 Geri alma (undo)

8. `ActionsBar` Undo düğmesi → `useAnalysisActions.undo` → `undoRefactoring(id, version)` → `RefactoringController.Undo` → `RefactoringService.UndoAsync`:
   - sahiplik + zorunlu sürüm denetimi; `CurrentBatch == 0` ise 409 `refactoring.nothing_to_undo`;
   - son gruba (`AppliedBatch == CurrentBatch`) ait öneriler `Pending` / `NotValidated` yapılır, bulgular `Open` olur, `CurrentBatch` bir azalır;
   - hâlâ uygulanmış bulgu kaldıysa kod **yine `OriginalCode`'dan** yalnızca onlarla yeniden hesaplanır; kalmadıysa `RefactoredCode = null`;
   - tek `SaveChangesAsync`, `RefactoringUndone` denetim kaydı.

**Neden bu tasarım?** Özgün kod değişmediği ve sonuç her seferinde yeniden hesaplandığı için bayat konum sorunu olmaz, geri alma "bir grubu kümeden çıkar ve yeniden hesapla"dan ibarettir, sonuç deterministiktir ve istemci sunucuya kod enjekte edemez. Kanıt: `RefactorIQ.Tests/Integration/RefactoringApiTests.cs` — `Apply_stores_exactly_what_the_preview_showed`, `Requests_based_on_an_old_version_or_an_old_preview_are_refused_and_change_nothing`, `Two_simultaneous_applies_cannot_both_win`, `Selected_fixes_accumulate_and_undo_takes_back_one_apply_at_a_time`, `Code_sent_by_the_client_is_never_used`.

---

## İstek haritası

Arayüzdeki her eylemin uçtan uca yolu. Bütün çağrılar `src/api/http.ts` üzerinden geçer; `register` ve `login` dışındaki hepsi Bearer token ister.

| Arayüz eylemi | HTTP çağrısı | Controller eylemi | Servis metodu | Repository / motor |
|---|---|---|---|---|
| Kayıt ol | `POST /api/auth/register` | `AuthController.Register` | `IAuthService.RegisterAsync` | `IUserRepository.AnyAsync`, `Add`; `IUnitOfWork`; `ITokenService` |
| Giriş yap | `POST /api/auth/login` | `AuthController.Login` | `IAuthService.LoginAsync` | `IUserRepository.FindByLoginAsync`; `IPasswordHasher<User>`; `ITokenService` |
| Sayfa açılışında oturumu tazele | `GET /api/auth/me` | `AuthController.Me` | `IAuthService.GetCurrentUserAsync` | `IUserRepository.GetByIdAsync` |
| Analyzer'ı aç (dil listesi) | `GET /api/languages` | `CatalogController.GetLanguages` | `IRuleCatalogService.GetLanguages` | `ILanguageRegistry.Providers` |
| Örnek kod seç | `GET /api/languages/{languageId}/samples` | `CatalogController.GetSamples` | `IRuleCatalogService.GetSamples` | `ILanguageProvider.Samples` |
| Kural Kataloğu | `GET /api/rules?language=` | `CatalogController.GetRules` | `IRuleCatalogService.GetRules` | `ILanguageProvider.Rules` |
| **Analyze** | `POST /api/analyses` | `AnalysesController.Create` | `ICodeAnalysisService.CreateAsync` | `IAnalysisRunner` → `ICodeAnalyzer.Analyze`; `IAnalysisRepository.Add`; `IUnitOfWork` |
| Geçmiş listesi / arama | `GET /api/analyses?page=&pageSize=&search=` | `AnalysesController.List` | `IAnalysisHistoryService.GetPageAsync` | `IAnalysisRepository.GetSummariesAsync` |
| Kayıtlı analizi aç | `GET /api/analyses/{id}` | `AnalysesController.Get` | `IAnalysisHistoryService.GetAsync` | `IOwnedAnalysisReader` → `IAnalysisRepository.GetOwnedWithDetailsAsync` |
| (Arayüz çağırmaz; Swagger'dan denenebilir) | `GET /api/analyses/{id}/smells` | `AnalysesController.GetSmells` | `IAnalysisHistoryService.GetSmellsAsync` | `IOwnedAnalysisReader`; `ICodeSmellRepository.ListByAnalysisAsync` |
| Önizle | `POST /api/analyses/{id}/refactor/preview` | `RefactoringController.Preview` | `IRefactoringService.PreviewAsync` | `IOwnedAnalysisReader`; `IAnalysisRunner` → `ICodeRefactorer.Refactor` |
| Uygula (tümü / seçili) | `POST /api/analyses/{id}/refactor/apply` | `RefactoringController.Apply` | `IRefactoringService.ApplyAsync` | yukarıdakiler + `ICodeValidator.Validate`; `IUnitOfWork` |
| Geri al | `POST /api/analyses/{id}/refactor/undo` | `RefactoringController.Undo` | `IRefactoringService.UndoAsync` | `IOwnedAnalysisReader`; `ICodeRefactorer.Refactor`; `IUnitOfWork` |
| İndir (özgün / dönüştürülmüş) | `GET /api/analyses/{id}/download?version=` | `AnalysesController.Download` | `IAnalysisHistoryService.GetDownloadAsync` | `IOwnedAnalysisReader` |
| Analizi sil | `DELETE /api/analyses/{id}?version=` | `AnalysesController.Delete` | `IAnalysisHistoryService.DeleteAsync` | `IOwnedAnalysisReader`; `IAnalysisRepository.Remove`; `IUnitOfWork` |
| Dashboard | `GET /api/dashboard` | `DashboardController.Get` | `IDashboardService.GetAsync` | `IAnalysisRepository.GetSummariesAsync`; `ICodeSmellRepository`; `IRefactoringSuggestionRepository.CountAppliedAsync` |
| Admin Logs (yalnızca Admin) | `GET /api/admin/logs?page=&pageSize=&action=&userName=` | `AdminLogsController.Get` | `IAuditLogService.GetPageAsync` | `IAuditLogRepository.GetPageAsync` |

Durum değiştiren servis metotlarının hepsi ayrıca `IAuditLogService.WriteAsync` çağırır. İstek/yanıt gövdeleri ve hata kodları: [15_API_REFERENCE.md](15_API_REFERENCE.md); canlı deneme için `http://localhost:5080/swagger`.

---

## Hocaya nasıl anlatırım?

> "Bir analiz isteğini baştan sona izleyeyim. Tarayıcıda Analyze'a basınca `useAnalyzerWorkspace.analyze`, `http.ts` üzerinden Bearer token'la `POST /api/analyses` gönderir. `AnalysesController.Create` tek satırdır; işi `ICodeAnalysisService`'e devreder, çünkü controller yalnızca HTTP çevirisi yapar. `CodeAnalysisService` girdiyi denetler, `LanguageRegistry`'den dil modülünü alır ve Roslyn'i hiç tanımadan `ICodeAnalyzer.Analyze`'ı `AnalysisRunner`'ın eşzamanlılık ve süre sınırı altında çağırır.
>
> C# modülü kodu bir kez ayrıştırır, derleme ve anlamsal modeli kurar; DI'dan gelen on iki detector aynı bağlam üzerinde çalışır ve bulgular konuma göre sıralanır. Kullanıcı kodu hiçbir zaman çalıştırılmaz, `Emit` çağrılmaz.
>
> Sonuç tek bir `Analysis` grafiği olarak repository'ye eklenir ve `UnitOfWork.SaveChangesAsync` ile tek işlemde PostgreSQL'e yazılır; varlık dışarı çıkmaz, `AnalysisMapper` DTO üretir. Tarayıcı DTO'yu Monaco işaretlerine çevirir ve kural metinlerini `rules.<RuleId>` anahtarlarıyla kendi dilinde gösterir.
>
> Düzeltmelerde sonuç her zaman değişmez özgün koddan sunucuda yeniden hesaplanır; her adım ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmış olur, başarısız adım atılır. Bunun bir eşdeğerlik kanıtı olmadığını özellikle belirtirim. Sürüm denetimi sayesinde bayat istekler 409 alır; `OwnedAnalysisReader` sayesinde de başka kullanıcının analizi 404 döner ve denetim kaydına düşer."
