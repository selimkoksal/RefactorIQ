# 07 — Roslyn ile Kod Analizi

## Bu doküman ne işe yarar?

RefactorIQ'nun C# kodunu nasıl "okuduğunu" anlatır: Roslyn'in temel kavramlarını, bir analiz isteğinin `RefactorIQ.Languages.CSharp` projesi içinde izlediği yolu ve ilk yedi dedektörün (RF001–RF007) tam olarak neyi raporlayıp neyi bilerek raporlamadığını. Sonradan eklenen beş kural (RF008–RF012) ve kullandıkları Roslyn mekanizmaları (kontrol akışı analizi, tür ve dönüşüm bilgisi, derleyici tanısı CS8019) [22_ADVANCED_RULES.md](22_ADVANCED_RULES.md) içindedir. Otomatik düzeltmelerin nasıl güvenli hâle getirildiği ayrı bir konudur ve [08_REFACTORING.md](08_REFACTORING.md) içinde anlatılır.

Bu projedeki Roslyn kodunun tamamı tek bir projededir: `RefactorIQ.Languages.CSharp`. Diğer katmanların Roslyn'i hiç tanımaması bir mimari kararıdır; gerekçesi [02_ARCHITECTURE.md](02_ARCHITECTURE.md) ve [17_DESIGN_DECISIONS.md](17_DESIGN_DECISIONS.md) içindedir.

---

## 1. Roslyn nedir?

Roslyn, Microsoft'un C# derleyicisinin kendisidir (.NET Compiler Platform). Eski derleyiciler bir "kara kutu" idi: kaynak kod girer, `.dll` çıkardı. Roslyn ise derleyicinin ara ürünlerini — ayrıştırılmış ağacı, tür bilgisini, hata listesini — bir kütüphane (API) olarak dışarı açar. Visual Studio'nun kodun altını çizmesi, "ampul" önerileri ve yeniden adlandırma özelliği aynı kütüphaneyi kullanır.

Bizim için anlamı şudur: kullanıcının kodunu **metin olarak değil, derleyicinin gördüğü hâliyle** inceleyebiliriz. "Bu `==` gerçekten iki `bool` değerini mi karşılaştırıyor?" sorusunu tahmin etmeyiz, derleyiciye sorarız.

Önemli sınır: Roslyn'in yalnızca **ön yüzünü** (ayrıştırma + anlamsal çözümleme + tanılama) kullanıyoruz. Kullanıcı kodu hiçbir zaman çalıştırılabilir bir derlemeye dönüştürülmez (`Emit` çağrılmaz) ve hiçbir zaman çalıştırılmaz. Bunu `RefactorIQ.Tests/Architecture/SourceRuleTests.cs` içindeki `Production_code_never_executes_or_emits_code` testi kaynak metni tarayarak denetler.

---

## 2. Temel kavramlar

Aşağıdaki küçük örnekler kavramı göstermek için yazılmıştır; her birinin altında projede gerçekten nerede kullanıldığı belirtilir.

### 2.1 Sözdizimi ağacı (Syntax Tree)

Kaynak metnin ağaç biçimindeki, **hiçbir karakteri kaybetmeyen** gösterimidir. `return flag == true;` satırı kabaca şu ağaca dönüşür:

```text
ReturnStatementSyntax
├─ return                     (belirteç: ReturnKeyword)
├─ BinaryExpressionSyntax     (tür: EqualsExpression)
│   ├─ IdentifierNameSyntax   flag
│   ├─ ==                     (belirteç: EqualsEqualsToken)
│   └─ LiteralExpressionSyntax (tür: TrueLiteralExpression)
└─ ;                          (belirteç: SemicolonToken)
```

Ağaç değiştirilemezdir (immutable): bir düğümü "değiştirmek", yeni bir ağaç üretmek demektir. Refactoring motorundaki geri alma (rollback) mekanizması tam olarak bu özelliğe dayanır.

**Projede:** Ağaç `CSharpAnalysisContextFactory.Create` içinde `CSharpSyntaxTree.ParseText` ile bir kez üretilir ve `CSharpAnalysisContext.Tree` / `Root` olarak bütün dedektörlerle paylaşılır.

### 2.2 Düğüm (Syntax Node), belirteç (Token) ve Trivia

| Kavram | Ne olduğu | Örnek (`return flag; // tamam`) |
|---|---|---|
| Düğüm (`SyntaxNode`) | Dilbilgisi yapısı; alt düğümleri ve belirteçleri vardır | `ReturnStatementSyntax`, `IdentifierNameSyntax` |
| Belirteç (`SyntaxToken`) | Ağacın yaprakları: anahtar sözcük, ad, operatör, noktalama | `return`, `flag`, `;` |
| Trivia (`SyntaxTrivia`) | Derleyici için anlamsız ama insan için önemli her şey: boşluk, satır sonu, yorum, `#if` yönergeleri | `flag`'ten önceki boşluk, `// tamam` |

Düğümün türü `SyntaxKind` ile ayırt edilir: `==` ve `!=` ikisi de `BinaryExpressionSyntax`'tır; hangisi olduğunu `IsKind(SyntaxKind.EqualsExpression)` söyler.

**Projede:**
- *Düğüm:* her dedektör `context.Root.DescendantNodes()` ile ağacı dolaşır; RF007 bunun için bir `CSharpSyntaxWalker` türevi (`DeepNestingDetector` içindeki `NestingWalker`) kullanır.
- *Belirteç:* RF004 satırları belirteçler üzerinden sayar; bulgunun konumu metodun ad belirtecidir (`MethodLikeDeclaration.NameToken`).
- *Trivia:* `SyntaxGuards.HasInteriorCommentOrDirective` bir ifadenin **içinde** yorum veya yönerge olup olmadığına trivia listelerinden bakar; kurallar yeni düğümü kurarken eski düğümün baştaki ve sondaki trivia'sını aynen taşır (RF001 ve RF003'te `WithLeadingTrivia` / `WithTrailingTrivia` ile, RF002'de trivia yeni `return` deyiminin belirteçlerine verilerek).

RF004'ün "anlamlı satır" sayımı belirteç kavramının güzel bir örneğidir:

`RefactorIQ.Languages.CSharp/Detectors/LongMethodDetector.cs`
```csharp
        foreach (var token in body.DescendantTokens())
        {
            if (token.IsKind(SyntaxKind.OpenBraceToken) || token.IsKind(SyntaxKind.CloseBraceToken))
            {
                continue;
            }
```

Yorumlar ve boş satırlar trivia olduğu için bu döngüye hiç girmez; süslü parantezler de açıkça atlanır. Geriye "üzerinde gerçek kod bulunan satırlar" kalır.

### 2.3 Derleme (Compilation)

Tek başına ağaç yalnızca **biçimi** bilir. `flag` adının bir `bool` mü yoksa `bool?` mü olduğunu bilmek için ağacın, başvurduğu kütüphanelerle (`System.Runtime` vb.) birlikte bir derleme nesnesine (`CSharpCompilation`) konması gerekir. Derleme nesnesi "bu dosyalar + bu başvurular + bu seçenekler" demektir; bir `.dll` üretmek zorunda değildir.

**Projede:** `CSharpAnalysisContextFactory.Create` derlemeyi şöyle kurar:

`RefactorIQ.Languages.CSharp/Analysis/CSharpAnalysisContextFactory.cs`
```csharp
        var compilation = CSharpCompilation.Create(
            assemblyName: "RefactorIQ.UserCode",
            syntaxTrees: [tree, ImplicitUsings],
            references: references.References,
            options: new CSharpCompilationOptions(outputKind, allowUnsafe: true));

        return new CSharpAnalysisContext(tree, compilation, cancellationToken);
```

- Başvurular `MetadataReferenceProvider` sınıfından gelir: yalnızca yerel .NET çalışma zamanının kendi derlemeleri (`System.Private.CoreLib` ile aynı klasördekiler). Uygulamanın kendi derlemeleri ve NuGet paketleri listede yoktur; bu yüzden harici paket kullanan kod "derleme hatalı" olarak görünür (bkz. [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md)).
- `ImplicitUsings` ikinci bir küçük ağaçtır: `global using System;` ve benzerlerini içerir, böylece yapıştırılan modern C# kodu `using` satırları olmadan da derlenir.
- Üst düzey deyimler (top-level statements) varsa çıktı türü `ConsoleApplication`, yoksa `DynamicallyLinkedLibrary` seçilir; aksi hâlde derleyici "Main yok" ya da "üst düzey deyim kütüphanede olmaz" hatası verirdi.
- Dil sürümü `LanguageVersion.CSharp14` olarak sabitlenmiştir; aynı girdi her zaman aynı ağacı verir.

### 2.4 Anlamsal model (Semantic Model)

Derlemeden bir ağaç için istenen "anlam sözlüğüdür". Sözdizimi "burada bir `==` var" der; anlamsal model "bu `==`, `bool` üzerindeki yerleşik operatördür, sol tarafın türü `bool?`'dur, burada örtük bir dönüşüm uygulanır" der.

```csharp
bool? confirmed = null;
var a = confirmed == true;   // sözdizimi: RF001 kalıbı.  anlam: işlenen bool? → düzeltme güvenli değil
```

**Projede:** `CSharpAnalysisContext.Model`. En yoğun kullanıldığı yer `BooleanExpressions.CheckPlainBoolean` metodudur: `model.GetTypeInfo` ile türe, `model.GetConversion` ile dönüşüme bakar ve işlenenin "düz `bool`" olup olmadığına karar verir.

### 2.5 Sembol (Symbol)

Anlamsal modelin bir ada ya da operatöre karşılık döndürdüğü "kimlik"tir: `IMethodSymbol`, `IParameterSymbol`, `ITypeSymbol`… Aynı adlı iki aşırı yüklemeden (overload) hangisinin çağrıldığını sembol söyler.

**Projede:** bir operatörün derleyicinin kendi operatörü mü yoksa kullanıcının yazdığı bir operatör mü olduğu sembolün `MethodKind` özelliğinden anlaşılır:

`RefactorIQ.Languages.CSharp/Refactoring/Safety/BooleanExpressions.cs`
```csharp
    public static bool IsBuiltInOperator(ExpressionSyntax operatorExpression, SemanticModel model, CancellationToken cancellationToken) =>
        model.GetSymbolInfo(operatorExpression, cancellationToken).Symbol is IMethodSymbol { MethodKind: MethodKind.BuiltinOperator };
```

`SemanticSafetyVerifier` de düzeltme öncesi ve sonrası bağlanan sembolleri (tam nitelikli adlarıyla) karşılaştırır.

### 2.6 İşlem ağacı (IOperation)

Sözdizimi ağacının anlamca zenginleştirilmiş, dilden bağımsız biçimidir. Örneğin bir uzantı metodunda (`x.Explain()`) `x` sözdiziminde "argüman" gibi görünmez ama işlem ağacında bir `IArgumentOperation`'dır.

**Projede:** tek bir yerde, `SyntaxGuards.IsObservedByCallerArgumentExpression` içinde kullanılır. İfadenin, metni `[CallerArgumentExpression]` ile yakalanan bir parametreye gidip gitmediği `model.GetOperation` ile bulunan işlem ağacında yukarı doğru yürünerek kontrol edilir; böylece parantezli argüman, uzantı metodu alıcısı ve indeksleyici argümanı da yakalanır.

### 2.7 Özet: hangi kavram nerede?

| Kavram | Projedeki yer |
|---|---|
| `SyntaxTree`, `CompilationUnitSyntax` | `CSharpAnalysisContext.Tree`, `.Root` |
| `SyntaxNode`, `SyntaxKind` | bütün dedektörler; kuralların `IsMatch` metotları |
| `SyntaxToken` | `LongMethodDetector`, `MethodLikeDeclaration`, `DeepNestingDetector.HeaderSpan` |
| `SyntaxTrivia` | `SyntaxGuards.HasInteriorCommentOrDirective`; kuralların `CreateReplacement` / `CreateEdit` metotları |
| `CSharpCompilation`, `MetadataReference` | `CSharpAnalysisContextFactory`, `MetadataReferenceProvider` |
| `SemanticModel`, semboller | `BooleanExpressions`, `SyntaxGuards`, `SemanticSafetyVerifier`, kuralların `Evaluate` metotları |
| `IOperation` | `SyntaxGuards.IsObservedByCallerArgumentExpression` |
| `Diagnostic` | `CSharpAnalysisContext.SyntaxErrors` / `.CompilationErrors`, `CSharpCodeValidator` |
| `SyntaxFactory`, `SyntaxAnnotation` | kuralların `CreateReplacement` / `CreateEdit` metotları, `CSharpRefactoringEngine` (bkz. [08_REFACTORING.md](08_REFACTORING.md)) |

Sınıflar arası ilişkiler: ![Analiz motoru sınıf diyagramı](diagrams/02-class-analysis-engine.png)

---

## 3. Neden Regex veya `string.Replace` değil?

Akla ilk gelen çözüm "`== true` geçen yeri bul, sil" olurdu. Bu yaklaşım metni görür, anlamı görmez. `Samples/UnsafeRefactoringExample.cs` dosyasındaki iki metot aynı kalıbı içerir:

```csharp
    public bool IsConfirmed(bool? confirmed)
    {
        return confirmed == true;
    }
```

```csharp
    public string Explain(bool enabled)
    {
        return Describe(enabled == true);
    }
```

Bir Regex ikisini de `return confirmed;` ve `Describe(enabled)` yapar. İlkinde `bool?` türü `bool` döndüren metottan döndürülemez: **çalışan kod derlenmez hâle gelir**. İkincisi daha sinsidir: aynı dosyadaki `Describe` metodu argümanının kaynak metnini `[CallerArgumentExpression]` ile yakalar; düzeltmeden sonra kod sorunsuz derlenir ama program artık `"enabled == true"` yerine `"enabled"` metnini görür — **davranış sessizce değişir**. Metin düzeyinde bu iki satırı `bool flag` için yazılmış masum `flag == true` satırından ayırmanın bir yolu yoktur; fark yalnızca tür ve sembol bilgisindedir.

Regex'in yanıldığı diğer durumlar:

- `var log = "flag == true";` — bir dize sabitinin içi kod değildir, ama Regex onu da değiştirir.
- `// flag == true ise devam et` — yorum da değişir.
- `(a && b) == false` — doğru sonuç `!(a && b)`'dir; metinsel bir kural kolayca `!a && b` üretir ve anlam değişir (operatör önceliği).
- `flag /* neden */ == true` — aradaki yorum kaybolur.

Bu yüzden projede kural açıktır: C# modülü kodu asla düz metin olarak işlemez. `RefactorIQ.Tests/Architecture/SourceRuleTests.cs` içindeki `Language_module_never_treats_code_as_plain_text` testi `RefactorIQ.Languages.CSharp` kaynaklarında `Regex`, `.Replace(`, `NormalizeWhitespace` ve `Formatter.Format` geçmediğini denetler. Son ikisi de yasaktır, çünkü kullanıcının biçimlendirmesini (girinti, satır sonu) bozarlar.

---

## 4. Bir analiz adım adım

Aşağıdaki sıra koddaki gerçek çağrı sırasıdır. HTTP ve veritabanı tarafı [10_CODE_WALKTHROUGH.md](10_CODE_WALKTHROUGH.md) içinde anlatılır; burada Roslyn tarafına odaklanıyoruz.

![Analiz akışı sıra diyagramı](diagrams/05-sequence-analyze.png)

1. **İstek doğrulama (Business).** `CodeAnalysisService.CreateAsync` boş kaynağı, `AnalysisOptions.MaxSourceLength` karakterden uzun kaynağı ve NUL karakteri içeren (ikili) içeriği Roslyn'e hiç ulaşmadan reddeder.
2. **Kaynak sınırları (Business).** Çağrı `IAnalysisRunner.RunAsync` içinden yapılır: eşzamanlılık yuvası + süre sınırı (bkz. bölüm 7).
3. **Büyük yığınlı iş parçacığı.** `CSharpCodeAnalyzer.Analyze` asıl işi `LargeStackRunner.Run` içine sarar. Roslyn'e yapılan her giriş (analiz, doğrulama, refactoring) bu sınıftan geçer.
4. **Ham metin koruması.** `CSharpAnalysisContextFactory.Create` ilk iş olarak `SourceNestingGuard.EnsureWithinLimit` çağırır: ayrıştırıcı metni görmeden önce parantez iç içeliği sayılır.
5. **Tek ayrıştırma.** `CSharpSyntaxTree.ParseText` ile ağaç üretilir; ardından `EnsureWithinDepthLimit` gerçek ağacın derinliğini `MaxSyntaxDepth` ile karşılaştırır.
6. **Derleme + anlamsal model.** Bölüm 2.3'teki `CSharpCompilation.Create` çağrısı ve `CSharpAnalysisContext` kurucusundaki `compilation.GetSemanticModel(tree)`.
7. **Doğrulama.** `CSharpCodeValidator.Validate(context)` sözdizimi ve derleme hatalarını `ValidationReport`'a çevirir.
8. **Dedektörler.** Sözdizimi geçerliyse, kayıtlı her `ICodeSmellDetector` aynı bağlam (context) üzerinde `Detect` çalıştırır.
9. **Sıralama.** Bütün bulgular `(SpanStart, SpanLength, RuleId)` anahtarıyla sıralanır.
10. **Eşleme.** Her `DetectedSmell`, `RoslynMapper` ile dilden bağımsız `CodeSmellFinding` modeline çevrilir; `MaxFindings` sınırı uygulanır.

Adım 4–6 "bir kez ayrıştır, herkes paylaşsın" ilkesinin uygulamasıdır: `CSharpAnalysisContext` değiştirilemez bir nesnedir ve on iki dedektörün hepsi aynı ağacı ve aynı anlamsal modeli kullanır. Kaynak değiştiğinde (refactoring adımlarında) eski bağlam yeniden kullanılmaz, yenisi üretilir.

Adım 8–9'un kodu:

`RefactorIQ.Languages.CSharp/Analysis/CSharpCodeAnalyzer.cs`
```csharp
        // Sorting makes the result independent of detector registration order (determinism).
        var findings = _detectors
            .SelectMany(detector => detector.Detect(context).Select(smell => ToFinding(detector, smell, context, validation.CompilationValid)))
            .OrderBy(finding => finding.Location.SpanStart)
            .ThenBy(finding => finding.Location.SpanLength)
            .ThenBy(finding => finding.RuleId, StringComparer.Ordinal)
            .ToList();
```

`CSharpCodeAnalyzer` somut dedektör sınıflarını tanımaz; kurucusuna `IEnumerable<ICodeSmellDetector>` enjekte edilir. Yeni bir kural eklemek = yeni bir sınıf + `CSharpLanguageServiceCollectionExtensions.AddCSharpLanguage` içinde bir satır (Açık/Kapalı ilkesi; bkz. [06_SOLID.md](06_SOLID.md) ve [05_DEPENDENCY_INJECTION.md](05_DEPENDENCY_INJECTION.md)).

### Roslyn sınırı: `RoslynMapper`

Dedektörler Roslyn türleriyle konuşur (`DetectedSmell` içinde `SyntaxNode` ve `TextSpan` vardır). Bu türler modülün dışına çıkmaz; sınırda `RoslynMapper` devreye girer:

`RefactorIQ.Languages.CSharp/Analysis/RoslynMapper.cs`
```csharp
    public static SourceLocation ToLocation(SyntaxTree tree, TextSpan span)
    {
        var lineSpan = tree.GetLineSpan(span);
        // Roslyn positions are 0-based; editors and users count from 1.
        return new SourceLocation(
            lineSpan.StartLinePosition.Line + 1,
            lineSpan.StartLinePosition.Character + 1,
            lineSpan.EndLinePosition.Line + 1,
            lineSpan.EndLinePosition.Character + 1,
            span.Start,
            span.Length);
    }
```

Yani kullanıcıya gösterilen satır/sütun 1 tabanlıdır, `SpanStart`/`SpanLength` ise 0 tabanlı karakter aralığıdır ve bulgunun "adresi" olarak kullanılır. `RoslynMapper.ToSnippet` kod parçasını en çok 500 karaktere keser; `ToDiagnostic` derleyici iletisini `CultureInfo.InvariantCulture` ile üretir (makine Türkçe olsa da ileti İngilizce ve sabit kalır).

Bulguların arayüzdeki görünümü:

![Bulgular listesi](screenshots/04-analyzer-findings-en.png)

---

## 5. Yedi dedektör

> Bu bölüm ilk yedi kuralı (RF001–RF007) anlatır. RF008–RF012 aynı `ICodeSmellDetector` sözleşmesine uyar ve [22_ADVANCED_RULES.md](22_ADVANCED_RULES.md) içinde anlatılır.

Hepsi `ICodeSmellDetector` arayüzünü uygular: bir `Rule` (kural kataloğunda görünen `RuleDescriptor`) ve bir `Detect(CSharpAnalysisContext)` metodu. Sözleşme gereği dedektörler yan etkisizdir, "bir şey bulamadım" için istisna fırlatmaz ve durum tutmaz (bu yüzden Singleton olarak kaydedilirler).

| Kural | Sınıf | Eşik (`AnalysisOptions`) | Otomatik düzeltme |
|---|---|---|---|
| RF001 Redundant Boolean Comparison | `Refactoring/RedundantBooleanComparisonRule.cs` | — | Var |
| RF002 Redundant If-Else | `Refactoring/RedundantIfElseRule.cs` | — | Var |
| RF003 Double Negation | `Refactoring/DoubleNegationRule.cs` | — | Var |
| RF004 Long Method | `Detectors/LongMethodDetector.cs` | `LongMethodMaxLines` = 30 | Yok |
| RF005 Long Parameter List | `Detectors/LongParameterListDetector.cs` | `MaxParameters` = 4 | Yok |
| RF006 Magic Number | `Detectors/MagicNumberDetector.cs` | `MagicNumberAllowedValues` = −1, 0, 1 | Yok |
| RF007 Deep Nesting | `Detectors/DeepNestingDetector.cs` | `MaxNestingDepth` = 3 | Yok |

Eşikler dedektörlere `IOptions<AnalysisOptions>` ile enjekte edilir; hiçbiri sınıfın içine gömülü değildir. `RefactorIQ.WebApi/appsettings.json` dosyasındaki `Analysis` bölümü ilk üç eşiği açıkça yazar; izin verilen sayılar sınıftaki varsayılandan gelir. Bu eşikler projenin seçtiği açıklanabilir sezgisel değerlerdir, evrensel kalite ölçütü değildir. Her dedektör testinde `Limit_comes_from_configuration` (RF006'da `Allowed_values_come_from_configuration`) adlı bir test eşiğin gerçekten yapılandırmadan okunduğunu gösterir.

RF004–RF007 bulguları `FixDecision.Manual` ile üretilir: `IsAutoFixable = false`, gerekçe kodu `ManualRefactoringRequired`. Bunlar tasarım kararı gerektiren kokulardır; araç yalnızca öneri verir.

### RF001 — Gereksiz boolean karşılaştırması

- **Eşleşen:** `==` veya `!=` ifadesi ve taraflardan **tam olarak biri** `true`/`false` sabiti (`RedundantBooleanComparisonRule.IsMatch`). Sabit parantez içinde olsa da tanınır; `true == flag` gibi ters yazım da eşleşir.
- **Bilerek raporlanmayan:** `flag == other` (sabit yok), `flag is true` (desen eşleme, karşılaştırma operatörü değil), `true == false` (iki taraf da sabit — bu bir sabit ifadedir, bu koku değil). Test: `RedundantBooleanComparisonTests.Code_without_a_redundant_literal_comparison_is_not_reported`.
- **Raporlanır ama düzeltilmez:** işlenen düz `bool` değilse (ör. `bool?`, `dynamic`). Ayrıntı [08_REFACTORING.md](08_REFACTORING.md).

### RF002 — Gereksiz if-else

- **Eşleşen:** `else` dalı olan bir `if`; her dal yalnızca `return true;` ya da `return false;` içerir (tek başına ya da tek deyimli blok içinde) ve iki sabit **farklıdır** (`RedundantIfElseRule.IsMatch`).
- **Bilerek raporlanmayan:** `else` olmadan `if (c) return true; return false;`; iki dalın da aynı sabiti döndürmesi; dallardan birinde başka bir deyim bulunması (`{ other = false; return true; }` — yan etki kaybolurdu); `else` dalının kendisi bir `else if` olması. Test: `RedundantIfElseTests.Statements_that_are_not_a_pure_true_false_if_else_are_not_reported`.
- **İncelik:** bir `else if` zincirinin **en içteki** `if`'i kalıba uyuyorsa tek başına raporlanır ve dıştaki `if`'e dokunulmadan düzeltilir (`Inner_if_of_an_else_if_chain_is_fixed_without_touching_the_outer_if`).

### RF003 — Çift olumsuzlama

- **Eşleşen:** art arda iki veya daha fazla `!`; aralarında parantez olsa da (`!(!x)`) zincir sayılır. Zincir **bir kez**, en dıştaki `!` üzerinden raporlanır; bulgunun `count` argümanı zincirdeki olumsuzlama sayısıdır (`DoubleNegationRule.ReadChain`).
- **Bilerek raporlanmayan:** tek `!`; `!flag && !other` (iki ayrı tekli olumsuzlama); `!(flag && !other)` (içteki `!` dıştakinin doğrudan işleneni değil); aritmetik `-(-number)`. Testler: `DoubleNegationTests.Single_negations_are_not_reported`, `Arithmetic_double_minus_is_not_a_double_negation`.

### RF004 — Uzun metot

- **Eşleşen:** gövdesi olan "metot benzeri" bildirimler: metot, kurucu, yerel fonksiyon, operatör ve erişimci (`get`/`set`). Ortak tanım `MethodLikeDeclaration.TryCreate` içindedir. Anlamlı satır sayısı `LongMethodMaxLines`'tan **büyükse** raporlanır; tam sınırdaki metot raporlanmaz (`Method_exactly_at_the_limit_is_not_reported`).
- **Anlamlı satır:** süslü parantez dışında en az bir belirteç içeren satır. Boş satırlar, yalnızca yorum içeren satırlar ve yalnızca `{` / `}` içeren satırlar sayılmaz (`Blank_lines_comments_and_braces_do_not_count`). Birden çok satıra yayılan tek bir belirteç (ör. ham dize sabiti) kapladığı her satır için sayılır.
- **Konum:** bulgu bütün gövdeyi değil, yalnızca metodun adını işaretler.
- **Bilerek raporlanmayan:** gövdesi olmayan `abstract` ve arayüz metotları (`Abstract_and_interface_methods_without_a_body_are_ignored`).
- **Bilinmesi gerekenler:** içinde uzun bir yerel fonksiyon bulunan dış metot da uzundur; ikisi ayrı ayrı raporlanır (`Constructors_and_local_functions_are_measured_too`). Üst düzey deyimler RF004 tarafından ölçülmez (bilinen sınır).

### RF005 — Uzun parametre listesi

- **Eşleşen:** metot, kurucu, yerel fonksiyon ve temsilci (`delegate`) bildirimlerinde parametre sayısı `MaxParameters`'tan **büyükse**. Konum parametre listesidir.
- **Bilerek raporlanmayan:** imzası başka yerde belirlenen bildirimler — `override` metotlar, açık arayüz uygulamaları (`void IHandler.Handle(...)`) ve `extern` metotlar (`LongParameterListDetector.HasFixedSignature`). Bunların yazarı imzayı kısaltamaz; sorun imzanın **sahibi** olan arayüz ya da taban sınıf bildiriminde raporlanır (`Signatures_dictated_by_a_base_type_are_not_reported`). Çok argümanlı **çağrılar** da raporlanmaz; kural bildirimlere bakar (`Call_sites_with_many_arguments_are_not_reported`).
- **Bilinmesi gerekenler:** kontrol sözdizimseldir (yalnızca değiştiricilere bakar). Birincil kurucu (primary constructor) parametreleri sayılmaz (bilinen sınır).

### RF006 — Sihirli sayı

- **Eşleşen:** ifade içindeki sayısal sabitler. `-5`, sabite uygulanmış tekli eksi olarak ayrıştırılır; dedektör ikisini tek sayı olarak ele alır:

`RefactorIQ.Languages.CSharp/Detectors/MagicNumberDetector.cs`
```csharp
            // "-5" is a unary minus applied to the literal 5; treat both together as one number.
            var isNegated = literal.Parent is PrefixUnaryExpressionSyntax parent && parent.IsKind(SyntaxKind.UnaryMinusExpression);
            ExpressionSyntax number = isNegated ? (ExpressionSyntax)literal.Parent! : literal;
            var value = Convert.ToDouble(literal.Token.Value, CultureInfo.InvariantCulture) * (isNegated ? -1 : 1);
```

  Bulguda sayı kaynakta yazıldığı gibi gösterilir (`0xFF`, `1_000`), karşılaştırma ise sayının değeriyle yapılır.
- **Bilerek raporlanmayan** (`MagicNumberDetector.IsSelfExplainingContext`): izin verilen değerler (−1, 0, 1); `const` yerel değişken ve alanlar; `static readonly` alanlar; enum üyeleri; öznitelik (attribute) argümanları; varsayılan parametre değerleri; bir değişkenin, alanın ya da özelliğin başlangıç değerinin **tamamı** olan sabit (`int timeout = 30;` — ad zaten açıklamadır); `GetHashCode` gövdeleri. Dize ve karakter sabitleri sayısal sabit değildir. Testler: `Allowed_values_are_not_reported`, `Numbers_that_already_have_a_name_are_not_reported`, `Declarations_that_explain_the_number_are_not_reported`.
- **Bilinmesi gerekenler:** ifade gövdeli özellikler (`public int Size => 8;`) bu istisnaya girmez (bilinen sınır).

### RF007 — Derin iç içelik

- **Derinliği artıranlar:** `if`, `for`, `foreach`, `while`, `do`, `switch`, `try`. Derinlik `MaxNestingDepth`'i aşan **ilk** deyim bir kez raporlanır; bulgudaki `depth` değeri o bölgenin içinde ulaşılan en derin düzeydir (`Deeper_levels_inside_a_reported_region_are_not_reported_again`). Konum deyimin yalnızca başlığıdır (ör. `if (number > 4)`).
- **`else if` aynı düzeydir:**

`RefactorIQ.Languages.CSharp/Detectors/DeepNestingDetector.cs`
```csharp
        public override void VisitIfStatement(IfStatementSyntax node)
        {
            // "else if" is another branch of the same decision, not a deeper level.
            if (node.Parent is ElseClauseSyntax)
            {
                base.VisitIfStatement(node);
            }
            else
            {
                Nest(node, () => base.VisitIfStatement(node));
            }
        }
```

- **Yerel fonksiyonlar** kendi başına, sıfırdan ölçülür; dış metodun derinliğine eklenmez (`Local_function_starts_again_at_level_zero`).
- **Üst düzey deyimler** bir metot gövdesi gibi ölçülür ve bulguda ad olarak `top-level statements` görünür (`Top_level_statements_are_measured_like_a_method_body`).
- Her metot için yeni bir `NestingWalker` oluşturulur; böylece Singleton olan dedektörün kendisi durum tutmaz.

RF004–RF007 için bilinen sınırların tam listesi: [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md).

---

## 6. Sözdizimi hatası ve derleme hatası

`CSharpCodeValidator.Validate` üç durumdan birini döndürür ve analiz buna göre davranır:

| Kaynağın durumu | `SourceStatus` | Tespit | Otomatik düzeltme |
|---|---|---|---|
| Sözdizimi hatası var | `SyntaxErrors` | **Yapılmaz** (bulgu listesi boş) | Yok |
| Sözdizimi geçerli, derleme hatası var | `CompilationErrors` | Yapılır | **Kapalı** — gerekçe `SourceHasCompilationErrors` |
| İkisi de geçerli | `Valid` | Yapılır | Güvenli bulgular için açık |

**Sözdizimi hatasında neden tespit yok?** Roslyn hatalı kodda durmaz; eksik parçaları tahmin ederek bir ağaç üretir. Tahmin edilmiş bir ağaç üzerindeki bulgular güvenilmez olurdu. Bu yüzden `CSharpCodeAnalyzer.AnalyzeCore` dedektörleri hiç çalıştırmadan döner. Test: `CodeAnalyzerTests.Syntax_errors_stop_detection_and_are_reported_with_their_position`.

![Sözdizimi hatalı kaynak](screenshots/09-invalid-syntax-en.png)

**Derleme hatasında neden düzeltme yok?** Kokular hâlâ görülebilir, ama bir düzeltmenin ardından "yeni derleme hatası oluştu mu?" sorusu yanıtlanamaz; çünkü kod zaten derlenmiyordur. `CSharpCodeAnalyzer.ToFinding` bu durumda normalde güvenli olan bulguyu da düzeltilemez işaretler. Test: `CodeAnalyzerTests.Compilation_errors_keep_detection_but_disable_every_automatic_fix`.

"Derleniyor" ifadesi burada "derleyicinin ön yüzü hata bildirmiyor" demektir; kod çalıştırılmaz. Doğrulayıcı en çok 50 tanılama döndürür. Derleme tanılamaları `CSharpAnalysisContext.CompilationErrors` içinde tembel (`Lazy`) hesaplanır, çünkü işin pahalı kısmı budur.

---

## 7. Kaynak koruması

Gönderilen kaynak kod güvenilmeyen veridir. Çalıştırılmaz, ama yalnızca **ayrıştırılması** bile sunucuyu zorlayabilir. Savunma katmanları, isteğin karşılaştığı sırayla:

| Koruma | Nerede | Varsayılan | Aşılırsa |
|---|---|---|---|
| Boyut sınırı | `CodeAnalysisService.CreateAsync` | `MaxSourceLength` = 200 000 karakter | 413 `analysis.source_too_large` |
| Eşzamanlılık yuvası | `AnalysisRunner.RunAsync` | `MaxConcurrentAnalyses` = 4 | 429 `analysis.busy` (bekletilmez, hemen reddedilir) |
| Süre sınırı | `AnalysisRunner.RunAsync` | `AnalysisTimeoutSeconds` = 15 | 408 `analysis.timeout` |
| Büyük yığın | `LargeStackRunner.Run` | 256 MB'lık ayrı iş parçacığı | — |
| Ham metinde iç içelik | `SourceNestingGuard.EnsureWithinLimit` | `MaxBracketNesting` = 500 | 422 `analysis.too_complex` |
| Ağaç derinliği | `CSharpAnalysisContextFactory.EnsureWithinDepthLimit` | `MaxSyntaxDepth` = 250 | 422 `analysis.too_complex` |
| Bulgu sayısı | `CSharpCodeAnalyzer.AnalyzeCore` | `MaxFindings` = 2 000 | Liste kesilir, `AnalysisResult.Truncated = true` |

**Neden hem yığın hem iç içelik koruması?** Roslyn'in ayrıştırıcısı özyinelemelidir. Çok derin iç içe parantez, jenerik tür, demet (tuple), desen ya da iç içe ara değerli dize (interpolated string) içeren bir girdi `StackOverflowException` üretebilir; bu istisna yakalanamaz ve **bütün süreci** öldürür. İki katman birlikte çalışır:

- `SourceNestingGuard` bir ayrıştırıcı değildir, bilerek basit bir karakter sayacıdır: `( [ {` ve `<` iç içeliğini sayar, sınırı aşınca `SourceTooComplexException` fırlatır. Dize ve yorum içindeki parantezleri de saydığı için sınır gerçek kodun ulaşamayacağı kadar yüksek tutulmuştur (`Brackets_inside_strings_and_comments_do_not_trip_the_nesting_guard`).
- `LargeStackRunner` geri kalan durumlar için Roslyn işini 256 MB yığınlı ayrı bir iş parçacığında çalıştırır ve Roslyn'in kendi yığın koruması devreye girerse (`InsufficientExecutionStackException`) bunu yine `SourceTooComplexException`'a çevirir.
- Ayrıştırmadan sonra `EnsureWithinDepthLimit` gerçek ağacın derinliğini ölçer. Bu kontrol özyineleme yerine açık bir `Stack<>` kullanır; yani kontrolün kendisi yığını taşıramaz.

Testler: `RefactoringEngineTests.Pathologically_nested_source_is_rejected_with_a_controlled_error`, `Input_that_would_overflow_the_parser_stack_is_rejected_without_crashing`, `Very_long_expression_chain_is_rejected_with_a_controlled_error`.

**Neden yuva "iş gerçekten bitince" bırakılıyor?** Roslyn'in bazı aşamaları iptal isteğini dikkate almaz. `AnalysisRunner` süre dolunca çağırana 408 döndürür, ama yuvayı ancak arka plandaki iş gerçekten sona erdiğinde serbest bırakır; böylece terk edilmiş işler birikip bütün çekirdekleri tüketemez. Test: `AnalysisRunnerTests.Work_that_ignores_cancellation_times_out_but_keeps_its_slot_until_it_really_ends`. Bunun bedeli olan bilinen sınır (iptal edilemeyen derleyici işi) [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md) içindedir.

**Bulgu sınırı hakkında dürüst not:** `Truncated` bayrağı analizör tarafından üretilir (`Number_of_findings_is_capped_and_the_result_says_so`), ancak veritabanına yazılmaz ve arayüzde gösterilmez.

Güvenliğin diğer boyutları (kimlik doğrulama, yetkilendirme, gizli bilgiler): [09_SECURITY.md](09_SECURITY.md).

---

## 8. Belirlenimcilik (Determinism)

Aynı kaynak + aynı kurallar + aynı yapılandırma her zaman aynı bulguları, aynı konumları ve aynı sırayı vermelidir. Bunu sağlayan somut önlemler:

- **Sabit dil sürümü:** `CSharpAnalysisContextFactory` içinde `LanguageVersion.CSharp14`.
- **Sabit başvuru sırası:** `MetadataReferenceProvider` derleme yollarını `StringComparer.Ordinal` ile sıralar.
- **Açık sıralama:** bulgular `(SpanStart, SpanLength, RuleId)` ile sıralanır; sonuç dedektörlerin DI kaydı sırasına bağlı değildir. Kural kataloğu da `CSharpLanguageProvider.Rules` içinde kural kimliğine göre sıralıdır.
- **Kültürden bağımsızlık:** sayılar ve derleyici iletileri `CultureInfo.InvariantCulture` ile üretilir; metin karşılaştırmaları `Ordinal`'dır. Geliştirme makinesi `tr-TR` olduğu için bu özellikle önemlidir.
- **Motorun içinde saat, GUID, rastgelelik yok:** süre ölçümü ve zaman damgaları Business katmanındadır (`CodeAnalysisService`), analiz sonucunun parçası değildir.
- **Durumsuz dedektörler:** her biri yalnızca verilen bağlama bakar.

`RefactorIQ.Tests/Unit/Engine/DeterminismTests.cs` analiz ve refactoring sonucunu JSON "parmak izi" olarak karşılaştırır: `Repeated_runs_give_identical_results`, `A_fresh_module_instance_gives_the_same_result`, `Machine_culture_does_not_change_the_result` (`tr-TR`, `de-DE`, `ar-SA`) ve `Detector_registration_order_does_not_change_the_result`. Sıralamanın kendisi `CodeAnalyzerTests.Findings_are_ordered_by_position_then_length_then_rule` ile test edilir. Güncel sonuçlar: [13_TEST_REPORT.md](13_TEST_REPORT.md).

---

## Hocaya nasıl anlatırım?

"Roslyn, C# derleyicisinin kütüphane olarak kullanılabilen hâlidir; biz yalnızca ön yüzünü kullanıyoruz, kullanıcı kodunu hiçbir zaman çalıştırmıyoruz. Kaynak bir kez ayrıştırılıp sözdizimi ağacına, sonra yerel .NET başvurularıyla bir derlemeye ve anlamsal modele dönüştürülüyor; bu üçü `CSharpAnalysisContext` içinde tutuluyor ve on iki dedektör aynı nesneyi paylaşıyor. Sözdizimi ağacı bana kodun biçimini, anlamsal model ise türleri ve hangi operatörün bağlandığını söylüyor; Regex kullanmamamın nedeni tam olarak bu: `x == true` metni `bool` için gereksiz, `bool?` için anlamlıdır ve farkı yalnızca tür bilgisi gösterir. Her dedektör `ICodeSmellDetector` arayüzünü uygulayan ayrı bir sınıftır ve eşiğini `AnalysisOptions`'tan alır; analizör onları `IEnumerable` olarak alıp sonuçları konum, uzunluk ve kural kimliğine göre sıraladığı için sonuç her çalıştırmada aynıdır. Sözdizimi hatalı kodda hiç tespit yapmıyorum, derleme hatalı kodda tespit yapıp düzeltmeyi kapatıyorum. Roslyn türleri bu projenin dışına çıkmıyor; sınırda `RoslynMapper` onları `CodeSmellFinding` gibi düz modellere çeviriyor."
