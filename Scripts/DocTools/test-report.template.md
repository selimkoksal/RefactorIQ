# 13 — Test Raporu

## Bu doküman ne işe yarar?

Projenin testlerinin **gerçekten çalıştırılmış** son sonucunu, neyin sınandığını ve neyin sınanmadığını gösterir. Buradaki her sayı `Evidence/{{evidence}}/` klasöründeki ham çıktılardan `Scripts\GenerateDocs.ps1` betiğiyle üretilmiştir; elle yazılmış ya da tahmin edilmiş tek bir sonuç yoktur.

## 1. Son tam çalıştırma

- Komut: `Scripts\Test.ps1` (parametresiz; hiçbir adım atlanmadı)
- {{runTime}}
- Ortam: {{environment}}
- Kanıt klasörü: `Evidence/{{evidence}}/`

| Adım | Sonuç | Ayrıntı |
|---|---|---|
| Derleme (`dotnet build`, uyarılar hata sayılır) | {{step.build}} | `build.txt` |
| Birim testleri | {{step.unit}} | {{unit.passed}} geçti, {{unit.failed}} başarısız, {{unit.skipped}} atlandı |
| Bütünleşik testler (gerçek PostgreSQL) | {{step.integration}} | {{integration.passed}} geçti, {{integration.failed}} başarısız, {{integration.skipped}} atlandı |
| Mimari testleri | {{step.architecture}} | {{architecture.passed}} geçti, {{architecture.failed}} başarısız, {{architecture.skipped}} atlandı |
| Arayüz lint (`npm run lint`, EN/TR anahtar eşitliği dahil) | {{step.frontendLint}} | `frontend-lint.txt` |
| Arayüz derlemesi (`npm run build`) | {{step.frontendBuild}} | `frontend-build.txt` |
| Gizli bilgi taraması | {{step.secretScan}} | {{secretScan}} |
| Uçtan uca testler (Playwright, Chrome) | {{step.e2e}} | {{e2e.passed}} geçti, {{e2e.failed}} başarısız, {{e2e.flaky}} kararsız, {{e2e.skipped}} atlandı |

**Toplam {{total}} test çalıştı; {{totalFailed}} başarısız, atlanan yok.**

## 2. Birim testleri (`RefactorIQ.Tests/Unit`)

Veritabanı ya da HTTP kullanmaz; analiz motorunu ve iş katmanının saf parçalarını sınar.

{{unit.table}}

Beş yeni kuralın (RF008–RF012) her biri için pozitif, negatif, güvenli düzeltme, güvensiz düzeltme ve regresyon testleri vardır; `RuleInteractionTests` sekiz düzeltme kuralının aynı kaynakta birlikte çalışmasını, sonucun sabit nokta olmasını ve silme / açma düzenlemelerinin geri alınmasını sınar (anlatım: [22_ADVANCED_RULES.md](22_ADVANCED_RULES.md)).

İlk üç düzeltme kuralı (RF001–RF003) için güvenlik matrisinin her satırı (nullable, `dynamic`, kullanıcı tanımlı operatör, dönüşümler, expression tree, operatör önceliği, parantezler, yan etkiler, overload çözümleme, yorum ve boşluklar, önişlemci direktifleri, `CallerArgumentExpression`) ayrı testlerle korunur. Matrisin kendisi [08_REFACTORING.md](08_REFACTORING.md) içinde anlatılır.

## 3. Bütünleşik testler (`RefactorIQ.Tests/Integration`)

Gerçek PostgreSQL üzerinde, `refactoriq_test` veritabanında çalışır; bellek içi sahte veritabanı kullanılmaz. Test altyapısı, bağlandığı veritabanının adı `_test` ile bitmiyorsa çalışmayı reddeder.

{{integration.table}}

## 4. Mimari testleri (`RefactorIQ.Tests/Architecture`)

Katman kurallarının yalnızca klasör adı olmadığını, derlenmiş assembly'ler ve kaynak dosyalar üzerinden denetler.

{{architecture.table}}

## 5. Uçtan uca testler (`RefactorIQ.Presentation/e2e`)

Playwright, kurulu Google Chrome ile gerçek arayüzü kullanır. Testler ayrı bir API örneğine (port 5081) ve test veritabanına karşı çalışır; her çalıştırmada rastgele üretilen gizli değerler kullanılır.

{{e2e.table}}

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
| Teslim öncesi son çalıştırma | `Scripts\Test.ps1` (tamamı) | Bu rapordaki sonuç (`Evidence/{{evidence}}/`) |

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
