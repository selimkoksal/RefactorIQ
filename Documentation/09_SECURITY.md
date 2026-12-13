# 09 — Güvenlik

## Bu doküman ne işe yarar?

RefactorIQ'daki her güvenlik kararını, kodda uygulandığı dosyayla birlikte anlatır: kullanıcının kim olduğunu kanıtlaması, neye izin verildiği, gönderilen kaynak kodun neden "güvenilmeyen girdi" sayıldığı, hataların ve logların neyi dışarı sızdırmadığı. Sınırlar da gizlenmeden yazılmıştır; hoca "peki şu durumda ne olur?" diye sorduğunda dürüst cevabı buradan verebilirsiniz.

İlgili dokümanlar: uç noktalar ve hata kodları [15_API_REFERENCE.md](15_API_REFERENCE.md) · veritabanı ve roller [03_DATABASE.md](03_DATABASE.md) · düzeltmelerin güvenliği [08_REFACTORING.md](08_REFACTORING.md) · tüm bilinen sınırlar [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md) · test sonuçları [13_TEST_REPORT.md](13_TEST_REPORT.md).

## 1. Kimlik doğrulama ile yetkilendirme aynı şey değildir

| Kavram | Yanıtladığı soru | RefactorIQ'da karşılığı | Başarısız olursa |
|---|---|---|---|
| Kimlik doğrulama (Authentication) | "Sen kimsin?" | JWT Bearer: `RefactorIQ.WebApi/Program.cs` içindeki `AddJwtBearer`, `AuthService`, `JwtTokenService` | 401 `auth.unauthenticated` |
| Yetkilendirme (Authorization) | "Bunu yapmaya iznin var mı?" | Rol: `[Authorize(Roles = ...)]` · sahiplik: `OwnedAnalysisReader` | 403 `auth.forbidden` veya 404 `analysis.not_found` |

Yetkilendirme üç basamaklıdır: (1) oturum açmış mı, (2) rolü yetiyor mu, (3) istediği kayıt kendisine mi ait. İlk ikisini ASP.NET Core ara katmanı (middleware), üçüncüsünü iş katmanı (Business) denetler.

## 2. Kayıt (register) — adım adım

Akış: `AuthController.Register` → `IAuthService.RegisterAsync` (`RefactorIQ.Business/Services/AuthService.cs`).

1. **Biçim denetimi.** `RegisterRequest` (`RefactorIQ.Common/Dtos/AuthDtos.cs`) üzerindeki öznitelikler çalışır: kullanıcı adı 3–50 karakter ve yalnızca harf, rakam, `_ . -`; e-posta en çok 254 karakter; parola 8–100 karakter. Uymayan istek servise hiç ulaşmadan 400 `validation.failed` alır.
2. **Normalleştirme.** Ad ve e-posta `Trim` edilir, karşılaştırma için `ToUpperInvariant` ile büyütülür. `InvariantCulture` bilinçli bir seçimdir: makine `tr-TR` çalışır ve Türkçe kültürde `i` harfi `İ` olur.
3. **Benzersizlik.** `IUserRepository.AnyAsync` ile önce ad, sonra e-posta sorgulanır; varsa 409 `auth.username_taken` / `auth.email_taken`. Aynı anda gelen iki kayıt isteğini veritabanındaki benzersiz indeksler (`UserConfiguration`) yakalar; `UnitOfWork` bu ihlali 409 `concurrency.conflict` yanıtına çevirir.
4. **Rol sunucuda belirlenir.** `Role = UserRole.User` sabittir; istek gövdesine `"role":"Admin"` eklemek hiçbir şeyi değiştirmez (DTO'da böyle bir alan yoktur).
5. **Parola özetlenir.** `passwordHasher.HashPassword(user, request.Password)`; düz parola saklanmaz ve loglanmaz.
6. **Kayıt + denetim.** `IUnitOfWork.SaveChangesAsync`, ardından `AuditAction.UserRegistered`.
7. **Yanıt.** `AuthResponse` (token, `ExpiresAtUtc`, `UserDto`). `UserDto` içinde `PasswordHash` yoktur; `User` varlığı (entity) Business katmanından dışarı çıkmaz.

### Neden şifreleme değil de özet (hash)?

Şifreleme (encryption) geri çevrilebilir: anahtarı ele geçiren herkes bütün parolaları okur. Özet tek yönlüdür; sunucunun parolayı *bilmesine* gerek yoktur, yalnızca "girilen parola aynı mı?" sorusunu yanıtlaması yeterlidir. Projede kendi algoritmamız yazılmamıştır: çerçevenin `PasswordHasher<User>` sınıfı kullanılır (`Microsoft.Extensions.Identity.Core` paketi, `BusinessServiceCollectionExtensions.AddBusiness` içinde Singleton olarak kaydedilir). Bu sınıf PBKDF2 tabanlıdır: her parola için rastgele bir **tuz** (salt) üretir — aynı parolayı seçen iki kullanıcının özeti farklı olur — ve hesaplamayı çok kez **yineler**, böylece kaba kuvvet denemeleri pahalılaşır. `LoginAsync` içindeki `SuccessRehashNeeded` dalı, çerçeve ileride ayarlarını güçlendirirse özeti ilk başarılı girişte yeniler.

## 3. Giriş (login) — adım adım

![Giriş akışı](diagrams/07-sequence-login.png)

1. `LoginRequest.UserNameOrEmail` normalleştirilir; `IUserRepository.FindByLoginAsync` kullanıcıyı ada **veya** e-postaya göre arar.
2. Kullanıcı varsa `VerifyHashedPassword` çağrılır; yoksa sonuç doğrudan `Failed` kabul edilir.
3. İki başarısızlık durumu **aynı** cevabı alır — 401 `auth.invalid_credentials`, "Invalid user name or password.":

`RefactorIQ.Business/Services/AuthService.cs`
```csharp
        var verification = user is null
            ? PasswordVerificationResult.Failed
            : passwordHasher.VerifyHashedPassword(user, user.PasswordHash, request.Password);

        if (user is null || verification == PasswordVerificationResult.Failed)
        {
            // The same status and message for "unknown user" and "wrong password": the answer does not say
            // which one was wrong. (Registration still reports a taken name, by design.)
            await audit.WriteAsync(AuditAction.LoginFailed, false, "Invalid credentials.", userId: user?.Id, userName: login);
            throw new InvalidCredentialsException();
        }
```

4. Parola doğru ama `IsActive` yanlışsa 401 `auth.account_disabled` döner (bu bilgi yalnızca doğru parolayı bilen kişiye verilir).
5. `LastLoginAtUtc` güncellenir, `AuditAction.LoginSucceeded` yazılır, token üretilir.

Giriş adında satır sonu gibi denetim karakterleri kabul edilmez (`AuthInput.NoControlCharacters`); aksi halde saldırgan, denetim kaydına sahte bir satır yazdırabilirdi.

**Dürüst notlar (sınırlar).**
- Kayıt ekranı alınmış bir adı/e-postayı açıkça söyler (409). Bu bilinçli bir kullanılabilirlik tercihidir; "bu ad sistemde var mı?" sorusu kayıt üzerinden öğrenilebilir.
- Yanıt *metni* aynıdır ama *süresi* eşitlenmemiştir: kullanıcı yoksa özet hesaplanmadığı için cevap daha hızlı döner. Zamanlama ölçen biri farkı görebilir.
- Hesap kilitleme veya giriş denemesi sınırlaması yoktur; başarısız denemeler yalnızca denetim kaydına yazılır. Uygulama yalnızca `localhost` üzerinde çalışacak şekilde tasarlandığı için kabul edilmiştir.

## 4. JWT: içinde ne var, nasıl doğrulanıyor?

**Üretim.** `JwtTokenService.CreateToken` (`RefactorIQ.WebApi/Infrastructure/JwtTokenService.cs`) HMAC-SHA256 ile imzalı bir token üretir. Business katmanı yalnızca `ITokenService` soyutlamasını bilir; metoda `User` varlığı değil `UserDto` verilir, yani parola özeti WebApi'ye hiç ulaşmaz. Token'a yalnızca üç bilgi konur:

```csharp
            // Only what the server needs to recognise the caller - never the e-mail or anything secret.
            Subject = new ClaimsIdentity(
            [
                new Claim(UserIdClaim, user.Id.ToString(CultureInfo.InvariantCulture)),
                new Claim(UserNameClaim, user.UserName),
                new Claim(RoleClaim, user.Role)
            ]),
```

Yani `sub` (kullanıcı kimliği), `name` ve `role`; bunlara ek olarak yayıncı (issuer), hedef kitle (audience) ve bitiş zamanı. JWT şifreli değildir, yalnızca **imzalıdır**: içeriğini herkes okuyabilir ama imza anahtarı olmadan değiştiremez. Bu yüzden içine gizli hiçbir şey konmaz.

**Doğrulama.** Her istekte `Program.cs` içindeki şu ayarlar uygulanır:

`RefactorIQ.WebApi/Program.cs`
```csharp
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwt.Issuer,
            ValidateAudience = true,
            ValidAudience = jwt.Audience,
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(30),
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(jwt.GetKeyBytes()),
            NameClaimType = JwtTokenService.UserNameClaim,
            RoleClaimType = JwtTokenService.RoleClaim
        };
```

Dört denetim: yayıncı, hedef kitle, süre (30 saniye saat farkı toleransı) ve imza anahtarı. `JwtOptions.GetKeyBytes` 32 bayttan kısa anahtarı reddeder. Geçersiz token'da `OnChallenge` olayı 401 `auth.unauthenticated`, rol yetmediğinde `OnForbidden` 403 `auth.forbidden` gövdesini `ApiProblem` ile yazar. `HttpCurrentUser` (`ICurrentUser` uygulaması) kullanıcı kimliğini yalnızca bu doğrulanmış token'dan okur; istek gövdesinden gelen bir kullanıcı kimliğine hiçbir yerde güvenilmez.

**Ömür ve çıkış.**
- Ömür `Jwt:LifetimeMinutes` ayarından gelir; `appsettings.json` değeri **60 dakikadır**.
- Arayüz oturumu `localStorage` içinde tutar (`RefactorIQ.Presentation/src/auth/sessionStore.ts`), süresi dolmuş kaydı açılışta siler; token taşıyan bir istek 401 alırsa `AuthProvider` oturumu kapatır.
- **Çıkış = istemcinin token'ı unutmasıdır** (`AuthProvider.logout`). Sunucuda bir "logout" uç noktası yoktur ve varmış gibi gösterilmez.
- **Sınır:** yenileme token'ı (refresh token) ve sunucu tarafı iptal yoktur. Devre dışı bırakılan hesap girişte ve `GET /api/auth/me` çağrısında reddedilir; daha önce alınmış token diğer uç noktalarda süresi dolana kadar geçerlidir. Rol de token içinde taşındığından rol değişikliği bir sonraki girişte etkili olur.
- `localStorage` seçimi basitlik içindir; sayfaya betik enjekte edilebilirse token okunabilir. Buna karşı kullanıcı içeriği hiçbir yerde HTML olarak basılmaz (bkz. bölüm 7).

## 5. Roller ve "varsayılan olarak kapalı" politikası

İki rol vardır: `UserRole.User` ve `UserRole.Admin` (`RefactorIQ.Common/Enums/Enums.cs`). Rol gerektiren tek denetleyici `AdminLogsController`'dır:

```csharp
[Authorize(Roles = nameof(UserRole.Admin))]
```

Asıl önemli satır ise `Program.cs` içindeki varsayılan politikadır (fallback policy):

```csharp
// Secure by default: every endpoint requires a signed-in user unless it explicitly allows anonymous access.
builder.Services.AddAuthorizationBuilder()
    .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());
```

Anlamı: üzerinde hiçbir öznitelik olmayan uç nokta bile oturum ister. Yeni bir denetleyici yazıp `[Authorize]` eklemeyi unutan geliştirici güvenlik açığı oluşturamaz. Anonim erişim yalnızca açıkça işaretlenen yerlerde vardır: `AuthController.Register` ve `Login` (`[AllowAnonymous]`), `/health` ve tek sayfa uygulamasının kabuğunu sunan `MapFallback` (`.AllowAnonymous()`). Statik dosyalar ile Swagger arayüzü yetkilendirme ara katmanından önce sunulduğu için onlar da herkese açıktır; ancak oradan yapılan her API çağrısı yine token ister.

Yönetici ayrıcalığı dardır: Admin denetim kayıtlarını okuyabilir, ama başka bir kullanıcının analizini o da açamaz (sahiplik kuralı rolden bağımsızdır). Kullanıcı yönetimi veya hesabı devre dışı bırakma için bir uç nokta yoktur. Demo hesapları (`admin`, `demo`) `DemoAccountSeeder` tarafından yalnızca `Seed:AdminPassword` ve `Seed:DemoPassword` yapılandırılmışsa oluşturulur; kodda varsayılan parola yoktur. Parolaları görmek için: `Scripts\Setup.ps1 -ShowDemoAccounts`.

## 6. Kaynak sahipliği: başkasının analizine erişememe

Adres çubuğundaki `/api/analyses/41` değerini `42` yapmak en bilinen saldırıdır. Kural tek bir sınıftadır; geçmiş ve refactoring servisleri analizi yalnızca onun üzerinden okur, böylece denetim bir serviste unutulamaz:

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

- `AnalysisRepository.GetOwnedWithDetailsAsync` sorguya `Id == id && UserId == userId` koşulunu koyar; sahiplik veritabanı sorgusunun parçasıdır.
- Yabancı kayıt için 403 değil **404** döner: saldırgan hangi kimliklerin var olduğunu öğrenemez. Kayıt gerçekten başkasına aitse `UnauthorizedAccess` denetim kaydı düşer; hiç var olmayan kimlik ihlal sayılmaz.
- Listeler ve istatistikler de kullanıcıya göre süzülür (`GetSummariesAsync(userId, ...)`, `DashboardService`). Başka bir analize ait bulgu kimliği seçilirse `RefactoringService.ResolveSelection` 400 `refactoring.invalid_selection` verir.

**Arayüzdeki rota korumaları güvenlik değildir.** `ProtectedRoute` ve `RequireRole` yalnızca *neyin çizileceğine* karar verir; tarayıcıdaki kod kullanıcının elindedir ve değiştirilebilir. API'ye doğrudan (Swagger, curl) gidildiğinde bu bileşenler devrede bile değildir. Gerçek denetim her istekte sunucuda yapılır.

## 7. Kaynak kod güvenilmeyen girdidir

Kullanıcının gönderdiği C# metni veri olarak işlenir, **hiçbir zaman çalıştırılmaz**. Roslyn metni ayrıştırır, derleme nesnesi ve anlamsal model kurar, tanılama (diagnostic) üretir; üretim kodunda `Emit` çağrısı yoktur. Bu, `RefactorIQ.Tests/Architecture/SourceRuleTests.cs` içindeki `Production_code_never_executes_or_emits_code` testiyle güvence altındadır (`.Emit(`, `CSharpScript`, `Process.Start`, `Assembly.Load` üretim kaynaklarında geçemez). Refactoring sonucu için iddiamız da buna göre sınırlıdır: sonuç **ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmıştır** — davranış eşdeğerliği *kanıtlanmış* değildir.

Katman katman savunma (eşikler `AnalysisOptions` içindedir):

| Sıra | Denetim | Nerede | Aşılırsa |
|---|---|---|---|
| 1 | İstek gövdesi en çok 2 MB | `Program.cs` (`MaxRequestBodySize`) | 413 `analysis.source_too_large` |
| 2 | Kaynak boş olamaz; en çok `MaxSourceLength` = 200 000 karakter | `CodeAnalysisService.CreateAsync` | 400 / 413 |
| 3 | NUL karakteri (ikili dosya) reddedilir | `CodeAnalysisService.CreateAsync` | 400 `validation.failed` |
| 4 | Ayrıştırmadan **önce** parantez iç içeliği sayılır (`MaxBracketNesting` = 500) | `SourceNestingGuard.EnsureWithinLimit` | 422 `analysis.too_complex` |
| 5 | Roslyn her zaman 256 MB yığınlı ayrı bir iş parçacığında çalışır | `LargeStackRunner.Run` | 422 `analysis.too_complex` |
| 6 | Ayrıştırmadan sonra ağaç derinliği (`MaxSyntaxDepth` = 250) | `CSharpAnalysisContextFactory` | 422 `analysis.too_complex` |
| 7 | Aynı anda en çok `MaxConcurrentAnalyses` = 4 analiz | `AnalysisRunner.RunAsync` | 429 `analysis.busy` |
| 8 | Süre sınırı `AnalysisTimeoutSeconds` = 15 sn | `AnalysisRunner.RunAsync` | 408 `analysis.timeout` |
| 9 | "Tümünü uygula" en çok `MaxFixedPointPasses` = 10 tur; analiz başına en çok `MaxFindings` = 2 000 bulgu | `CSharpRefactoringEngine`, `CSharpCodeAnalyzer` | tur/bulgu kesilir |

4 ve 5 neden var? Roslyn ayrıştırıcısı özyinelemelidir; binlerce iç içe parantez `StackOverflowException` üretir ve bu istisna yakalanamaz, **bütün süreci öldürür**. Önce ucuz bir karakter sayımı saçma girdiyi eler, sonra büyük yığın kalan riski kontrollü bir hataya çevirir. 7 ve 8 neden bir ara katman hız sınırlayıcısı değil de `AnalysisRunner`? Bazı derleyici aşamaları iptal isteğini dinlemez; `AnalysisRunner` yuvayı (slot) ancak iş *gerçekten* bitince bırakır, böylece terk edilmiş işler birikemez. Sınır: iptal edilemeyen patolojik girdi yuvayı iş bitene kadar meşgul eder (ayrıntı: [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md)).

İstemciye de güvenilmez: uygulama isteğinde kod veya konum gönderilmez, yalnızca mod ve bulgu kimlikleri gönderilir; `RefactoringService` sonucu her seferinde değişmez `OriginalCode` üzerinden sunucuda yeniden hesaplar.

**Dosya yükleme.** Sunucuda dosya yükleme uç noktası ve diske yazma yoktur. Tarayıcı dosyayı okur (`RefactorIQ.Presentation/src/pages/Analyzer/sourceFile.ts`) ve metni JSON olarak `POST /api/analyses` isteğine koyar:
- Tarayıcıda: uzantı dilin kabul ettiği listede olmalı (C# için `.cs`), boyut sınırı, ve UTF-8 denetimi — geçersiz baytlar U+FFFD karakterine dönüştüğü için böyle bir karakter içeren dosya bozuk kaydedilmek yerine reddedilir. Bu denetimler yalnızca kolaylıktır.
- Sunucuda (asıl denetim): `SourceText.NormalizeFileName` son yol ayırıcısından önceki her şeyi atar (`..\..\x.cs` → `x.cs`), uzantıyı dilin `FileExtensions` listesine göre denetler, 200 karakter sınırını uygular ve harf, rakam, `. - _ ( )` ile boşluk dışındaki karakterleri `_` yapar; uymayan ad 400 `analysis.invalid_file_name` alır. Ad yalnızca saklanır ve gösterilir, **hiçbir zaman dosya yolu olarak kullanılmaz**.

**Kodun gösterilmesi ve indirilmesi (XSS).** Arayüz kullanıcı kodunu Monaco editöründe ve React metin düğümlerinde gösterir; kaynakta `dangerouslySetInnerHTML` kullanımı yoktur. `AnalysesController.Download` içeriği `text/plain` türünde ve ek (attachment) olarak gönderir; `X-Content-Type-Options: nosniff` başlığıyla birlikte tarayıcı onu HTML diye yorumlamaz.

**SQL enjeksiyonu.** Bütün sorgular EF Core LINQ ifadeleridir ve parametreli SQL'e çevrilir; üretim kodunda ham SQL yoktur. Geçmiş aramasında kullanıcının yazdığı `%` ve `_` karakterleri `AnalysisRepository.EscapeLike` ile kaçışlanır.

## 8. Hata yönetimi: tek yer, sızıntı yok

Denetleyicilerde `try/catch` yoktur. `GlobalExceptionHandler` (`RefactorIQ.WebApi/Infrastructure/GlobalExceptionHandler.cs`) bütün istisnaları tek yerde HTTP yanıtına çevirir:

- **Beklenen hatalar** `AppException` türevleridir (`RefactorIQ.Common/Errors/AppExceptions.cs`); kendi `Code` ve mesajlarını taşır, `StatusFor` bunları 400/401/404/408/409/413/422/429 durumlarına eşler.
- **Beklenmeyen her şey** sunucu loguna yazılır, `AuditAction.ApplicationError` kaydı düşer ve istemciye yalnızca 500 `server.unexpected`, "An unexpected error occurred." gider. Yığın izi (stack trace), istisna türü veya iç mesaj istemciye **asla** gönderilmez.
- Biçim her zaman RFC 7807 ProblemDetails'tir (`ApiProblem`): `title`, `status`, `detail` ile birlikte kararlı bir `code` ve logda isteği bulmaya yarayan `traceId`. Arayüz kullanıcıya `code` değerinin çevirisini gösterir. Bozuk JSON, model doğrulama hatası, bilinmeyen `/api` rotası, 401 ve 403 de aynı biçimi kullanır.

## 9. Başlıklar, CORS ve ağ yüzeyi

- **Güvenlik başlıkları** (`Program.cs`, `Response.OnStarting`): `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`. Hata yanıtları dahil her yanıta eklenir. `Content-Security-Policy` başlığı tanımlı değildir.
- **CORS yalnızca geliştirme ortamında** açıktır: `DevClient` politikası tek bir kaynağa, `http://localhost:5173` adresindeki Vite sunucusuna izin verir ve `app.Environment.IsDevelopment()` koşuluna bağlıdır. Normal çalıştırmada (`Scripts\Start.ps1`) arayüzü API'nin kendisi sunar; aynı kaynak olduğu için CORS'a gerek yoktur.
- **Yalnızca yerel makine:** `appsettings.json` içinde `Urls` = `http://localhost:5080` ve `AllowedHosts` = `localhost;127.0.0.1;[::1]`. HTTPS yapılandırılmamıştır; uygulama ağa açılmak için tasarlanmamıştır.

## 10. Gizli bilgiler

Bağlantı dizeleri, JWT imza anahtarı ve demo parolaları **yalnızca .NET User Secrets** içinde (veya ortam değişkenlerinde) durur; `Scripts\Setup.ps1` rastgele değerler üretip oraya yazar. `appsettings.json` içinde bu alanlar boş yer tutucudur; `SourceRuleTests.Committed_configuration_contains_no_secret_values` testi dolu bir değer eklenmesini engeller. Anahtar adları `RefactorIQ.WebApi/appsettings.Example.md` içinde, değerleri olmadan belgelenmiştir.

`Scripts\Test.ps1` içindeki **gizli bilgi taraması** (`Invoke-SecretScan`) git'in izlediği her dosyada şunları arar: yerel gizli bilgi deposundaki değerlerin kendisi, bağlantı dizesi parolasına / özel anahtara / JWT'ye benzeyen kalıplar ve `secrets.json`, `.env` gibi yasaklı dosya adları. Sonuç `Evidence/<zaman damgası>/secret-scan.txt` dosyasına yazılır; hiçbir dosya taranamadıysa adım "geçti" değil **FAIL** sayılır.

## 11. Loglama ve denetim kaydı (audit log)

Önemli olaylar iki yere yazılır: PostgreSQL'deki `AuditLogs` tablosuna ve `ILogger` ile uygulama loguna. Tek giriş noktası `AuditLogService.WriteAsync`'tir. Her kayıtta: zaman (UTC), eylem, başarı durumu, en çok 500 karakterlik mesaj, varlık türü ve kimliği, kullanıcı kimliği ve adı, IP adresi, izleme kimliği (`TraceId`).

| `AuditAction` | Yazıldığı yer | Ne zaman |
|---|---|---|
| `UserRegistered` | `AuthService.RegisterAsync` | Kullanıcı kaydedildikten sonra |
| `LoginSucceeded` | `AuthService.LoginAsync` | Başarılı giriş |
| `LoginFailed` | `AuthService.LoginAsync` | Yanlış bilgi veya devre dışı hesap |
| `AnalysisStarted` | `CodeAnalysisService.CreateAsync` | İstek doğrulandı, analiz başlıyor (mesaj: dosya adı) |
| `AnalysisCompleted` | `CodeAnalysisService.CreateAsync` | Sonuç kaydedildi (dosya adı, bulgu sayısı, kaynak durumu) |
| `AnalysisFailed` | `CodeAnalysisService.CreateAsync` | Analiz zaman aşımı, meşguliyet veya karmaşıklık hatasıyla bitti (dosya adı + hata kodu) |
| `RefactoringRequested` | `RefactoringService.ApplyAsync` | Uygulama isteği sürüm denetimini geçti (önizleme kayıt yazmaz) |
| `RefactoringApplied` | `RefactoringService.ApplyAsync` | Kod değişti ve kaydedildi |
| `RefactoringRejected` | `RefactoringService.ApplyAsync` | Kod değişmedi, en az bir düzeltme reddedildi |
| `RefactoringUndone` | `RefactoringService.UndoAsync` | Son uygulama geri alındı |
| `ValidationFailed` | `RefactoringService.ValidateIndependentlyAsync` | Bağımsız son doğrulama başarısız; hiçbir şey kaydedilmedi |
| `AnalysisDeleted` | `AnalysisHistoryService.DeleteAsync` | Analiz silindi |
| `UnauthorizedAccess` | `OwnedAnalysisReader.GetAsync` | Başka kullanıcının analizine erişim denemesi |
| `ApplicationError` | `GlobalExceptionHandler.TryHandleAsync` | Beklenmeyen istisna (HTTP metodu, yol, istisna türünün adı) |

Üç tasarım ayrıntısı:
- `AuditLogRepository.AppendAsync` kaydı **kendi kısa ömürlü `DbContext`'iyle** yazar. İş işlemi geri alınsa bile (örneğin başarısız giriş) denetim kaydı kalır. "Depolar `SaveChanges` çağırmaz" kuralının belgelenmiş tek istisnasıdır.
- Yazma, isteğin iptal belirtecine bağlı değildir (`CancellationToken.None`): olay yaşandıysa kaydedilmelidir. Kayıt yazılamazsa hata loglanır, kullanıcının isteği bozulmaz.
- Uygulama loguna giden satırda yalnızca tanımlayıcılar vardır, mesaj metni bile yoktur:

`RefactorIQ.Business/Services/AuditLogService.cs`
```csharp
        logger.Log(
            success ? LogLevel.Information : LogLevel.Warning,
            "Audit {Action} success={Success} user={UserName} entity={EntityType}/{EntityId} trace={TraceId}",
            action, success, entry.UserName, entityType, entityId, entry.TraceId);
```

**Asla loglanmayanlar:** düz parola, parola özeti, JWT, imza anahtarı, bağlantı dizesi ve kullanıcının kaynak kodu. Denetim mesajlarında dosya adı, sayılar ve hata kodları bulunur; kodun kendisi bulunmaz. `appsettings.json` EF Core log düzeyini `Warning` olarak ayarlar ve hassas veri loglama (`EnableSensitiveDataLogging`) hiçbir yerde açılmamıştır; dolayısıyla SQL parametre değerleri (kod, özet) loga yazılmaz. Rol yetersizliği (403) ve eksik token (401) denetim kaydı üretmez; yalnızca yabancı analiz denemesi üretir.

Kayıtları yalnızca Admin okuyabilir (`GET /api/admin/logs`):

![Yönetici denetim kayıtları ekranı](screenshots/16-admin-logs-en.png)

## 12. PostgreSQL'de en az yetki (least privilege)

Uygulama çalışırken veritabanına şemayı değiştiremeyen bir rolle bağlanır (`Scripts/sql/01-roles-and-databases.sql`, `02-main-database-privileges.sql`):

| Rol | Yetkisi | Kullanıldığı yer |
|---|---|---|
| `refactoriq_migrator` | `public` şemasının sahibi; tablo oluşturur/değiştirir | Yalnızca `--migrate` kipi (`StartupTasks.MigrateAsync`) |
| `refactoriq_app` | Tablolarda yalnızca `SELECT, INSERT, UPDATE, DELETE` | Çalışan uygulama (`ConnectionStrings:Default`) |
| `refactoriq_test` | Yalnızca `refactoriq_test` veritabanının sahibi | Entegrasyon ve uçtan uca testler |

Üç rol de `NOSUPERUSER NOCREATEDB NOCREATEROLE` olarak tanımlıdır; `PUBLIC` bağlantı hakkı geri alınmıştır, yani test rolü gerçek veritabanına, uygulama rolleri test veritabanına bağlanamaz. Normal başlangıçta `StartupTasks.PrepareDatabaseAsync` yalnızca bekleyen göç (migration) olup olmadığına bakar ve şema eskiyse çalışmayı reddeder. Küme ayrı bir dizindedir (`%LOCALAPPDATA%\RefactorIQ\pgdata`, port 5433, yalnızca `localhost`, `scram-sha-256`); kullanıcının 5432 portundaki diğer kümesine dokunulmaz. Bu kurallar `RefactorIQ.Tests/Integration/DatabaseRoleTests.cs` ile sınanır. Ayrıntı: [03_DATABASE.md](03_DATABASE.md).

## 13. Özet tablo: tehdit → önlem → dosya

| Tehdit | Önlem | Dosya |
|---|---|---|
| Veritabanı sızarsa parolaların okunması | Tuzlu, yinelemeli özet; düz parola saklanmaz | `RefactorIQ.Business/Services/AuthService.cs` |
| Sahte, süresi dolmuş veya başka uygulamaya ait token | İmza, yayıncı, hedef kitle ve süre doğrulaması | `RefactorIQ.WebApi/Program.cs` |
| Kayıt olurken kendine Admin rolü verme | Rol sunucuda sabit `UserRole.User` | `RefactorIQ.Business/Services/AuthService.cs` |
| Korumasız unutulmuş uç nokta | Varsayılan politika: oturum zorunlu | `RefactorIQ.WebApi/Program.cs` |
| Normal kullanıcının denetim kayıtlarını okuması | `[Authorize(Roles = nameof(UserRole.Admin))]` | `RefactorIQ.WebApi/Controllers/AdminLogsController.cs` |
| Kimlik değiştirerek başkasının analizine erişme | Sahiplik sorgusu, 404 ve `UnauthorizedAccess` kaydı | `RefactorIQ.Business/Services/OwnedAnalysisReader.cs` |
| Gönderilen kodun sunucuda çalışması | Kod yalnızca ayrıştırılır; `Emit` yok; mimari testi | `RefactorIQ.Languages.CSharp/Analysis/CSharpAnalysisContextFactory.cs`, `RefactorIQ.Tests/Architecture/SourceRuleTests.cs` |
| Aşırı büyük girdi | 2 MB gövde sınırı + 200 000 karakter sınırı | `RefactorIQ.WebApi/Program.cs`, `RefactorIQ.Business/Services/CodeAnalysisService.cs` |
| Derin iç içe girdiyle süreci çökertme | Ön sayım + büyük yığın + derinlik sınırı | `SourceNestingGuard.cs`, `LargeStackRunner.cs` (`RefactorIQ.Languages.CSharp/Analysis/`) |
| Pahalı analizlerle işlemciyi tüketme | Eşzamanlılık yuvaları + süre sınırı | `RefactorIQ.Business/Services/AnalysisRunner.cs` |
| İstemcinin değiştirilmiş kod göndermesi | Sonuç sunucuda `OriginalCode` üzerinden yeniden hesaplanır | `RefactorIQ.Business/Services/RefactoringService.cs` |
| Eski ekrandan gelen isteğin yeni durumu ezmesi | `expectedVersion` + `xmin` → 409 | `OwnedAnalysisReader.EnsureVersion`, `RefactorIQ.DataAccess/Concrete/UnitOfWork.cs` |
| Dosya adıyla dizin atlama (path traversal) | Ad temizlenir ve asla yol olarak kullanılmaz | `RefactorIQ.Business/Mapping/SourceText.cs` |
| Kullanıcı kodunun HTML olarak yorumlanması (XSS) | `text/plain` ek + `nosniff`; arayüzde ham HTML yok | `RefactorIQ.WebApi/Controllers/AnalysesController.cs` |
| SQL enjeksiyonu | EF Core parametreli sorgular; `LIKE` kaçışı | `RefactorIQ.DataAccess/Concrete/AnalysisRepository.cs` |
| Denetim kaydına sahte satır yazdırma | Giriş adında denetim karakteri yasağı | `RefactorIQ.Common/Dtos/AuthDtos.cs` |
| Hata mesajından iç bilgi sızması | Tek işleyici, genel 500 yanıtı, kararlı `code` | `RefactorIQ.WebApi/Infrastructure/GlobalExceptionHandler.cs` |
| Sayfanın başka sitede çerçeve içinde gösterilmesi | `X-Frame-Options: DENY` | `RefactorIQ.WebApi/Program.cs` |
| Gizli bilginin depoya girmesi | User Secrets + gizli bilgi taraması + yapılandırma testi | `Scripts/Test.ps1`, `RefactorIQ.Tests/Architecture/SourceRuleTests.cs` |
| Uygulama hesabıyla şemayı bozma | Çalışma zamanı rolü yalnızca DML yapabilir | `Scripts/sql/02-main-database-privileges.sql` |

## Hocaya nasıl anlatırım?

"Güvenliği üç soruya böldüm: kimsin, iznin var mı, bu kayıt senin mi. Kimliği JWT kanıtlıyor; parolayı kendi algoritmamla değil çerçevenin `PasswordHasher<User>` sınıfıyla tuzlu özet olarak saklıyorum ve `Program.cs` içinde yayıncı, hedef kitle, süre ve imzayı doğruluyorum. İzin tarafında varsayılan politika her uç noktayı kapalı başlatıyor; sahipliği ise Business katmanındaki tek bir sınıf, `OwnedAnalysisReader`, denetliyor ve yabancı kimliğe 404 dönüp denemeyi denetim kaydına yazıyor — arayüzdeki rota korumaları yalnızca görünümdür. Kullanıcının kodu benim için güvenilmeyen veridir: boyut, iç içelik, süre ve eşzamanlılık sınırlarından geçer, Roslyn ile yalnızca ayrıştırılır, hiçbir zaman çalıştırılmaz. Sınırlarımı da biliyorum: token sunucuda iptal edilemiyor ve 60 dakika geçerli, giriş denemelerinde sınırlama yok, uygulama yalnızca localhost için tasarlandı."
