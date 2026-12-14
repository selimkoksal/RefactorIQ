# 08 — Güvenli Refactoring

## Bu doküman ne işe yarar?

RefactorIQ'nun otomatik düzeltmelerinin nasıl çalıştığını ve neden "güvenli" denebildiğini anlatır. Örnekler ilk üç kural (RF001–RF003) üzerindendir; aynı motoru kullanan beş yeni kural (RF008–RF012) [22_ADVANCED_RULES.md](22_ADVANCED_RULES.md) içindedir. Konular: kural sınıfları, ön koşullar, `CSharpRefactoringEngine` algoritması, geri alma, sabit nokta ve bunların üstündeki önizle → uygula → geri al akışı. Roslyn kavramları (sözdizimi ağacı, anlamsal model, sembol) burada yeniden anlatılmaz; önce [07_ROSLYN.md](07_ROSLYN.md) okunmalıdır.

Projenin iddiası baştan sona aynıdır ve bilerek sınırlıdır: her düzeltme **ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmış** bir dönüşümdür. Davranış eşdeğerliğinin kanıtlandığı hiçbir yerde iddia edilmez (bkz. bölüm 9).

---

## 1. Kod kokusu ile refactoring arasındaki fark

- **Kod kokusu (code smell):** kodun yanlış çalıştığını değil, okunmasını ya da değiştirilmesini zorlaştıran bir yapıyı gösteren belirtidir. Tespit etmek bir **gözlemdir**; koda dokunmaz.
- **Yeniden düzenleme (refactoring):** kodun dışarıdan görülen davranışını değiştirmeden iç yapısını iyileştiren dönüşümdür. Bu bir **müdahaledir** ve yanlış yapılırsa çalışan kodu bozar.

Bu ayrım projenin tasarımına doğrudan yansır. On iki kuralın hepsi tespit eder, ama yalnızca sekizi düzeltir; ve o sekizi de her bulguyu düzeltmez. Bir bulgunun üç olası durumu `FixSafety` enum'undadır (`RefactorIQ.Languages.CSharp/Detectors/ICodeSmellDetector.cs`):

| `FixSafety` | Anlamı | Kullanıcıya görünen |
|---|---|---|
| `Safe` | Bütün ön koşullar doğrulandı | `IsAutoFixable = true`, önerilen kod gösterilir |
| `Unsafe` | Koku var ama güvenlik doğrulanamadı | Bulgu + gerekçe kodu; düzeltme sunulmaz |
| `Manual` | Kuralın otomatik düzeltmesi yok (RF004–RF007) | Bulgu + öneri; gerekçe `ManualRefactoringRequired` |

Temel ilke: **emin değilsek dokunmayız.** Yanlış bir düzeltme, kaçırılmış bir düzeltmeden çok daha pahalıdır.

---

## 2. Üç düzeltilebilir kural

Aşağıdaki önce/sonra çiftleri kural testlerindeki `[InlineData]` satırlarından alınmıştır (`RefactorIQ.Tests/Unit/Rules/`).

### RF001 — `RedundantBooleanComparisonRule`

| Önce | Sonra |
|---|---|
| `return flag == true;` | `return flag;` |
| `return flag != false;` | `return flag;` |
| `return flag == false;` | `return !flag;` |
| `return true != flag;` | `return !flag;` |
| `return (flag && other) == false;` | `return !(flag && other);` |
| `return !flag == false;` | `return flag;` |
| `return (flag == true) && other;` | `return (flag) && other;` |

Dört birleşimin (`==`/`!=` × `true`/`false`) hangisinin değeri koruyup hangisinin ters çevirdiği tek satırla belirlenir:

`RefactorIQ.Languages.CSharp/Refactoring/RedundantBooleanComparisonRule.cs`
```csharp
        // "x == true" and "x != false" keep the value of x; the other two combinations invert it.
        var keepsValue = binary.IsKind(SyntaxKind.EqualsExpression) == literal;
        var replacement = keepsValue
            ? BooleanExpressions.UnwrapWhereRedundant(operand, binary).WithoutTrivia()
            : BooleanExpressions.UnwrapWhereRedundant(BooleanExpressions.Negate(operand, model), binary);
```

### RF002 — `RedundantIfElseRule`

| Önce | Sonra |
|---|---|
| `if (flag) { return true; } else { return false; }` | `return flag;` |
| `if (flag) { return false; } else { return true; }` | `return !flag;` |
| `if (flag && other) return false; else return true;` | `return !(flag && other);` |
| `if (!flag) return false; else return true;` | `return flag;` |
| `if ((flag)) return true; else return false;` | `return flag;` |

Yeni `return` deyimi `if`'in girintisini ve eski deyimin satır sonunu devralır; çevredeki satırlar aynen kalır (`RedundantIfElseTests.Multi_line_block_form_keeps_indentation_and_surrounding_lines`).

### RF003 — `DoubleNegationRule`

| Önce | Sonra |
|---|---|
| `return !!flag;` | `return flag;` |
| `return !!!flag;` | `return !flag;` |
| `return !!!!flag;` | `return flag;` |
| `return !(!(flag && other));` | `return flag && other;` |
| `return other && !!flag;` | `return other && flag;` |

Zincirdeki olumsuzlama sayısı çiftse işlenen kalır, tekse tam bir `!` kalır.

Üç kuralın da `RuleDescriptor.SafetyConditions` listesi kural kataloğu sayfasında gösterilir; yani arayüzdeki "güvenlik koşulları" listesi kuralın kendi sınıfından gelir; arayüz her maddeyi `rules:<RuleId>.safety.<index>` anahtarıyla çevirir, çeviri yoksa arka ucun İngilizce metnini gösterir.

---

## 3. `IRefactoringRule`, `FixableRuleBase` ve `RefactoringRuleBase`

Düzeltebilen bir kural, tespit edebilen bir kuralın genişletilmişidir:

`RefactorIQ.Languages.CSharp/Refactoring/IRefactoringRule.cs`
```csharp
public interface IRefactoringRule : ICodeSmellDetector
{
    /// <summary>Purely syntactic test: does this node have the shape the rule looks for?</summary>
    bool IsMatch(SyntaxNode node);

    /// <summary>
    /// Semantic preconditions: is rewriting this node safe, or unsafe (and why)? The engine calls this again on a
    /// fresh semantic model right before the fix, so a node that is no longer a smell must not be reported as safe.
    /// </summary>
    FixDecision Evaluate(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken);

    /// <summary>Describes the fix for this node. Must be pure: same input, same output, nothing else touched.</summary>
    CodeEdit CreateEdit(SyntaxNode node, SemanticModel model);
}
```

| Metot | Soru | Kullandığı bilgi |
|---|---|---|
| `IsMatch` | "Bu düğüm aradığım **biçimde** mi?" | Yalnızca sözdizimi |
| `Evaluate` | "Bunu yeniden yazmak **güvenli** mi, değilse neden?" | Anlamsal model → `FixDecision` |
| `CreateEdit` | "Düzeltme tam olarak nedir?" | Saf fonksiyon; bir `CodeEdit` döndürür (yerine gelecek düğüm ya da deyimler, veya silme), başka hiçbir şeye dokunmaz |

**Neden üç ayrı adım?** Motor, her yeniden yazmadan hemen önce `Evaluate`'i **güncel** anlamsal model üzerinde tekrar çağırabilmek ister. Adımlar tek bir "düzelt" metodunda birleşik olsaydı bu mümkün olmazdı.

**Arayüz Ayrımı (ISP):** RF004–RF007 yalnızca `ICodeSmellDetector` uygular; destekleyemeyecekleri yeniden yazma metotlarını taşımak zorunda kalmazlar.

**Şablon Metot (Template Method):** tespit döngüsü bütün düzeltme kuralları için aynıdır, bu yüzden bir kez `FixableRuleBase.Detect` içinde yazılmıştır:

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

Somut kural yalnızca `Rule`, `IsMatch`, `Evaluate`, `CreateEdit` ve `Describe` üyelerini sağlar. `IsSmell`, kokunun yalnızca anlamsal modelle anlaşılabildiği kurallar içindir (ör. "bu değişken kullanılıyor mu?"); varsayılanı `true`'dur. İlk üç kural gibi bir düğümü tek bir düğümle değiştiren kurallar ara sınıf `RefactoringRuleBase`'ten türer ve yalnızca `CreateReplacement` yazar; taban sınıf sonucu `CodeEdit.Substitute` ile sarar. Dikkat: `Unsafe` kararında bulgu **yine de** listeye eklenir; yalnızca önerilen kod üretilmez.

**DI kaydı:** düzeltilebilir bir kural tek nesnedir ama iki arayüz üzerinden görünür. `CSharpLanguageServiceCollectionExtensions.AddRefactoringRule<TRule>` aynı Singleton örneği hem `ICodeSmellDetector` hem `IRefactoringRule` olarak kaydeder; analizör birincisini, motor ikincisini `IEnumerable<…>` olarak alır (bkz. [05_DEPENDENCY_INJECTION.md](05_DEPENDENCY_INJECTION.md)).

Ortak güvenlik yardımcıları `RefactorIQ.Languages.CSharp/Refactoring/Safety/` klasöründedir:

| Sınıf | Görevi |
|---|---|
| `BooleanExpressions` | "Bu ifade düz `bool` mü?" (`CheckPlainBoolean`), "operatör yerleşik mi?" (`IsBuiltInOperator`), olumsuzlama kurma (`Negate`, `Not`), parantez yönetimi (`StripParentheses`, `UnwrapWhereRedundant`) |
| `SyntaxGuards` | Bağlam soruları: içeride yorum/yönerge var mı, expression tree içinde mi, `[CallerArgumentExpression]` tarafından gözleniyor mu |
| `SemanticSafetyVerifier` | Düzeltme öncesi ve sonrası "anlam fotoğrafı" (`SemanticSnapshot`) çeker; motor ikisini karşılaştırır |

`CheckPlainBoolean`'ın çekirdeği, tür bilgisinin nasıl karara dönüştüğünü gösterir:

`RefactorIQ.Languages.CSharp/Refactoring/Safety/BooleanExpressions.cs`
```csharp
        if (type.TypeKind == TypeKind.Dynamic)
        {
            return FixDecision.Unsafe(ReasonCodes.DynamicOperand);
        }

        if (type.OriginalDefinition.SpecialType == SpecialType.System_Nullable_T)
        {
            // "flag == true" on bool? also answers "is it null?", so removing the comparison changes the meaning.
            return FixDecision.Unsafe(ReasonCodes.NullableOperand);
        }
```

---

## 4. Güvenlik matrisi

Her satır, saf bir yeniden yazmanın yanlış olacağı bir durumu, kodun bunu nasıl denetlediğini ve bunu sınayan gerçek testi gösterir. Test sınıfı kısaltmaları: **RBC** = `Unit/Rules/RedundantBooleanComparisonTests.cs`, **RIE** = `Unit/Rules/RedundantIfElseTests.cs`, **DN** = `Unit/Rules/DoubleNegationTests.cs`, **ENG** = `Unit/Engine/RefactoringEngineTests.cs` (hepsi `RefactorIQ.Tests/` altında).

| Durum | Saf yeniden yazma neden yanlış? | Kod nasıl denetliyor? | Sonuç | Test |
|---|---|---|---|---|
| Nullable `bool?` | `maybe == true` → `maybe`: `null` için "false" yanıtı kaybolur, tür `bool?` olur | `BooleanExpressions.CheckPlainBoolean` (tür `Nullable<T>` mi?); RF002'de dönüş türü için `RedundantIfElseRule.IsUsedAsBoolean` | Raporlanır, düzeltilmez: `NullableOperand` (RF002 dönüş türü: `ReturnTypeNotBoolean`) | RBC, DN `Operands_that_are_not_plain_bool_are_reported_but_not_fixed`; RIE `Cases_whose_safety_cannot_be_verified_are_reported_but_not_fixed` |
| `dynamic` | `value == true`: hangi operatörün çalışacağı ancak çalışma zamanında belli olur | `CheckPlainBoolean` (`TypeKind.Dynamic`) | Düzeltilmez: `DynamicOperand` | Aynı üç test |
| Kullanıcı tanımlı operatör | `custom == true`: sınıfın kendi `==`, `!` ya da `true`/`false` operatörü herhangi bir şey yapabilir | RF001'in `Evaluate` metodu (`MethodKind.UserDefinedOperator`), `BooleanExpressions.IsBuiltInOperator` (RF001, RF003), `CheckPlainBoolean` | Düzeltilmez: `UserDefinedOperator` | Aynı üç test (`Flag`, `Toggle`, `Truthy` yardımcı türleri) |
| Örtük / açık dönüşüm | `convertible == true`: karşılaştırma kullanıcının `implicit operator bool` dönüşümünü çalıştırır | `CheckPlainBoolean` (`GetConversion(...).IsUserDefined` / `IsIdentity`); RF002: `IsUsedAsBoolean` (metot `object` döndürüyorsa `true` kutulanır) | Düzeltilmez: `ImplicitConversion` / `ReturnTypeNotBoolean`. Açık dönüştürme `(bool)boxed` işlenenin parçası olarak korunur ve düzeltilir | Aynı üç test; RBC, RIE, DN `Explicit_cast_stays_part_of_the_…`; DN `Boxing_conversion_of_the_whole_expression_is_unchanged` |
| Expression tree ve LINQ sorgusu | `Expression<Func<bool,bool>> f = x => x == true;`: lambda veri olarak saklanır, biçimi çalışma zamanında incelenir | `SyntaxGuards.IsInsideExpressionTree` (üstte `QueryExpressionSyntax` ya da `System.Linq.Expressions.Expression`'dan türeyen türe dönüşen lambda) | Düzeltilmez: `InsideExpressionTree`. RF002 için ayrı denetim gerekmez: deyim gövdeli lambda expression tree içinde zaten derlenmez → `SourceHasCompilationErrors` | RBC `Comparison_inside_an_expression_tree_is_not_fixed`, `…_stored_as_LambdaExpression_is_not_fixed`; DN `Negation_inside_an_expression_tree_is_not_fixed`, `Negation_inside_a_linq_query_is_not_fixed`; RIE `Statement_inside_an_expression_tree_cannot_compile_and_is_therefore_never_fixed` |
| Operatör önceliği | `(a && b) == false` → `!a && b` anlamı değiştirir; doğrusu `!(a && b)` | `BooleanExpressions.Negate` (basit işlenen değilse önce parantezler); ayrıca motorun yapısal doğrulaması (bölüm 5, aşama 1) | Doğru gruplamayla düzeltilir; hatalı bir kural `StructuralValidationFailed` ile geri alınır | RBC `Grouping_of_the_surrounding_expression_is_preserved`; ENG `Fix_that_changes_operator_grouping_is_rolled_back_as_a_structural_failure` |
| Parantezli ifadeler | `!(!x)`, `if ((flag))`, `return (true);` biçimleri tanınmalı; anlam taşıyan parantez silinmemeli | `BooleanExpressions.StripParentheses` (tanıma), `UnwrapWhereRedundant` (parantez yalnızca etkisiz konumlarda kaldırılır) | Düzeltilir; diğer konumlarda parantez yazıldığı gibi kalır | RIE `Every_shape_is_detected_and_fixed`; DN `Every_chain_is_reported_once_and_reduced`; RBC `Grouping_…` |
| Yan etkiler | `Next() == true`: çağrı tam bir kez kalmalı; `if` dallarındaki ek deyimler kaybolmamalı | Kurallar işlenen düğümünü kopyalamadan yeniden kullanır; `RedundantIfElseRule.IsMatch` dalda tek `return` ister; `SemanticSafetyVerifier` çağrı, atama, `++/--`, `await` ve nesne oluşturmayı **sırasıyla** karşılaştırır | Düzeltilir; bir çağrıyı düşüren kural `SemanticMismatch` ile geri alınır | RBC `Operand_with_side_effects_is_evaluated_exactly_once_before_and_after`; RIE `Statements_that_are_not_a_pure_true_false_if_else_are_not_reported`; ENG `Fix_that_drops_a_method_call_is_rolled_back_as_a_semantic_mismatch` |
| Aşırı yükleme çözümü | `Check(number) == true`: düzeltmeden sonra da `Check(int)` çağrılmalı, `Check(long)` değil | `SemanticSnapshot` her çağrının tam nitelikli sembolünü tutar; `Matches` farkı yakalar | Düzeltilir; fark olursa `SemanticMismatch` | RBC `Overload_chosen_for_the_operand_stays_the_same`; RIE `Condition_with_side_effects_and_overloads_is_kept_exactly_once`; DN `Operand_with_side_effects_and_overloads_is_kept_exactly_once` |
| Yorumlar / trivia | `flag /* neden */ == true`: aradaki yorum silinirdi | `SyntaxGuards.HasInteriorCommentOrDirective` (ilk belirteçten önceki ve son belirteçten sonraki trivia serbest; aradaki her yorum engeldir) | İçeride yorum varsa düzeltilmez: `ContainsCommentOrDirective`. Çevredeki yorum, boşluk ve satır sonları aynen korunur | RBC, RIE, DN `…containing_a_comment_or_directive_is_not_fixed`; RBC `Comments_and_whitespace_around_the_comparison_are_preserved`; ENG `Line_endings_and_untouched_text_are_preserved_byte_for_byte` |
| Önişlemci yönergeleri | İfadenin ortasında `#if DEBUG … #else … #endif`: derleme sembolüne göre farklı kod | Aynı denetim; yönergeler ve devre dışı kod da trivia'dır | Düzeltilmez: `ContainsCommentOrDirective` | Aynı testlerin `#if` içeren `[InlineData]` satırları |
| `CallerArgumentExpression` | `Describe(flag == true)`: çağrılan metot argümanın **metnini** görür; `"flag == true"` → `"flag"` olur | `SyntaxGuards.IsObservedByCallerArgumentExpression` (işlem ağacında `IArgumentOperation` aranır; kardeş parametrelerde bu parametreyi adlandıran öznitelik var mı?) | Düzeltilmez: `CallerArgumentExpression`. Aynı çağrının yakalanmayan argümanı düzeltilir | RBC `Comparison_captured_by_CallerArgumentExpression_is_not_fixed`, `Comparison_captured_through_any_argument_shape_is_not_fixed`, `Argument_of_an_ordinary_parameter_is_still_fixed_next_to_a_captured_one`; RIE `Statement_lambda_captured_by_CallerArgumentExpression_is_not_fixed`; DN `Negation_captured_by_CallerArgumentExpression_is_not_fixed` |
| Çözülemeyen tür / derlenmeyen kaynak | Türü bilinmeyen bir ifade hakkında hiçbir güvenlik kararı verilemez | `CheckPlainBoolean` (`TypeKind.Error`); `CSharpCodeAnalyzer.ToFinding`; motorun ilk kontrolü | `OperandTypeUnresolved` / `SourceHasCompilationErrors`; kaynak hiç yeniden yazılmaz | `Unit/Analysis/CodeAnalyzerTests.cs` `Compilation_errors_keep_detection_but_disable_every_automatic_fix`; ENG `Source_with_compilation_errors_is_never_rewritten` |

Düzeltmenin reddedildiği sekiz tipik durum (`bool?`, `dynamic`, kullanıcı tanımlı operatör, örtük dönüşüm, expression tree, içeride yorum, `CallerArgumentExpression`, `object` dönüş türü) tek bir örnek dosyada toplanmıştır: `Samples/UnsafeRefactoringExample.cs`. `SampleCatalogTests.Unsafe_sample_reports_every_case_with_its_reason_and_fixes_none` testi sekiz bulgunun sekiz farklı gerekçeyle raporlandığını ve kaynağın bayt bayt değişmeden kaldığını doğrular. Arayüzde:

![Güvensiz düzeltmelerin reddedilmesi](screenshots/08-unsafe-fixes-refused-en.png)

---

## 5. Motor: `CSharpRefactoringEngine` adım adım

Motor `ICodeRefactorer` arayüzünü uygular; kurucusuna `IEnumerable<IRefactoringRule>` enjekte edilir ve kuralları kimliğe göre sıralar. Girdi bir `RefactoringRequest(Source, Targets)`'tir: `Targets == null` "güvenli olan her şeyi uygula", dolu liste ise "yalnızca şu bulguları uygula" demektir.

![Refactoring sıra diyagramı](diagrams/06-sequence-refactor.png)

**0. Giriş koşulu.** Kaynak yeniden ayrıştırılır (`CSharpAnalysisContextFactory.Create`). Sözdizimi ya da derleme hatası varsa hiçbir şey yapılmaz; istenen her hedef `SourceHasSyntaxErrors` / `SourceHasCompilationErrors` gerekçesiyle `Rejected` döner (`Unchanged`).

**1. Adayları bul (`FindCandidates`).** Bütün kuralların `Detect` sonuçları `(Span.Start, Span.Length, RuleId)` ile sıralanır.

**2. Seç.** İlk geçişte hedef listesi verilmişse `SelectRequestedTargets` her hedefi kural + konum + uzunluk ile adaylarla eşler. Bulunamayan hedef `TargetNotFound`, güvenli olmayan hedef kendi gerekçesiyle `Rejected` kaydedilir. Hedef listesi yoksa `Safe` adayların hepsi seçilir.

**3. Düğümleri işaretle (annotation).** İlk düzeltme uygulandığı anda geri kalan bütün konumlar kayar; eski `Span` değerleri artık geçersizdir. Bu yüzden `ApplyPass` seçilen her düğüme benzersiz bir `SyntaxAnnotation` iliştirir. İşaret düğümle birlikte taşınır; sonraki adımlar düğümü yeni ağaçta `GetAnnotatedNodes` ile bulur. Bayat düğüm ya da bayat konum hiçbir zaman kullanılmaz.

**4. İçten dışa sırala.**

`RefactorIQ.Languages.CSharp/Refactoring/CSharpRefactoringEngine.cs`
```csharp
        var ordered = selected
            .OrderBy(candidate => candidate.Smell.Span.End)
            .ThenBy(candidate => candidate.Smell.Span.Length)
            .ThenBy(candidate => candidate.Rule.Rule.Id, StringComparer.Ordinal);
```

İç içe iki düzeltmede içteki önce biter (bitiş konumu daha küçüktür), dolayısıyla önce o uygulanır. Örnek: `if (flag == true) { return true; } else { return false; }` → önce RF001 (`if (flag) …`), sonra RF002 (`return flag;`), tek geçişte. Test: ENG `Overlapping_fixes_are_applied_inner_first_in_one_pass`.

**5. Her düzeltme tek başına bir adımdır (`ApplyStep`).**

1. Düğüm işaretinden bulunur. Yoksa ya da artık `IsMatch` değilse: `NotApplicable` / `NoLongerApplicable`.
2. `Evaluate` **güncel ağacın anlamsal modeli** üzerinde yeniden çalıştırılır. Güvenli değilse: `Rejected` + gerekçe.
3. Düzeltme öncesi anlam fotoğrafı alınır, yeni düğüm üretilir, aday ağaç ve aday bağlam kurulur:

```csharp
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

`CSharpAnalysisContextFactory.WithRoot` derlemeyi baştan kurmaz, yalnızca ağacı değiştirir (`ReplaceSyntaxTree`); böylece her adım yeni bir anlamsal model alır ve işaretler kaybolmaz.

**6. Adımı doğrula (`ValidateStep`).** Üç aşama, ilk başarısızlıkta durur:

| Aşama | Kontrol | Başarısızlık kodu |
|---|---|---|
| 1. Sözdizimi + yapı | Aday ağaçta sözdizimi hatası yok; ağacın **yazdırılmış metni** yeniden ayrıştırıldığında hatasız ve aynı ağaca eşdeğer (`IsEquivalentTo`). `!(a && b)` anlamındaki bir ağacın `!a && b` diye yazdırılması burada yakalanır | `StructuralValidationFailed` |
| 2. Anlam | Yeni düğümün `SemanticSnapshot`'ı eskisiyle eşleşmeli: değerin türü, dönüştürüldüğü tür ve bağlanan semboller aynı sırada aynı | `SemanticMismatch` |
| 3. Derleyici | Değişikliği içeren üyenin (metot, özellik…) aralığında hata tanılaması yok | `CompilationValidationFailed` |

**7. Geri alma (rollback).** Yukarıdaki kodun son satırına dikkat: başarısızlıkta eski `context` döndürülür. Ağaçlar değiştirilemez olduğundan geri alma, yeni ağacı **kullanmamaktan** ibarettir; geri yüklenecek bir şey yoktur. Diğer adımlar etkilenmez: ENG `Fix_that_drops_a_method_call_is_rolled_back_as_a_semantic_mismatch` testinde zararlı adım reddedilirken aynı satırdaki RF001 düzeltmesi uygulanmış kalır.

**8. Sabit nokta (fixed point).** Bir düzeltme yeni bir koku doğurabilir: `return !(flag == false);` ilk geçişte `return !(!flag);` olur; bu artık bir çift olumsuzlamadır ve ikinci geçişte `return flag;` olur (ENG `Fix_that_creates_a_new_smell_is_followed_up_in_the_next_pass`). "Tümünü uygula" kipinde motor, bir geçiş hiçbir şey uygulamayana kadar 1–7. adımları yineler. Sonsuz döngüye karşı `AnalysisOptions.MaxFixedPointPasses` (varsayılan 10) sınırı vardır; sınıra gelindiğinde hâlâ güvenli aday varsa `ReachedFixedPoint = false` döner (ENG `Pass_limit_stops_the_loop_and_reports_that_the_fixed_point_was_not_reached`, `Rule_that_never_converges_is_stopped_by_the_pass_limit`). Belirli bulgular istendiğinde ise **tek geçiş** yapılır (ENG `Selected_fixes_do_not_trigger_follow_up_passes`).

**9. Son kapı.** Bütün adımlardan sonra dosyanın tamamı bir kez daha doğrulanır (`CSharpCodeValidator.Validate`). Adım doğrulaması yalnızca değişen üyeye bakar; başka bir üyeyi bozan bir değişiklik burada yakalanır. Sonuç derlenmiyorsa **hiçbir şey tutulmaz**: özgün kaynak döner ve `Applied` görünen bütün adımlar `CompilationValidationFailed` ile `Rejected` olur (ENG `Fix_that_breaks_code_outside_the_rewritten_member_is_stopped_by_the_final_compilation_check`).

**10. Sonuç.** `RefactoringOutcome`: yeni kaynak (`Root.ToFullString()`), `Changed`, her girişim için bir `FixResult` (durum, gerekçe, önce/sonra metni, geçiş numarası), `Passes` (en az bir düzeltme uygulayan geçiş sayısı), `ReachedFixedPoint` ve son doğrulama raporu.

Motorun kendi doğrulamasını sınamak için testlerde bilerek hatalı kurallar vardır (`RefactorIQ.Tests/Support/BrokenRules.cs`): her biri `Evaluate`'ten "güvenli" döner ve zararlı (ya da `NeverConvergesRule` örneğindeki gibi hiç bitmeyen) bir yeniden yazma üretir. Bu kurallar yalnızca test projesindedir.

---

## 6. Belirlenimcilik ve idempotans

**Belirlenimcilik (determinism):** aynı girdi → aynı çıktı ve aynı düzeltme sırası. Motor tarafındaki önlemler: kurallar kimliğe göre sıralanır, adaylar ve adımlar açık anahtarlarla sıralanır, saat/GUID/rastgelelik kullanılmaz. Analiz tarafındaki önlemler ve `DeterminismTests` için bkz. [07_ROSLYN.md](07_ROSLYN.md#8-belirlenimcilik-determinism).

**İdempotans (idempotence):** `Refactor(Refactor(x)) == Refactor(x)`. Düzeltilmiş kodu yeniden düzeltmek hiçbir şeyi değiştirmemelidir. Bunu sağlayan şey sabit noktadır: "tümünü uygula" geriye güvenli aday kalmayana kadar çalıştığı için ikinci çalıştırmada uygulanacak bir şey bulunmaz.

| Ne sınanıyor? | Test |
|---|---|
| İkinci çalıştırma: `Changed = false`, düzeltme yok, `Passes = 0` | ENG `Second_run_changes_nothing` |
| On üç örnek dosyanın hepsi için iki kez = bir kez | `Unit/Samples/SampleCatalogTests.cs` `Refactoring_any_sample_twice_equals_refactoring_it_once` |
| Düzeltilmiş kodda düzeltilebilir bulgu kalmıyor ve kod derleniyor | `SampleCatalogTests.Refactored_sample_still_compiles_and_has_no_fixable_finding_left` |
| Çok geçiş gerektiren örnek sonra kararlı kalıyor | `SampleCatalogTests.Idempotence_sample_needs_follow_up_passes_and_then_stays_stable` |
| API üzerinden iki kez "tümünü uygula": ikincisi hiçbir şey yazmıyor | `Integration/RefactoringApiTests.cs` `Applying_everything_twice_changes_nothing_the_second_time` |
| Tek tek seçerek uygulamak = tümünü uygulamak | ENG `Selecting_both_overlapping_findings_gives_the_same_result_as_apply_all` |

Canlı gösterimde `Samples/IdempotenceExample.cs` kullanılır (bkz. [12_DEMO_SCRIPT.md](12_DEMO_SCRIPT.md)). Güncel test sonuçları: [13_TEST_REPORT.md](13_TEST_REPORT.md).

---

## 7. Motorun üstündeki uygulama akışı: `RefactoringService`

Motor yalnızca "şu metne şu düzeltmeleri uygula" bilir. Kullanıcı, veritabanı ve sürüm bilgisi `RefactorIQ.Business/Services/RefactoringService.cs` içindedir. Uç noktalar (`RefactoringController`): `POST /api/analyses/{id}/refactor/preview`, `/apply`, `/undo` (ayrıntı: [15_API_REFERENCE.md](15_API_REFERENCE.md)).

**Saklanan durum:** değişmez `OriginalCode` + hangi önerilerin uygulandığı. `RefactoredCode` yerinde düzenlenmez ve istemciden alınmaz; her işlem onu özgün koddan **yeniden hesaplar**:

```csharp
        var refactorer = languages.GetRequired(analysis.Language).Refactorer;
        var request = new RefactoringRequest(analysis.OriginalCode, targets);
        return runner.RunAsync(token => refactorer.Refactor(request, token), cancellationToken);
```

Bu tek karar dört sorunu birden çözer: bayat konum olmaz, geri alma basitleşir, sonuç belirlenimci olur ve istemci sunucuya kod enjekte edemez (`RefactoringApiTests.Code_sent_by_the_client_is_never_used`). Servis Roslyn'i tanımaz; yalnızca `ILanguageRegistry` üzerinden `ICodeRefactorer` ve `ICodeValidator` arayüzlerini görür ve her çağrıyı `IAnalysisRunner` içinden yapar.

### Hedeflerin belirlenmesi (`ComputeAsync`)

| İstek | Motora giden hedefler |
|---|---|
| `mode = "all"` | `null` → her güvenli düzeltme, sabit noktaya kadar |
| `mode = "selected"` | Şimdiye kadar uygulananlar ∪ şimdi seçilenler (tek geçiş) |
| `mode = "selected"`, ama daha önce "tümü" uygulanmış (`CleanupApplied`) | `null` |

Kaynağın durumu `Valid` değilse 409 `refactoring.unavailable` döner. Seçim boşsa, başka bir analize aitse ya da otomatik düzeltmesi olmayan bir bulguyu içeriyorsa 400 `refactoring.invalid_selection` döner (`ResolveSelection`).

### Önizleme (`PreviewAsync`)

Sahiplik kontrolü (`IOwnedAnalysisReader`) → hesaplama → sonuç. **Hiçbir şey kaydedilmez** (`RefactoringApiTests.Preview_computes_the_result_but_stores_nothing`). Yanıtta iki değer geri verilir: analizin o anki `Version` değeri ve bir `PreviewHash` (analiz kimliği, sürüm ve ortaya çıkan kodun birlikte alınan SHA-256 özeti).

![Önizleme: fark görünümü](screenshots/05-preview-diff-en.png)

### Uygulama (`ApplyAsync`)

1. Sahiplik kontrolü; `ExpectedVersion` **zorunludur** ve güncel sürümle eşleşmelidir (eksikse 400, eskiyse 409 `concurrency.conflict`).
2. Sonuç sunucuda **yeniden hesaplanır**; önizlemede gösterilen kod kullanılmaz.
3. `PreviewHash` gönderildiyse yeni hesaplanan özetle karşılaştırılır; farklıysa 409 `refactoring.stale_preview`. Böylece kullanıcı gördüğünden farklı bir şeyi onaylamış olamaz (`Apply_stores_exactly_what_the_preview_showed`, `Requests_based_on_an_old_version_or_an_old_preview_are_refused_and_change_nothing`).
4. Kod değişiyorsa son metin, motordan bağımsız olarak `ICodeValidator` ile bir kez daha doğrulanır (`ValidateIndependentlyAsync`). Başarısızsa hiçbir şey kaydedilmez.
5. `RecordFixes`: `CurrentBatch` artar, `RefactoredCode` yazılır, uygulanan önerilerin durumu `Applied` / `Passed`, bulgunun durumu `Fixed` olur; reddedilenler `Rejected` / `Failed` + gerekçe koduyla işaretlenir.
6. Tek `IUnitOfWork.SaveChangesAsync` = tek işlem (transaction). Satır bu arada değiştiyse veritabanı düzeyindeki iyimser eşzamanlılık (optimistic concurrency) denetimi 409 döndürür (`Two_simultaneous_applies_cannot_both_win`).

### Geri alma (`UndoAsync`) ve partiler (batch)

Kod değiştiren her uygulama işlemi bir parti numarası alır (`Analysis.CurrentBatch`, `RefactoringSuggestion.AppliedBatch`). Geri alma **en son partiyi** geri çevirir: o partinin önerileri `Pending` olur, `CurrentBatch` bir azalır ve kod, hâlâ uygulanmış duran önerilerle özgün koddan yeniden hesaplanır. Uygulanmış öneri kalmadıysa `RefactoredCode` `null` olur. Geri alınacak parti yoksa 409 `refactoring.nothing_to_undo` döner. Test: `Selected_fixes_accumulate_and_undo_takes_back_one_apply_at_a_time`.

İkinci ve sonraki geçişlerde uygulanan "takip" düzeltmelerinin veritabanında kendi bulgu satırı yoktur (özgün kodda bir konumları yoktur); sayıları `Analysis.FollowUpFixCount` alanında tutulur.

Sürüm alanının veritabanı tarafı (PostgreSQL `xmin`): [03_DATABASE.md](03_DATABASE.md).

---

## 8. Arayüzdeki "Validation" aşamaları ve `NotRun`

Önizleme ve sonuç ekranındaki "Validation" kutusu `ValidationReportDto`'nun üç alanını, sunucunun gönderdiği değerle aynen gösterir (`RefactorIQ.Presentation/src/pages/Analyzer/refactoring/ValidationStages.tsx`). Değerleri `RefactoringService.ToValidation` üretir:

`RefactorIQ.Business/Services/RefactoringService.cs`
```csharp
        var syntax = report.SyntaxValid ? StagePassed : StageFailed;
        var compilation = !report.SyntaxValid ? StageNotRun : report.CompilationValid ? StagePassed : StageFailed;
        var semantic = fixes.Any(fix => fix.Status == nameof(FixStatus.Applied)) ? StagePassed
            : fixes.Count > 0 ? StageFailed
            : StageNotRun;
```

| Arayüzdeki aşama | `Passed` | `Failed` | `NotRun` |
|---|---|---|---|
| Syntax validation | Sonuç metninde sözdizimi hatası yok | Var | — |
| Compilation validation | Derleyici hata bildirmiyor | Bildiriyor | Sözdizimi geçersiz olduğu için derleme denetimi yapılmadı |
| Semantic preconditions | Bu işlemde en az bir düzeltme bütün denetimlerden geçip uygulandı | Düzeltme denendi ama hiçbiri uygulanamadı | Bu işlemde denenecek yeni bir düzeltme yoktu |

`NotRun` ("Çalıştırılmadı") bilerek ayrı bir değerdir: **çalışmamış bir denetim "başarılı" diye gösterilmez.** Örneğin her şey geri alındığında motor hiç çalışmaz ve üç aşama da `NotRun` döner. Dürüst bir ayrıntı: "Semantic preconditions = Passed", işlemdeki her düzeltmenin uygulandığı anlamına gelmez; reddedilenler aynı ekranda gerekçeleriyle ayrıca listelenir.

![Önizleme: düzeltmeler ve doğrulama aşamaları](screenshots/05b-preview-validation-en.png)

Bu üç aşama **işlem** düzeyindedir. Her önerinin ayrıca kalıcı bir doğrulama durumu vardır (`ValidationStatus`: `NotValidated`, `Passed`, `Failed`, `Unavailable`); `Unavailable`, kaynak derlenmediği için doğrulamanın hiç yapılamayacağını söyler.

---

## 9. Dürüst iddia: derlenmesi neden kanıt değil?

Derleyici yalnızca kodun **geçerli** olduğunu söyler, **aynı şeyi yaptığını** değil. `(a + b) * c` ile `a + b * c` ikisi de derlenir; `Log() && flag` ile `flag` ikisi de derlenir. Testlerdeki bilerek hatalı kurallar tam bu örnekleri üretir ve derleme denetimi onları **yakalamaz**; yakalayan yapısal ve anlamsal denetimdir. Bu yüzden üç katman vardır:

1. **Ön koşullar** (`Evaluate`): dönüşüm yalnızca düz `bool` ve yerleşik operatörlerde, gözlenebilir metin/biçim bağımlılığı yokken yapılır.
2. **Anlamsal karşılaştırma** (`SemanticSafetyVerifier`): öncesi ve sonrası aynı türlere, aynı sembollere, aynı sırayla bağlanmalıdır.
3. **Derleyici doğrulaması**: adım başına, dosyanın tamamı için ve kaydetmeden önce bağımsız olarak.

Bu, güçlü bir **denetimdir**, matematiksel bir **kanıt** değildir. `SemanticSafetyVerifier` sınıfının kendi açıklaması da aynısını söyler ve arayüzdeki doğrulama kutusu "Başarılı bir denetim, davranışsal eşdeğerliğin kanıtı değildir." notunu taşır. Denetimin göremediği bilinen durumlar bölüm 11'dedir.

**Kullanıcı kodu asla çalıştırılmaz**; üretim kodunda `Emit` çağrısı yoktur (mimari testi: `SourceRuleTests.Production_code_never_executes_or_emits_code`). Ek kanıt olarak yalnızca **bizim yazdığımız** güvenilir bir test girdisi üzerinde davranış karşılaştırması yapılır: `RefactorIQ.Tests/Unit/Behaviour/BehaviourComparisonTests.cs` özgün ve düzeltilmiş kodu bütün girdi birleşimleriyle çalıştırıp sonuçları ve yan etkilerin sırasını karşılaştırır. Derleyip çalıştıran yardımcı sınıf (`TrustedFixtureRunner`) yalnızca test projesindedir.

---

## 10. Gerekçe kodları (`ReasonCodes`)

`RefactorIQ.Common/Errors/ErrorCodes.cs` içindeki `ReasonCodes` sınıfı. Arka uç yalnızca kodu döndürür; metni arayüz `reasons.<kod>` anahtarıyla çevirir (`RefactorIQ.Presentation/src/i18n/locales/{en,tr}/reasons.json`).

| Kod | Türkçe anlamı | Nerede üretilir |
|---|---|---|
| `ManualRefactoringRequired` | Kuralın otomatik düzeltmesi yok; elle düzenlenmeli | `FixDecision.Manual` (RF004–RF007) |
| `NullableOperand` | İşlenen `bool?`; karşılaştırma `null` durumunu da yanıtlıyor | `BooleanExpressions.CheckPlainBoolean` |
| `DynamicOperand` | İşlenen `dynamic`; türü çalışma zamanında belli olur | `CheckPlainBoolean` |
| `OperandTypeUnresolved` | İşlenenin türü çözülemedi | `CheckPlainBoolean` |
| `ImplicitConversion` | Kullanıcı tanımlı ya da örtük bir dönüşüm araya giriyor | `CheckPlainBoolean` |
| `UserDefinedOperator` | Kullanıcı tanımlı bir operatör kullanılıyor | `CheckPlainBoolean`, kuralların `Evaluate` metotları |
| `ReturnTypeNotBoolean` | Döndürülen sabit `bool` olarak kullanılmıyor (metot `object`, `bool?`, `dynamic`… döndürüyor) | `RedundantIfElseRule.Evaluate` |
| `InsideExpressionTree` | Kod bir expression tree ya da LINQ sorgusu içinde | `SyntaxGuards.IsInsideExpressionTree` |
| `ContainsCommentOrDirective` | İfadenin içinde yorum ya da önişlemci yönergesi var | `SyntaxGuards.HasInteriorCommentOrDirective` |
| `CallerArgumentExpression` | İfadenin metni `[CallerArgumentExpression]` ile yakalanıyor | `SyntaxGuards.IsObservedByCallerArgumentExpression` |
| `SourceHasSyntaxErrors` | Kaynakta sözdizimi hatası var; hiçbir şey yeniden yazılmaz | `CSharpRefactoringEngine` (giriş koşulu) |
| `SourceHasCompilationErrors` | Kaynak derlenmiyor; tespit var, düzeltme kapalı | `CSharpCodeAnalyzer.ToFinding`, motor (giriş koşulu) |
| `TargetNotFound` | İstenen bulgu güncel kodda bulunamadı | `SelectRequestedTargets` |
| `NoLongerApplicable` | Önceki bir düzeltmeden sonra düğüm artık kalıba uymuyor | `ApplyStep` |
| `StructuralValidationFailed` | Yeniden yazılan kod yapısal denetimden geçemedi; adım geri alındı | `ValidateStep` aşama 1 |
| `SemanticMismatch` | Öncesi/sonrası anlamsal karşılaştırma eşleşmedi; adım geri alındı | `ValidateStep` aşama 2 |
| `CompilationValidationFailed` | Değişiklik yeni derleme hatası doğuracaktı; geri alındı | `ValidateStep` aşama 3, son kapı |

---

## 11. Bilinen sınırlar

`docs/ARCHITECTURE.md` bölüm 7'de kayıtlı, bağımsız incelemede doğrulanmış sınırların refactoring ile ilgili olanları (tam liste: [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md)):

- **Takma ad (aliasing).** Bir değer ifadesini değişkenin kendisiyle değiştiren düzeltme (`F(x == true)` → `F(x)`), çağrılan metot argümanı `in` başvurusuyla alıyorsa ya da alıcı bir `struct` ise ve aynı değişkeni değiştiriyorsa davranışı değiştirir. Anlam fotoğrafı yalnızca yeniden yazılan düğümü karşılaştırdığı için bu durum **yakalanmaz**.
- **Demet (tuple) adları.** Demet sabiti içindeki bir düzeltme, derleyicinin çıkardığı öğe adını değiştirir. Bu da yakalanmaz.
- **Önerilip reddedilen biçimler.** `return(x)==true;`, `return!!x;` ve `(a == true)!` gibi birkaç biçim düzeltilebilir olarak sunulur, sonra motorun yapısal doğrulaması tarafından reddedilir. Kod değişmeden kalır ve ret gerekçesi gösterilir: güvenlik ihlali yoktur, ama kullanıcıya sunulan öneri gerçekleşmez.
- **Kapsam.** Sekiz otomatik düzeltme vardır (RF004–RF007 yalnızca öneri verir); tek dosya analiz edilir; başvurular yerel .NET çalışma zamanıyla sınırlıdır.
- **İptal edilemeyen derleyici işi.** Bazı derleyici aşamaları iptali dikkate almaz; süre sınırı çağırana yanıt verir ama analiz yuvası iş bitene kadar dolu kalır (bkz. [07_ROSLYN.md](07_ROSLYN.md#7-kaynak-koruması)).

---

## Hocaya nasıl anlatırım?

"Kod kokusunu tespit etmek bir gözlem, refactoring ise bir müdahaledir; bu yüzden on iki kuralın yalnızca sekizi düzeltme yapar ve onlar da yalnızca güvenliği doğrulanabilen durumlarda. Düzeltebilen her kural `IRefactoringRule` arayüzünü uygular: `IsMatch` biçime bakar, `Evaluate` anlamsal modelle ön koşulları denetler, `CreateEdit` düzeltmeyi tarif eder. `bool?`, `dynamic`, kullanıcı tanımlı operatör, expression tree ya da `CallerArgumentExpression` gibi durumlarda bulgu raporlanır ama bir gerekçe koduyla düzeltilmeden bırakılır. Motor her düzeltmeyi tek başına uygular: düğümü işaretinden bulur, ön koşulları güncel anlamsal modelde yeniden denetler, yeniden yazar, sonra yapıyı, anlamı ve derlemeyi doğrular; biri başarısız olursa ağaçlar değiştirilemez olduğu için eski ağacı tutmak geri almanın kendisidir. 'Tümünü uygula' sabit noktaya kadar yinelenir, bu yüzden ikinci çalıştırma hiçbir şeyi değiştirmez. Servis katmanında sonuç her zaman değişmez özgün koddan yeniden hesaplanır; istemciden gelen koda güvenilmez, eski sürüm ya da eski önizleme 409 ile reddedilir. İddiam davranış eşdeğerliğini kanıtladığım değil; her düzeltmenin ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmış olduğudur — kullanıcı kodu hiçbir zaman çalıştırılmaz."
