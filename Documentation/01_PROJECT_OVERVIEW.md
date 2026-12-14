# 01 — Projeye Genel Bakış

## Bu doküman ne işe yarar?

RefactorIQ'nun ne olduğunu, hangi sorunu çözdüğünü, hangi teknolojilerle yazıldığını ve depodaki klasörlerin ne işe yaradığını tek sayfada özetler. Diğer dokümanlara geçmeden önce buradan başlayın; sondaki okuma sırası sizi sunuma hazırlayacak yolu gösterir.

## 1. Proje nedir?

**Konu:** *Otomatik Kod Refactoring Aracı: Kod Smell'lerini Bulup Güvenli ve Tekrarlanabilir Refactoring Önerileri Üretmek.*

RefactorIQ, kullanıcının verdiği C# kaynak kodunu **çalıştırmadan** inceleyen (statik analiz — static analysis), kod kalitesini düşüren kalıpları (kod kokusu — code smell) bulan, her bulgu için açıklamalı bir yeniden düzenleme (refactoring) önerisi üreten ve yalnızca güvenli olduğu denetlenebilen dönüşümleri kendisi uygulayan bir web uygulamasıdır. Tamamı tek bilgisayarda çalışır: tarayıcıdaki React arayüzü → ASP.NET Core Web API → PostgreSQL. İlk kurulumdan sonra internet bağlantısı gerekmez.

Analiz, Microsoft'un C# derleyici platformu **Roslyn** ile yapılır. Kod bir metin olarak değil, sözdizimi ağacı (syntax tree) ve anlam modeli (semantic model) olarak ele alınır. Bu yüzden proje bir Regex aracı, bir "bul–değiştir" aracı ya da bir yapay zekâ sohbet robotu **değildir**.

## 2. Hangi problemi çözer?

Refactoring'in tanımı, kodun dışarıdan gözlemlenen davranışını değiştirmeden iç yapısını iyileştirmektir. Elle yapıldığında iki risk vardır: gözden kaçan kokular ve "masum" görünen bir sadeleştirmenin davranışı değiştirmesi. Örneğin `x == true` ifadesini `x` yapmak, `x` bir `bool` ise zararsızdır; ama `x` bir `bool?` ise ya da `==` operatörü kullanıcı tarafından yeniden tanımlanmışsa kod artık başka bir şey yapar. Metin tabanlı araçlar bu farkı göremez.

RefactorIQ'nun bu soruna verdiği cevap üç kelimeyle özetlenir:

- **Güvenli (safe):** Bir düzeltme, ancak bütün ön koşulları anlam modeliyle doğrulanırsa uygulanır. Doğrulanamıyorsa bulgu yine raporlanır, nedeni yazılır, kod **değiştirilmez**.
- **Deterministik (deterministic):** Aynı kaynak + aynı kurallar + aynı ayarlar her zaman aynı bulguları, aynı sırayla ve aynı sonuç kodunu verir. Bulgular `(SpanStart, SpanLength, RuleId)` sırasına dizilir (`CSharpCodeAnalyzer`).
- **Tekrarlanabilir / idempotent:** Düzeltilmiş kodu yeniden düzeltmek hiçbir şeyi değiştirmez. "Tümünü uygula" sabit noktaya (fixed point) kadar çalışır (`CSharpRefactoringEngine`).

Projenin doğruluk iddiası bilinçli olarak sınırlıdır: bir dönüşüm **"ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmış"** bir dönüşümdür. Davranış eşdeğerliği *kanıtlanmış* değildir; kullanıcı kodu hiçbir zaman çalıştırılmaz ve üretim kodunda `Emit` çağrısı yoktur. Ayrıntı: [08_REFACTORING.md](08_REFACTORING.md), sınırlar: [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md).

## 3. Kullanıcı ne yapabilir?

| Adım | Ne olur | Uç nokta (endpoint) | Servis |
|---|---|---|---|
| Kayıt / giriş | Hesap açılır, JWT alınır | `POST /api/auth/register`, `POST /api/auth/login` | `AuthService` |
| Analiz | Kod yazılır, yapıştırılır, örneklerden seçilir ya da `.cs` dosyası yüklenir; bulgular editörde işaretlenir | `POST /api/analyses` | `CodeAnalysisService` |
| Önizleme (preview) | Düzeltilmiş kod hesaplanır ama **kaydedilmez**; yan yana fark (diff) ve doğrulama sonucu gösterilir | `POST /api/analyses/{id}/refactor/preview` | `RefactoringService.PreviewAsync` |
| Uygula (apply) | Seçilen bulgular ya da güvenli düzeltmelerin tümü uygulanır ve saklanır | `POST /api/analyses/{id}/refactor/apply` | `RefactoringService.ApplyAsync` |
| Geri al (undo) | Son uygulama işlemi geri alınır | `POST /api/analyses/{id}/refactor/undo` | `RefactoringService.UndoAsync` |
| İndir | Özgün ya da düzeltilmiş kod metin dosyası olarak indirilir | `GET /api/analyses/{id}/download` | `AnalysisHistoryService.GetDownloadAsync` |
| Geçmiş | Kullanıcının kendi analizleri listelenir, yeniden açılır, silinir | `GET /api/analyses`, `GET`/`DELETE /api/analyses/{id}` | `AnalysisHistoryService` |
| Kural kataloğu | Her kuralın açıklaması, tespit ölçütü, güvenlik koşulları, önce/sonra örneği | `GET /api/rules` | `RuleCatalogService` |
| Gösterge paneli | Veritabanındaki gerçek sayılardan özet | `GET /api/dashboard` | `DashboardService` |
| Denetim kaydı (yalnızca Admin) | Kim, ne zaman, ne yaptı | `GET /api/admin/logs` | `AuditLogService` |

Özgün kod (`Analysis.OriginalCode`) hiçbir zaman değiştirilmez. Önizleme, uygulama ve geri alma her seferinde bu özgün koddan sunucuda yeniden hesaplanır; istemcinin geri gönderdiği kod ya da konum bilgisine güvenilmez. Uç noktaların tamamı: [15_API_REFERENCE.md](15_API_REFERENCE.md).

![Analiz ekranı: bulgular editörde ve yan panelde](screenshots/04-analyzer-findings-en.png)

Arayüz iki dillidir (İngilizce varsayılan, Türkçe); dil değiştirici bütün menüleri, bulgu metinlerini ve hata iletilerini kapsar.

## 4. On iki kural

| Kimlik | Ad | Tespit | Otomatik düzeltme | Tek cümleyle |
|---|---|---|---|---|
| RF001 | Redundant Boolean Comparison | Evet | **Evet** | Bir `bool` ifade `true`/`false` sabitiyle karşılaştırılıyor: `x == true` → `x`, `x == false` → `!x` |
| RF002 | Redundant If-Else | Evet | **Evet** | Dalları yalnızca `return true;` / `return false;` olan if-else: koşulun kendisi (ya da değili) döndürülür |
| RF003 | Double Negation | Evet | **Evet** | Art arda iki ya da daha çok `!`: `!!x` → `x` (parantezli `!(!x)` dahil) |
| RF004 | Long Method | Evet | Hayır | Gövdesi 30'dan fazla anlamlı satır içeren metot; öneri: Extract Method |
| RF005 | Long Parameter List | Evet | Hayır | 4'ten fazla parametre; öneri: Introduce Parameter Object |
| RF006 | Magic Number | Evet | Hayır | Adı olmayan sayısal sabit (-1, 0, 1 hariç); öneri: adlandırılmış sabit |
| RF007 | Deep Nesting | Evet | Hayır | 3'ten derin iç içe koşul/döngü; öneri: erken dönüş ya da Extract Method |
| RF008 | Unused Local Variable | Evet | **Evet** | Hiç kullanılmayan yerel değişken: tanım satırı silinir (başlangıç değeri bir şey çağırıyorsa silinmez) |
| RF009 | Redundant Else | Evet | **Evet** | `if` dalı her zaman `return`/`throw` ile bitiyorsa `else` açılır, deyimler `if`'in arkasına taşınır |
| RF010 | Redundant Cast | Evet | **Evet** | İfade zaten o türdeyse cast kalkar: `(int)count` → `count` |
| RF011 | Unused Using Directive | Evet | **Evet** | Dosyada hiçbir kodun ihtiyaç duymadığı `using` satırı silinir (`global using` silinmez) |
| RF012 | Redundant Parentheses | Evet | **Evet** | Hiçbir operatörle rekabet etmeyen parantez kalkar: `return (x);` → `return x;` |

- RF001–RF003, `RefactorIQ.Languages.CSharp/Refactoring/` klasöründeki `RedundantBooleanComparisonRule`, `RedundantIfElseRule` ve `DoubleNegationRule` sınıflarıdır; hem tespit eder hem düzeltir (`IRefactoringRule`).
- RF004–RF007, `RefactorIQ.Languages.CSharp/Detectors/` klasöründeki `LongMethodDetector`, `LongParameterListDetector`, `MagicNumberDetector` ve `DeepNestingDetector` sınıflarıdır; yalnızca tespit eder ve öneri verir (`ICodeSmellDetector`).
- RF008–RF012 yine `RefactorIQ.Languages.CSharp/Refactoring/` klasöründedir: `UnusedLocalVariableRule`, `RedundantElseRule`, `RedundantCastRule`, `UnusedUsingDirectiveRule` ve `RedundantParenthesesRule`; hem tespit eder hem düzeltir. Ayrıntılı anlatım: [22_ADVANCED_RULES.md](22_ADVANCED_RULES.md).
- "Otomatik düzeltme: Evet" her bulgunun düzeltildiği anlamına gelmez: sekiz kuralın hepsi, güvenliği doğrulanamayan bulguyu gerekçesiyle raporlar ve kodu değiştirmez.
- Eşikler (30 satır, 4 parametre, 3 düzey, izinli sayılar) koda gömülü değildir; `RefactorIQ.Common/Options/AnalysisOptions.cs` içinden gelir. Bunlar açıklanabilir sezgisel değerlerdir, mutlak kalite ölçüsü değildir.

Kuralların iç işleyişi: [07_ROSLYN.md](07_ROSLYN.md) ve [08_REFACTORING.md](08_REFACTORING.md).

## 5. Teknoloji yığını

Sürümler tek yerden sabitlenir: `Directory.Packages.props` (NuGet), `global.json` (SDK), `RefactorIQ.Presentation/package.json` + `package-lock.json` (npm).

| Alan | Teknoloji | Sürüm |
|---|---|---|
| Çalışma zamanı | .NET SDK (hedef çerçeve `net10.0`) | 10.0.405 |
| Web API | ASP.NET Core Web API | .NET 10 ile gelir |
| Veri erişimi | Entity Framework Core (Code First, migration) | 10.0.16 |
| PostgreSQL sağlayıcısı | Npgsql.EntityFrameworkCore.PostgreSQL | 10.0.4 |
| Veritabanı | PostgreSQL (ayrı yerel küme, port 5433) | 18 |
| Statik analiz | Microsoft.CodeAnalysis.CSharp (Roslyn) | 5.0.0 |
| Kimlik doğrulama | Microsoft.AspNetCore.Authentication.JwtBearer | 10.0.16 |
| Parola özeti | Microsoft.Extensions.Identity.Core (`PasswordHasher<User>`) | 10.0.16 |
| API belgesi | Swashbuckle.AspNetCore (Swagger) | 10.3.1 |
| Backend testleri | xunit · Microsoft.AspNetCore.Mvc.Testing | 2.9.3 · 10.0.16 |
| Arayüz | React · TypeScript · Vite | ^19.3.1 · ~6.0.3 · ^8.4.2 |
| Yönlendirme | react-router | ^7.18.7 |
| Kod editörü | monaco-editor · @monaco-editor/react (yerelden paketlenir, CDN yok) | ^0.58.0 · ~4.7.0 |
| Çoklu dil | i18next · react-i18next | ^27.2.12 · ^18.0.3 |
| Uçtan uca test | @playwright/test | ~1.66.0 |

`package.json` sürüm aralığı verir (`^`, `~`); gerçekte kurulan kesin sürüm `package-lock.json` içindedir. Node.js 22.12 ya da üstü gerekir.

## 6. Klasör haritası

| Klasör / dosya | İçinde ne var |
|---|---|
| `RefactorIQ.Common` | Varlıklar (entity), enum'lar, DTO'lar, hata tipleri, `AnalysisOptions` ve dilden bağımsız analiz sözleşmeleri. Hiçbir pakete ya da projeye bağlı değildir |
| `RefactorIQ.Data` | `RefactorDbContext`, Fluent API yapılandırmaları, migration'lar, `DatabaseMigrator` |
| `RefactorIQ.DataAccess` | `Interfaces/` + `Concrete/`: depolar (repository) ve `IUnitOfWork` |
| `RefactorIQ.Business` | Kullanım senaryosu servisleri, `LanguageRegistry`, `AnalysisRunner`, DTO eşleyicileri |
| `RefactorIQ.Languages.CSharp` | Roslyn'e bağlı **tek** proje: bağlam, dedektörler, kurallar, motor, doğrulayıcı |
| `RefactorIQ.WebApi` | Controller'lar, JWT, hata yönetimi, Swagger ve `Program.cs` (bağımlılıkların birleştirildiği yer — composition root) |
| `RefactorIQ.Presentation` | React + TypeScript arayüzü; API ile yalnızca HTTP üzerinden konuşur |
| `RefactorIQ.Tests` | `Unit/`, `Integration/` (gerçek PostgreSQL), `Architecture/` testleri |
| `Samples/` | On üç örnek `.cs` dosyası; arayüzdeki "örnek seç" listesine gömülü kaynak olarak girer |
| `Scripts/` | `Setup.ps1`, `Start.ps1`, `Stop.ps1`, `Test.ps1`, `ResetDemoData.ps1` ve `sql/` |
| `Evidence/` | `Scripts\Test.ps1` çalıştırmalarının ham çıktıları |
| `docs/` | İngilizce mühendislik başvurusu (gereksinimler, mimari kararlar, plan) |
| `Documentation/` | Bu Türkçe doküman seti, ekran görüntüleri ve diyagramlar |

Referans yönü: `Common ← Data ← DataAccess ← Business ← WebApi` ve `Common ← Languages.CSharp ← WebApi`. Bu kural yalnızca kâğıt üzerinde değildir; `RefactorIQ.Tests/Architecture/LayerDependencyTests.cs` derlenmiş assembly'ler üzerinde denetler. Ayrıntı: [02_ARCHITECTURE.md](02_ARCHITECTURE.md), dosya dosya rehber: [20_FILE_GUIDE.md](20_FILE_GUIDE.md).

![Katmanlı mimari](diagrams/01-architecture.png)

## 7. Bilinçli olarak kapsam dışı

- **Çok dosyalı / çözüm (solution) analizi ve NuGet paketlerinin çözümlenmesi.** Her analiz tek bir C# dosyasıdır ve yalnızca yerel .NET çalışma zamanı kütüphanelerine karşı derlenir.
- **Başka programlama dilleri.** Mimari yeni bir dile izin verir (`ILanguageProvider`), ama yalnızca C# vardır; `GET /api/languages` yalnızca C# döndürür. Sahte ya da "yakında" sağlayıcı yoktur.
- **Yapay zekâ / LLM.** Hiçbir yerde kullanılmaz; sonuçlar kural tabanlı ve deterministiktir.
- **Bulut, barındırma, ücretli servis.** Uygulama yalnızca `localhost` üzerinde çalışır.
- **Kullanıcı kodunu çalıştırmak.** Doğrulama yalnızca derleyici tanılarıyla (diagnostics) yapılır.
- **RF004–RF007 için otomatik düzeltme.** Extract Method gibi dönüşümlerin güvenliği bu projenin doğrulama düzeneğiyle gösterilemez; bu kurallar yalnızca öneri verir.
- **Mikroservis, CQRS, MediatR, mesaj kuyruğu, Redis, Docker.** Gereksinim olmadığı için eklenmedi (KISS, YAGNI).

Sınırların tam ve dürüst listesi: [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md).

## 8. Nasıl çalıştırılır? (kısaca)

1. Bir kez: `Scripts\Setup.ps1` (ayrı PostgreSQL kümesini, rolleri ve gizli ayarları hazırlar).
2. Her seferinde: `Scripts\Start.ps1` ya da `Start.cmd` → `http://localhost:5080` (Swagger: `/swagger`, sağlık denetimi: `/health`).
3. Durdurmak için: `Scripts\Stop.ps1` ya da `Stop.cmd`.

Demo hesaplarının parolaları hiçbir dosyada yazmaz; `Scripts\Setup.ps1 -ShowDemoAccounts` komutu gösterir. Ayrıntılı kurulum için depo kökündeki [README.md](../README.md), sorun çıkarsa [16_TROUBLESHOOTING.md](16_TROUBLESHOOTING.md).

## 9. Okuma sırası

| Sıra | Doküman | Neden bu sırada |
|---|---|---|
| 1 | [19_CONCEPTS.md](19_CONCEPTS.md) | Kullanılan kavramların sözlüğü; önce dil oturmalı |
| 2 | [02_ARCHITECTURE.md](02_ARCHITECTURE.md) | Katmanlar ve bağımlılık yönü |
| 3 | [20_FILE_GUIDE.md](20_FILE_GUIDE.md) · [10_CODE_WALKTHROUGH.md](10_CODE_WALKTHROUGH.md) | Hangi dosya ne yapar; bir isteğin uçtan uca izi |
| 4 | [03_DATABASE.md](03_DATABASE.md) · [04_REPOSITORY_PATTERN.md](04_REPOSITORY_PATTERN.md) | Tablolar, EF Core, depolar ve Unit of Work |
| 5 | [05_DEPENDENCY_INJECTION.md](05_DEPENDENCY_INJECTION.md) · [06_SOLID.md](06_SOLID.md) | Hocanın en çok soracağı iki konu |
| 6 | [07_ROSLYN.md](07_ROSLYN.md) · [08_REFACTORING.md](08_REFACTORING.md) | Projenin özgün kısmı: analiz ve güvenli dönüşüm |
| 7 | [09_SECURITY.md](09_SECURITY.md) · [15_API_REFERENCE.md](15_API_REFERENCE.md) | Kimlik doğrulama, yetki, uç noktalar |
| 8 | [17_DESIGN_DECISIONS.md](17_DESIGN_DECISIONS.md) · [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md) · [14_TEACHER_COMPARISON.md](14_TEACHER_COMPARISON.md) | "Neden böyle yaptınız?" sorularının cevabı |
| 9 | [13_TEST_REPORT.md](13_TEST_REPORT.md) | Gerçek test sonuçları ve kanıt dosyaları |
| 10 | [11_EXAM_QUESTIONS.md](11_EXAM_QUESTIONS.md) · [12_DEMO_SCRIPT.md](12_DEMO_SCRIPT.md) | Sunumdan önceki son prova |

## Hocaya nasıl anlatırım?

"RefactorIQ, C# kodunu çalıştırmadan Roslyn ile analiz eden, on iki kod kokusunu bulan ve bunlardan sekizini güvenli biçimde kendisi düzelten yerel bir web uygulaması. Kod bir metin gibi değil, sözdizimi ağacı ve anlam modeli olarak işleniyor; bu yüzden `bool?` ya da kullanıcı tanımlı operatör gibi durumlarda araç düzeltmeyi reddedip nedenini söylüyor. Mimari katmanlı: Common, Data, DataAccess, Business ve WebApi; Roslyn'i yalnızca ayrı bir dil modülü tanıyor ve bu kural mimari testleriyle denetleniyor. Aynı girdi her zaman aynı çıktıyı veriyor ve düzeltilmiş kodu yeniden düzeltmek hiçbir şeyi değiştirmiyor. Davranışın korunduğunu *kanıtladığımızı* söylemiyoruz; söylediğimiz şey, her dönüşümün ön koşulunun denetlendiği, anlamsal olarak karşılaştırıldığı ve derleyiciyle doğrulandığıdır."
