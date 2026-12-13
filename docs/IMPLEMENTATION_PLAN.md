<!-- Approved implementation plan (revision 2, approved 2026-12-13). Written in Turkish, the language it was reviewed and approved in. Progress against it is tracked in PROJECT_STATUS.md. -->

# RefactorIQ — Uygulama Planı (Revizyon 2)

## 1. Context (Neden, ne için)

Üniversite yazılım mühendisliği dersi için iki gün içinde sunulacak **RefactorIQ** sıfırdan geliştirilecek: C# kaynak kodunu Microsoft Roslyn ile statik analiz eden, 7 code smell'i tespit eden, 3'ünü güvenli/deterministik/idempotent biçimde otomatik düzelten, tamamen yerelde çalışan full-stack web uygulaması. Hoca kaynak kodu açıp SOLID, katmanlı mimari, interface, Generic Repository, DI, EF Core ve PostgreSQL üzerinden soru soracak. Hedef "en çok özellik" değil; **çalışan, test edilmiş, sade ve savunulabilir** bir ürün + öğrencinin kodu öğrenebileceği Türkçe materyal. Çalışma dizini `C:\Users\selim\Desktop\RefactorIQ` şu an boş, git deposu değil (greenfield).

Bu revizyon, ilk plana kullanıcının istediği 9 düzenlemeyi ekler (eşleme tablosu: §12). Önceki kararların hiçbiri çıkarılmadı.

## 2. Doğrulanmış ortam ve onaylanmış kararlar

| Bileşen | Bulgu | Karar |
|---|---|---|
| .NET SDK | Yalnızca 9.0.321 (destek dışı) | **Onaylı:** `winget install Microsoft.DotNet.SDK.10` (10.0.405 LTS) — bir kez UAC |
| Node/npm | 22.19.0 / 10.9.3 | Dokunulmaz (Vite 8 için yeterli) |
| PostgreSQL | 18.4 ikilileri `C:\Program Files\PostgreSQL\18\bin` (PATH'te değil, servis yok). `C:\pgdata\18` = kullanıcının eski trust-auth kümesi | **Onaylı:** eski kümeye **kesinlikle dokunulmaz**. Aynı ikililerle yeni küme: `%LOCALAPPDATA%\RefactorIQ\pgdata`, **port 5433**, UAC'siz (ayrıntı §6) |
| pgAdmin 4 | PG18 kurulumunun içinde mevcut | `localhost:5433` kaydı dokümante edilir |
| Git, Chrome, Edge, PowerPoint, Python 3.12 | Kurulu | `git init` (main); push YOK; Playwright `channel:'chrome'` |
| Arayüz dili | — | **Onaylı:** EN (varsayılan) + TR, react-i18next, merkezi çeviri dosyaları, kalıcı tercih |
| Sunum | — | 10–15 dk → ~13 ana slayt + yedek slaytlar; 5 dk demo + kısa yedek demo |

**Sürümler** (13.12.2026'da kayıtlardan okundu; NuGet "latest" artık 11.x → 10.x açıkça pinlenir): EF Core/Design/dotnet-ef 10.0.16 · Npgsql.EFCore.PostgreSQL 10.0.4 · JwtBearer 10.0.16 · Microsoft.Extensions.Identity.Core 10.0.16 · Swashbuckle 10.3.1 · Microsoft.CodeAnalysis.CSharp 5.0.x (C# 14) · xunit 2.9.3 · Mvc.Testing 10.0.16 · vite 8.4 · react 19.3 · typescript 6.0.3 · react-router 7.18 · monaco-editor 0.58 + @monaco-editor/react 4.7 · i18next/react-i18next · lucide-react · @fontsource · @playwright/test 1.66.
**Kurulum anında doğrulama (zorunlu):** her paket gerçekten restore edilir (`dotnet restore`, `npm ci`), `dotnet list package --vulnerable` ve `npm audit` çalıştırılır; çözümlenen kesin sürümler `Directory.Packages.props`, `global.json`, `package-lock.json` ve `PROJECT_STATUS.md` içine yazılır. Erişilemeyen/uyumsuz bir pin varsa en yakın kararlı uyumlu sürüm seçilir ve gerekçesi `docs/ARCHITECTURE.md`'ye kaydedilir.

**Hocanın reposundan alınan kavramlar** (lisans yok → kod kopyalanmaz): `Interfaces/Concrete`, `IGenericRepository<T>`, açık-generic `AddScoped`, constructor injection, `AddDbContext`, entity'lerin Common'da durması. **Alınmayanlar:** Business'sız controller→repository, entity'yi API modeli yapmak, düz metin parola, 16 metotlu repository + `DeleteAll`, her metotta `SaveChanges`, BÜYÜK HARF isimler.

## 3. Mimari

```
Common ← Data ← DataAccess ← Business ← WebApi (composition root)
Common ← Languages.CSharp ←────────────── WebApi
Tests → hepsi        Presentation (npm; referans grafiğinde değil)
```

| Proje | İçerik |
|---|---|
| `RefactorIQ.Common` | `Entities/` (POCO), `Enums/`, `Dtos/`, `Errors/` (`AppException` + kararlı `Code`), `Options/AnalysisOptions`, `Analysis/` (dilden bağımsız modeller + `ILanguageProvider`, `ICodeAnalyzer`, `ICodeRefactorer`, `ICodeValidator` — hepsi `CancellationToken` alır). Paket yok. |
| `RefactorIQ.Data` | `RefactorDbContext`, `Configurations/` (Fluent API), `Migrations/`, design-time factory, `DatabaseMigrator`, `AddRefactorIqData()` |
| `RefactorIQ.DataAccess` | `Interfaces/` + `Concrete/`: ince `IGenericRepository<T>` (7 metot), `IUserRepository`, `IAnalysisRepository`, `ICodeSmellRepository`, `IRefactoringSuggestionRepository`, `IAuditLogRepository`, `IUnitOfWork` (EF eşzamanlılık/benzersizlik hatalarını Common istisnalarına çevirir) |
| `RefactorIQ.Business` | `ILanguageRegistry`, `ITokenService`, `ICurrentUser`; `CodeAnalysisService`, `RefactoringService`, `AnalysisHistoryService`, `AuthService`, `DashboardService`, `RuleCatalogService`, `AuditLogService`; DTO eşleyiciler |
| `RefactorIQ.Languages.CSharp` | **Roslyn'e referans veren tek assembly.** `CSharpLanguageProvider`, `CSharpAnalysisContext(+Factory)`, `ICodeSmellDetector` + 7 detector (Strategy), `IRefactoringRule` + 3 kural, `CSharpRefactoringEngine`, `SemanticSafetyVerifier`, `CSharpCodeValidator`, `AddCSharpLanguage()` |
| `RefactorIQ.WebApi` | Controllers, `JwtTokenService`, `HttpCurrentUser`, `GlobalExceptionHandler` (ProblemDetails + `code`), eşzamanlılık sınırlayıcı, Swagger, CORS, `Program.cs`; demo modunda build edilmiş SPA'yı sunar |
| `RefactorIQ.Presentation` | React + TS + Vite (§7) |
| `RefactorIQ.Tests` | `Unit/`, `Integration/`, `Architecture/` (xunit Trait) |

Gerekçeli sapmalar: (1) Ayrı `Languages.CSharp` projesi — "çekirdek Roslyn'e bağımlı değil" iddiasını assembly düzeyinde kanıtlar; yeni dil = 1 proje + 1 kayıt satırı; dil seçimi `LanguageRegistry(IEnumerable<ILanguageProvider>)` sözlüğüyle, switch/if yok. (2) Entity'ler Common'da (hocanın örneği gibi) → Business EF Core'a ihtiyaç duymaz; mimari testlerle güvence. (3) Auth: kullanım senaryosu Business'ta, JWT üretimi WebApi'de, kullanıcı/log saklama DataAccess'te.
**DI ömürleri:** durumsuz detector/kural/provider/registry/referans önbelleği = Singleton; servis, repository, UoW, DbContext = Scoped; `ValidateScopes` + `ValidateOnBuild` açık.

## 4. Analiz ve güvenli refactoring motoru

**Derleme bağlamı:** `CSharpAnalysisContextFactory.Create(source, ct)` → tek parse (`LanguageVersion.CSharp14`), `CSharpCompilation` (referanslar yerel .NET'ten, önbellekli), `SemanticModel`. Yalnızca `GetDiagnostics()` — **üretim kodunda `Emit` yok, kullanıcı kodu hiçbir koşulda çalıştırılmaz.** Mesajlar `InvariantCulture` (makine tr-TR).

**Politika:** sözdizimi hatası → `InvalidSource` + tanılar, tespit yok. Taban derleme hatası → tespit çalışır, otomatik düzeltme kapalı (`ValidationStatus=Unavailable`). Kalıba uyan ama **güvenliği doğrulanamayan** her durum (aşağıdaki liste) **raporlanır, gerekçeli öneri sunulur, otomatik düzeltilmez** (`IsAutoFixable=false`, `NotFixableReason`). Derleme başarısı davranış eşdeğerliğinin kanıtı sayılmaz; iddia dili "ön koşulu denetlenmiş, anlamsal bağlaması karşılaştırılmış ve derleyiciyle doğrulanmış" ile sınırlıdır.

**Kurallar:** RF001 `e == true | true == e | e != false | e == false | …` → `e` / `Negate(e)` · RF002 `if (c) return true; else return false;` (blok/tek satır, iki sıra) → `return c;` / `return Negate(c);` · RF003 `!` zinciri (parantezler dahil, n≥2) → operand / `!operand` · RF004 Long Method (>30 anlamlı satır) · RF005 Long Parameter List (>4) · RF006 Magic Number (0/1/-1, const, enum, attribute, varsayılan parametre, tam başlatıcı hariç) · RF007 Deep Nesting (>3). RF004–007 yalnız tespit + öneri. Eşikler `AnalysisOptions`.

**RF001–RF003 anlamsal güvenlik matrisi** (her satır bağımsız değerlendirilir ve her kural için ayrı regresyon testi yazılır):

| Durum | Denetim | Sonuç |
|---|---|---|
| Nullable (`bool?`) | Operand `Type` tam olarak `System.Boolean` değil | Raporla + gerekçe, düzeltme yok |
| `dynamic` | `TypeKind.Dynamic` / dinamik bağlama | Düzeltme yok |
| Kullanıcı tanımlı operatör (`==`, `!=`, `!`, `true/false`) | Operatör sembolü `MethodKind.BuiltinOperator` değil | Düzeltme yok |
| Örtük/açık dönüşüm | `GetConversion` kimlik dönüşümü değil; `Type ≠ ConvertedType` | Düzeltme yok (açık `(bool)x` cast'i operandın parçası olarak korunur) |
| Expression tree / sorgu ifadesi | Çevreleyen lambda `Expression<T>`'ye dönüşüyor | Düzeltme yok |
| Operatör önceliği | `Negate` birincil olmayan ifadeyi parantezler; sonuç `Parse(text).IsEquivalentTo(root)` gidiş-dönüş kontrolünden geçer | Yapı bozulursa geri al |
| Parantezli ifadeler | Literal/operand tespiti parantezleri soyar; operandın kendi parantezleri aynen korunur | Test edilir |
| Yan etkiler | Yeniden yazılan bölgedeki çağrı/atama/artırma/`await`/nesne oluşturma sembollerinin **sıralı listesi** önce ve sonra aynı olmalı (hiçbir şey silinmez, çoğalmaz, yer değiştirmez) | Fark varsa geri al |
| Overload çözümleme | Korunan operanddaki ve çevreleyen çağrıdaki tüm semboller (imza metni) önce/sonra aynı | Fark varsa geri al |
| Trivia ve yorumlar | Dış trivia aynen taşınır; span içinde yorum varsa | Düzeltme yok |
| Preprocessor direktifleri | Span içinde direktif/devre dışı metin | Düzeltme yok |
| `CallerArgumentExpression` | İfade, hedef parametresi `[CallerArgumentExpression]` ile izlenen bir argümanın içindeyse (kaynak metni gözlemlenebilir) | Düzeltme yok |

`SemanticSafetyVerifier`: her dönüşümden **önce** operandın tip, dönüşüm ve sembol bilgisini kaydeder; **sonra** taze `SemanticModel` üzerinde annotation ile aynı düğümü bulup karşılaştırır. Yalnız test projesinde, bize ait güvenilir fixture'lar için önce/sonra davranış karşılaştırma testleri de koşulur (kullanıcı kodu için asla).

**Motor algoritması:** (1) bağlam oluştur, hata varsa değişmeden dön; (2) güvenli adayları `(SpanStart, SpanLength, RuleId)` sırasıyla bul; (3) hedef düğümleri `SyntaxAnnotation` ile işaretle, içten dışa tek tek uygula — her adımda ön koşulları taze `SemanticModel` ile yeniden değerlendir → yeniden yaz → doğrula (sözdizimi + gidiş-dönüş + anlamsal karşılaştırma + yeni derleme hatası yok) → başarısızsa o adımı geri al, gerekçeyi kaydet; (4) "tümü" modunda sabit noktaya kadar tekrarla (`MaxFixedPointPasses=10`, aşılırsa kontrollü sonuç). Formatter/`NormalizeWhitespace` kullanılmaz; CRLF/LF korunur.

**Kaynak koruması (güvenilmeyen girdi):**
- En büyük kaynak boyutu (`MaxSourceLength=200 000` karakter) + Kestrel istek gövdesi limiti → 413.
- Analiz zaman aşımı (`AnalysisTimeoutSeconds=15`): istek `CancellationToken`'ına bağlı `CancelAfter`; token controller → servis → provider → Roslyn (`ParseText`, `GetDiagnostics`, walker'lar) boyunca taşınır → 408/`analysis.timeout`.
- Eşzamanlılık sınırı: analiz/refactoring uçlarında ASP.NET Core yerleşik concurrency limiter (kuyruk sınırlı) → 429/`analysis.busy`.
- Aşırı karmaşık kod: özyinelemesiz en büyük sözdizimi derinliği kontrolü (`MaxSyntaxDepth`), bulgu sayısı üst sınırı, `InsufficientExecutionStackException` yakalanır → 422/`analysis.too_complex`; süreç çökmez.
- Sabit nokta iterasyon sınırı (yukarıda).

## 5. İş akışı ve eşzamanlı işlem güvenliği

Durum = değişmez `OriginalCode` + uygulanmış öneri kümesi. Preview = hesapla, kaydetme. Apply = sunucuda **her zaman `OriginalCode`'dan** yeniden hesapla, `ICodeValidator` ile bağımsız doğrula, tek transaction'da `RefactoredCode` + durumlar + `AppliedBatch`. İkinci "apply all" → `changed=false`. Undo = son batch geri alınır, kalan kümeden yeniden hesaplanır.

- **Optimistic concurrency:** `Analyses` satırında PostgreSQL `xmin` tabanlı EF Core satır sürümü (`IsRowVersion`). `AnalysisDetailDto.version` istemciye döner.
- **Apply / Undo / Delete** isteği `expectedVersion` taşır (zorunlu). Sürüm eskiyse veya kaydetme sırasında `DbUpdateConcurrencyException` oluşursa → **409 `concurrency.conflict`**, hiçbir şey yazılmaz; istemci kaydı yeniden yükler.
- **Preview → Apply tutarlılığı:** preview yanıtı `version` + `previewHash` (SHA-256) döner; apply bunları gönderir, sunucu yeniden hesaplar; sürüm veya hash uyuşmazsa → 409 `refactoring.stale_preview`.
- Her mutasyon `Analysis` satırını da günceller (sürüm kontrolü çocuk satır değişikliklerini kapsar). Silinmiş kayda apply/undo → 404.
- Testler: paralel iki apply (biri 200, biri 409), apply sırasında delete, eski sürümle undo, eski preview ile apply.

## 6. Veritabanı ve PostgreSQL güvenliği

**Tablolar** (int identity, enum → string, UTC `timestamptz`): `Users` (normalize kullanıcı adı/e-posta unique) → `Analyses` (`Language`, `OriginalCode`, `RefactoredCode?`, `SourceHash`, `Status`, `DiagnosticsJson jsonb`, `CurrentBatch`, `CleanupApplied`, satır sürümü; Restrict) → `CodeSmells` (konum + span, `Message`, `MessageArgsJson jsonb`, `IsAutoFixable`, `NotFixableReason`, `Status`; Cascade; unique `(AnalysisId, RuleId, SpanStart, SpanLength)`) → `RefactoringSuggestions` (`Kind`, snippet'ler, `Status`, `ValidationStatus`, `RejectionReason`, `AppliedBatch`, `AppliedAtUtc`; Cascade); `AuditLogs` (`UserId?` SetNull). Dil başına tablo yok.

**Küme güvenliği:**
- `C:\pgdata\18` ve port 5432'ye hiçbir script dokunmaz (script'ler veri dizini yolunu ve portu doğrular).
- `listen_addresses='localhost'`; `pg_hba.conf` yalnız `127.0.0.1/32` ve `::1/128`, yöntem `scram-sha-256`; `initdb -A scram-sha-256`.
- **Roller ayrılır:** `refactoriq_migrator` (şema sahibi, yalnız migration; süper kullanıcı değil) · `refactoriq_app` (yalnız SELECT/INSERT/UPDATE/DELETE + sequence kullanımı; DDL yok; çalışan uygulama bununla bağlanır) · `refactoriq_test` (yalnız `refactoriq_test` veritabanının sahibi). `REVOKE CONNECT … FROM PUBLIC` ile test rolü ana veritabanına, uygulama rolleri test veritabanına **bağlanamaz**.
- Migration: `Start.ps1`/`Setup.ps1`, API'yi `--migrate` kipinde migrator bağlantısıyla çalıştırır ve çıkar; normal çalışmada uygulama yalnız "bekleyen migration var mı" diye kontrol eder, varsa açık mesajla durur.
- Sırlar: rastgele parolalar ve JWT anahtarı `Setup.ps1` ile üretilip yalnız .NET User Secrets'a yazılır; depoda yalnız yer tutuculu `appsettings.json` + örnek dosya; `.gitignore` + `Test.ps1` içinde izlenen dosyalarda sır taraması (`Password=`, anahtar kalıpları).
- **Yanlış veritabanı koruması:** test fixture'ı `current_database()` adı `_test` ile bitmiyorsa çalışmayı reddeder; `ResetDemoData.ps1` yalnız `refactoriq` adını kabul eder, onay ister ve **yalnız demo hesaplarına ait** analiz/log kayıtlarını siler (TRUNCATE yok).

## 7. Güvenlik, API, frontend

**Güvenlik:** `PasswordHasher<User>`; JWT (HS256, issuer/audience/lifetime/key, 60 dk; logout = istemcide token silme, öyle belgelenir); `[Authorize(Roles="Admin")]`; sahiplik kontrolü Business'ta — başkasının kaydı 404 + audit; yalnız `.cs`, dosya adı temizliği; loglarda parola/hash/token/kaynak kod yok; audit kaydı kendi kısa ömürlü context'iyle yazılır.

**Endpoint'ler:** `POST /api/auth/register|login`, `GET /api/auth/me`, `GET /api/languages` (yalnız C#), `GET /api/languages/{id}/samples`, `GET /api/rules`, `POST|GET /api/analyses`, `GET|DELETE /api/analyses/{id}`, `GET …/smells`, `POST …/refactor/preview|apply|undo`, `GET …/download`, `GET /api/dashboard`, `GET /api/admin/logs`, `GET /health`. ProblemDetails + kararlı `code`; 200/201/204/400/401/403/404/408/409/413/422/429/500.

**i18n sözleşmesi:** backend dilden bağımsız (bulgu = `RuleId` + İngilizce `Message` + argümanlar); frontend `rules.<RuleId>.*`, `errors.<code>`, `reasons.<ReasonCode>` ile çevirir, yoksa backend metnine düşer; EN/TR anahtar eşitliği lint'te denetlenir.

**Frontend** (`src/`): `app/`, `api/` (`http.ts`, `types.ts`), `auth/`, `i18n/locales/{en,tr}/*.json`, `components/{layout,ui,editor}`, `pages/` (Login, Register, Dashboard, Analyzer, RefactorPreview, History, RuleCatalog, AdminLogs), `styles/tokens.css`. Koyu tema, CSS değişkenleri; Redux/Tailwind/grafik kütüphanesi yok. Monaco yerel paketten; editör dili backend'in `editorLanguageId` alanından. 409 yanıtlarında "kayıt değişti, yenile" bildirimi. Tüm butonlar gerçek endpoint'e bağlı.

## 8. Testler (hedef ≈130; öncelik sayı değil kalite)

- **Unit:** her kural/detector için pozitif, negatif, sınır, yanlış-pozitif; §4 matrisindeki 12 durumun her biri RF001/RF002/RF003 için; motor (iç içe/örtüşen hedefler, sabit nokta, iterasyon sınırı, bozuk sahte kural ile rollback, CRLF/LF altın dosyalar); determinizm (5 çalıştırma + tr-TR); idempotence (`R(R(x)) == R(x)` tüm örnekler + çözümün kendi `.cs` dosyaları); zaman aşımı/iptal, boyut ve karmaşıklık sınırları; güvenilir fixture'larda önce/sonra davranış karşılaştırması.
- **Architecture:** Business'ta EF/Npgsql/Roslyn/AspNetCore referansı yok; yalnız `Languages.CSharp` Roslyn görür; `FakeLanguageProvider` uçtan uca takılır; sahte detector servis değişmeden kaydolur; desteklenmeyen dil reddedilir; DI konteyneri doğrulanır.
- **Integration (gerçek PostgreSQL, `refactoriq_test`):** sıfırdan migrate, kısıtlar, ilişkiler, UTC, generic repository, transaction; auth/JWT/sahiplik; analiz/refactoring/geçmiş/admin/audit uçları; **eşzamanlılık (409) senaryoları**; rol yetkileri (app rolü DDL yapamaz, test rolü ana DB'ye bağlanamaz). EF InMemory kullanılmaz.
- **E2E (Playwright, Chrome):** istenen 13 senaryo.
- **Kural:** çalıştırılmamış/başarısız test başarılı raporlanmaz; test geçsin diye senaryo silinmez; gerçek PASS/FAIL/SKIP sayıları `Evidence/<zaman>/` altında ve `PROJECT_STATUS.md`'de.

## 9. Script'ler (PowerShell 5.1)

`Setup.ps1` (idempotent: araç kontrolü, küme, roller, 2 DB, user-secrets, restore) · `Start.ps1 [-Dev]` (kümeyi başlat, `--migrate`, SPA build, API `http://localhost:5080`, `/health` bekle, tarayıcıyı aç) · `Stop.ps1` (yalnız kendi PID'lerimiz + kendi kümemiz) · `Test.ps1` (build + tüm testler + lint + sır taraması → Evidence) · `ResetDemoData.ps1` (§6 korumaları).

## 10. Uygulama sırası

Her fazın sonunda **kapı:** ilgili build + testler çalıştırılır, hata varsa bir sonraki faza geçilmez; `PROJECT_STATUS.md` güncellenir (tamamlanan/kalan işler, mevcut faz, mimari kararlar, bilinen sorunlar, teknik riskler, **gerçek** test sonuçları, sonraki adımlar); mimari karar değiştiyse `CLAUDE.md` ve `docs/ARCHITECTURE.md` güncellenir; açıklayıcı commit atılır.

| Faz | İş | Yöntem |
|---|---|---|
| **0.1 Kalıcı bağlam (uygulama kodundan ÖNCE)** | `git init` + `.gitignore`; **`CLAUDE.md`** (İngilizce, özlü, uygulanabilir: objectives & scope, tech stack, architectural boundaries & dependency rules, SOLID/DRY/KISS/YAGNI, coding & naming conventions, language-agnostic architecture, Roslyn analysis & refactoring requirements, refactoring safety, security standards, database & migration rules, frontend & i18n standards, testing requirements, git workflow, documentation requirements, prohibited practices, Definition of Done; sır içermez; ayrıntı için aşağıdaki dosyalara referans verir); `docs/REQUIREMENTS.md` (ayrıntılı gereksinimler), `docs/ARCHITECTURE.md` (mimari kararlar + Mermaid component/sequence diyagramları, yeni dil/kural ekleme, AI entegrasyonunun olası yeri, sınırlar), `docs/IMPLEMENTATION_PLAN.md` (bu plan); **`PROJECT_STATUS.md`**. İlk commit. | Tek başıma |
| 0.2 Araç zinciri | .NET 10 kurulumu (UAC), çözüm iskeleti + pinler + sürüm doğrulaması, `Setup.ps1` + küme + roller; 3 spike: Roslyn derleme, EF migration 5433'te, Vite+Monaco Kestrel'den | Tek başıma |
| 1 Motor (öncelik: ana akış) | Sözleşmeler, bağlam, validator, RF001→RF003→RF002 (her biri güvenlik matrisi testleriyle), `SemanticSafetyVerifier`, motor + sabit nokta + kaynak korumaları, RF004–007, `Samples/` | Tek başıma |
| 2 Dikey kesit | Entity/konfigürasyon/migration, repository + UoW + eşzamanlılık, Business servisleri, WebApi (JWT, hata yakalayıcı, limiter, controller'lar, seed); uçtan uca analyze→preview→apply→undo çalışır; DTO ve `api/types.ts` dondurulur | Tek başıma |
| 3 Paralel yayılım | Frontend temeli → sayfalar; integration + architecture testleri | Workflow: dosya sahipliği ayrılmış ajanlar; `.csproj`/`package.json`/`Program.cs` yalnız ana oturumda |
| 4 E2E + script'ler | 13 Playwright senaryosu, Start/Stop/Test/Reset, tarayıcıda gerçek kullanım doğrulaması, ilk tam Evidence | Tek başıma |
| **5 Bağımsız son inceleme** | 7 uzman inceleme ajanı, her biri yalnız kendi alanı: (1) mimari & SOLID, (2) Roslyn anlamsal doğruluk, (3) güvenlik, (4) veritabanı & veri tutarlılığı, (5) frontend kullanılabilirlik, (6) test kalitesi, (7) akademik gereksinimler (ders notları + Definition of Done). Her bulgu ayrı bir şüpheci ajanla **doğrulanır**; doğrulananlar düzeltilir; ilgili testler yeniden çalıştırılır | Workflow: incele → çürütmeye çalış → düzelt → yeniden test |
| 6 Teslim | README; `Documentation/` altında 18 Türkçe akademik doküman (kod turu, SOLID, ≥50 soru-cevap, demo senaryosu, test raporu…); diyagramlar (+SVG); .pptx (konuşmacı notlu, PowerPoint'te açılarak doğrulanır); son Evidence; nihai Türkçe teslim raporu | Workflow (dokümanlar gerçek koddan) + pptx skill |

`docs/` = İngilizce, kalıcı mühendislik referansı (CLAUDE.md'nin atıf yaptığı); `Documentation/` = Türkçe akademik/öğrenme materyali. İkisi birbirini tekrar etmez, referans verir.

**Süre daralırsa ilk kesilecekler:** `-Dev` modu, admin log filtreleri, diyagram PNG dışa aktarımı; RF008–010'a hiç başlanmaz. **Asla kesilmeyecekler:** analyze→preview→apply→undo ana akışı, adım başı doğrulama + rollback, anlamsal güvenlik matrisi testleri, determinizm/idempotence, sahiplik ve eşzamanlılık kontrolü, mimari testler, tek komutla `Start.ps1`.

**Sizden beklenen:** .NET 10 kurulumunda UAC penceresini onaylamak. Başka yönetici izni, ücretli servis veya dış API yok.

## 11. Doğrulama (uçtan uca)

1. `Scripts/Setup.ps1` temiz ortamda biter; `psql -p 5433` ile tablolar görünür; `refactoriq_app` ile `CREATE TABLE` reddedilir; `C:\pgdata\18` değişmemiştir.
2. `dotnet build` (uyarı = hata), `npm run lint`, `npm run build` başarılı.
3. `Scripts/Test.ps1`: unit + architecture + integration + Playwright; gerçek sayılar `Evidence/` ve `PROJECT_STATUS.md`'de.
4. `Scripts/Start.ps1` → tarayıcıda demo akışı: giriş → `CombinedSmellsExample.cs` → Analyze → bulgular/satıra git → Preview (diff + gerçek doğrulama sonuçları) → Apply all → ikinci Apply (değişiklik yok) → Undo → Download → History → Admin Logs → Swagger; `UnsafeRefactoringExample.cs` ile reddedilen düzeltmeler ve gerekçeleri; iki sekmede eşzamanlı apply → biri 409; EN/TR geçişi; konsolda hata yok.
5. İnternet kapalıyken arayüz ve analiz çalışır (CDN isteği yok).
6. `Scripts/Stop.ps1` yalnız kendi süreçlerini durdurur.
7. Definition of Done listesi madde madde gerçek duruma göre işaretlenir.

## 12. İstenen düzenlemelerin plandaki karşılığı

| # | Düzenleme | Bölüm |
|---|---|---|
| 1 | CLAUDE.md geliştirmeden önce + `docs/` dosyaları | §10 Faz 0.1 |
| 2 | PROJECT_STATUS.md ve faz sonu güncelleme | §10 kapı kuralı |
| 3 | Refactoring anlamsal güvenliği (12 durum, önce/sonra karşılaştırma) | §4 matris + §8 |
| 4 | Kaynak koruması | §4 "Kaynak koruması" |
| 5 | Eşzamanlı işlem güvenliği, 409, preview/apply tutarlılığı | §5 |
| 6 | PostgreSQL güvenliği, rol ayrımı, yanlış-DB koruması | §6 |
| 7 | Test kalitesi, faz sonu build/test, ana akış önceliği | §8, §10 |
| 8 | Yedi alanlı bağımsız son inceleme | §10 Faz 5 |
| 9 | Kararların korunması + sürümlerin kurulumda doğrulanması | §2 |
