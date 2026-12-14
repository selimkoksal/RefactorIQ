# 00 — Buradan Başlayın

## Bu doküman ne işe yarar?

Sunuma iki gün kala neyi hangi sırayla yapacağınızı söyler. İki soruyu yanıtlar:

1. Uygulamayı nasıl çalıştıracağım ve sunacağım?
2. Hocanın kod sorularına hazırlanmak için neyi hangi sırada öğrenmeliyim?

Burada yeni bilgi yoktur; her adım ayrıntısının yazdığı dokümana yönlendirir.

---

## Rehber 1 — Uygulamayı nasıl çalıştıracağım ve sunacağım?

### 1.1 Bir akşam önce (yaklaşık 45 dakika)

1. Her şeyin hâlâ çalıştığını tek komutla doğrulayın. Derleme, bütün testler ve gizli bilgi taraması çalışır; sonuç `Evidence\<zaman damgası>\summary.txt` dosyasına yazılır ve son satırı `Overall: PASSED` olmalıdır.

   ```powershell
   Scripts\Test.ps1
   ```

2. Uygulamayı başlatın. Tarayıcı `http://localhost:5080` adresinde kendiliğinden açılır.

   ```powershell
   Scripts\Start.ps1
   ```

3. Demo hesaplarının parolalarını öğrenin. Parolalar hiçbir dosyada yazmaz; bu komut yalnızca konsolda gösterir.

   ```powershell
   Scripts\Setup.ps1 -ShowDemoAccounts
   ```

4. [12_DEMO_SCRIPT.md](12_DEMO_SCRIPT.md) içindeki ana demoyu baştan sona **bir kez sesli** prova edin. Sonra aynı dokümandaki üç dakikalık yedek demoyu da bir kez yapın.
5. Sunum dosyasını açın: [RefactorIQ_Sunum.pptx](RefactorIQ_Sunum.pptx). Kapak slaytına **adınızı ve numaranızı** ekleyin (bilerek boş bırakıldı). Her slaydın altındaki konuşmacı notunda ne söyleyeceğiniz ve hangi dosyayı açacağınız yazar.
6. Provada oluşan kayıtları temizlemek isterseniz (isteğe bağlı): komut önce neyi sileceğini gösterir, sonra `RESET` yazmanızı ister ve yalnızca demo hesaplarının analizlerini siler.

   ```powershell
   Scripts\ResetDemoData.ps1
   ```

### 1.2 Sunum günü, başlamadan 10 dakika önce

1. `Start.cmd` dosyasına çift tıklayın (ya da `Scripts\Start.ps1`). Betik `/health` ucu yanıt verene kadar bekler ve tarayıcıyı kendisi açar; giriş sayfası göründüyse hazırsınız.
2. `demo` hesabıyla bir kez giriş yapıp çıkın. Oturum belirteci 60 dakika geçerlidir; bu denemeyi sunuma yakın yapın.
3. Kod düzenleyicide şu beş dosyayı sekme olarak açık tutun (sıra, bir isteğin izlediği yoldur):
   - `RefactorIQ.WebApi/Program.cs`
   - `RefactorIQ.WebApi/Controllers/AnalysesController.cs`
   - `RefactorIQ.Business/Services/CodeAnalysisService.cs`
   - `RefactorIQ.DataAccess/Concrete/GenericRepository.cs`
   - `RefactorIQ.Languages.CSharp/Refactoring/RedundantBooleanComparisonRule.cs`
4. İkinci bir tarayıcı sekmesinde `http://localhost:5080/swagger` açık dursun.
5. İnternet bağlantısına ihtiyaç yoktur; uygulama tamamen yerelde çalışır.

### 1.3 Sunumun akışı (10–15 dakika)

Sunum dosyasında 17 ana slayt ve 7 yedek slayt vardır. Yedek slaytlar yalnızca soru gelirse açılır.

| Bölüm | Slaytlar | Süre | Ne yapıyorum? |
|---|---|---|---|
| Giriş | 1–4 | 2 dk | Problem, kod kokusu ve on iki kural, teknolojiler |
| Mimari ve tasarım | 5–8 | 4 dk | Katmanlar, veritabanı, repository ve DI, SOLID. **En çok soru buradan gelir; acele etmeyin.** |
| Analiz ve refactoring | 9–11 | 2,5 dk | Roslyn motoru, güvenli refactoring döngüsü, önce ve sonra |
| Güvenlik ve kanıt | 12–14 | 1,5 dk | Kimlik doğrulama, gerçek ekranlar, gerçek test sonuçları |
| Canlı demo | 15 | 4–5 dk | [12_DEMO_SCRIPT.md](12_DEMO_SCRIPT.md) |
| Kapanış | 16–17 | 1 dk | Sınırlar, sonuç |

- Canlı demo yapıyorsanız 11. ve 13. slaytları (ekran görüntüleri) hızlı geçin; aynı şeyi az sonra canlı göstereceksiniz.
- Süre 10 dakikayla sınırlanırsa: 4., 11. ve 13. slaytları atlayın ve üç dakikalık yedek demoyu kullanın.
- Canlı demo çalışmazsa: paniğe gerek yok. 11. ve 13. slaytlar ile `Documentation/screenshots/` klasöründeki 18 gerçek ekran görüntüsü aynı akışı gösterir. Sorun giderme tablosu: [16_TROUBLESHOOTING.md](16_TROUBLESHOOTING.md).

### 1.4 Sunumda asla söylemeyeceğiniz cümle

"Refactoring'den sonra kodun aynı davrandığını kanıtladım." Bu doğru değildir ve iyi bir hoca bunu hemen yakalar. Doğru cümle şudur:

> "Her düzeltmenin ön koşulu denetlenir, öncesi ve sonrası anlamsal olarak karşılaştırılır ve sonuç derleyiciyle doğrulanır. Güvenliğini doğrulayamadığım durumda düzeltmiyorum, nedenini gösteriyorum. Kullanıcının kodunu hiçbir zaman çalıştırmıyorum."

### 1.5 Sunum bittikten sonra

```powershell
Scripts\Stop.ps1
```

Yalnızca bu projenin başlattığı süreçleri ve projeye özel PostgreSQL kümesini durdurur.

---

## Rehber 2 — Hocanın kod sorularına hazırlanmak için neyi hangi sırada öğrenmeliyim?

Toplam yaklaşık 9–10 saatlik bir çalışma planıdır. Her adımda yalnızca okumayın: adı geçen dosyayı **açın** ve anlatılan satırı bulun. Hoca kodu açtığında tanıdık gelmesi gereken şey doküman değil, dosyanın kendisidir.

### Birinci gün — "Ne var, nerede duruyor?" (yaklaşık 5 saat)

| Sıra | Süre | Ne okuyorum? | Bitince şunu yapabilmeliyim |
|---|---|---|---|
| 1 | 20 dk | [01_PROJECT_OVERVIEW.md](01_PROJECT_OVERVIEW.md) | Projeyi iki dakikada anlatmak |
| 2 | 60 dk | [19_CONCEPTS.md](19_CONCEPTS.md) | Interface, DI, repository, DTO, migration gibi kavramları kendi cümlemle ve projeden bir örnekle açıklamak |
| 3 | 40 dk | [02_ARCHITECTURE.md](02_ARCHITECTURE.md) | Katmanları ve ok yönlerini kâğıda çizmek; "Business neden EF Core'u tanımıyor?" sorusunu yanıtlamak |
| 4 | 90 dk | [10_CODE_WALKTHROUGH.md](10_CODE_WALKTHROUGH.md) | "Analyze'a basınca ne oluyor?" sorusunu dosya dosya anlatmak |
| 5 | 45 dk | [04_REPOSITORY_PATTERN.md](04_REPOSITORY_PATTERN.md) · [05_DEPENDENCY_INJECTION.md](05_DEPENDENCY_INJECTION.md) | Yedi repository metodunu saymak; Scoped ile Singleton farkını projeden örnekle söylemek |
| 6 | 45 dk | [06_SOLID.md](06_SOLID.md) | Beş ilkenin her biri için bir dosya açıp göstermek |

### İkinci gün — "Neden böyle?" ve prova (yaklaşık 4,5 saat)

| Sıra | Süre | Ne okuyorum? | Bitince şunu yapabilmeliyim |
|---|---|---|---|
| 7 | 30 dk | [03_DATABASE.md](03_DATABASE.md) | Beş tabloyu ve ilişkilerini söylemek; migration'ın ne olduğunu ve nasıl eklendiğini anlatmak |
| 8 | 60 dk | [07_ROSLYN.md](07_ROSLYN.md) · [08_REFACTORING.md](08_REFACTORING.md) | "Neden Regex değil?" ve "Bu düzeltme neden yapılmadı?" sorularını yanıtlamak |
| 8b | 30 dk | [22_ADVANCED_RULES.md](22_ADVANCED_RULES.md) | Sonradan eklenen beş kuralın (RF008–RF012) ne aradığını ve ne zaman düzeltmediğini söylemek |
| 9 | 30 dk | [09_SECURITY.md](09_SECURITY.md) | Parola, JWT, rol ve sahiplik denetiminin nerede yapıldığını göstermek |
| 10 | 30 dk | [17_DESIGN_DECISIONS.md](17_DESIGN_DECISIONS.md) · [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md) · [14_TEACHER_COMPARISON.md](14_TEACHER_COMPARISON.md) | "Neden böyle yaptın?" ve "Neyi yapamıyor?" sorularına dürüst yanıt vermek |
| 11 | 90 dk | [11_EXAM_QUESTIONS.md](11_EXAM_QUESTIONS.md) | Kolay ve orta soruların kısa cevaplarını sesli söylemek; "Hoca koda işaret ederse" ve "Tuzak sorular" bölümlerini bir kez okumak |
| 12 | 30 dk | [12_DEMO_SCRIPT.md](12_DEMO_SCRIPT.md) + sunum dosyası | Demoyu ve slaytları süre tutarak bir kez baştan sona yapmak |

Bir dosyanın ne işe yaradığını unutursanız: [20_FILE_GUIDE.md](20_FILE_GUIDE.md) her dosyayı tek tek açıklar. Bir uç noktanın ne döndürdüğünü unutursanız: [15_API_REFERENCE.md](15_API_REFERENCE.md). Test sayıları için: [13_TEST_REPORT.md](13_TEST_REPORT.md).

### Zaman çok daralırsa: en az bunları bilin

1. **Katmanlar ve yön.** `Common ← Data ← DataAccess ← Business ← WebApi`; Roslyn'i yalnızca `RefactorIQ.Languages.CSharp` tanır. Bu kural `RefactorIQ.Tests/Architecture/LayerDependencyTests.cs` ile denetlenir.
2. **Bir isteğin yolu.** Controller → Business arayüzü → repository arayüzü → `IUnitOfWork.SaveChangesAsync`. Controller'da iş kuralı, repository'de `SaveChanges` yoktur.
3. **Generic repository.** `IGenericRepository<TEntity>` yedi metottur; kaydı `RefactorIQ.DataAccess` içindeki `AddDataAccess` metodunda tek satırdır: `AddScoped(typeof(IGenericRepository<>), typeof(GenericRepository<>))`.
4. **DI ömürleri.** Durum tutmayan parçalar (dedektörler, kurallar, dil sağlayıcısı) Singleton; isteğe bağlı parçalar (servisler, repository'ler, `DbContext`) Scoped.
5. **SOLID için birer örnek.** [06_SOLID.md](06_SOLID.md) içindeki beş dosya.
6. **Yeni kural ya da yeni dil nasıl eklenir?** Yeni bir sınıf ve tek bir kayıt satırı; var olan kod değişmez. Kanıtı: `RefactorIQ.Tests/Architecture/ExtensibilityTests.cs`.
7. **Güvenli refactoring.** Ön koşul denetimi → yeniden yazma → doğrulama → başarısızsa geri alma. Sonuç her zaman özgün koddan sunucuda yeniden hesaplanır.
8. **Dürüst sınır.** Davranış eşdeğerliği kanıtlanmaz; kullanıcı kodu çalıştırılmaz.

### Bilmediğiniz bir soru gelirse

Tahmin yürütmeyin. "Bundan emin değilim, koda bakarak yanıtlayayım" deyin ve ilgili dosyayı açın. [20_FILE_GUIDE.md](20_FILE_GUIDE.md) hangi dosyaya bakacağınızı söyler. Kodu açıp okuyarak yanıtlamak, ezberden yanlış söylemekten her zaman daha iyi görünür.

## Hocaya nasıl anlatırım?

"Projeyi çalıştırmak için tek komut yeterli; testlerin tamamı da tek komutla çalışıyor ve sonuçları kanıt klasörüne yazılıyor. Önce slaytlarla mimariyi ve tasarım kararlarını anlatacağım, sonra aynı akışı canlı göstereceğim, sonunda da bir isteğin kodda izlediği yolu beş dosya üzerinden takip edeceğim."
