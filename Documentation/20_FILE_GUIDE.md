# 20 — Dosya Rehberi: Önemli Her Dosya İçin On Bir Soru

## Bu doküman ne işe yarar?

Hoca kaynak kodu açıp bir dosyayı gösterdiğinde sorabileceği soruların cevabını dosya bazında verir: *bu dosya nedir, neden var, neden bu katmanda, neye bağlı, hangi metotları var, kaldırılırsa ne olur, neden başka türlü tasarlanmadı?* Her dosya aynı on bir satırlık tabloyla anlatılır; böylece aradığınız cevabın yeri hep aynıdır. Sonda, sunumdan önce **ilk bakılacak on dosya** sırasıyla listelenmiştir.

Bu doküman tek tek dosyaları anlatır. Kavramların tanımı için [19_CONCEPTS.md](19_CONCEPTS.md), bir isteğin baştan sona izlenmesi için [10_CODE_WALKTHROUGH.md](10_CODE_WALKTHROUGH.md), katmanların genel resmi için [02_ARCHITECTURE.md](02_ARCHITECTURE.md), tasarım kararlarının gerekçeleri için [17_DESIGN_DECISIONS.md](17_DESIGN_DECISIONS.md) dosyasına bakın.

**Okuma anahtarı.** "Kurucu bağımlılıkları" satırı, sınıfın kurucusunda (constructor) DI kabından aldığı türleri gösterir. "SOLID" satırındaki kısaltmalar: SRP tek sorumluluk, OCP açık/kapalı, LSP Liskov yerine geçme, ISP arayüz ayrımı, DIP bağımlılıkların tersine çevrilmesi ([06_SOLID.md](06_SOLID.md)).

**Başvuru yönü** (ok "başvurur" demektir): `WebApi → Business → DataAccess → Data → Common` ve `WebApi → Languages.CSharp → Common`.

![Katmanlı mimari](diagrams/01-architecture.png)

---

## A. RefactorIQ.WebApi — HTTP ve bileşim kökü

### 1. `RefactorIQ.WebApi/Program.cs`

| Soru | Cevap |
|---|---|
| Nedir? | Uygulamanın giriş noktası ve **bileşim kökü** (composition root): üst düzey deyimlerle yazılmıştır, sınıf gövdesi yoktur. |
| Neden var? | Soyutlamaların hangi somut sınıfa bağlanacağına ve HTTP işlem hattının sırasına karar veren tek yer olmak için. |
| Katman / neden orada? | WebApi. Tüm projelere başvuran tek proje WebApi'dir; bağlama işi ancak her şeyi gören yerde yapılabilir. |
| İlişkili sınıflar | `AddRefactorIqData`, `AddDataAccess`, `AddBusiness`, `AddCSharpLanguage` uzantı metotları; `StartupTasks`, `JwtOptions`, `JwtTokenService`, `HttpCurrentUser`, `GlobalExceptionHandler`, `ApiProblem`. |
| Uyguladığı arayüz | Yok. Sondaki `public partial class Program;` bütünleştirme testlerinin uygulamayı bellekte başlatabilmesi içindir. |
| Kurucu bağımlılıkları | Kurucu yok. Yapılandırmadan okur: `ConnectionStrings:Default`, `Jwt` ve `Analysis` bölümleri (gizli değerler User Secrets ya da ortam değişkeninden gelir). |
| Metotlar | Metot yok; bölümler: yapılandırma → `--migrate` modu → seçenekler → katman kayıtları → web kayıtları → JWT ve yetkilendirme → CORS → Swagger → `ValidateScopes`/`ValidateOnBuild` → işlem hattı. |
| Çalışma sırası | Yapılandırmayı yükler → `--migrate` verildiyse göçleri uygulayıp çıkar → bağlantı dizesi yoksa hata verip çıkar → servisleri kaydeder → `Build()` → `StartupTasks.PrepareDatabaseAsync` (bekleyen göç varsa başlamaz) → ara katmanları sırayla ekler → `RunAsync`. |
| SOLID | DIP (arayüz–uygulama eşlemesi burada), OCP (yeni dil = bir `Add<X>Language()` satırı), SRP (iş kuralı içermez). |
| Kaldırılırsa | Uygulama başlamaz: ne DI kabı ne HTTP işlem hattı kurulur. |
| Neden başka tasarım değil? | Tüm kayıtları tek tek buraya yazmak, `Program.cs`'in her katmanın somut sınıflarını bilmesini gerektirirdi; bunun yerine her katman kendi `Add…()` metodunu sunar. Yansıma (reflection) ile otomatik tarama bilerek kullanılmadı: açık kayıt satırları okunur ve anlatılabilir. |

### 2. `RefactorIQ.WebApi/Controllers/AnalysesController.cs`

| Soru | Cevap |
|---|---|
| Nedir? | `/api/analyses` adresindeki istekleri karşılayan denetleyici (controller). |
| Neden var? | HTTP'yi servis çağrısına, servis sonucunu HTTP yanıtına çevirmek için. |
| Katman / neden orada? | WebApi. Rota, durum kodu, sorgu parametresi HTTP kavramlarıdır; iş katmanına sızmamalıdır. |
| İlişkili sınıflar | `ICodeAnalysisService`, `IAnalysisHistoryService`, DTO'lar (`CreateAnalysisRequest`, `AnalysisDetailDto`, `PagedResult<AnalysisSummaryDto>`, `CodeSmellDto`, `SmellFilter`), `GlobalExceptionHandler`. |
| Uyguladığı arayüz | Yok; `ControllerBase`'den türer, `[ApiController]` ve `[Route("api/analyses")]` taşır. |
| Kurucu bağımlılıkları | `ICodeAnalysisService analysis`, `IAnalysisHistoryService history`. |
| Metotlar | `Create` (POST, 201), `List` (GET, sayfalı ve aramalı), `Get` (GET `{id}`), `GetSmells` (GET `{id}/smells`, süzgeçli), `Delete` (DELETE `{id}?version=`, 204), `Download` (GET `{id}/download?version=original|refactored`). |
| Çalışma sırası | Kimlik doğrulama ve model doğrulama çerçeve tarafından yapılır → eylem servisi çağırır → DTO'yu `Ok`/`CreatedAtAction`/`NoContent`/`File` ile döndürür. Hata olursa istisna `GlobalExceptionHandler`'a gider. |
| SOLID | SRP (yalnızca çeviri; `try/catch`, sorgu, kural yok), DIP (yalnızca arayüz alır). |
| Kaldırılırsa | Analiz oluşturma, listeleme, silme ve indirme uç noktaları kaybolur; servisler çalışır durumda kalır ama dışarıdan ulaşılamaz. |
| Neden başka tasarım değil? | Controller'ın doğrudan `DbContext` ya da repository kullanması katmanları kâğıt üstünde bırakırdı; bu, mimari testle yasaklanmıştır (`LayerDependencyTests.Controllers_depend_only_on_business_interfaces`). Sınıfta `[Authorize]` yoktur, çünkü yedek ilke (fallback policy) her uç noktayı zaten korur. |

### 3. `RefactorIQ.WebApi/Controllers/RefactoringController.cs`

| Soru | Cevap |
|---|---|
| Nedir? | Kayıtlı bir analiz için önizleme, uygulama ve geri alma uç noktaları. |
| Neden var? | Refactoring işlemlerini analiz okuma/silme işlemlerinden ayrı bir sınıfta tutmak için. |
| Katman / neden orada? | WebApi; yalnızca HTTP çevirisi yapar. |
| İlişkili sınıflar | `IRefactoringService`, `RefactorRequest`, `UndoRequest`, `RefactoringPreviewDto`, `RefactoringResultDto`. |
| Uyguladığı arayüz | Yok; `ControllerBase`. Rota: `api/analyses/{id:int}/refactor`. |
| Kurucu bağımlılıkları | `IRefactoringService refactoring`. |
| Metotlar | `Preview` (POST `preview`; hiçbir şey kaydetmez), `Apply` (POST `apply`), `Undo` (POST `undo`). Üçü de 200 döner; sınıf düzeyinde 400/404/409 belgelenmiştir. |
| Çalışma sırası | İstek gövdesi `RefactorRequest`'e bağlanır (`Mode` yalnızca `all` ya da `selected` olabilir) → servis çağrılır → sonuç `Ok(...)`. |
| SOLID | SRP, DIP. |
| Kaldırılırsa | Bulgular görülür ama hiçbir düzeltme önizlenemez, uygulanamaz, geri alınamaz. |
| Neden başka tasarım değil? | Uygulama işlemi için `PUT`/`PATCH` kullanılmadı: istemci yeni kodu göndermez, sunucudan bir hesaplama ister; bu yüzden işlem adresi + `POST` daha dürüst bir modeldir. Eylemleri `AnalysesController`'a eklemek o sınıfa ikinci bir değişme nedeni verirdi. |

### 4. `RefactorIQ.WebApi/Controllers/AuthController.cs`

| Soru | Cevap |
|---|---|
| Nedir? | Kayıt, giriş ve "ben kimim?" uç noktaları (`/api/auth`). |
| Neden var? | Kimlik işlemlerinin HTTP yüzü olmak için. |
| Katman / neden orada? | WebApi. |
| İlişkili sınıflar | `IAuthService`, `RegisterRequest`, `LoginRequest`, `AuthResponse`, `UserDto`. |
| Uyguladığı arayüz | Yok; `ControllerBase`. |
| Kurucu bağımlılıkları | `IAuthService auth`. |
| Metotlar | `Register` (POST `register`, `[AllowAnonymous]`, 201), `Login` (POST `login`, `[AllowAnonymous]`, 200), `Me` (GET `me`, oturum ister). |
| Çalışma sırası | DTO üzerindeki doğrulama öznitelikleri (`[Required]`, `[StringLength]`, `[EmailAddress]`…) çerçeve tarafından denetlenir → servis çağrılır → `AuthResponse` (token, bitiş zamanı, kullanıcı) döner. |
| SOLID | SRP (her eylem tek ifade), DIP. |
| Kaldırılırsa | Kimse kayıt olamaz ve giriş yapamaz; diğer tüm uç noktalar oturum istediği için uygulama kullanılamaz hale gelir. |
| Neden başka tasarım değil? | Parola doğrulama ve token üretimi burada yapılmadı: bunlar iş kuralıdır ve `AuthService`'tedir. `[AllowAnonymous]` yalnızca gereken iki eylemde vardır; varsayılan "korumalı"dır. |

### 5. `RefactorIQ.WebApi/Infrastructure/GlobalExceptionHandler.cs`

| Soru | Cevap |
|---|---|
| Nedir? | İstisnaları (exception) HTTP yanıtına çeviren tek yer. |
| Neden var? | Controller'larda `try/catch` olmasın ve tüm hatalar aynı biçimde (ProblemDetails + sabit `code`) dönsün diye. |
| Katman / neden orada? | WebApi. "Hangi istisna hangi durum kodu?" bir HTTP kararıdır; istisnaların kendisi (`AppException` ailesi) HTTP bilmeden Common'da durur. |
| İlişkili sınıflar | `AppException` ve alt sınıfları, `ErrorCodes`, `ApiProblem`, `IAuditLogService`. `Program.cs` içinde `AddExceptionHandler<GlobalExceptionHandler>()` ve `UseExceptionHandler()` ile devreye girer. |
| Uyguladığı arayüz | ASP.NET Core'un `IExceptionHandler` arayüzü. |
| Kurucu bağımlılıkları | `ILogger<GlobalExceptionHandler>`. `IAuditLogService` Scoped olduğu için kurucudan değil, isteğin kapsamından (`httpContext.RequestServices`) alınır. |
| Metotlar | `TryHandleAsync` (dört dal), `StatusFor` (istisna türü → durum kodu). |
| Çalışma sırası | 1) İstemci bağlantıyı kestiyse yanıt yazmaz. 2) `AppException` ise `StatusFor` + istisnanın `Code` ve iletisi. 3) `BadHttpRequestException` ise 413 ya da 400. 4) Diğer her şey: günlüğe yazılır, `ApplicationError` denetim kaydı düşülür, istemciye ayrıntısız 500 döner. |
| SOLID | SRP (tek iş: hata çevirisi). OCP: yeni bir hata mevcut bir tabandan türerse (`UnsupportedLanguageException : RequestValidationException`) bu dosya değişmeden doğru kodu alır. |
| Kaldırılırsa | Servislerin fırlattığı her beklenen hata 500 olarak döner; ön yüz `code` alanına göre çeviri yapamaz. |
| Neden başka tasarım değil? | Her eylemde `try/catch` tekrar ve unutma riski demektir. Servislerin HTTP durum kodu döndürmesi iş katmanını HTTP'ye bağlardı. Çerçevenin hazır `IExceptionHandler` mekanizması varken özel ara katman yazmaya gerek yoktu. |

### 6. `RefactorIQ.WebApi/Infrastructure/JwtTokenService.cs`

| Soru | Cevap |
|---|---|
| Nedir? | İmzalı erişim token'ını (JWT) üreten sınıf. |
| Neden var? | Başarılı kayıt/giriş sonrası istemciye verilecek token'ı oluşturmak için. |
| Katman / neden orada? | WebApi. JWT bir taşıma ayrıntısıdır; iş katmanı yalnızca `ITokenService` soyutlamasını bilir. |
| İlişkili sınıflar | `ITokenService` ve `AccessToken` (Business), `JwtOptions`, `UserDto`; okuyan taraf `HttpCurrentUser` ve `Program.cs` içindeki `TokenValidationParameters`. |
| Uyguladığı arayüz | `ITokenService` (`RefactorIQ.Business/Interfaces/ITokenService.cs`). |
| Kurucu bağımlılıkları | `IOptions<JwtOptions>`. |
| Metotlar | `CreateToken(UserDto)`; sabitler `UserIdClaim` (`sub`), `UserNameClaim` (`name`), `RoleClaim` (`role`). |
| Çalışma sırası | Bitiş zamanını hesaplar (`LifetimeMinutes`) → üç claim'li kimlik kurar → HMAC-SHA256 ile imzalar → `AccessToken(Value, ExpiresAtUtc)` döndürür. |
| SOLID | DIP'in en net örneği: arayüz üst katmanda, uygulama alt ayrıntıda. SRP. |
| Kaldırılırsa | DI kabı `AuthService`'i kuramaz; `ValidateOnBuild` açık olduğu için uygulama açılışta hata verir. |
| Neden başka tasarım değil? | Sınıf Business'ta olsaydı iş katmanı JWT kütüphanelerine başvururdu. Metot `User` entity'si yerine `UserDto` alır; böylece parola özeti iş katmanından dışarı çıkmaz. E-posta token'a konmaz: sunucunun çağıranı tanıması için gereken en az bilgi yeterlidir. |

### 7. `RefactorIQ.WebApi/Infrastructure/HttpCurrentUser.cs`

| Soru | Cevap |
|---|---|
| Nedir? | "Bu isteği kim yaptı?" sorusunu doğrulanmış token'dan cevaplayan sınıf. |
| Neden var? | Servislerin `HttpContext`'e dokunmadan kullanıcı kimliğine ulaşabilmesi için. |
| Katman / neden orada? | WebApi; `IHttpContextAccessor` bir ASP.NET Core türüdür. |
| İlişkili sınıflar | `ICurrentUser`, `CurrentUserExtensions.RequireUserId`, `JwtTokenService` (claim adları). Kullananlar: `CodeAnalysisService`, `AnalysisHistoryService`, `AuthService`, `DashboardService`, `OwnedAnalysisReader`, `AuditLogService` (`RefactoringService` kullanıcıya `OwnedAnalysisReader` üzerinden ulaşır). |
| Uyguladığı arayüz | `ICurrentUser` (`RefactorIQ.Business/Interfaces/ICurrentUser.cs`). |
| Kurucu bağımlılıkları | `IHttpContextAccessor`. |
| Metotlar | Dört salt-okunur özellik: `UserId` (`sub` claim'i, kültürden bağımsız ayrıştırılır), `UserName`, `IpAddress`, `TraceId`. |
| Çalışma sırası | JWT ara katmanı token'ı doğrular ve `HttpContext.User`'ı doldurur → servis `currentUser.RequireUserId()` çağırır → kimlik yoksa `UnauthenticatedException` (401). |
| SOLID | DIP (iş katmanı ASP.NET Core'a bağlı değil), ISP (dört özellikli küçük arayüz). |
| Kaldırılırsa | Servisler kullanıcıyı bilemez: sahiplik denetimi ve denetim kaydı çalışmaz; DI kabı açılışta hata verir. |
| Neden başka tasarım değil? | Servislerin `HttpContext` okuması Business'ı web çerçevesine bağlardı (mimari test bunu yasaklar). Kullanıcı Id'sini her metoda parametre olarak geçirmek ise tekrarlı ve unutulabilir olurdu. |

---

## B. RefactorIQ.Business — kullanım senaryoları

### 8. `RefactorIQ.Business/Services/CodeAnalysisService.cs`

| Soru | Cevap |
|---|---|
| Nedir? | "Kaynak kodu analiz et ve sonucu sakla" kullanım senaryosu. |
| Neden var? | Girdi denetimi, analiz, kayıt ve denetim kaydı adımlarını tek bir iş operasyonu olarak sıralamak için. |
| Katman / neden orada? | Business. Hangi dilin analizcisinin çalışacağını ve neyin saklanacağını bilir; HTTP'yi, EF Core'u ve Roslyn'i bilmez. |
| İlişkili sınıflar | `ILanguageProvider` / `ICodeAnalyzer`, `AnalysisMapper`, `SourceText`, entity'ler `Analysis`, `CodeSmell`, `RefactoringSuggestion`. |
| Uyguladığı arayüz | `ICodeAnalysisService`. |
| Kurucu bağımlılıkları | `ILanguageRegistry`, `IAnalysisRunner`, `IAnalysisRepository`, `IUnitOfWork`, `IAuditLogService`, `ICurrentUser`, `IOptions<AnalysisOptions>`. |
| Metotlar | `CreateAsync` (genel), `CreateEntity` (özel, statik: sonuçtan entity grafiğini kurar). |
| Çalışma sırası | Kullanıcı Id → dil sağlayıcısı (`GetRequired`) → boş kaynak (400), boyut (413), NUL karakteri (400) denetimleri → dosya adını güvenli hale getir → `AnalysisStarted` kaydı → `runner.RunAsync(... Analyzer.Analyze ...)` → entity'yi kur (özet, satır sayısı, bulgular + öneriler) → `analyses.Add` → tek `SaveChangesAsync` → `AnalysisCompleted` kaydı → `AnalysisMapper.ToDetail`. |
| SOLID | SRP (tek senaryo), DIP (yedi bağımlılığın hepsi soyutlama), OCP (yeni dil eklendiğinde değişmez). |
| Kaldırılırsa | `POST /api/analyses` çalışmaz; uygulamanın ana akışı başlamaz. |
| Neden başka tasarım değil? | Bu adımları controller'a yazmak iş kuralını HTTP katmanına taşırdı. Servisin Roslyn'i doğrudan çağırması dilden bağımsızlığı bozardı. Özgün kod her zaman saklanır, çünkü sonraki her refactoring ondan yeniden hesaplanır. |

### 9. `RefactorIQ.Business/Services/RefactoringService.cs`

| Soru | Cevap |
|---|---|
| Nedir? | Önizleme / uygulama / geri alma kullanım senaryoları. Business'ın en uzun dosyası. |
| Neden var? | "Hangi düzeltmeler uygulanmış sayılır?" durumunu yönetmek ve sonucu güvenli biçimde saklamak için. |
| Katman / neden orada? | Business. Kodu **kendisi dönüştürmez**; dil modülünün `ICodeRefactorer`'ına yaptırır, sonucu yorumlayıp entity'lere işler. |
| İlişkili sınıflar | `ICodeRefactorer`, `ICodeValidator`, `RefactoringRequest`, `FixTarget`, `RefactoringOutcome`, `AnalysisMapper`, `SourceText`, `OwnedAnalysisReader.EnsureVersion`. |
| Uyguladığı arayüz | `IRefactoringService`. |
| Kurucu bağımlılıkları | `IOwnedAnalysisReader`, `ILanguageRegistry`, `IAnalysisRunner`, `IUnitOfWork`, `IAuditLogService`. |
| Metotlar | Genel: `PreviewAsync`, `ApplyAsync`, `UndoAsync`. Özel: `ComputeAsync`, `RefactorAsync`, `ValidateIndependentlyAsync`, `RecordFixes`, `ResolveSelection`, `AppliedSmells`, `ToTarget`, `CurrentCode`, `ToValidation`; iç kayıt `Plan`. |
| Çalışma sırası (`ApplyAsync`) | Sahiplik denetimiyle yükle → sürüm denetimi (`expectedVersion` zorunlu) → `RefactoringRequested` kaydı → `ComputeAsync`: hedefleri belirle ("all" = sabit noktaya kadar; "selected" = önceden uygulananlar + seçilenler), **özgün koddan** yeniden hesapla → önizleme özeti uyuşmuyorsa 409 → sonucu doğrulayıcıyla bağımsız olarak bir kez daha denetle → `RecordFixes` (durumlar, `CurrentBatch`, `RefactoredCode`) → tek `SaveChangesAsync` → denetim kaydı → DTO. |
| SOLID | SRP (durum yönetimi burada, dönüşüm motorda), DIP, OCP (kural ya da dil eklenince değişmez). |
| Kaldırılırsa | Bulgular listelenir ama hiçbir düzeltme uygulanamaz ve geri alınamaz. |
| Neden başka tasarım değil? | Düzeltilmiş kodu yerinde düzenlemek eskimiş konumlara yol açardı; istemcinin gönderdiği koda güvenmek ise kod enjeksiyonuna kapı açardı. Bunun yerine durum "değişmez özgün kod + uygulanmış öneriler kümesi"dir; geri alma, son partiyi (batch) kümeden çıkarıp yeniden hesaplamaktan ibarettir. |

### 10. `RefactorIQ.Business/Services/AuthService.cs`

| Soru | Cevap |
|---|---|
| Nedir? | Kayıt, giriş ve mevcut kullanıcıyı okuma senaryoları. |
| Neden var? | Kimlik kurallarını (benzersizlik, parola özeti, devre dışı hesap, belirsiz hata iletisi) tek yerde toplamak için. |
| Katman / neden orada? | Business. Kural buradadır; kullanıcıyı saklama DataAccess'te, token üretimi WebApi'dedir. |
| İlişkili sınıflar | `User`, `UserDto`, `AuthResponse`, `InvalidCredentialsException`, `ConflictException`, `UnauthenticatedException`. |
| Uyguladığı arayüz | `IAuthService`. |
| Kurucu bağımlılıkları | `IUserRepository`, `IUnitOfWork`, `IPasswordHasher<User>`, `ITokenService`, `IAuditLogService`, `ICurrentUser`. |
| Metotlar | `RegisterAsync`, `LoginAsync`, `GetCurrentUserAsync`; özel `ToResponse`, `ToDto`, `Normalize`. |
| Çalışma sırası (`LoginAsync`) | Girdiyi kırp ve büyük harfe çevir (`ToUpperInvariant`) → `FindByLoginAsync` → `VerifyHashedPassword` → başarısızsa `LoginFailed` kaydı + `InvalidCredentialsException` (kullanıcı yok ile parola yanlış aynı cevap) → hesap devre dışıysa 401 → gerekiyorsa özeti yenile → `LastLoginAtUtc` → `SaveChangesAsync` → `LoginSucceeded` kaydı → token. |
| SOLID | SRP, DIP (özetleyici ve token servisi de soyutlama olarak gelir). |
| Kaldırılırsa | Kayıt ve giriş yapılamaz. |
| Neden başka tasarım değil? | Elle yazılmış özetleme (ör. düz SHA-256) güvensizdir; çerçevenin `PasswordHasher<User>` sınıfı tuzlu ve yinelemeli özet üretir. Tam ASP.NET Core Identity altyapısı (kendi tabloları ve yöneticileriyle) bu ölçek için fazladır ve repository katmanını devre dışı bırakırdı. Rol kayıt isteğinden hiçbir zaman alınmaz. |

### 11. `RefactorIQ.Business/Services/OwnedAnalysisReader.cs`

| Soru | Cevap |
|---|---|
| Nedir? | "Bu kullanıcı bu analize dokunabilir mi?" kararının verildiği tek sınıf. |
| Neden var? | Sahiplik kuralı geçmiş ve refactoring servislerinin hepsinde gerekir; tek yerde olursa birinde unutulamaz. |
| Katman / neden orada? | Business. Kaynak sahipliği bir iş kuralıdır; ön yüz ya da controller'a bırakılamaz. |
| İlişkili sınıflar | Kullananlar: `AnalysisHistoryService`, `RefactoringService`. `NotFoundException`, `ConcurrencyConflictException`, `AuditAction.UnauthorizedAccess`. |
| Uyguladığı arayüz | `IOwnedAnalysisReader`. |
| Kurucu bağımlılıkları | `IAnalysisRepository`, `ICurrentUser`, `IAuditLogService`. |
| Metotlar | `GetAsync(id)`; statik `EnsureVersion(analysis, expectedVersion, required)`. |
| Çalışma sırası | Kullanıcı Id → `GetOwnedWithDetailsAsync(id, userId)` → bulunduysa döndür → bulunamadıysa "bu Id başkasına mı ait?" diye bak; öyleyse `UnauthorizedAccess` kaydı düş → her iki durumda da aynı `NotFoundException` (404). |
| SOLID | SRP (tek kural), DIP. |
| Kaldırılırsa | Sahiplik denetimi her serviste ayrı ayrı yazılmak zorunda kalır; biri atlanırsa başkasının kodu okunabilir. |
| Neden başka tasarım değil? | 403 döndürmek, o Id'nin var olduğunu saldırgana söylerdi; 404 hiçbir bilgi sızdırmaz. Denetimi controller'da yapmak, başka bir giriş noktası eklendiğinde kuralın atlanmasına yol açardı. |

### 12. `RefactorIQ.Business/Services/AnalysisRunner.cs`

| Soru | Cevap |
|---|---|
| Nedir? | Güvenilmeyen girdi üzerindeki işlemci yoğun işi kaynak sınırları altında çalıştıran sınıf. |
| Neden var? | Pahalı ya da kötü niyetli girdi sunucuyu kilitlemesin diye: eşzamanlı analiz sayısı ve süre sınırlıdır. |
| Katman / neden orada? | Business. Sınırlar HTTP isteğine değil **işin kendisine** bağlıdır; analiz, refactoring ve doğrulama çağrılarının hepsi buradan geçer. |
| İlişkili sınıflar | `AnalysisOptions` (`MaxConcurrentAnalyses`, `AnalysisTimeoutSeconds`), `AnalysisBusyException` (429), `AnalysisTimeoutException` (408). Kullananlar: `CodeAnalysisService`, `RefactoringService`. |
| Uyguladığı arayüz | `IAnalysisRunner`, `IDisposable`. |
| Kurucu bağımlılıkları | `IOptions<AnalysisOptions>`. |
| Metotlar | `RunAsync<T>(Func<CancellationToken, T> work, CancellationToken)`, `Dispose`. |
| Çalışma sırası | Boş yuva (slot) var mı diye **beklemeden** bakar; yoksa `AnalysisBusyException` → çağıranın token'ına süre sınırını bağlar → işi `Task.Run` ile başlatır (yuva `finally` içinde, iş gerçekten bitince bırakılır) → süre + kısa pay kadar bekler → zaman aşımında `AnalysisTimeoutException`. |
| SOLID | SRP, DIP. Ömrü Singleton'dır, çünkü yuvalar tüm istekler arasında paylaşılır. |
| Kaldırılırsa | Sınırsız sayıda ağır analiz aynı anda çalışabilir; tek bir kötü girdi tüm çekirdekleri meşgul edebilir. |
| Neden başka tasarım değil? | ASP.NET Core'un hız sınırlayıcı ara katmanı, istek zaman aşımına uğradığında yuvayı bırakır; oysa iş arka planda sürüyor olabilir. Burada yuva yalnızca iş bitince serbest kalır. Sınır: iptal edilemeyen derleyici işleri yuvayı iş bitene kadar tutar ([18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md)). |

### 13. `RefactorIQ.Business/Services/LanguageRegistry.cs`

| Soru | Cevap |
|---|---|
| Nedir? | Dil kimliğinden (`"csharp"`) dil modülüne giden sözlük. |
| Neden var? | Servislerin "hangi dil?" sorusunu `if`/`switch` yazmadan çözebilmesi için. |
| Katman / neden orada? | Business. Dil seçimi kullanım senaryosunun parçasıdır; ama sınıf yalnızca Common'daki `ILanguageProvider` sözleşmesini bilir. |
| İlişkili sınıflar | `ILanguageProvider`, `UnsupportedLanguageException`. Kullananlar: `CodeAnalysisService`, `RefactoringService`, `RuleCatalogService`. |
| Uyguladığı arayüz | `ILanguageRegistry`. |
| Kurucu bağımlılıkları | `IEnumerable<ILanguageProvider>` — DI kabı kayıtlı tüm sağlayıcıları verir. |
| Metotlar | `Providers` (kimliğe göre sıralı liste), `GetRequired(languageId)`. |
| Çalışma sırası | Kurucuda sağlayıcıları sıralar ve büyük/küçük harf duyarsız bir sözlüğe koyar → `GetRequired` sözlükte arar → yoksa `UnsupportedLanguageException` (400, `language.unsupported`). |
| SOLID | OCP'nin en açık örneği: yeni dil = bir `ILanguageProvider` kaydı; bu sınıf değişmez. DIP. |
| Kaldırılırsa | Servisler dil sağlayıcısına ulaşamaz; analiz de kural kataloğu da çalışmaz. |
| Neden başka tasarım değil? | `switch (language)` her yeni dilde bu sınıfın değiştirilmesini gerektirirdi. Yansımayla eklenti yükleme gereksiz karmaşıklıktır. Dil kimliğinin dil modülü dışında kodda geçmediğini `SourceRuleTests` denetler. |

### 14. `RefactorIQ.Business/Services/AuditLogService.cs`

| Soru | Cevap |
|---|---|
| Nedir? | Güvenlik ve iş olaylarını denetim kaydına yazan ve yöneticiye listeleyen servis. |
| Neden var? | "Kim, ne zaman, ne yaptı?" sorusunun kalıcı cevabı için. |
| Katman / neden orada? | Business. Hangi olayın kaydedileceği iş kararıdır; saklama `IAuditLogRepository`'dedir. |
| İlişkili sınıflar | `AuditLog`, `AuditAction`, `AuditLogDto`, `AuditLogQuery`, `PagedResult<T>`. Yazanlar: neredeyse tüm servisler ve `GlobalExceptionHandler`; okuyan: `AdminLogsController`. |
| Uyguladığı arayüz | `IAuditLogService`. |
| Kurucu bağımlılıkları | `IAuditLogRepository`, `ICurrentUser`, `ILogger<AuditLogService>`. |
| Metotlar | `WriteAsync`, `GetPageAsync`; özel `Truncate`. |
| Çalışma sırası (`WriteAsync`) | Kaydı kurar (UTC zaman, kullanıcı, IP, izleme kimliği; ileti sütun boyuna kırpılır) → aynı olayı yalnızca tanımlayıcılarla uygulama günlüğüne yazar → `AppendAsync` ile veritabanına ekler → yazma başarısız olursa hatayı günlüğe yazar ama **fırlatmaz**. |
| SOLID | SRP, DIP, ISP (`IAuditLogRepository` yalnızca ekleme ve sayfalama sunar). |
| Kaldırılırsa | İşlemler çalışmaya devam eder ama iz kalmaz; yönetici sayfası boş kalır. |
| Neden başka tasarım değil? | Kaydı isteğin `UnitOfWork`'üyle yazmak, işlem geri alındığında başarısızlık kaydının da silinmesi demekti; bu yüzden kayıt kendi kısa ömürlü bağlamıyla yazılır. Yalnızca dosyaya günlük yazmak, kayıtları yönetici arayüzünden sorgulanamaz kılardı. |

### 15. `RefactorIQ.Business/Mapping/AnalysisMapper.cs`

| Soru | Cevap |
|---|---|
| Nedir? | Entity → DTO ve analiz bulgusu → entity dönüşümlerini yapan statik sınıf. |
| Neden var? | Entity'lerin API'den dışarı çıkmaması ve dönüşüm kodunun servislerde tekrarlanmaması için. |
| Katman / neden orada? | Business. Hem entity'leri hem DTO'ları hem analiz modellerini gören katman burasıdır. |
| İlişkili sınıflar | `Analysis`, `CodeSmell`, `RefactoringSuggestion`; `AnalysisDetailDto`, `CodeSmellDto`, `RefactoringSuggestionDto`, `SourceDiagnosticDto`; `CodeSmellFinding`, `RuleDescriptor`. |
| Uyguladığı arayüz | Yok (durumsuz statik sınıf). |
| Kurucu bağımlılıkları | Yok. |
| Metotlar | `ToDetail`, üç `ToDto` aşırı yüklemesi, `WriteDiagnostics`, `ToEntity`, `Ordered`; özel `Truncate`, `ReadDiagnostics`. |
| Çalışma sırası | `ToEntity`: bulgudan `CodeSmell` + tek `RefactoringSuggestion` kurar (düzeltilebilirse `Automatic`/`Pending`, değilse `Manual`/`Advisory`). `ToDetail`: bulguları `(SpanStart, SpanLength, RuleId)` sırasıyla dizer, enum'ları metne çevirir, `CanUndo`'yu `CurrentBatch > 0` olarak hesaplar. |
| SOLID | SRP (yalnızca dönüşüm). |
| Kaldırılırsa | Servisler dönüşümü kendi içinde tekrar etmek zorunda kalır ya da entity döndürmeye başlar. |
| Neden başka tasarım değil? | AutoMapper gibi bir kütüphane eşlemeyi gizler; elle yazılmış eşleme açıktır, hata derleme anında görülür ve kolay anlatılır. Durumu ve bağımlılığı olmadığı için arayüz ve DI kaydı gereksizdir (YAGNI). |

### 16. `RefactorIQ.Business/BusinessServiceCollectionExtensions.cs`

| Soru | Cevap |
|---|---|
| Nedir? | İş katmanının DI kayıtlarını yapan `AddBusiness()` uzantı metodu. |
| Neden var? | Katmanın "hangi arayüz hangi sınıfla, hangi ömürle" bilgisini kendi içinde tutması için. |
| Katman / neden orada? | Business. Somut servis sınıflarını yalnızca bu katman tanımalıdır. |
| İlişkili sınıflar | Kaydettiği tüm arayüz–sınıf çiftleri; çağıran `Program.cs`. Kardeşleri: `AddRefactorIqData`, `AddDataAccess`, `AddCSharpLanguage`. |
| Uyguladığı arayüz | Yok (statik sınıf). |
| Kurucu bağımlılıkları | Yok; `IServiceCollection` üzerinde çalışır. |
| Metotlar | `AddBusiness(this IServiceCollection services)`. |
| Çalışma sırası | Üç Singleton (`ILanguageRegistry`, `IAnalysisRunner`, `IPasswordHasher<User>`), ardından dokuz Scoped servis kaydı. |
| SOLID | DIP (eşleme burada), SRP. |
| Kaldırılırsa | Hiçbir iş servisi çözülemez; uygulama açılışta hata verir. |
| Neden başka tasarım değil? | Kayıtları `Program.cs`'e yazmak, bileşim kökünü iş katmanının iç ayrıntılarına bağlardı. Ömür seçiminin doğruluğunu `ExtensibilityTests.Stateless_parts_are_singletons_and_everything_per_request_is_scoped` sınar. Ayrıntı: [05_DEPENDENCY_INJECTION.md](05_DEPENDENCY_INJECTION.md). |

---

## C. RefactorIQ.DataAccess — repository'ler ve iş birimi

### 17. `RefactorIQ.DataAccess/Interfaces/IGenericRepository.cs`

| Soru | Cevap |
|---|---|
| Nedir? | Tüm repository'lerin paylaştığı yedi temel işlemin sözleşmesi. |
| Neden var? | Her entity için aynı temel işlemleri yeniden tanımlamamak için. |
| Katman / neden orada? | DataAccess/`Interfaces`. Business bu klasördeki arayüzlere bağlanır, `Concrete` klasörünü hiç görmez. |
| İlişkili sınıflar | `GenericRepository<TEntity>`, `BaseEntity`, `IUnitOfWork`; türeyenler `IUserRepository`, `IAnalysisRepository`, `ICodeSmellRepository`, `IRefactoringSuggestionRepository`. |
| Uyguladığı arayüz | Kendisi bir arayüzdür; kısıt: `where TEntity : BaseEntity`. |
| Kurucu bağımlılıkları | Arayüzde kurucu olmaz. |
| Metotlar | `GetByIdAsync`, `ListAsync`, `AnyAsync`, `CountAsync` (okuma); `Add`, `Update`, `Remove` (değişiklik). |
| Çalışma sırası | Servis repository üzerinden okur ya da değişikliği işaretler; kalıcı yazma yalnızca `IUnitOfWork.SaveChangesAsync` ile olur. |
| SOLID | ISP (küçük arayüz; `SaveChanges` ve toplu silme yok), DIP. |
| Kaldırılırsa | Her repository arayüzü aynı yedi imzayı tekrar eder. |
| Neden başka tasarım değil? | `IQueryable` döndürmek EF Core'u iş katmanına sızdırırdı. Arayüzün küçük kaldığını `LayerDependencyTests.Generic_repository_stays_small_and_has_no_bulk_delete` denetler. Ayrıntı: [04_REPOSITORY_PATTERN.md](04_REPOSITORY_PATTERN.md). |

### 18. `RefactorIQ.DataAccess/Concrete/GenericRepository.cs`

| Soru | Cevap |
|---|---|
| Nedir? | `IGenericRepository<TEntity>`'nin EF Core ile yazılmış tek uygulaması. |
| Neden var? | Yedi işlemi bir kez yazıp tüm entity'lerde kullanmak için. |
| Katman / neden orada? | DataAccess/`Concrete`. `DbContext`'e dokunan kod yalnızca bu klasördedir. |
| İlişkili sınıflar | `RefactorDbContext`; türeyenler `UserRepository`, `AnalysisRepository`, `CodeSmellRepository`, `RefactoringSuggestionRepository`. |
| Uyguladığı arayüz | `IGenericRepository<TEntity>`. |
| Kurucu bağımlılıkları | `RefactorDbContext context` (birincil kurucu). |
| Metotlar | Yedi arayüz metodu; alt sınıflar için `protected` `Context` ve `Set` özellikleri. |
| Çalışma sırası | Okuma metotları `Set` üzerinde sorgu çalıştırır (`ListAsync` sonucu `Id`'ye göre sıralar); `Add`/`Update`/`Remove` yalnızca değişikliği izleyiciye bildirir, veritabanına yazmaz. |
| SOLID | DRY ve SRP; LSP (her özel repository genel olanın yerine geçebilir). |
| Kaldırılırsa | Dört özel repository aynı kodu ayrı ayrı içermek zorunda kalır. |
| Neden başka tasarım değil? | Açık genel tür kaydı sayesinde özel sorgusu olmayan bir entity ayrı sınıf istemez. Kaydetmenin repository'de olmadığını `SourceRuleTests.Repositories_leave_saving_to_the_unit_of_work` denetler. |

### 19. `RefactorIQ.DataAccess/Concrete/AnalysisRepository.cs`

| Soru | Cevap |
|---|---|
| Nedir? | `Analysis` entity'sine özgü iki sorguyu içeren repository. |
| Neden var? | "Sahibine ait analizi ayrıntılarıyla getir" ve "geçmiş sayfasını getir" sorguları genel repository'ye sığmaz. |
| Katman / neden orada? | DataAccess/`Concrete`. `Include`, `AsSplitQuery`, `EF.Functions.Like` gibi EF Core çağrıları yalnızca burada bulunabilir. |
| İlişkili sınıflar | `GenericRepository<Analysis>`, `Analysis`, `AnalysisQuery`, `PagedResult<AnalysisSummaryDto>`. Kullananlar: `OwnedAnalysisReader`, `CodeAnalysisService`, `AnalysisHistoryService`, `DashboardService`. |
| Uyguladığı arayüz | `IAnalysisRepository` (o da `IGenericRepository<Analysis>`'ten türer). |
| Kurucu bağımlılıkları | `RefactorDbContext context` (tabana aktarılır). |
| Metotlar | `GetOwnedWithDetailsAsync(id, userId)`, `GetSummariesAsync(userId, query)`; özel `EscapeLike`. |
| Çalışma sırası | `GetOwnedWithDetailsAsync`: bulguları `(SpanStart, SpanLength, RuleId)` sırasıyla, önerilerini de onlarla birlikte yükler (`AsSplitQuery`), `Id` **ve** `UserId` ile süzer. `GetSummariesAsync`: sayfa değerlerini sınırlar → `AsNoTracking` → isteğe bağlı arama (LIKE özel karakterleri kaçırılır) → sayım → sıralama, `Skip`/`Take` → yalnızca özet sütunlarını seçen izdüşüm. |
| SOLID | SRP (yalnızca sorgu), OCP (genel repository değiştirilmeden genişletildi). |
| Kaldırılırsa | Sahiplik süzgeci ve geçmiş listesi için sorgu kalmaz. |
| Neden başka tasarım değil? | Geçmiş listesi için entity'nin tamamını yüklemek büyük kaynak kod sütunlarını boşuna okurdu. Sahiplik süzgecinin sorgunun içinde olması, "önce yükle sonra denetle" hatasını imkânsız kılar. PostgreSQL'e özgü `ILike` yerine sağlayıcıdan bağımsız `Like` + `ToLower` kullanılır; böylece DataAccess Npgsql'e başvurmaz. |

### 20. `RefactorIQ.DataAccess/Concrete/UnitOfWork.cs`

| Soru | Cevap |
|---|---|
| Nedir? | Bir iş operasyonundaki tüm değişiklikleri tek işlem (transaction) olarak kaydeden sınıf. |
| Neden var? | "Ya hepsi ya hiçbiri" güvencesi ve veritabanı hatalarının uygulama istisnalarına çevrilmesi için. |
| Katman / neden orada? | DataAccess. `DbContext.SaveChangesAsync` ve EF Core istisnaları bu katmanın ayrıntısıdır. |
| İlişkili sınıflar | `RefactorDbContext`, `ConcurrencyConflictException`. Kullananlar: değişiklik yapan tüm servisler. |
| Uyguladığı arayüz | `IUnitOfWork`. |
| Kurucu bağımlılıkları | `RefactorDbContext context` — istekteki repository'lerle **aynı** Scoped örnek. |
| Metotlar | `SaveChangesAsync(CancellationToken)`. |
| Çalışma sırası | `context.SaveChangesAsync` → satır sürümü (`xmin`) uyuşmuyorsa `DbUpdateConcurrencyException` → `ConcurrencyConflictException` (409) → benzersizlik ihlali (SQL durumu `23505`) de aynı istisnaya çevrilir. |
| SOLID | SRP, DIP (iş katmanı EF Core türü görmez). |
| Kaldırılırsa | Hiçbir değişiklik kaydedilmez. |
| Neden başka tasarım değil? | Repository'lerin kendi `SaveChanges` çağırması bir operasyonu birden çok işleme bölerdi (analiz yazılır, bulgular yazılamazsa yarım veri kalır). Hatanın PostgreSQL türüyle yakalanması DataAccess'e Npgsql başvurusu getirirdi; bunun yerine ADO.NET'in genel `DbException.SqlState` değeri okunur. |

---

## D. RefactorIQ.Data ve RefactorIQ.Common

### 21. `RefactorIQ.Data/RefactorDbContext.cs`

| Soru | Cevap |
|---|---|
| Nedir? | EF Core'un PostgreSQL'e açılan kapısı: beş `DbSet` ve model kurulumu. |
| Neden var? | Entity'leri tablolara eşlemek, değişiklikleri izlemek ve sorguları SQL'e çevirmek için. |
| Katman / neden orada? | Data. Model ve göçler burada, sorgular DataAccess'tedir; böylece "şema nasıl?" ile "veri nasıl sorgulanır?" ayrılır. |
| İlişkili sınıflar | `Configurations/` altındaki beş yapılandırma sınıfı, `Migrations/`, `DatabaseMigrator`, `DesignTimeDbContextFactory`, `DataServiceCollectionExtensions`. |
| Uyguladığı arayüz | Yok; `DbContext`'ten türer. |
| Kurucu bağımlılıkları | `DbContextOptions<RefactorDbContext> options`. |
| Metotlar | `Users`, `Analyses`, `CodeSmells`, `RefactoringSuggestions`, `AuditLogs` özellikleri; `OnModelCreating`. |
| Çalışma sırası | İlk kullanımda `OnModelCreating` çalışır ve `ApplyConfigurationsFromAssembly` ile tüm `IEntityTypeConfiguration` sınıflarını yükler. |
| SOLID | SRP (yalnızca modeli tarif eder), OCP (yeni entity = yeni yapılandırma sınıfı). |
| Kaldırılırsa | Veritabanına erişim tümüyle kaybolur. |
| Neden başka tasarım değil? | Entity'lere `[Table]`/`[Required]` gibi öznitelikler koymak Common'ı EF Core'a bağlardı. Servislerin `DbContext`'i doğrudan kullanması repository katmanını anlamsız kılardı. Ayrıntı: [03_DATABASE.md](03_DATABASE.md). |

### 22. `RefactorIQ.Data/Configurations/AnalysisConfiguration.cs`

| Soru | Cevap |
|---|---|
| Nedir? | `Analysis` entity'sinin `Analyses` tablosuna nasıl eşleneceğini Fluent API ile tarif eden sınıf. |
| Neden var? | Sütun uzunlukları, zorunluluk, ilişki, dizin ve eşzamanlılık belirteci tek yerde ve entity'den ayrı dursun diye. |
| Katman / neden orada? | Data; EF Core'un `EntityTypeBuilder` türünü kullanır. |
| İlişkili sınıflar | `Analysis`, `User`, `RefactorDbContext`; kardeşleri `UserConfiguration`, `CodeSmellConfiguration`, `RefactoringSuggestionConfiguration`, `AuditLogConfiguration`. |
| Uyguladığı arayüz | `IEntityTypeConfiguration<Analysis>`. |
| Kurucu bağımlılıkları | Yok. |
| Metotlar | `Configure(EntityTypeBuilder<Analysis> builder)`. |
| Çalışma sırası | Tablo adı ve anahtar → zorunlu alanlar ve en büyük uzunluklar → enum'lar metin olarak saklanır → `DiagnosticsJson` `jsonb` → `Version` satır sürümü (`IsRowVersion`, PostgreSQL `xmin`) → `User` ilişkisi `Restrict` → `(UserId, CreatedAtUtc)` dizini. |
| SOLID | SRP (bir entity = bir yapılandırma sınıfı). |
| Kaldırılırsa | EF Core varsayılanları geçerli olur: iyimser eşzamanlılık denetimi, uzunluk sınırları ve dizin kaybolur; model göçteki şemayla uyuşmaz. |
| Neden başka tasarım değil? | Tüm eşlemeyi `OnModelCreating`'e yazmak tek dosyada beş entity'nin karışması demekti. Enum'ların sayı olarak saklanması, sıra değişince anlamın sessizce kaymasına yol açardı. |

### 23. `RefactorIQ.Common/Analysis/Contracts.cs`

| Soru | Cevap |
|---|---|
| Nedir? | Her dil modülünün uygulamak zorunda olduğu dört arayüz. |
| Neden var? | Çekirdeğin (Business) hiçbir derleyici kütüphanesini bilmeden analiz, refactoring ve doğrulama isteyebilmesi için. |
| Katman / neden orada? | Common. Hem Business hem dil modülü Common'a başvurur; sözleşme burada olunca ikisi birbirine başvurmak zorunda kalmaz. |
| İlişkili sınıflar | Modeller (`Models.cs`): `AnalysisResult`, `CodeSmellFinding`, `RefactoringRequest`, `RefactoringOutcome`, `ValidationReport`, `RuleDescriptor`, `LanguageDescriptor`, `CodeSample`. Uygulayanlar: `CSharpCodeAnalyzer`, `CSharpRefactoringEngine`, `CSharpCodeValidator`, `CSharpLanguageProvider`; testlerde `FakeLanguageProvider`. |
| Uyguladığı arayüz | Dosyanın kendisi arayüz tanımlar: `ICodeAnalyzer`, `ICodeRefactorer`, `ICodeValidator`, `ILanguageProvider`. |
| Kurucu bağımlılıkları | Yok. |
| Metotlar | `Analyze(source, ct)`, `Refactor(request, ct)`, `Validate(source, ct)`; `ILanguageProvider` altı özellik sunar: `Language`, `Rules`, `Samples`, `Analyzer`, `Refactorer`, `Validator`. |
| Çalışma sırası | Servis `ILanguageRegistry.GetRequired(...)` ile sağlayıcıyı alır, ardından ihtiyacı olan tek arayüzü (`Analyzer`, `Refactorer` ya da `Validator`) kullanır. |
| SOLID | ISP (üç ayrı yetenek, üç ayrı arayüz), DIP, OCP (yeni dil), LSP (her sağlayıcı aynı sözleşmeye uyar). |
| Kaldırılırsa | Business doğrudan Roslyn sınıflarına bağlanmak zorunda kalır; dilden bağımsız mimari çöker. |
| Neden başka tasarım değil? | Tek büyük arayüz, yalnızca doğrulama yapan bir çağıranı analiz ve refactoring metotlarına da bağlardı. Sözleşmeleri Business'a koymak, dil modülünün Business'a başvurmasını gerektirirdi. Not: şu anda yalnızca C# uygulanmıştır. |

### 24. `RefactorIQ.Common/Entities/Analysis.cs`

| Soru | Cevap |
|---|---|
| Nedir? | Analiz edilmiş bir kaynak dosyayı, durumunu ve refactoring bilgisini taşıyan entity. |
| Neden var? | Analizin kalıcı kaydı ve her refactoring hesabının başlangıç noktası olmak için. |
| Katman / neden orada? | Common/`Entities`. Entity'ler hiçbir pakete başvurmayan sade sınıflardır; böylece Business onları EF Core'a bağlanmadan kullanır. |
| İlişkili sınıflar | `BaseEntity` (taban), `User` (sahip), `CodeSmell` (bulgular) → `RefactoringSuggestion`; `AnalysisConfiguration`; enum'lar `AnalysisStatus`, `SourceStatus`. |
| Uyguladığı arayüz | Yok; `BaseEntity`'den `Id` ve `CreatedAtUtc` devralır. |
| Kurucu bağımlılıkları | Yok (parametresiz; nesne başlatıcıyla doldurulur). |
| Metotlar | Metot yok; özellikler: `UserId`, `User`, `FileName`, `Language`, `OriginalCode`, `RefactoredCode`, `SourceHash`, `Status`, `SourceStatus`, `DiagnosticsJson`, `LineCount`, `DurationMs`, `CurrentBatch`, `CleanupApplied`, `FollowUpFixCount`, `UpdatedAtUtc`, `Version`, `CodeSmells`. |
| Çalışma sırası | `CodeAnalysisService.CreateEntity` oluşturur → `RefactoringService` yalnızca `RefactoredCode`, `CurrentBatch`, `CleanupApplied`, `FollowUpFixCount`, `UpdatedAtUtc` alanlarını değiştirir → `AnalysisMapper.ToDetail` DTO'ya çevirir. |
| SOLID | SRP (yalnızca veri). |
| Kaldırılırsa | Geçmiş, önizleme, uygulama ve geri alma için saklanacak bir şey kalmaz. |
| Neden başka tasarım değil? | `OriginalCode` oluşturulduktan sonra değiştirilmez; her sonuç ondan yeniden hesaplandığı için ayrı sürüm tablolarına gerek yoktur. `Language` düz metindir: yeni dil şema değişikliği gerektirmez. `Version` iyimser eşzamanlılık belirtecidir: eskimiş yazma 409 alır. |

---

## E. RefactorIQ.Languages.CSharp — Roslyn'e dokunan tek proje

### 25. `RefactorIQ.Languages.CSharp/CSharpLanguageProvider.cs`

| Soru | Cevap |
|---|---|
| Nedir? | C# dil modülünün uygulamanın geri kalanına görünen yüzü. |
| Neden var? | Roslyn'e dayalı parçaları dilden bağımsız `ILanguageProvider` sözleşmesinin arkasında toplamak için. |
| Katman / neden orada? | Languages.CSharp. Arkasındaki her şey Roslyn kullanır, önündeki hiçbir şey Roslyn görmez. |
| İlişkili sınıflar | `CSharpCodeAnalyzer`, `CSharpRefactoringEngine`, `CSharpCodeValidator`, `ICodeSmellDetector`, `SampleCatalog`; kayıt `AddCSharpLanguage()`. |
| Uyguladığı arayüz | `ILanguageProvider`. |
| Kurucu bağımlılıkları | `CSharpCodeAnalyzer`, `CSharpRefactoringEngine`, `CSharpCodeValidator`, `IEnumerable<ICodeSmellDetector>`, `SampleCatalog`. |
| Metotlar | Altı özellik: `Language` (kimlik `csharp`, uzantı `.cs`), `Rules` (dedektörlerin `Rule` bilgileri, kimliğe göre sıralı), `Samples`, `Analyzer`, `Refactorer`, `Validator`; sabit `LanguageId`. |
| Çalışma sırası | Singleton olarak bir kez kurulur; `LanguageRegistry` onu kimliğiyle bulur ve servislere verir. |
| SOLID | DIP, LSP, OCP. |
| Kaldırılırsa | `GET /api/languages` boş döner; her analiz isteği `language.unsupported` hatası alır. |
| Neden başka tasarım değil? | Kural kataloğu ayrı bir listede tutulmaz; kayıtlı dedektörlerden türetilir. Böylece yeni bir dedektör kaydedildiğinde katalog kendiliğinden güncellenir ve iki liste arasında tutarsızlık oluşamaz. |

### 26. `RefactorIQ.Languages.CSharp/Analysis/CSharpCodeAnalyzer.cs`

| Soru | Cevap |
|---|---|
| Nedir? | Kayıtlı tüm dedektörleri tek bir analiz bağlamı üzerinde çalıştıran sınıf. |
| Neden var? | Kaynağı bir kez ayrıştırıp sonuçları dilden bağımsız bulgulara çevirmek için. |
| Katman / neden orada? | Languages.CSharp; Roslyn bağlamıyla çalışır. |
| İlişkili sınıflar | `ICodeSmellDetector`, `DetectedSmell`, `FixSafety`, `CSharpAnalysisContextFactory`, `CSharpCodeValidator`, `RoslynMapper`, `LargeStackRunner`. |
| Uyguladığı arayüz | `ICodeAnalyzer`. |
| Kurucu bağımlılıkları | `IEnumerable<ICodeSmellDetector>`, `CSharpAnalysisContextFactory`, `IOptions<AnalysisOptions>`. |
| Metotlar | `Analyze` (genel), `AnalyzeCore`, `ToFinding` (özel). |
| Çalışma sırası | `LargeStackRunner.Run` içinde: bağlamı oluştur → doğrula → sözdizim hatası varsa bulgu üretmeden dön → her dedektörü çalıştır → `(SpanStart, SpanLength, RuleId)` sırasına diz → `MaxFindings` ile sınırla → `AnalysisResult`. Kod derlenmiyorsa bulgular raporlanır ama otomatik düzeltme kapatılır (`SourceHasCompilationErrors`). |
| SOLID | OCP (yeni dedektör bu sınıfı değiştirmez), DIP, SRP. |
| Kaldırılırsa | Hiçbir bulgu üretilemez. |
| Neden başka tasarım değil? | Her dedektörün kaynağı kendisinin ayrıştırması aynı işi on iki kez yaptırırdı. Sözdizim hatalı kodda bulgu üretilmez, çünkü Roslyn hatalı kodu tahminle onarır ve tahmin edilmiş ağaç üzerindeki bulgular güvenilmezdir. Ayrıntı: [07_ROSLYN.md](07_ROSLYN.md). |

### 27. `RefactorIQ.Languages.CSharp/Analysis/CSharpAnalysisContextFactory.cs`

| Soru | Cevap |
|---|---|
| Nedir? | Kaynak metinden Roslyn bağlamını (ağaç → derleme → anlamsal model) kuran fabrika. |
| Neden var? | Ayrıştırma seçeneklerinin, başvuruların ve güvenlik sınırlarının tek yerde ve her zaman aynı olması için. |
| Katman / neden orada? | Languages.CSharp; tamamı Roslyn API'sidir. |
| İlişkili sınıflar | `CSharpAnalysisContext` (ürettiği değiştirilemez nesne), `SourceNestingGuard`, `MetadataReferenceProvider`, `SourceTooComplexException`. Kullananlar: analizci, motor, doğrulayıcı. |
| Uyguladığı arayüz | Yok (modül içi somut sınıf). |
| Kurucu bağımlılıkları | `MetadataReferenceProvider`, `IOptions<AnalysisOptions>`. |
| Metotlar | `Create(source, ct)`, `WithRoot(current, newRoot)`, statik `Parse(source, ct)`; özel `EnsureWithinDepthLimit`. |
| Çalışma sırası (`Create`) | Ayrıştırmadan önce parantez derinliğini say (`SourceNestingGuard`) → sabit dil sürümüyle ayrıştır → ağaç derinliğini denetle (`MaxSyntaxDepth`) → üst düzey deyim varsa konsol uygulaması, yoksa kitaplık olarak derleme nesnesi kur → `CSharpAnalysisContext`. `WithRoot`: dönüştürülmüş kök için derlemeyi baştan kurmadan günceller; düğüm işaretleri (annotation) korunur. |
| SOLID | SRP (yalnızca bağlam kurar). |
| Kaldırılırsa | Analizci, motor ve doğrulayıcı aynı kurulumu ayrı ayrı yapmak zorunda kalır; biri farklı seçenek kullanırsa sonuçlar tutarsızlaşır. |
| Neden başka tasarım değil? | Kaynak değiştiğinde eski bağlam yeniden kullanılmaz; eski düğümler ve konumlar yanlış olurdu. Derleme nesnesi yalnızca analiz içindir: derleme çıktısı üretilmez ve kod çalıştırılmaz. Arayüz eklenmedi, çünkü modül dışında kullanılmıyor (YAGNI). |

### 28. `RefactorIQ.Languages.CSharp/Detectors/LongParameterListDetector.cs` (örnek dedektör)

| Soru | Cevap |
|---|---|
| Nedir? | RF005: yapılandırılan sınırdan fazla parametre alan bildirimleri raporlayan dedektör. |
| Neden var? | Tek bir kod kokusunun tespitini kendi sınıfında tutmak için. |
| Katman / neden orada? | Languages.CSharp/`Detectors`; sözdizim düğümleriyle çalışır. |
| İlişkili sınıflar | `ICodeSmellDetector`, `DetectedSmell`, `FixDecision`, `RuleDescriptor`, `AnalysisOptions.MaxParameters`. Kardeşleri: `LongMethodDetector`, `MagicNumberDetector`, `DeepNestingDetector`. |
| Uyguladığı arayüz | `ICodeSmellDetector`. |
| Kurucu bağımlılıkları | `IOptions<AnalysisOptions>` (eşik koda gömülü değildir). |
| Metotlar | `Rule` (katalog bilgisi), `Detect(context)`; özel `HasFixedSignature`. |
| Çalışma sırası | Tüm düğümleri gezer → metot, kurucu, yerel fonksiyon ya da temsilci bildirimiyse parametre listesini alır → sayı sınırı aşıyorsa `DetectedSmell` ekler (`FixDecision.Manual`: otomatik düzeltme yok). `override`, açık arayüz uygulaması ve `extern` metotlar atlanır; imzaları başka yerde belirlenmiştir. |
| SOLID | SRP (bir dedektör = bir koku), OCP, LSP (bulgu yoksa istisna değil boş liste; yan etkisiz). |
| Kaldırılırsa | Yalnızca RF005 kaybolur; DI kaydı da silinirse başka hiçbir sınıf değişmez. |
| Neden başka tasarım değil? | Tüm kuralları tek büyük sınıfta toplamak her yeni kuralda o sınıfı değiştirmek demekti. Otomatik düzeltme sunulmaz: parametreleri bir nesnede toplamak tasarım kararıdır ve güvenliği doğrulanamaz. Bilinen sınır: birincil kurucu parametreleri sayılmaz. |

### 29. `RefactorIQ.Languages.CSharp/Refactoring/RedundantBooleanComparisonRule.cs` (örnek kural)

| Soru | Cevap |
|---|---|
| Nedir? | RF001: `flag == true` → `flag`, `flag == false` → `!flag` dönüşümünü tespit eden ve düzelten kural. |
| Neden var? | Bir düzeltilebilir kuralın üç adımını (biçim, güvenlik, dönüşüm) tek sınıfta tutmak için. |
| Katman / neden orada? | Languages.CSharp/`Refactoring`. |
| İlişkili sınıflar | `RefactoringRuleBase` (taban), `BooleanExpressions`, `SyntaxGuards`, `FixDecision`, `ReasonCodes`. Kardeşleri: `RedundantIfElseRule`, `DoubleNegationRule`. |
| Uyguladığı arayüz | Taban sınıf üzerinden `IRefactoringRule` ve `ICodeSmellDetector`. |
| Kurucu bağımlılıkları | Yok (durumsuz). |
| Metotlar | `Rule`, `IsMatch`, `Evaluate`, `CreateReplacement`, `Describe`; özel `Split`. |
| Çalışma sırası | `IsMatch`: `==`/`!=` ve tam olarak bir tarafı `true`/`false` mı? → `Evaluate`: kullanıcı tanımlı işleç değil, işlenen tam olarak `bool` (`bool?` ve `dynamic` değil), dönüşüm yok, içeride yorum/önişlemci yönergesi yok, ifade ağacı içinde değil, `[CallerArgumentExpression]` ile yakalanmıyor → `CreateReplacement`: değeri koruyan durumda işleneni, tersine çeviren durumda olumsuzunu üretir; baştaki ve sondaki boşluk/yorumlar aynen korunur. |
| SOLID | SRP, OCP, LSP (her kural aynı üç adımlı sözleşmeye uyar). |
| Kaldırılırsa | Yalnızca RF001 kaybolur; motor ve analizci değişmez. |
| Neden başka tasarım değil? | Metinde ` == true` arayıp silmek `bool?` gibi durumlarda anlamı değiştirirdi; bu yüzden karar anlamsal modelle verilir. Güvenlik doğrulanamazsa bulgu yine raporlanır, nedeni gösterilir ama düzeltme **yapılmaz**. Ayrıntı: [08_REFACTORING.md](08_REFACTORING.md). |

![Güvensiz düzeltmelerin reddi](screenshots/08-unsafe-fixes-refused-en.png)

### 30. `RefactorIQ.Languages.CSharp/Refactoring/FixableRuleBase.cs` (ve `RefactoringRuleBase.cs`)

| Soru | Cevap |
|---|---|
| Nedir? | Sekiz düzeltilebilir kuralın ortak tespit döngüsünü içeren soyut taban sınıf. |
| Neden var? | Aynı döngüyü sekiz kuralda tekrar yazmamak için (DRY). `RefactoringRuleBase` bu sınıfın küçük bir alt sınıfıdır: bir düğümü tek bir düğümle değiştiren kuralların (RF001–RF003, RF012) yalnızca `CreateReplacement` yazmasını sağlar. |
| Katman / neden orada? | Languages.CSharp/`Refactoring`. |
| İlişkili sınıflar | `IRefactoringRule`, `ICodeSmellDetector`, `DetectedSmell`, `CSharpAnalysisContext`; `CodeEdit`; türeyenler sekiz düzeltme kuralı (RF001–RF003, RF008–RF012). |
| Uyguladığı arayüz | `IRefactoringRule` (o da `ICodeSmellDetector`'dan türer). |
| Kurucu bağımlılıkları | Yok. |
| Metotlar | Soyut: `Rule`, `IsMatch`, `Evaluate`, `CreateEdit`, `Describe`. Sanal: `IsSmell` (varsayılan `true`). Gövdeli: `Detect`. |
| Çalışma sırası (`Detect`) | Ağaçta `IsMatch`'e uyan her düğüm için: iptal denetimi → `IsSmell` (değilse atla) → `Evaluate` → `Describe` → karar güvenliyse önerilen metni `CreateEdit(...).DisplayText` ile üret → `DetectedSmell` ekle. |
| SOLID | OCP (yeni kural tabanı değiştirmez), LSP, ISP (yalnızca düzeltilebilir kurallar bu yükü taşır). Desen: Şablon Metot (Template Method). |
| Kaldırılırsa | Sekiz kural aynı döngüyü ayrı ayrı içerir; birinde yapılan düzeltme diğerlerinde unutulabilir. |
| Neden başka tasarım değil? | Yalnızca arayüz yetmezdi, çünkü ortak **kod** var. "Yalnızca tespit" dedektörleri bu tabandan türemez: dönüşüm metotları onlar için anlamsız olurdu. Karşılaştırma tablosu: [19_CONCEPTS.md](19_CONCEPTS.md), 4. başlık. |

### 30b. Yeni kural dosyaları (RF008–RF012) ve `CodeEdit.cs`

Hepsi `RefactorIQ.Languages.CSharp/Refactoring/` klasöründedir. Ayrıntılı anlatım: [22_ADVANCED_RULES.md](22_ADVANCED_RULES.md).

| Dosya | Nedir? | Kaldırılırsa |
|---|---|---|
| `CodeEdit.cs` | Bir düzeltmenin biçimini taşıyan kayıt: `Substitute`, `SubstituteKeeping`, `Unfold`, `Remove`. Motor bu kayda göre düğümü değiştirir, deyimlere açar ya da siler. | Kurallar yalnızca "bir düğüm → bir düğüm" düzeltmesi yapabilir; silme ve açma mümkün olmaz. |
| `UnusedLocalVariableRule.cs` | RF008: sembol başvurularıyla kullanılmayan yerel değişkeni bulur; başlangıç değeri etkisizse tanımı siler. | Yalnızca RF008 kaybolur. |
| `RedundantElseRule.cs` | RF009: kontrol akışı analiziyle "if dalı her zaman çıkıyor" durumunu bulur; `else` bloğunu satır satır açar. | Yalnızca RF009 kaybolur. |
| `RedundantCastRule.cs` | RF010: tür ve dönüşüm bilgisiyle kimlik dönüşümü olan cast'i bulur ve kaldırır. | Yalnızca RF010 kaybolur. |
| `UnusedUsingDirectiveRule.cs` | RF011: derleyicinin CS8019 tanısıyla gereksiz `using` satırını bulur ve siler. | Yalnızca RF011 kaybolur. |
| `RedundantParenthesesRule.cs` | RF012: hiçbir operatörle rekabet etmeyen parantezi kaldırır (`RefactoringRuleBase`'ten türer). | Yalnızca RF012 kaybolur. |
| `Samples/AdvancedRefactoringExample.cs` (depo kökünde) | Beş yeni kuralı gösteren öğretici örnek; arayüzdeki "Sample code" listesinde çıkar. | Demo örneği eksilir; kurallar çalışmaya devam eder. |

Her birinin testi `RefactorIQ.Tests/Unit/Rules/` altında aynı adla durur; kuralların birlikte çalışması `RefactorIQ.Tests/Unit/Engine/RuleInteractionTests.cs` içindedir.

### 31. `RefactorIQ.Languages.CSharp/Refactoring/CSharpRefactoringEngine.cs`

| Soru | Cevap |
|---|---|
| Nedir? | Kayıtlı kuralları güvenli biçimde uygulayan motor; projenin teknik çekirdeği. |
| Neden var? | Her düzeltmeyi tek tek uygulayıp doğrulamak, başarısız olanı geri almak ve "tümünü uygula"yı sabit noktaya kadar yürütmek için. |
| Katman / neden orada? | Languages.CSharp/`Refactoring`; sözdizim ağacı dönüşümü yapar. |
| İlişkili sınıflar | `IRefactoringRule`, `CSharpAnalysisContextFactory`, `SemanticSafetyVerifier`, `CSharpCodeValidator`, `LargeStackRunner`, `RefactoringRequest`, `FixTarget`, `FixResult`, `RefactoringOutcome`. |
| Uyguladığı arayüz | `ICodeRefactorer`. |
| Kurucu bağımlılıkları | `IEnumerable<IRefactoringRule>`, `CSharpAnalysisContextFactory`, `IOptions<AnalysisOptions>`. |
| Metotlar | Genel: `Refactor`. Özel: `RefactorCore`, `FindCandidates`, `SelectRequestedTargets`, `ApplyPass`, `ApplyStep`, `ValidateStep`, `Unchanged`; iç kayıt `Candidate`. |
| Çalışma sırası | Bağlamı kur; sözdizim ya da derleme hatası varsa hiçbir şeyi değiştirmeden dön → tur döngüsü: adayları sabit sırayla bul, hedefleri seç → `ApplyPass`: hedef düğümleri işaretle, içteki düğümden dışa doğru sırala → her aday için `ApplyStep`: düğümü işaretinden bul, `IsMatch` ve `Evaluate`'i **güncel** modelde yeniden çalıştır, öncesinin anlamsal özetini al, düğümü değiştir, `ValidateStep` (yapısal gidiş-dönüş → anlamsal karşılaştırma → derleyici hatası yok) → başarısızsa eski bağlam tutulur (geri alma) → seçili düzeltmelerde tek tur, "tümü"nde `MaxFixedPointPasses`'e kadar → sonda tüm dosya bir kez daha doğrulanır; geçmezse hiçbir değişiklik tutulmaz. |
| SOLID | OCP (yalnızca `IRefactoringRule` soyutlamasını bilir), SRP, DIP. |
| Kaldırılırsa | Otomatik düzeltme tümüyle kaybolur; tespit çalışmaya devam eder. |
| Neden başka tasarım değil? | Tüm düzeltmeleri tek seferde uygulamak, üst üste binen düzeltmelerde eskimiş konum ve model kullanmak olurdu. Roslyn'in `Formatter`'ı ve `NormalizeWhitespace` kullanılmaz: kullanıcının biçimlendirmesi bayt bayt korunur. Geri alma için ayrı bir düzenek gerekmez; ağaçlar değiştirilemez olduğundan eski ağacı tutmak yeterlidir. |

![Refactoring sırası](diagrams/06-sequence-refactor.png)

### 32. `RefactorIQ.Languages.CSharp/Refactoring/Safety/SemanticSafetyVerifier.cs`

| Soru | Cevap |
|---|---|
| Nedir? | Bir kod parçasının dönüşümden önceki ve sonraki **anlamını** karşılaştıran yardımcı. |
| Neden var? | Derlemenin hatasız olması davranışın korunduğunu göstermez; her düzeltme ayrıca bağlama (binding) düzeyinde karşılaştırılır. |
| Katman / neden orada? | Languages.CSharp/`Refactoring/Safety`; `SemanticModel` kullanır. `internal`'dır: modül dışından görünmez. |
| İlişkili sınıflar | `SemanticSnapshot` (aynı dosyadaki kayıt), `CSharpRefactoringEngine.ApplyStep` ve `ValidateStep`, `ReasonCodes.SemanticMismatch`. |
| Uyguladığı arayüz | Yok (statik sınıf). |
| Kurucu bağımlılıkları | Yok. |
| Metotlar | `Capture(node, model, ct)`; özel `FindValueExpression`, `Describe`, `IsIncrementOrDecrement`, `Display`. `SemanticSnapshot.Matches(other)`. |
| Çalışma sırası | Düğümün ürettiği değerin türünü ve dönüştürüldüğü türü alır → düğümün içindeki adları, çağrıları, nesne oluşturmaları, atamaları, `await` ve artırma/azaltma işlemlerini kaynak sırasıyla, bağlandıkları simgeyle listeler → motor öncesi ve sonrası özetleri `Matches` ile karşılaştırır; fark varsa adım `SemanticMismatch` ile reddedilir. |
| SOLID | SRP. |
| Kaldırılırsa | Bir çağrıyı düşüren ya da başka bir aşırı yüklemeye bağlanan dönüşüm, derlendiği sürece fark edilmezdi. |
| Neden başka tasarım değil? | Eşdeğerliği kodu çalıştırarak sınamak, kullanıcı kodunu yürütmek demektir; bu yasaktır. Bu sınıf bir **denetimdir, kanıt değildir**: yalnızca yeniden yazılan düğümü karşılaştırır. Kaçırdığı durumlar (ör. `in` bağımsız değişkenlerinde takma ad, demet öğe adları) [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md) dosyasındadır. |

---

## F. RefactorIQ.Presentation — React ön yüzü

Ön yüz TypeScript ile yazılmıştır ve arka uçla yalnızca HTTP üzerinden konuşur. Buradaki "arayüz" TypeScript `interface`'idir; SOLID satırı en yakın karşılığıyla doldurulmuştur.

### 33. `RefactorIQ.Presentation/src/api/http.ts`

| Soru | Cevap |
|---|---|
| Nedir? | Ön yüzde `fetch()` çağıran **tek** dosya. |
| Neden var? | Token ekleme, JSON çevirisi ve hata biçimi her istekte aynı olsun diye. |
| Katman / neden orada? | Presentation/`api`. Bileşenler ağ ayrıntısını bilmez; `api/analyses.ts`, `api/auth.ts` gibi dosyalar bu modülü kullanır. |
| İlişkili sınıflar | `auth/sessionStore.ts` (token), `api/errorCodes.ts`, `api/types.ts` (`ProblemDetails`), `auth/AuthProvider.tsx` (401 bildirimi). |
| Uyguladığı arayüz | Dışa açtıkları: `http` nesnesi, `ApiError` sınıfı, `ClientErrorCodes` sabitleri, `RequestOptions` ve `DownloadedFile` türleri. |
| Kurucu bağımlılıkları | Kurucu yok; `getSession()` ile oturumu okur. |
| Metotlar | `http.get`, `http.post`, `http.delete`, `http.download`; `isApiError`, `isStaleStateError`, `isAbortError`, `setUnauthorizedHandler`; iç `send`, `toApiError`, `readProblem`, `readJson`, `buildUrl`, `fallbackCode`, `fileNameFromDisposition`. |
| Çalışma sırası (`send`) | Başlıkları kur (`Accept`, varsa `Authorization: Bearer`) → `fetch` → ağ hatasında `ApiError` (durum 0) → yanıt başarılıysa döndür → token taşıyan istek 401 aldıysa kayıtlı işleyiciyi çağır → ProblemDetails gövdesinden `code` alanlı `ApiError` fırlat. |
| SOLID | SRP (ağ erişimi tek yerde). 401 işleyicisinin dışarıdan kaydedilmesi bir bağımlılık tersine çevirmedir: `http.ts` React'i bilmez. |
| Kaldırılırsa | Hiçbir sayfa arka uçla konuşamaz. |
| Neden başka tasarım değil? | Her bileşenin kendi `fetch` çağrısını yazması token ve hata işlemenin onlarca yerde tekrarı olurdu. Ayrı bir HTTP kütüphanesi eklenmedi; tarayıcının `fetch`'i yeterlidir. Hatalar sunucunun metniyle değil sabit `code` ile taşınır; çeviri `errors.<code>` anahtarıyla yapılır. |

### 34. `RefactorIQ.Presentation/src/auth/AuthProvider.tsx`

| Soru | Cevap |
|---|---|
| Nedir? | Oturum durumunu tutan ve tüm uygulamaya dağıtan React bileşeni. |
| Neden var? | "Giriş yapılmış mı, kim, yönetici mi?" bilgisinin tek kaynağı olmak için. |
| Katman / neden orada? | Presentation/`auth`. `app/App.tsx` içinde `ToastProvider`'ın altında, yönlendiricinin üstünde durur. |
| İlişkili sınıflar | `AuthContext.ts` (`useAuth` kancası), `sessionStore.ts`, `api/auth.ts`, `api/http.ts` (`setUnauthorizedHandler`), `ProtectedRoute`, `GuestRoute`, `RequireRole`. |
| Uyguladığı arayüz | Bağlam değeri olarak `AuthContextValue` sağlar. |
| Kurucu bağımlılıkları | Özellik (prop): `children`. Kancalar: `useTranslation`, `useToast`. |
| Metotlar | Bağlamdan sunulanlar: `user`, `isAuthenticated`, `isAdmin`, `login`, `register`, `logout`. İç: `applySession`, `signIn`. |
| Çalışma sırası | Açılışta saklı oturumu okur → varsa `GET /api/auth/me` ile kullanıcıyı tazeler → `login`/`register` yanıtını oturuma çevirip hem durumda hem `sessionStore`'da saklar → token taşıyan bir istek 401 alırsa oturumu kapatır ve "oturum süresi doldu" bildirimini gösterir. |
| SOLID | SRP (yalnızca oturum). |
| Kaldırılırsa | `useAuth()` hata fırlatır; korumalı sayfalar ve kullanıcı menüsü çalışmaz. |
| Neden başka tasarım değil? | Redux gibi bir durum kütüphanesi bu ölçek için gereksizdir; React Context ve kancalar yeterlidir. Buradaki ve rota korumalarındaki denetimler **güvenlik değildir**, yalnızca neyin gösterileceğine karar verir; token ve rol her istekte sunucuda denetlenir. |

### 35. `RefactorIQ.Presentation/src/pages/Analyzer/useAnalyzerWorkspace.ts`

| Soru | Cevap |
|---|---|
| Nedir? | Analiz ekranının durumunu yöneten özel React kancası (custom hook). |
| Neden var? | "Ekranda taslak mı var, kayıtlı analiz mi?" kararını ve analiz başlatmayı görsel bileşenden ayırmak için. |
| Katman / neden orada? | Presentation/`pages/Analyzer`; yalnızca bu sayfaya aittir. |
| İlişkili sınıflar | `AnalyzerWorkspace.tsx` (kullanan bileşen), `useAnalysisEntry.ts` (kayıtlı analizi getirir ve bellekte tutar), `useAnalysisActions.ts` (uygula / geri al / sil / indir), `analyzerModel.ts` (`Draft`, `parseAnalysisId`), `api/analyses.ts` (`createAnalysis`). |
| Uyguladığı arayüz | `AnalyzerWorkspace` TypeScript arayüzünü döndürür. |
| Kurucu bağımlılıkları | Kancalar: `useParams`, `useNavigate`, `useToast`, `useAnalysisEntry`. |
| Metotlar | Döndürdükleri: `analysis`, `draft`, `isDraft`, `isValidRoute`, `isLoading`, `isAnalyzing`, `loadError`, `updateDraft`, `startDraft`, `analyze`, `store`, `reload`. |
| Çalışma sırası | Adres belirleyicidir: `/analyzer` taslağı, `/analyzer/:id` kayıtlı analizi gösterir. `analyze`: taslağı `POST /api/analyses` ile gönderir → dönen analizi saklar → `/analyzer/{id}` adresine geçer; hata olursa çevrilmiş bildirim gösterir. `startDraft`: kayıtlı analizin kodu değiştirilince yeni taslak başlatır ve `/analyzer`'a döner. |
| SOLID | SRP (durum burada, görünüm bileşende, sunucu işlemleri `useAnalysisActions`'ta). |
| Kaldırılırsa | `AnalyzerWorkspace.tsx` hem durumu hem görünümü tek dosyada taşımak zorunda kalır. |
| Neden başka tasarım değil? | Durumu genel bir depoda tutmak gereksizdir; yalnızca bu sayfa kullanır. Sunucunun döndürdüğü analiz doğrudan saklanır, ikinci bir istek atılmaz. Bilinen sınır: taslak yalnızca sayfada yaşar; analiz edilmeden sayfadan çıkılırsa kaybolur. |

![Analiz ekranı](screenshots/06-analyzer-applied-en.png)

---

## İlk bakılacak 10 dosya ve sırası

Zaman azsa dosyaları bu sırayla açın. Sıra bir isteğin yolunu izler: önce "her şey nerede bağlanıyor?", sonra dıştan içe katmanlar, en sonda analiz motoru.

| # | Dosya | Neden bu sırada? | Akılda tutulacak tek cümle |
|---|---|---|---|
| 1 | `RefactorIQ.WebApi/Program.cs` | Tüm katmanların bağlandığı yer; mimarinin haritası. | "Dört `Add…()` satırı dört katmanı, işlem hattı sırası güvenliği kurar." |
| 2 | `RefactorIQ.Common/Analysis/Contracts.cs` | Çekirdek ile dil modülü arasındaki sözleşme. | "Business yalnızca bu dört arayüzü bilir, Roslyn'i bilmez." |
| 3 | `RefactorIQ.WebApi/Controllers/AnalysesController.cs` | İsteğin girdiği kapı. | "Controller çevirir, karar vermez." |
| 4 | `RefactorIQ.Business/Services/CodeAnalysisService.cs` | Ana kullanım senaryosu; DI ve DIP tek sınıfta görülür. | "Yedi bağımlılığın hepsi arayüz; tek `SaveChangesAsync`." |
| 5 | `RefactorIQ.DataAccess/Interfaces/IGenericRepository.cs` ve `Concrete/GenericRepository.cs` | Generic Repository sorusunun cevabı. | "Yedi metot, kaydetme yok." |
| 6 | `RefactorIQ.DataAccess/Concrete/UnitOfWork.cs` | Transaction ve eşzamanlılık sorusunun cevabı. | "Bir operasyon = bir işlem; çakışma 409." |
| 7 | `RefactorIQ.Data/RefactorDbContext.cs` ve `Configurations/AnalysisConfiguration.cs` | EF Core ve PostgreSQL sorularının cevabı. | "Model burada, sorgu repository'de; `xmin` satır sürümü." |
| 8 | `RefactorIQ.Languages.CSharp/Analysis/CSharpCodeAnalyzer.cs` | Strateji deseni ve OCP'nin en kısa örneği. | "Dedektörleri tanımaz, yalnızca listeyi gezer." |
| 9 | `RefactorIQ.Languages.CSharp/Refactoring/RedundantBooleanComparisonRule.cs` ve `FixableRuleBase.cs` | Bir kuralın üç adımı ve arayüz–soyut sınıf farkı. | "Biçim sözdizimle, güvenlik anlamsal modelle, dönüşüm saf fonksiyonla." |
| 10 | `RefactorIQ.Languages.CSharp/Refactoring/CSharpRefactoringEngine.cs` | Güvenli refactoring'in kalbi. | "Tek tek uygula, doğrula, başarısızsa geri al, sabit noktaya kadar tekrarla." |

Vakit kalırsa sıradaki üç dosya: `RefactoringService.cs` (durum yönetimi ve geri alma), `OwnedAnalysisReader.cs` (kaynak sahipliği), `GlobalExceptionHandler.cs` (hata biçimi).

## Hocaya nasıl anlatırım?

"Hocam, herhangi bir dosyayı açtığınızda önce hangi katmanda olduğunu söylerim, çünkü katman o dosyanın neyi bilip neyi bilmediğini belirler: controller yalnızca iş arayüzlerini, servis yalnızca repository arayüzlerini ve dil sözleşmesini, repository yalnızca `DbContext`'i bilir. Sonra kurucusuna bakarım; aldığı bağımlılıkların hepsi arayüzdür ve nesneleri DI kabı verir. Her sınıfın tek bir işi var: `AnalysesController` çevirir, `CodeAnalysisService` senaryoyu sıralar, `AnalysisRepository` sorgular, `UnitOfWork` kaydeder, `CSharpRefactoringEngine` dönüştürür. Bir dedektörü ya da kuralı silersem yalnızca o kural kaybolur, başka hiçbir sınıf değişmez; bu da açık/kapalı ilkesinin koddaki kanıtıdır. Bu kuralların yalnızca belgede kalmadığını mimari testler gösterir: yasak bir başvuru eklenirse test kırılır."
