# 13 — Test Raporu

## Bu doküman ne işe yarar?

Projenin testlerinin **gerçekten çalıştırılmış** son sonucunu, neyin sınandığını ve neyin sınanmadığını gösterir. Buradaki her sayı `Evidence/20261214-083558/` klasöründeki ham çıktılardan `Scripts\GenerateDocs.ps1` betiğiyle üretilmiştir; elle yazılmış ya da tahmin edilmiş tek bir sonuç yoktur.

## 1. Son tam çalıştırma

- Komut: `Scripts\Test.ps1` (parametresiz; hiçbir adım atlanmadı)
- Çalıştırma zamanı: 2026-12-14 08:37:42
- Ortam: Machine culture: tr-TR | .NET SDK 10.0.405 | Node v22.19.0
- Kanıt klasörü: `Evidence/20261214-083558/`

| Adım | Sonuç | Ayrıntı |
|---|---|---|
| Derleme (`dotnet build`, uyarılar hata sayılır) | PASS | `build.txt` |
| Birim testleri | PASS | 467 geçti, 0 başarısız, 0 atlandı |
| Bütünleşik testler (gerçek PostgreSQL) | PASS | 94 geçti, 0 başarısız, 0 atlandı |
| Mimari testleri | PASS | 33 geçti, 0 başarısız, 0 atlandı |
| Arayüz lint (`npm run lint`, EN/TR anahtar eşitliği dahil) | PASS | `frontend-lint.txt` |
| Arayüz derlemesi (`npm run build`) | PASS | `frontend-build.txt` |
| Gizli bilgi taraması | PASS | 546 izlenen dosya tarandı, bulgu yok |
| Uçtan uca testler (Playwright, Chrome) | PASS | 22 geçti, 0 başarısız, 0 kararsız, 0 atlandı |

**Toplam 616 test çalıştı; 0 başarısız, atlanan yok.**

## 2. Birim testleri (`RefactorIQ.Tests/Unit`)

Veritabanı ya da HTTP kullanmaz; analiz motorunu ve iş katmanının saf parçalarını sınar.

| Test sınıfı | Geçen | Başarısız | Atlanan | Neyi sınar? |
|---|---:|---:|---:|---|
| `AnalysisMapperTests` | 2 | 0 | 0 | Bulgunun varlığa eşlenmesi; uzun açıklama ve önerilerin sütun boyuna kısaltılması |
| `AnalysisRunnerTests` | 5 | 0 | 0 | Eşzamanlılık yuvaları, süre sınırı, iptal: dolu yuvada hemen ret, iptali yok sayan işte yuvanın iş bitene kadar tutulması |
| `BehaviourComparisonTests` | 2 | 0 | 0 | Yalnız bize ait güvenilir örnek kodda, düzeltme öncesi ve sonrası davranışın tüm girdiler için karşılaştırılması (kullanıcı kodu için asla yapılmaz) |
| `CodeAnalyzerTests` | 12 | 0 | 0 | Analizcinin bütün davranışı: sözdizimi hatası, derleme hatası, bulgu sırası, İngilizce derleyici iletileri, top-level statements |
| `DeepNestingDetectorTests` | 9 | 0 | 0 | RF007 Deep Nesting: olumlu, olumsuz, sınır ve yanlış-pozitif durumları |
| `DeterminismTests` | 6 | 0 | 0 | Tekrarlanan çalıştırmalarda, yeni modül örneğinde ve farklı kayıt sırasında aynı sonuç |
| `DoubleNegationTests` | 28 | 0 | 0 | RF003 Double Negation: tespit, düzeltme ve güvenlik matrisinin her satırı |
| `LongMethodDetectorTests` | 6 | 0 | 0 | RF004 Long Method: eşik, anlamlı satır sayımı, sınır durumları |
| `LongParameterListDetectorTests` | 8 | 0 | 0 | RF005 Long Parameter List: eşik ve sınır durumları |
| `MagicNumberDetectorTests` | 19 | 0 | 0 | RF006 Magic Number: izin verilen değerler, const, enum, attribute ve varsayılan parametre istisnaları |
| `RedundantBooleanComparisonTests` | 38 | 0 | 0 | RF001 Redundant Boolean Comparison: tespit, düzeltme ve güvenlik matrisinin her satırı |
| `RedundantCastTests` | 31 | 0 | 0 | RF010 Redundant Cast: kimlik dönüşümü tespiti, overload ve struct kopyası korumaları, expression tree ve CallerArgumentExpression |
| `RedundantElseTests` | 37 | 0 | 0 | RF009 Redundant Else: kontrol akışı analiziyle tespit, satır satır açma, isim çakışması, using ömrü, yorum ve düzen korumaları |
| `RedundantIfElseTests` | 35 | 0 | 0 | RF002 Redundant If-Else: tespit, düzeltme ve güvenlik matrisinin her satırı |
| `RedundantParenthesesTests` | 39 | 0 | 0 | RF012 Redundant Parentheses: desteklenen konumlar, öncelik parantezlerinin korunması, boolean kurallarıyla sabit nokta |
| `RefactoringEngineTests` | 35 | 0 | 0 | Motor: iç içe ve örtüşen hedefler, sabit nokta, geçiş sınırı, bozuk kuralla geri alma, satır sonlarının korunması, idempotans |
| `RuleInteractionTests` | 11 | 0 | 0 | Kural etkileşimi: sekiz düzeltilebilir kuralın aynı kaynakta birlikte çalışması, determinizm, sabit nokta; silme ve açma düzenlemelerinde geri alma |
| `SampleCatalogTests` | 54 | 0 | 0 | `Samples/` altındaki on iki dosyanın beklenen bulguları ve beklenen düzeltilmiş hâlleri |
| `SourceTextTests` | 20 | 0 | 0 | Dosya adı denetimi ve normalizasyonu, SHA-256 özeti |
| `UnusedLocalVariableTests` | 47 | 0 | 0 | RF008 Unused Local Variable: kullanım analizi, yan etkili başlangıç değerleri, using bildirimi, satır ve yorum korumaları |
| `UnusedUsingDirectiveTests` | 23 | 0 | 0 | RF011 Unused Using Directive: derleyici tanısıyla tespit, tek dosya sınırı, global using, örtük using varsayımından bağımsızlık |
| **Toplam** | **467** | **0** | **0** | |

Beş yeni kuralın (RF008–RF012) her biri için pozitif, negatif, güvenli düzeltme, güvensiz düzeltme ve regresyon testleri vardır; `RuleInteractionTests` sekiz düzeltme kuralının aynı kaynakta birlikte çalışmasını, sonucun sabit nokta olmasını ve silme / açma düzenlemelerinin geri alınmasını sınar (anlatım: [22_ADVANCED_RULES.md](22_ADVANCED_RULES.md)).

İlk üç düzeltme kuralı (RF001–RF003) için güvenlik matrisinin her satırı (nullable, `dynamic`, kullanıcı tanımlı operatör, dönüşümler, expression tree, operatör önceliği, parantezler, yan etkiler, overload çözümleme, yorum ve boşluklar, önişlemci direktifleri, `CallerArgumentExpression`) ayrı testlerle korunur. Matrisin kendisi [08_REFACTORING.md](08_REFACTORING.md) içinde anlatılır.

## 3. Bütünleşik testler (`RefactorIQ.Tests/Integration`)

Gerçek PostgreSQL üzerinde, `refactoriq_test` veritabanında çalışır; bellek içi sahte veritabanı kullanılmaz. Test altyapısı, bağlandığı veritabanının adı `_test` ile bitmiyorsa çalışmayı reddeder.

| Test sınıfı | Geçen | Başarısız | Atlanan | Neyi sınar? |
|---|---:|---:|---:|---|
| `AdminAndAuditTests` | 4 | 0 | 0 | Yönetici uçları, rol denetimi ve denetim kayıtlarının sırası |
| `AnalysisApiTests` | 19 | 0 | 0 | Analiz uçları: oluşturma, okuma, listeleme, silme, indirme; boyut, NUL karakteri ve sayfalama sınırları |
| `AuthApiTests` | 18 | 0 | 0 | Kayıt, giriş, JWT doğrulaması, sahte ya da süresi dolmuş token, devre dışı hesap |
| `DatabaseRoleTests` | 5 | 0 | 0 | PostgreSQL rol yetkileri: uygulama rolü şemayı değiştiremez; roller birbirinin veritabanına bağlanamaz |
| `DatabaseSchemaTests` | 16 | 0 | 0 | Migration sonrası şema: tablolar, kısıtlar, indeksler, silme davranışları, UTC ve satır sürümü |
| `OwnershipTests` | 4 | 0 | 0 | Başka kullanıcının analizi her uçta 404 döner ve denetim kaydına yazılır |
| `PlatformTests` | 7 | 0 | 0 | Sağlık ucu, dil ve kural kataloğu, hata biçimi (ProblemDetails), güvenlik başlıkları, iç ayrıntı sızdırmayan 500 yanıtı, Swagger |
| `RefactoringApiTests` | 10 | 0 | 0 | Önizleme, uygulama, geri alma; eski sürüm ve eski önizleme için 409; eşzamanlı iki uygulama; istemcinin gönderdiği kodun kullanılmaması |
| `RepositoryTests` | 11 | 0 | 0 | Generic ve özel repository metotları, Unit of Work, transaction ve geri sarma, eşzamanlılık ve benzersizlik hatalarının çevrilmesi |
| **Toplam** | **94** | **0** | **0** | |

## 4. Mimari testleri (`RefactorIQ.Tests/Architecture`)

Katman kurallarının yalnızca klasör adı olmadığını, derlenmiş assembly'ler ve kaynak dosyalar üzerinden denetler.

| Test sınıfı | Geçen | Başarısız | Atlanan | Neyi sınar? |
|---|---:|---:|---:|---|
| `ExtensibilityTests` | 5 | 0 | 0 | Yeni dil ve yeni kural yalnız kayıtla eklenir; DI ömürleri; gerçek kapsayıcı her controller'ı kurabilir |
| `LayerDependencyTests` | 14 | 0 | 0 | Derlenmiş assembly referansları üzerinden katman kuralları; controller ve DTO kuralları; küçük generic repository |
| `SourceRuleTests` | 14 | 0 | 0 | Kaynak kod kuralları: UTC zaman, engellenmeyen async, kültürden bağımsız metin işlemleri, repository'de SaveChanges yok, yapılandırmada gizli değer yok |
| **Toplam** | **33** | **0** | **0** | |

## 5. Uçtan uca testler (`RefactorIQ.Presentation/e2e`)

Playwright, kurulu Google Chrome ile gerçek arayüzü kullanır. Testler ayrı bir API örneğine (port 5081) ve test veritabanına karşı çalışır; her çalıştırmada rastgele üretilen gizli değerler kullanılır.

| Dosya | Senaryo | Sonuç |
|---|---|---|
| `access.spec.ts` | 12a. Oturum açmamış ziyaretçi ne sayfalara ne de API'ye ulaşır | Geçti |
| `access.spec.ts` | 12b. Kullanıcı başka bir kullanıcının analizini açamaz | Geçti |
| `access.spec.ts` | 12c. Sıradan kullanıcı yönetici ekranını kullanamaz | Geçti |
| `access.spec.ts` | 12d. Çıkış yapınca sayfa unutulur: sonraki kullanıcı kendi panosunda başlar | Geçti |
| `access.spec.ts` | 13. Yönetici, reddedilen erişim denemesi dahil denetim kayıtlarını görür | Geçti |
| `analysis.spec.ts` | 4. Bir C# dosyası editöre yüklenir; başka dosya türü reddedilir | Geçti |
| `analysis.spec.ts` | 4b. UTF-8 olmayan dosya sessizce bozulmak yerine reddedilir | Geçti |
| `analysis.spec.ts` | 5-6. Kod gerçekten analiz edilir ve sorunlar listelenir | Geçti |
| `analysis.spec.ts` | 5b. Sözdizimi hatalı kaynak geçersiz olarak bildirilir; düzeltme sunulmaz | Geçti |
| `analysis.spec.ts` | 7. Önizleme farkı ve gerçek doğrulama sonuçlarını gösterir; hiçbir şey kaydetmez | Geçti |
| `analysis.spec.ts` | 8. Otomatik düzeltmeler önizlemeden uygulanır; ikinci uygulama hiçbir şeyi değiştirmez | Geçti |
| `analysis.spec.ts` | 8c. Düzeltilmiş bir analize geri dönmek yeni taslağın üzerine yazmaz | Geçti |
| `analysis.spec.ts` | 8d. Gelişmiş örnek: beş yeni kural düzeltilir, güvenli olmayan durumlar gerekçesiyle yerinde kalır | Geçti |
| `analysis.spec.ts` | 8b. Tek bir düzeltme kendi başına uygulanır | Geçti |
| `analysis.spec.ts` | 9. Uygulanan değişiklikler geri alınır | Geçti |
| `analysis.spec.ts` | 10. Düzeltilmiş kod dosya olarak indirilir | Geçti |
| `analysis.spec.ts` | 11. Önceki bir analiz geçmişte bulunur ve yeniden açılır | Geçti |
| `auth.spec.ts` | 1. Ziyaretçi kayıt olur ve sıradan kullanıcı olarak oturum açar | Geçti |
| `auth.spec.ts` | 1b. Kayıt, alınmış kullanıcı adını bildirir | Geçti |
| `auth.spec.ts` | 2. Kayıtlı kullanıcı giriş yapar; yanlış parola reddedilir | Geçti |
| `auth.spec.ts` | 3. Ana ekran gezinmeyle açılır; yeni kullanıcı için pano boştur | Geçti |
| `auth.spec.ts` | 3b. Arayüz dili Türkçeye geçer ve tercih hatırlanır | Geçti |

## 6. Neler sınanmıyor? (dürüst sınırlar)

- **Davranış eşdeğerliği kanıtı yok.** Öncesi ve sonrası davranış karşılaştırması yalnızca bize ait güvenilir örnek kodda yapılır (`BehaviourComparisonTests`). Kullanıcının kodu hiçbir koşulda çalıştırılmaz; orada iddia "ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmış" ile sınırlıdır.
- **Yük ve performans testi yok.** Eşzamanlılık sınırı ve süre sınırı birim ve bütünleşik testlerle sınanır; çok kullanıcılı yük ölçülmemiştir.
- **Tek tarayıcı.** Uçtan uca testler yalnızca Chrome ile çalışır.
- **Erişilebilirlik ve görsel regresyon testi yok.**
- **Betikler elle doğrulandı.** `Setup.ps1`, `Start.ps1`, `Stop.ps1` ve `ResetDemoData.ps1` otomatik testlerle değil, elle çalıştırılarak denendi; `Test.ps1` ise her tam çalıştırmada kendini kullanır.
- Bilinen ürün sınırlarının tamamı [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md) içindedir.

## 7. Geliştirme boyunca gerçek sonuçlar

| Aşama | Çalıştırılan | Sonuç |
|---|---|---|
| Faz 2 sonu | Birim testleri | 234 geçti, 0 başarısız |
| Faz 3 sonu | Birim / bütünleşik / mimari | 259 / 89 / 33 geçti, 0 başarısız (`Evidence/phase3-integration/`) |
| Faz 4 sonu | `Scripts\Test.ps1` (tamamı) | 259 / 89 / 33 ve 18 uçtan uca test geçti (`Evidence/20261213-080156/`) |
| Faz 5 sonu (bağımsız inceleme düzeltmelerinden sonra) | `Scripts\Test.ps1` (tamamı) | 274 / 94 / 33 ve 21 uçtan uca test geçti (`Evidence/20261213-125739/`) |
| Teslim öncesi son çalıştırma | `Scripts\Test.ps1` (tamamı) | Bu rapordaki sonuç (`Evidence/20261214-083558/`) |

Saklanmayan iki olay: ilk uçtan uca çalıştırmada bir test başarısız oldu ve gizli bilgi taraması bir bulgu verdi. İkisi de yeni yazılan denetimlerin yanlış beklentisiydi (arayüz çevrilmiş etiketi gösteriyordu; tarama deseni bir testteki `wrongPassword = ...` satırına takılıyordu). Beklentiler düzeltildi; hiçbir test silinmedi ya da gevşetilmedi. Bağımsız incelemede doğrulanan her hata düzeltildi ve bir regresyon testiyle korundu.

## 8. Testleri kendiniz çalıştırmak

```powershell
Scripts\Test.ps1
```

```powershell
dotnet test RefactorIQ.Tests --filter "Category=Unit"
```

```powershell
dotnet test RefactorIQ.Tests --filter "Category=Integration"
```

```powershell
dotnet test RefactorIQ.Tests --filter "Category=Architecture"
```

Bütünleşik ve mimari testlerin bir bölümü veritabanına bağlanır; bu yüzden projenin PostgreSQL kümesinin (port 5433) çalışıyor olması gerekir. `Scripts\Test.ps1` kümeyi kendisi başlatır. Uçtan uca testler ayrı bir API örneği ve geçici gizli değerler gerektirdiği için yalnızca `Scripts\Test.ps1` üzerinden çalıştırılır.

## 9. Kanıt klasöründe ne var?

| Dosya | İçerik |
|---|---|
| `summary.txt` | Her adımın PASS / FAIL / NOT RUN durumu ve sayıları |
| `build.txt` | Derleme çıktısı |
| `test-unit.txt`, `test-integration.txt`, `test-architecture.txt` | `dotnet test` çıktıları |
| `e2e.txt`, `e2e-report.json` | Playwright çıktısı ve makinece okunur raporu |
| `e2e-api-log.txt` | Uçtan uca testlerde çalışan API'nin günlüğü |
| `frontend-lint.txt`, `frontend-build.txt` | Arayüz denetim ve derleme çıktıları |
| `secret-scan.txt` | Gizli bilgi taramasının sonucu |

`.trx` dosyaları da aynı klasöre yazılır ama depoya eklenmez (`.gitignore`).

## Hocaya nasıl anlatırım?

"Testleri dört düzeyde yazdım. Birim testleri analiz motorunu, özellikle sekiz düzeltme kuralının güvenli ve güvensiz durumlarını sınıyor. Bütünleşik testler gerçek PostgreSQL üzerinde çalışıyor; sahte bellek içi veritabanı kullanmadım, çünkü kısıtları ve eşzamanlılığı ancak gerçek veritabanı gösterir. Mimari testleri katman kurallarını derlenmiş assembly'ler üzerinden denetliyor. Uçtan uca testler de tarayıcıda gerçek kullanıcı senaryolarını yürütüyor. Hepsi tek komutla çalışıyor ve ham çıktılar tarih damgalı bir klasöre yazılıyor; bu rapordaki sayılar o klasörden üretildi."
