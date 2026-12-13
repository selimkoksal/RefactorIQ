# 15 — API Başvurusu

## Bu doküman ne işe yarar?

`RefactorIQ.WebApi/Controllers` altındaki altı denetleyicinin (controller) dışarıya açtığı bütün uç noktaları (endpoint) ve `/health` adresini listeler: kim çağırabilir, ne gönderilir, ne döner, hangi hata kodları gelebilir. Alan adları `RefactorIQ.Common/Dtos` içindeki DTO'lardan, hata kodları `RefactorIQ.Common/Errors/ErrorCodes.cs` dosyasından alınmıştır. Güvenlik gerekçeleri [09_SECURITY.md](09_SECURITY.md), düzeltme motorunun iç işleyişi [08_REFACTORING.md](08_REFACTORING.md) dokümanındadır.

## 1. Genel kurallar

- **Taban adres:** `http://localhost:5080` (çalıştırma: [README](../README.md)). Etkileşimli belge: `http://localhost:5080/swagger`.
- **Kimlik:** `[AllowAnonymous]` olmayan her uç nokta `Authorization: Bearer <token>` başlığı ister. Token `POST /api/auth/login` veya `register` yanıtındaki `token` alanıdır ve 60 dakika geçerlidir. Çıkış için uç nokta yoktur; istemci token'ı siler.
- **Biçim:** İstek ve yanıt gövdeleri JSON'dur, alan adları camelCase yazılır (`SourceCode` → `sourceCode`). Enum değerleri metin olarak gelir (`"Low"`, `"Completed"`). Zamanlar UTC'dir.
- **Sahiplik:** `{id}` içeren her uç nokta yalnızca çağıranın kendi analizinde çalışır; başkasının veya var olmayan bir kimlik aynı yanıtı alır: 404 `analysis.not_found`.
- **Denetleyiciler iş mantığı içermez:** her eylem tek bir Business arayüzü metodunu çağırır (`IAuthService`, `ICodeAnalysisService`, `IAnalysisHistoryService`, `IRefactoringService`, `IRuleCatalogService`, `IDashboardService`, `IAuditLogService`).

### Uç noktaların özeti

| # | Metot | Yol | Kim çağırabilir | Denetleyici |
|---|---|---|---|---|
| 1 | POST | `/api/auth/register` | Herkes | `AuthController` |
| 2 | POST | `/api/auth/login` | Herkes | `AuthController` |
| 3 | GET | `/api/auth/me` | Oturum açmış kullanıcı | `AuthController` |
| 4 | POST | `/api/analyses` | Oturum açmış kullanıcı | `AnalysesController` |
| 5 | GET | `/api/analyses` | Oturum açmış kullanıcı (yalnızca kendi kayıtları) | `AnalysesController` |
| 6 | GET | `/api/analyses/{id}` | Analizin sahibi | `AnalysesController` |
| 7 | GET | `/api/analyses/{id}/smells` | Analizin sahibi | `AnalysesController` |
| 8 | DELETE | `/api/analyses/{id}` | Analizin sahibi | `AnalysesController` |
| 9 | GET | `/api/analyses/{id}/download` | Analizin sahibi | `AnalysesController` |
| 10 | POST | `/api/analyses/{id}/refactor/preview` | Analizin sahibi | `RefactoringController` |
| 11 | POST | `/api/analyses/{id}/refactor/apply` | Analizin sahibi | `RefactoringController` |
| 12 | POST | `/api/analyses/{id}/refactor/undo` | Analizin sahibi | `RefactoringController` |
| 13 | GET | `/api/languages` | Oturum açmış kullanıcı | `CatalogController` |
| 14 | GET | `/api/languages/{languageId}/samples` | Oturum açmış kullanıcı | `CatalogController` |
| 15 | GET | `/api/rules` | Oturum açmış kullanıcı | `CatalogController` |
| 16 | GET | `/api/dashboard` | Oturum açmış kullanıcı (yalnızca kendi verisi) | `DashboardController` |
| 17 | GET | `/api/admin/logs` | Yalnızca `Admin` rolü | `AdminLogsController` |
| 18 | GET | `/health` | Herkes | `Program.cs` (`MapHealthChecks`) |

## 2. Hata biçimi ve hata kodları

Bütün hatalar RFC 7807 ProblemDetails biçimindedir (`application/problem+json`) ve `ApiProblem` sınıfı tarafından üretilir. İki ek alan vardır: `code` (kararlı, makinenin okuyacağı kod; arayüz bunu çevirir) ve `traceId` (isteği sunucu logunda bulmak için).

```json
{
  "title": "Conflict",
  "status": 409,
  "detail": "The record was changed by another operation. Reload it and try again.",
  "code": "concurrency.conflict",
  "traceId": "<izleme kimliği>"
}
```

Alan doğrulama hatalarında (400 `validation.failed`) buna `errors` nesnesi eklenir: `{ "UserName": ["..."], "Password": ["..."] }`.

Kodların HTTP durumuna eşlenmesi tek bir yerdedir; her istisna türü bir durumu temsil eder:

`RefactorIQ.WebApi/Infrastructure/GlobalExceptionHandler.cs`
```csharp
    private static int StatusFor(AppException exception) => exception switch
    {
        RequestValidationException => StatusCodes.Status400BadRequest,
        InvalidCredentialsException or UnauthenticatedException => StatusCodes.Status401Unauthorized,
        NotFoundException => StatusCodes.Status404NotFound,
        AnalysisTimeoutException => StatusCodes.Status408RequestTimeout,
        ConflictException => StatusCodes.Status409Conflict,
        PayloadTooLargeException => StatusCodes.Status413PayloadTooLarge,
        SourceTooComplexException => StatusCodes.Status422UnprocessableEntity,
        AnalysisBusyException => StatusCodes.Status429TooManyRequests,
        _ => StatusCodes.Status500InternalServerError
    };
```

| `code` | HTTP | Anlamı |
|---|---|---|
| `validation.failed` | 400 | Gövde/sorgu biçimi hatalı, zorunlu alan eksik, JSON bozuk, `expectedVersion` eksik, kaynakta NUL karakteri |
| `language.unsupported` | 400 | İstenen dil için kayıtlı sağlayıcı yok (yalnızca `csharp` var) |
| `analysis.source_empty` | 400 | Kaynak boş. HTTP üzerinden boş gövde önce `[Required]` denetimine takılıp `validation.failed` alır; bu kod servisteki ikinci denetimdir |
| `analysis.invalid_file_name` | 400 | Dosya adı uzantısı dilin kabul ettiği listede değil veya ad çok uzun |
| `refactoring.invalid_selection` | 400 | `selected` kipinde liste boş, ya da bulgu bu analize ait değil / otomatik düzeltmesi yok |
| `auth.invalid_credentials` | 401 | Kullanıcı adı veya parola yanlış (hangisi olduğu söylenmez) |
| `auth.account_disabled` | 401 | Parola doğru ama hesap devre dışı |
| `auth.unauthenticated` | 401 | Token yok, geçersiz, süresi dolmuş veya hesabı artık kullanılamıyor |
| `auth.forbidden` | 403 | Oturum var ama rol yetmiyor |
| `analysis.not_found` | 404 | Analiz yok ya da çağırana ait değil |
| `refactoring.no_refactored_code` | 404 | İndirilmek istenen düzeltilmiş sürüm henüz yok |
| `server.not_found` | 404 | Tanımlı olmayan bir `/api/...` yolu |
| `analysis.timeout` | 408 | Analiz süre sınırını (15 sn) aştı |
| `auth.username_taken` / `auth.email_taken` | 409 | Kayıtta ad veya e-posta zaten kullanılıyor |
| `concurrency.conflict` | 409 | Kayıt, istemcinin gördüğü sürümden sonra değişmiş |
| `refactoring.stale_preview` | 409 | Onaylanan önizleme artık uygulanacak sonuçla aynı değil |
| `refactoring.unavailable` | 409 | Kaynak derlenmiyor (otomatik düzeltme kapalı) veya sonuç son doğrulamadan geçemedi |
| `refactoring.nothing_to_undo` | 409 | Geri alınacak uygulanmış düzeltme yok |
| `analysis.source_too_large` | 413 | Kaynak 200 000 karakterden veya gövde 2 MB'tan büyük |
| `analysis.too_complex` | 422 | Kaynak güvenle analiz edilemeyecek kadar derin iç içe |
| `analysis.busy` | 429 | Bütün analiz yuvaları dolu; biraz sonra tekrar denenmeli |
| `server.unexpected` | 500 | Beklenmeyen hata; ayrıntı yalnızca sunucu logundadır |

Aşağıdaki bölümlerde her uç nokta için yalnızca **kendine özgü** kodlar yazılmıştır. Token isteyen her uç nokta ayrıca 401 `auth.unauthenticated`, her uç nokta 500 `server.unexpected` döndürebilir.

## 3. Kimlik: `AuthController` (`/api/auth`)

| Uç nokta | İstek | Başarılı yanıt | Hatalar |
|---|---|---|---|
| `POST /api/auth/register` | `RegisterRequest`: `userName` (3–50; harf, rakam, `_ . -`), `email` (en çok 254), `password` (8–100) | **201** `AuthResponse` | 400 `validation.failed` · 409 `auth.username_taken`, `auth.email_taken`, `concurrency.conflict` (aynı anda iki kayıt) |
| `POST /api/auth/login` | `LoginRequest`: `userNameOrEmail`, `password` | **200** `AuthResponse` | 400 `validation.failed` · 401 `auth.invalid_credentials`, `auth.account_disabled` |
| `GET /api/auth/me` | — | **200** `UserDto` | 401 `auth.unauthenticated` (hesap silinmiş veya devre dışı) |

`AuthResponse` = `token`, `expiresAtUtc`, `user`. `UserDto` = `id`, `userName`, `email`, `role` (`"User"` veya `"Admin"`). Parola özeti hiçbir yanıtta yer almaz. Kayıt olan kullanıcı her zaman `User` rolünü alır ve yanıttaki token ile hemen oturum açmış olur.

```json
{ "token": "<token>", "expiresAtUtc": "2026-12-13T10:15:02.4718326Z",
  "user": { "id": 7, "userName": "demo", "email": "demo@refactoriq.local", "role": "User" } }
```

## 4. Analizler: `AnalysesController` (`/api/analyses`)

### 4.1 `POST /api/analyses` — kaynak kodu analiz et

İstek `CreateAnalysisRequest`: `language` (zorunlu, `GET /api/languages` içindeki `id`), `fileName` (isteğe bağlı; boşsa `Untitled.cs`), `sourceCode` (zorunlu). Kod ayrıştırılır ve incelenir, **çalıştırılmaz**.

```json
{
  "language": "csharp",
  "fileName": "Door.cs",
  "sourceCode": "public class Door\n{\n    public bool IsOpen(bool open)\n    {\n        return open == true;\n    }\n}"
}
```

Yanıt **201** `AnalysisDetailDto` (+ yeni kaydı gösteren `Location` başlığı). Aşağıdaki kimlik, süre, sürüm ve zaman değerleri örnektir; alan adları ve türleri DTO ile birebir aynıdır:

```json
{
  "id": 42,
  "fileName": "Door.cs",
  "language": "csharp",
  "status": "Completed",
  "sourceStatus": "Valid",
  "sourceHash": "<SHA-256, 64 onaltılık karakter>",
  "lineCount": 7,
  "durationMs": 38,
  "originalCode": "public class Door\n{\n    public bool IsOpen(bool open)\n    {\n        return open == true;\n    }\n}",
  "refactoredCode": null,
  "diagnostics": [],
  "smells": [
    {
      "id": 101,
      "ruleId": "RF001",
      "ruleName": "Redundant Boolean Comparison",
      "category": "Redundancy",
      "severity": "Low",
      "description": "Comparison with the boolean literal true is redundant.",
      "messageArgs": { "literal": "true" },
      "startLine": 5, "startColumn": 16, "endLine": 5, "endColumn": 28,
      "snippet": "open == true",
      "isAutoFixable": true,
      "notFixableReason": null,
      "status": "Open",
      "suggestions": [
        {
          "id": 101,
          "kind": "Automatic",
          "description": "Use the expression directly, or negate it with '!' when it is compared with false.",
          "originalSnippet": "open == true",
          "suggestedSnippet": "open",
          "appliedStatus": "Pending",
          "validationStatus": "NotValidated",
          "failureReason": null,
          "appliedAtUtc": null
        }
      ]
    }
  ],
  "appliedCount": 0,
  "followUpFixCount": 0,
  "canUndo": false,
  "version": 1187,
  "createdAtUtc": "2026-12-13T09:15:02.4718326Z",
  "updatedAtUtc": "2026-12-13T09:15:02.4718326Z"
}
```

Alanların olası değerleri (`RefactorIQ.Common/Enums/Enums.cs`): `status` = `Completed` / `InvalidSource`; `sourceStatus` = `Valid` / `SyntaxErrors` / `CompilationErrors`; `severity` = `Info` / `Low` / `Medium` / `High`; bulgu `status` = `Open` / `Fixed`; `kind` = `Automatic` / `Manual`; `appliedStatus` = `Pending` / `Applied` / `Rejected` / `Advisory`; `validationStatus` = `NotValidated` / `Passed` / `Failed` / `Unavailable`. `diagnostics` ögeleri `SourceDiagnosticDto`'dur: `code`, `message`, `level`, `line`, `column`.

İki özel durum hata **değildir**, 201 döner:
- **Sözdizimi hatalı kaynak:** `status` = `InvalidSource`, `sourceStatus` = `SyntaxErrors`, `diagnostics` dolu, `smells` boş (tahmin edilmiş bir ağaç üzerinde bulgu üretilmez).
- **Derlenmeyen kaynak:** `sourceStatus` = `CompilationErrors`; bulgular raporlanır ama hepsinde `isAutoFixable` = `false`. Normalde güvenle düzeltilebilecek bulgularda `notFixableReason` = `SourceHasCompilationErrors` olur; diğerleri kendi gerekçe kodunu korur (örneğin `ManualRefactoringRequired`).

Hatalar: 400 `validation.failed`, `language.unsupported`, `analysis.invalid_file_name` · 408 `analysis.timeout` · 413 `analysis.source_too_large` · 422 `analysis.too_complex` · 429 `analysis.busy`.

### 4.2 Okuma, silme, indirme

| Uç nokta | Sorgu parametreleri | Başarılı yanıt | Hatalar |
|---|---|---|---|
| `GET /api/analyses` | `page` (1), `pageSize` (20), `search` | **200** `PagedResult<AnalysisSummaryDto>` | 400 `validation.failed` (sayı olmayan `page`) |
| `GET /api/analyses/{id}` | — | **200** `AnalysisDetailDto` | 404 `analysis.not_found` |
| `GET /api/analyses/{id}/smells` | `severity`, `ruleId`, `autoFixable` | **200** `CodeSmellDto[]` | 404 `analysis.not_found` |
| `DELETE /api/analyses/{id}` | `version` (zorunlu) | **204**, gövde yok | 400 `validation.failed` (`version` yok) · 404 `analysis.not_found` · 409 `concurrency.conflict` |
| `GET /api/analyses/{id}/download` | `version` = `original` (varsayılan) veya `refactored` | **200** `text/plain`, ek (attachment) | 400 `validation.failed` · 404 `analysis.not_found`, `refactoring.no_refactored_code` |

- `AnalysisSummaryDto` = `id`, `fileName`, `language`, `status`, `sourceStatus`, `lineCount`, `smellCount`, `autoFixableCount`, `appliedCount`, `hasRefactoredCode`, `createdAtUtc`, `updatedAtUtc`. Liste kodun kendisini taşımaz.
- `smells` süzgeçleri birlikte kullanılabilir (`?severity=High&autoFixable=true`); tanınmayan bir `severity` değeri yok sayılır. Sonuç her zaman kaynak konumuna göre sıralıdır.
- İndirilen düzeltilmiş dosyanın adı `Door.refactored.cs` biçimindedir. Dosya düz metin eki olarak gönderilir; tarayıcı onu sayfa olarak açmaz.
- `DELETE` bulguları ve önerileri de siler (veritabanında basamaklı silme).

**Sayfalama.** `GET /api/analyses` ve `GET /api/admin/logs` aynı zarfı döndürür: `PagedResult<T>` = `items`, `page`, `pageSize`, `totalCount`. Sınır dışı değerler reddedilmez, sıkıştırılır: `page` en az 1, `pageSize` 1 ile üst sınır arasında (analizlerde 100, denetim kayıtlarında 200). Sıralama en yeni kayıt önce olacak şekildedir. `search`, dosya adında büyük/küçük harf ayırmadan parça arar (yalnızca ASCII harflerde; bkz. [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md)).

## 5. Refactoring: `RefactoringController` (`/api/analyses/{id}/refactor`)

Üç uç nokta da gövde ister. `preview` ve `apply` için `RefactorRequest`: `mode` (`"all"` veya `"selected"`), `smellIds` (yalnızca `selected` kipinde, en az bir bulgu kimliği), `expectedVersion`, `previewHash`. `undo` için `UndoRequest`: `expectedVersion`.

İstemci **kod veya konum göndermez**; sonuç sunucuda her seferinde değişmez `originalCode` üzerinden yeniden hesaplanır. `all` = güvenli bütün düzeltmeler, değişecek bir şey kalmayana kadar; `selected` = şimdiye kadar uygulananlar + seçilenler.

| Uç nokta | `expectedVersion` | Başarılı yanıt | Kendine özgü hatalar |
|---|---|---|---|
| `POST .../preview` | İsteğe bağlı | **200** `RefactoringPreviewDto`; hiçbir şey kaydedilmez | 400 `validation.failed`, `refactoring.invalid_selection` · 409 `concurrency.conflict`, `refactoring.unavailable` |
| `POST .../apply` | **Zorunlu** | **200** `RefactoringResultDto` | Yukarıdakiler + 409 `refactoring.stale_preview` |
| `POST .../undo` | **Zorunlu** | **200** `RefactoringResultDto` (son uygulama geri alınmış) | 400 `validation.failed` · 409 `concurrency.conflict`, `refactoring.nothing_to_undo` |

Üçü de 404 `analysis.not_found` ve, Roslyn yeniden çalıştığı için, 408 `analysis.timeout` ile 429 `analysis.busy` döndürebilir.

### 5.1 Önizleme örneği

İstek (`POST /api/analyses/42/refactor/preview`):

```json
{ "mode": "all", "smellIds": null, "expectedVersion": 1187, "previewHash": null }
```

Yanıt **200** `RefactoringPreviewDto`:

```json
{
  "currentCode": "public class Door\n{\n    public bool IsOpen(bool open)\n    {\n        return open == true;\n    }\n}",
  "previewCode": "public class Door\n{\n    public bool IsOpen(bool open)\n    {\n        return open;\n    }\n}",
  "changed": true,
  "fixes": [
    { "ruleId": "RF001", "smellId": 101, "line": 5, "status": "Applied",
      "reasonCode": null, "before": "open == true", "after": "open", "pass": 1 }
  ],
  "passes": 1,
  "reachedFixedPoint": true,
  "validation": {
    "syntaxValidation": "Passed",
    "compilationValidation": "Passed",
    "semanticPreconditions": "Passed",
    "diagnostics": []
  },
  "version": 1187,
  "previewHash": "<SHA-256, 64 onaltılık karakter>"
}
```

- `fixes` ögeleri `FixResultDto`'dur. `status` = `Applied` / `Rejected` / `NotApplicable`; önizlemede `Applied`, "uygulanırsa geçer" demektir. Reddedilen düzeltmede `reasonCode` dolar (örneğin `SemanticMismatch`; kodların listesi `ErrorCodes.cs` içindeki `ReasonCodes` sınıfındadır). `pass` > 1 olan ögeler sonraki turlarda ortaya çıkan düzeltmelerdir ve `smellId` değerleri `null` olur.
- `validation` yalnızca sunucunun **gerçekten çalıştırdığı** denetimleri bildirir; her aşama `Passed`, `Failed` veya `NotRun` değerini alır. Arayüz bu değerleri olduğu gibi gösterir. "Passed", davranış eşdeğerliğinin kanıtlandığı anlamına gelmez; sonuç ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmıştır.

### 5.2 Uygulama örneği

İstek (`POST /api/analyses/42/refactor/apply`) — önizlemeden gelen `version` ve `previewHash` geri gönderilir:

```json
{ "mode": "all", "smellIds": null, "expectedVersion": 1187, "previewHash": "<önizlemedeki previewHash>" }
```

Yanıt **200** `RefactoringResultDto`. `analysis` alanı, bölüm 4.1'deki `AnalysisDetailDto` ile aynı şekildedir; değişen değerler güncel durumu yansıtır:

```json
{
  "analysis": {
    "id": 42, "fileName": "Door.cs", "language": "csharp",
    "status": "Completed", "sourceStatus": "Valid",
    "sourceHash": "<SHA-256, 64 onaltılık karakter>", "lineCount": 7, "durationMs": 38,
    "originalCode": "public class Door\n{\n    public bool IsOpen(bool open)\n    {\n        return open == true;\n    }\n}",
    "refactoredCode": "public class Door\n{\n    public bool IsOpen(bool open)\n    {\n        return open;\n    }\n}",
    "diagnostics": [],
    "smells": [
      {
        "id": 101, "ruleId": "RF001", "ruleName": "Redundant Boolean Comparison",
        "category": "Redundancy", "severity": "Low",
        "description": "Comparison with the boolean literal true is redundant.",
        "messageArgs": { "literal": "true" },
        "startLine": 5, "startColumn": 16, "endLine": 5, "endColumn": 28,
        "snippet": "open == true", "isAutoFixable": true, "notFixableReason": null,
        "status": "Fixed",
        "suggestions": [
          { "id": 101, "kind": "Automatic",
            "description": "Use the expression directly, or negate it with '!' when it is compared with false.",
            "originalSnippet": "open == true", "suggestedSnippet": "open",
            "appliedStatus": "Applied", "validationStatus": "Passed",
            "failureReason": null, "appliedAtUtc": "2026-12-13T09:16:40.1150274Z" }
        ]
      }
    ],
    "appliedCount": 1, "followUpFixCount": 0, "canUndo": true, "version": 1192,
    "createdAtUtc": "2026-12-13T09:15:02.4718326Z", "updatedAtUtc": "2026-12-13T09:16:40.1150274Z"
  },
  "changed": true,
  "appliedCount": 1,
  "rejectedCount": 0,
  "fixes": [
    { "ruleId": "RF001", "smellId": 101, "line": 5, "status": "Applied",
      "reasonCode": null, "before": "open == true", "after": "open", "pass": 1 }
  ],
  "passes": 1,
  "reachedFixedPoint": true,
  "validation": {
    "syntaxValidation": "Passed", "compilationValidation": "Passed",
    "semanticPreconditions": "Passed", "diagnostics": []
  }
}
```

`originalCode` değişmez; `refactoredCode` dolar. Aynı isteği yeni sürümle bir kez daha göndermek hata değildir: `changed` = `false`, `passes` = 0 döner (ekran görüntüsü: `screenshots/07-second-apply-no-changes-en.png`).

### 5.3 `version`, `expectedVersion`, `previewHash` ve 409

Sorun: kullanıcı aynı analizi iki sekmede açar; birinde düzeltmeyi uygular, diğerindeki eski ekrandan tekrar işlem yapar. Eski ekranın isteği yeni durumu ezmemelidir. Çözüm iyimser eşzamanlılıktır (optimistic concurrency):

1. **`version` nedir?** `Analyses` satırının PostgreSQL `xmin` sistem sütunudur (`AnalysisConfiguration` içinde `IsRowVersion()`). Satır her güncellendiğinde değişir. Bir sayaç değildir; ardışık artması beklenmez, yalnızca "aynı mı?" diye karşılaştırılır.
2. **`expectedVersion`** istemcinin en son gördüğü `version` değeridir. `OwnedAnalysisReader.EnsureVersion` bunu satırdaki değerle karşılaştırır: farklıysa 409 `concurrency.conflict`; `apply`, `undo` ve `DELETE` (`?version=`) için hiç gönderilmemişse 400 `validation.failed`.
3. **İkinci güvence veritabanındadır.** Karşılaştırma ile kayıt arasına başka bir istek girerse EF Core'un `UPDATE ... WHERE xmin = ...` komutu hiçbir satırı etkilemez; `UnitOfWork.SaveChangesAsync` bunu yine 409 `concurrency.conflict` yanıtına çevirir.
4. **`previewHash`** önizlemeyi sonuca bağlar: analiz kimliği, sürüm ve üretilen kodun SHA-256 özetidir (`RefactoringService.ComputeAsync`). `apply` sonucu yeniden hesaplar; gönderilen özet tutmuyorsa (örneğin başka bir seçim önizlenip farklı bir seçim uygulanmak isteniyorsa) 409 `refactoring.stale_preview` döner. Alan isteğe bağlıdır: analiz ekranındaki doğrudan uygulama düğmeleri önizleme göstermediği için özet göndermez, yalnızca `expectedVersion` gönderir.
5. **İstemci 409 alınca** analizi yeniden yükler ve kullanıcıya haber verir (`RefactorIQ.Presentation/src/api/http.ts` içindeki `isStaleStateError`). Her başarılı `apply`/`undo` yanıtındaki `analysis.version` bir sonraki isteğin `expectedVersion` değeridir.

## 6. Katalog, pano ve yönetim

| Uç nokta | Parametre | Başarılı yanıt | Hatalar |
|---|---|---|---|
| `GET /api/languages` | — | **200** `LanguageDto[]`: `id`, `displayName`, `editorLanguageId`, `fileExtensions` | — |
| `GET /api/languages/{languageId}/samples` | yol: `languageId` | **200** `CodeSampleDto[]`: `name`, `fileName`, `content` | 400 `language.unsupported` |
| `GET /api/rules` | sorgu: `language` (isteğe bağlı) | **200** `RuleDto[]` | 400 `language.unsupported` |
| `GET /api/dashboard` | — | **200** `DashboardDto` | — |
| `GET /api/admin/logs` | `page` (1), `pageSize` (50), `action`, `userName` | **200** `PagedResult<AuditLogDto>` | 403 `auth.forbidden` |

- **Diller.** Liste, DI kapsayıcısına kayıtlı `ILanguageProvider` nesnelerinden üretilir; bugün tek öge vardır: `id` = `csharp`, `fileExtensions` = `[".cs"]`. Yer tutucu dil yoktur.
- **Kurallar.** `RuleDto` = `id`, `language`, `name`, `category`, `severity`, `description`, `rationale`, `suggestion`, `supportsAutoFix`, `detectionCriteria`, `safetyConditions`, `exampleBefore`, `exampleAfter`, `parameters`. Yedi kural döner (RF001–RF007); `supportsAutoFix` yalnızca RF001–RF003 için `true`'dur. `parameters`, kuralın eşik değerlerini taşır.
- **Pano.** `DashboardDto` = `totalAnalyses`, `totalSmells`, `autoFixableSmells`, `appliedRefactorings`, `severityDistribution` ve `ruleDistribution` (`CountByKeyDto`: `key`, `count`), `recentAnalyses` (son 5 `AnalysisSummaryDto`). Bütün sayılar çağıran kullanıcının kayıtları üzerinden veritabanı sorgusuyla hesaplanır.
- **Denetim kayıtları.** `AuditLogDto` = `id`, `createdAtUtc`, `userName`, `action`, `entityType`, `entityId`, `success`, `message`, `ipAddress`. `action` bir `AuditAction` adıdır (örneğin `LoginFailed`; liste [09_SECURITY.md](09_SECURITY.md) içinde), tanınmayan değer yok sayılır; `userName` tam eşleşme arar (büyük/küçük harf ayırmadan). `User` rolüyle çağrı 403 alır; bunu arayüz değil sunucu uygular.

### `GET /health`

Kimlik gerektirmez. Veritabanına ulaşılabiliyorsa **200** ve düz metin `Healthy` döner (`DataServiceCollectionExtensions` içindeki `AddDbContextCheck<RefactorDbContext>`). Başlatma betikleri uygulamanın hazır olduğunu bu adresle anlar.

## 7. API'yi Swagger ile denemek

![Swagger arayüzü](screenshots/17-swagger.png)

1. Uygulamayı başlatın (`Scripts\Start.ps1`) ve `http://localhost:5080/swagger` adresini açın.
2. `POST /api/auth/login` satırını açın → **Try it out** → gövdeye `userNameOrEmail` ve `password` yazın → **Execute**. Demo hesaplarının parolalarını `Scripts\Setup.ps1 -ShowDemoAccounts` gösterir.
3. Yanıttaki `token` değerini kopyalayın (tırnaklar olmadan).
4. Sayfanın üstündeki **Authorize** düğmesine basın, token'ı yapıştırın (başına `Bearer` yazmayın; şema bunu kendisi ekler) → **Authorize** → **Close**.
5. Artık kilit simgeli uç noktalar çağrılabilir. Sırayla deneyin: `POST /api/analyses` → yanıttaki `id` ve `version` ile `POST /api/analyses/{id}/refactor/preview` → `apply` → `undo`.
6. Yetkilendirmeyi görmek için: `demo` hesabının token'ı ile `GET /api/admin/logs` 403 döner; **Authorize → Logout** ile token'ı silip herhangi bir uç noktayı çağırmak 401 döner; başka bir kullanıcının analiz kimliği 404 döner.

Swagger tanımı `Program.cs` içindeki `AddSwaggerGen` ile üretilir; `bearer` güvenlik şeması bütün uç noktalara uygulanmıştır. Her eylemin üzerindeki `[ProducesResponseType]` öznitelikleri olası durum kodlarını Swagger'a bildirir.

## Hocaya nasıl anlatırım?

"API REST kurallarına göre tasarlandı: kaynak `analyses`, üzerindeki eylemler HTTP metotlarıyla ifade ediliyor ve durum kodları anlamlı — oluşturma 201, silme 204, bayat istek 409, fazla büyük girdi 413. Denetleyiciler yalnızca HTTP'yi servis çağrısına çevirir; varlıklar dışarı çıkmaz, her yanıt bir DTO'dur. Hataların tamamı tek bir işleyiciden geçer ve kararlı bir `code` taşır, böylece arayüz mesajı iki dile çevirebilir. Eşzamanlılığı `expectedVersion` ile çözdüm: istemci gördüğü sürümü geri gönderir, sürüm değişmişse sunucu 409 döner ve veri ezilmez. Düzeltme isteklerinde istemciden kod almıyorum; sonuç her zaman sunucuda özgün koddan yeniden hesaplanıyor. Hepsini Swagger'da Authorize düğmesiyle canlı gösterebilirim."
