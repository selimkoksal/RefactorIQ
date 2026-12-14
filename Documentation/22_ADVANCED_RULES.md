# 22 — Yeni Kurallar: RF008–RF012

## Bu doküman ne işe yarar?

Projeye sonradan eklenen beş kuralı başlangıç düzeyinde anlatır: her kuralın **ne aradığı**, **hangi sınıfta** yazıldığı, **hangi Roslyn mekanizmasını** kullandığı, **ne zaman düzeltmediği** ve **SOLID ile ilişkisi**. Sonunda hocanın sorabileceği sorular ve kısa cevapları vardır. İlk yedi kural ve motorun genel çalışması burada yeniden anlatılmaz; önce [07_ROSLYN.md](07_ROSLYN.md) ve [08_REFACTORING.md](08_REFACTORING.md) okunmalıdır.

Bu beş kuralla birlikte araç **12 kuralı tespit eder, 8'ini otomatik düzeltir** (RF001–RF003 ve RF008–RF012). RF004–RF007 eskisi gibi yalnızca tespit eder ve öneri verir.

Projenin iddiası değişmedi: her düzeltme **ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmış** bir dönüşümdür. Davranış eşdeğerliği kanıtlanmış değildir; güvenliği doğrulanamayan her durumda bulgu raporlanır, gerekçesi yazılır ve **kod değiştirilmez**.

---

## 1. Beş kural tek tabloda

| Kimlik | Ad | Sınıf | Düzeltme ne yapar? | Asıl Roslyn mekanizması |
|---|---|---|---|---|
| RF008 | Unused Local Variable (Kullanılmayan Yerel Değişken) | `UnusedLocalVariableRule` | Tanımı satırıyla birlikte siler | `GetDeclaredSymbol` + `GetSymbolInfo` ile başvuru arama |
| RF009 | Redundant Else (Gereksiz Else) | `RedundantElseRule` | `else` bloğunu açar, deyimleri `if`'in arkasına taşır | `AnalyzeControlFlow` (kontrol akışı analizi) |
| RF010 | Redundant Cast (Gereksiz Tür Dönüşümü) | `RedundantCastRule` | `(int)count` → `count` | `GetTypeInfo` + `ClassifyConversion` |
| RF011 | Unused Using Directive (Kullanılmayan Using) | `UnusedUsingDirectiveRule` | `using` satırını siler | Derleyici tanısı **CS8019** |
| RF012 | Redundant Parentheses (Gereksiz Parantez) | `RedundantParenthesesRule` | `return (x);` → `return x;` | Sözdizimi ağacındaki konum + yapısal gidiş-dönüş kontrolü |

Beş sınıfın hepsi `RefactorIQ.Languages.CSharp/Refactoring/` klasöründedir; testleri `RefactorIQ.Tests/Unit/Rules/` altında aynı adla (`...Tests.cs`) durur. Arayüzde denemek için hazır örnek: `Samples/AdvancedRefactoringExample.cs` (bölüm 9).

---

## 2. Motor nasıl genişletildi? (yeniden yazılmadı)

İlk üç kuralın düzeltmesi hep aynı biçimdeydi: **bir düğüm, başka bir düğüme dönüşür** (`x == true` → `x`). Yeni kurallar iki yeni biçim gerektirdi:

- **Silme:** bir değişken tanımı ya da `using` satırı tamamen kalkar (RF008, RF011).
- **Açma:** bir `if-else` deyimi, birden çok deyime dönüşür (RF009).

Bunun için motorun algoritması değişmedi; yalnızca "düzeltme" kavramı küçük bir kayıt tipiyle tarif edilir oldu:

`RefactorIQ.Languages.CSharp/Refactoring/CodeEdit.cs`
```csharp
public sealed record CodeEdit(IReadOnlyList<SyntaxNode> Replacement, IReadOnlyList<SyntaxNode> Preserved)
{
    public static CodeEdit Substitute(SyntaxNode matched, SyntaxNode replacement) => new([replacement], [matched]);
    public static CodeEdit SubstituteKeeping(SyntaxNode preserved, SyntaxNode replacement) => new([replacement], [preserved]);
    public static CodeEdit Unfold(SyntaxNode matched, IReadOnlyList<SyntaxNode> replacement) => new(replacement, [matched]);
    public static CodeEdit Remove() => new([], []);
}
```

| Fabrika metodu | Anlamı | Kullanan kural |
|---|---|---|
| `Substitute` | Düğüm → tek düğüm; eski düğümün tamamı anlamını korumalı | RF001, RF002, RF003, RF012 |
| `SubstituteKeeping` | Düğüm → tek düğüm; yalnızca belirtilen parça korunmalı (cast'in tür adı bilerek atılır) | RF010 |
| `Unfold` | Bir deyim → birkaç deyim | RF009 |
| `Remove` | Düğüm satırıyla birlikte silinir | RF008, RF011 |

`Replacement` "yerine ne gelecek", `Preserved` ise "motor hangi parçanın anlamının değişmediğini karşılaştırsın" sorusunun cevabıdır. `IRefactoringRule` arayüzündeki üçüncü metot bu yüzden artık `CreateEdit` adını taşır ve `CodeEdit` döndürür.

**Sınıf hiyerarşisi (Template Method deseni):**

```
ICodeSmellDetector
   └── IRefactoringRule            IsMatch · Evaluate · CreateEdit
          └── FixableRuleBase       Detect döngüsü (ortak) + IsSmell kancası
                 ├── RefactoringRuleBase   CreateReplacement → CodeEdit.Substitute
                 │      ├── RedundantBooleanComparisonRule (RF001)
                 │      ├── RedundantIfElseRule (RF002)
                 │      ├── DoubleNegationRule (RF003)
                 │      └── RedundantParenthesesRule (RF012)
                 ├── UnusedLocalVariableRule (RF008)
                 ├── RedundantElseRule (RF009)
                 ├── RedundantCastRule (RF010)
                 └── UnusedUsingDirectiveRule (RF011)
```

- `FixableRuleBase.Detect` her kural için aynı döngüyü işletir: `IsMatch` (biçim) → `IsSmell` (anlamsal soru; varsayılanı `true`) → `Evaluate` (güvenli mi?) → `Describe` (mesaj).
- `IsSmell`, yalnızca biçime bakarak anlaşılamayan kokular içindir: "bu değişken kullanılıyor mu?" sorusunun cevabı sözdiziminde değil, anlamsal modeldedir. `IsSmell` `false` dönerse düğüm hiç raporlanmaz.
- `RefactoringRuleBase` eski üç kuralın taban sınıfıdır ve olduğu gibi kaldı; bu yüzden **RF001–RF003 sınıflarına dokunulmadı**.

**Motor tarafı** (`CSharpRefactoringEngine`): `ApplyEdit` metodu `CodeEdit`'e göre `RemoveNode` ya da `ReplaceNode` çağırır. Silmede düğümün **kendi satırı** gider; üstündeki boş satırlar ve yorum satırları bir sonraki belirtece (token) aktarılarak korunur (`RemoveWithItsLine`). Roslyn'in ağaçta tutamayacağı bir düzenleme (tek deyimin durabildiği yere iki deyim koymak gibi) istisna fırlatırsa adım `StructuralValidationFailed` gerekçesiyle reddedilir. Geri kalan her şey aynıdır: her adımda ön koşullar güncel anlamsal modelde yeniden denetlenir, sonuç yapısal, anlamsal ve derleme denetiminden geçer, başarısız adım geri alınır.

**Dürüst not:** silme düzenlemesinde `Preserved` boştur; yani motorun anlam karşılaştırması silinen kodu kapsamaz. Bir silmenin güvenliği **kuralın kendi ön koşullarına** (ör. "başlangıç değeri hiçbir şey çağırmıyor") ve derleme denetimine dayanır. Bu yüzden RF008 ve RF011'in ön koşulları bilerek dar tutulmuştur.

---

## 3. RF008 — Kullanılmayan Yerel Değişken

**Koku:** tanımlanmış ama bir daha hiç anılmamış yerel değişken ya da yerel sabit.

```csharp
int retries = 0;        // hiç kullanılmıyor → satır silinir
return items.Length;
```

**Nasıl bulur?**

1. `IsMatch`: tek değişkenli bir yerel tanım deyimi (`LocalDeclarationStatementSyntax`) ya da `int a, b;` gibi çok değişkenli bir tanımın içindeki tek değişken (`VariableDeclaratorSyntax`). Böylece `int used = a, unused = 1;` içinden yalnızca `unused` silinebilir.
2. `IsSmell`: `model.GetDeclaredSymbol(...)` ile değişkenin sembolü (`ILocalSymbol`) alınır. Sonra değişkenin içinde bulunduğu üyede aynı adı taşıyan bütün `IdentifierNameSyntax` düğümlerine `model.GetSymbolInfo(...)` sorulur. Biri bile bu sembole bağlanıyorsa değişken **kullanılıyordur**. Çözümlenemeyen bir ad da "kullanım" sayılır: şüphede değişken korunur.

Okuma, atama (`x = 5`), artırma (`x++`), lambda tarafından yakalanma ve `nameof(x)` hepsi kullanımdır. `out var`, desen değişkenleri (`is string s`), ayrıştırma (`var (a, b) = ...`) ve döngü değişkenleri bu kuralın konusu değildir; hiç raporlanmaz.

**Ne zaman düzeltmez?** (`Evaluate`)

| Durum | Gerekçe kodu | Neden |
|---|---|---|
| Başlangıç değeri bir metot, kurucu, property, indexer çağırıyor ya da hesap yapıyor (`a / b`, `a++`) | `InitializerHasSideEffects` | Satır silinirse çağrı da silinir: yan etki, fırlatılabilecek exception ve oluşturulan nesne kaybolur |
| Kullanıcı tanımlı örtük dönüşüm (`Money price = 5;`) | `InitializerHasSideEffects` | Dönüşüm operatörü sıradan koddur, her şeyi yapabilir |
| `using var stream = ...;` | `ResourceLifetime` | Tanım kalkarsa kapsam sonundaki `Dispose` çağrısı da kalkar |
| Tanımla aynı satırda yorum ya da üyede `#if` ile kapatılmış kod | `ContainsCommentOrDirective` | Yorum kaybolurdu; kapalı kod değişkeni başka bir derleme yapılandırmasında kullanıyor olabilir |
| Üst düzey deyim (top-level statement) | `NeedsEnclosingBlock` | O deyim ağaçta kendi sarmalayıcısında durur, boş bırakılamaz |

Güvenli sayılan başlangıç değerleri bilerek kısa bir listedir: **hiç yok**, sabit (`GetConstantValue`), `default`, `this` ya da bir yerel değişkenin/parametrenin düz okunması. Bunların hiçbiri bir şey çalıştırmaz ve exception fırlatamaz.

**Zincir:** `int a = x; int b = a; int c = b;` kodunda başta yalnızca `c` kullanılmıyordur. `c` silinince `b`, sonra `a` kullanılmaz olur; "tümünü uygula" sabit noktaya kadar yinelendiği için üçü de gider.

---

## 4. RF009 — Gereksiz Else

**Koku:** `if` dalı her zaman `return`, `throw`, `break` ya da `continue` ile bitiyorsa, `if`'ten sonraki koda zaten yalnızca koşul yanlışken ulaşılır. `else` sözcüğü ve süslü parantezleri bir bilgi taşımaz, yalnızca girinti ekler.

```csharp
if (name == null)                          if (name == null)
{                                          {
    throw new ArgumentNullException();         throw new ArgumentNullException();
}                                          }
else                              →
{                                          history.Add(name);
    history.Add(name);                     return name.Trim();
    return name.Trim();
}
```

Sonuç "koruma cümlesi" (guard clause) tarzıdır: istisnai durum başta elenir, ana akış girintisiz devam eder.

**Nasıl bulur?** "Bu dal her zaman çıkar mı?" sorusunu kural kendisi tahmin etmez, derleyiciye sorar:

```csharp
var flow = model.AnalyzeControlFlow(((IfStatementSyntax)node).Statement);
return flow is { Succeeded: true, EndPointIsReachable: false };
```

`EndPointIsReachable == false`, "bu deyimin sonuna hiçbir yoldan ulaşılamaz" demektir. İç içe `if`'ler, `try/catch`, döngüler dahil bütün yolları derleyicinin kontrol akışı analizi hesaplar.

**RF002 ile çakışmaz:** dalları yalnızca `return true;` / `return false;` olan if-else RF002'nin konusudur (tek bir `return koşul;` satırına iner). `RedundantElseRule.IsMatch` bu biçimi dışarıda bırakır; aynı deyim iki kez raporlanmaz.

**Ne zaman düzeltmez?**

| Durum | Gerekçe kodu | Neden |
|---|---|---|
| `else if` zinciri, süslü parantezsiz `else`, tek satıra yazılmış if-else, `if`'in kendisi bir bloğun doğrudan çocuğu değil | `NeedsEnclosingBlock` | Düzeltme deyimleri **satır satır** taşır; taşıyacağı düzgün bir blok ve gideceği bir yer olmalı |
| `else` bloğunda tanımlanan bir ad (değişken, yerel fonksiyon) üyenin başka bir yerinde de geçiyor | `NameConflictInScope` | Blok dışına çıkan ad başka bir tanımla çakışır ya da bugün bir **alanı** (field) kasteden kullanım yeni yerel değişkene bağlanır |
| `else` bloğunda `using var ...` var; ya da değişken tanımı var ve üyede `goto` kullanılıyor | `ResourceLifetime` | `Dispose` çağrısı dıştaki bloğun sonuna kayardı; `goto` ile blok yeniden çalışınca değişken artık "her seferinde yeni" olmazdı |
| `else` sözcüğüne ya da parantezlerine bağlı yorum/yönerge | `ContainsCommentOrDirective` | Silinen belirteçlerle birlikte yorum da kaybolurdu |

**Biçim nasıl korunur?** Formatter kullanılmaz. Taşınan her deyimin satır başındaki boşluğundan, `else` bloğunun eklediği girinti kadarı çıkarılır (`Outdent`). Deyimlerin içindeki yorumlar, çok satırlı çağrılar ve satır sonları (CRLF/LF) olduğu gibi kalır.

**Zincir:** iç içe iki gereksiz `else` varsa önce içteki açılır, sonraki geçişte dıştaki.

---

## 5. RF010 — Gereksiz Tür Dönüşümü

**Koku:** bir ifade, zaten sahip olduğu türe dönüştürülmüş: `count` bir `int` iken `(int)count`.

**Nasıl bulur?** Tamamen anlamsal bir sorudur:

```csharp
var targetType = model.GetTypeInfo(cast, cancellationToken).Type;       // (T)e ifadesinin türü
var operand = model.GetTypeInfo(cast.Expression, cancellationToken);    // e'nin kendi türü
model.ClassifyConversion(cast.Expression, targetType).IsIdentity        // derleyici: "kimlik dönüşümü"
```

Üç koşul birlikte aranır: derleyici dönüşümü **kimlik dönüşümü** (identity conversion) olarak sınıflandırır, işlenenin kendine ait bir türü vardır ve iki tür null olabilirlik bilgisi ve tuple eleman adları dahil **birebir aynıdır**.

Raporlanmayanlar — çünkü gerçekten bir iş yaparlar: `(long)intDeger` (genişletme), `(int)uzunDeger` (daraltma), `(object)x` (boxing), `(int)kutu` (unboxing), `(string)null` (null'ın kendi türü yoktur), kullanıcı tanımlı dönüşümler, `dynamic`.

**Ne zaman düzeltmez?** Türler aynı olduğu hâlde cast bir iş görüyor olabilir:

| Durum | Gerekçe kodu | Neden |
|---|---|---|
| `((Counter)counter).Next()` ve `Counter` bir `struct` | `CastChangesMeaning` | Cast değerin **kopyasını** üretir; `Next()` kopyayı değiştirir. Cast kalkarsa asıl değişken değişir |
| `Format((string)$"{count} adet")` | `CastChangesMeaning` | Cast olmadan interpolated string `FormattableString` parametreli başka bir overload'a gidebilir |
| Expression tree içinde | `InsideExpressionTree` | Ağaçtaki `Convert` düğümü kaybolurdu |
| `[CallerArgumentExpression]` ile yakalanan argüman | `CallerArgumentExpression` | Yakalanan metin değişirdi |
| Cast'in içinde yorum | `ContainsCommentOrDirective` | Yorum kaybolurdu |

**Düzeltme:** `CodeEdit.SubstituteKeeping(cast.Expression, ...)`. Tür adı bilerek atıldığı için motor yalnızca **işlenenin** aynı sembollere ve türe bağlandığını karşılaştırır. Parantezler bu kuralın işi değildir: `(int)(a + b)` → `(a + b)` olur; geriye kalan gereksiz parantezi aynı geçişte ya da bir sonrakinde RF012 kaldırır.

---

## 6. RF011 — Kullanılmayan Using Yönergesi

**Koku:** dosyadaki hiçbir kodun ihtiyaç duymadığı bir `using` satırı.

**Nasıl bulur?** Kural tahmin yürütmez; derleyicinin kendi cevabını kullanır. Derleyici bir dosyayı bağlarken (binding) hangi `using` satırlarının hiç işe yaramadığını **CS8019** kimlikli gizli bir tanı ile bildirir. Bu tek mekanizma tür adlarını, extension metotları, LINQ sorgularını ve takma adları (alias) birlikte kapsar; hiçbirini elle taramak gerekmez.

**Tek dosya sınırı — bu kuralın en önemli kısmı:**

- Analiz kolaylık olsun diye örtük `global using System;` gibi satırlar varsayar (yapıştırılan modern kod derlensin diye). Kullanıcının gerçek projesinde bunlar olmayabilir. Bu yüzden kural dosyayı **tek başına, örtük using'ler olmadan** yeniden derler (`RemoveSyntaxTrees`) ve CS8019'u oradan okur. Aksi hâlde kodun gerçekten ihtiyaç duyduğu `using System;` satırı "gereksiz" görünürdü.
- Dosya tek başına derlenmiyorsa (çözümlenemeyen bir ad varsa) **hiçbir using raporlanmaz**: o ad belki tam da o yönergeye ihtiyaç duyuyordur.
- "Kullanılmıyor" demek "**bu dosyada** kullanılmıyor" demektir.

**Ne zaman düzeltmez?**

| Durum | Gerekçe kodu | Neden |
|---|---|---|
| `global using ...;` | `AffectsOtherFiles` | Projenin, bu analizin göremediği diğer dosyalarına da hizmet eder |
| Aynı satırda yorum, `#if`/`#pragma` yönergesi | `ContainsCommentOrDirective` | Satırla birlikte silinirdi |
| Dosyada `#if` ile kapatılmış kod ya da `cref` bağlantısı | `ContainsCommentOrDirective` | Derleyicinin bakmadığı metin yönergeye ihtiyaç duyuyor olabilir |

**Performans notu:** derleyicinin cevabı bir dosyadaki bütün yönergeler için aynıdır. Kural bu cevabı anlamsal model başına bir kez hesaplar (`ConditionalWeakTable<SemanticModel, ...>`). Tablo analiz durumu tutmaz; değiştirilemez modelle birlikte bellekten kalkar, bu yüzden kural yine durumsuz bir Singleton'dır.

**Etkileşim:** `StringBuilder unused = null;` satırını RF008 silince `using System.Text;` kullanılmaz olur ve bir sonraki geçişte RF011 onu kaldırır.

---

## 7. RF012 — Gereksiz Parantez

**Koku:** hiçbir operatörle rekabet etmeyen bir ifadenin paranteze alınması.

Kural **bilerek tutucudur**. `(a * b) + c` içindeki parantez teknik olarak gereksizdir ama önceliği görünür kılan bir üslup tercihidir; **raporlanmaz**. Yalnızca şu üç durum raporlanır:

1. **Çift parantez:** `((a + b))` → bir kat kalkar (her düzeltme bir kat; iç içe katlar sabit noktaya kadar gider).
2. **Kendi başına bütün ifadeler:** ad, sabit, üye erişimi, çağrı, eleman erişimi — `(count)`, `(Math.Abs(a))`.
3. **İfadenin tamamını saran parantez:** `return (x + y);`, `var t = (a * b);`, `F((a + 1))`, `if ((flag))`, atamanın sağ tarafı.

**Operatör önceliği nasıl korunuyor?** İki katmanla:

- Kural, başka bir operatörün **işleneni** olan parantezlere (`(a + b) * 2`, `!(a && b)`, `-(a + b)`, `flag ? (x) : y` içindeki işlenenler) hiç dokunmaz.
- Motorun **yapısal gidiş-dönüş kontrolü**: düzeltilmiş kod metne çevrilir, yeniden ayrıştırılır ve ağacın birebir aynı olması istenir. Parantezin kalkması ayrıştırmayı değiştiriyorsa adım geri alınır.

**Özellikle dokunulmayanlar:** `F((a < b), (c > d))` (parantezsiz hâli generic çağrı gibi okunur), interpolasyon deliği `$"{(a ? b : c)}"`, birden çok satıra yayılmış parantezler (düzen tercihidir), `return(x);` (aradaki boşluk komşu belirtece aittir), tuple `(a, b)` ve lambda parametre listesi `(x) => ...` (bunlar zaten parantezli ifade değildir).

**Diğer kurallarla sabit nokta:** RF001–RF003'ün yardımcı metodu `Negate`, gerektiğinde `!(a && b)` biçiminde parantez **üretir**. RF012 bu parantezi koku saymaz (tekli operatörün işlenenidir); iki kural birbirinin işini geri almaz. `RuleInteractionTests` ve `RedundantParenthesesTests` içinde bunun testi vardır.

---

## 8. SOLID ile ilişkisi

| Prensip | Bu beş kuralda nerede görülür? |
|---|---|
| **SRP** | Her kural tek kokuya bakar ve tek dosyadır. RF010 parantez temizlemez, onu RF012'ye bırakır |
| **OCP** | Beş kural eklenirken analizci, servisler, denetleyiciler ve veritabanı **değişmedi**. Eklenen: beş sınıf + `AddCSharpLanguage` içinde beş `AddRefactoringRule<T>()` satırı. Arayüz yeni kuralları API'den okuduğu için React bileşenlerine de dokunulmadı; yalnızca çeviri dosyalarına metin eklendi |
| **LSP** | Sekiz düzeltme kuralı motor için birbirinin yerine geçer: hepsi aynı sözleşmeye uyar (`Evaluate` artık koku olmayan düğüme `Safe` demez, `CreateEdit` saf fonksiyondur, "desteklemiyorum" diye exception fırlatılmaz) |
| **ISP** | RF004–RF007 hâlâ yalnızca `ICodeSmellDetector` uygular; `CreateEdit` taşımak zorunda değildir |
| **DIP** | Motor somut kural sınıflarını tanımaz, `IEnumerable<IRefactoringRule>` alır. Kurallar durumsuzdur ve Singleton kaydedilir |

**Strategy deseni:** her kural bir stratejidir; motor hangisinin çalıştığını bilmeden aynı adımları işletir. **Template Method:** ortak `Detect` döngüsü `FixableRuleBase`'tedir; kural yalnızca farklılaşan adımları yazar.

---

## 9. Arayüzde deneme: `AdvancedRefactoringExample.cs`

Analyzer sayfasında "Sample code" listesinden **AdvancedRefactoringExample** seçilip "Analyze" denir.

| Beklenen | Değer |
|---|---|
| Bulgu sayısı | 16 (RF008: 3, RF009: 3, RF010: 4, RF011: 1, RF012: 4, RF001: 1) |
| Otomatik düzeltilebilir | 13 |
| Yalnızca raporlanan | 3 — `var started = DateTime.Now;` (`InitializerHasSideEffects`), `else if` zinciri (`NeedsEnclosingBlock`), `((Counter)counter).Next()` (`CastChangesMeaning`) |
| "Apply all" sonrası | 13 düzeltme uygulanır; ikinci "Apply all" hiçbir şeyi değiştirmez |

Dosyadaki `Discount` metodu beş kokuyu birlikte taşır ve tek geçişte bir koruma cümlesine dönüşür:

```csharp
public int Discount(bool isMember, int price)       public int Discount(bool isMember, int price)
{                                                   {
    bool copy = isMember;            // RF008           if (isMember)
    if ((isMember == true))          // RF012, RF001    {
    {                                                       return price - 1;
        return (int)price - 1;       // RF010           }
    }                                           →
    else                             // RF009           history.Add("full price");
    {                                                   return price;
        history.Add("full price");                  }
        return (price);              // RF012
    }
}
```

Bu sonuç `SampleCatalogTests.Advanced_sample_method_with_five_smells_becomes_a_guard_clause` testinde ve Playwright senaryosu "8d"de doğrulanır.

---

## 10. Testler

| Test sınıfı | Ne doğrular? |
|---|---|
| `UnusedLocalVariableTests` | Kullanım türleri, yan etkili başlangıç değerleri, `using`, yorum/yönerge, zincirleme silme |
| `RedundantElseTests` | Kontrol akışı, satır satır açma ve girinti, isim çakışması, alan gölgeleme, `goto`, RF002 ile sınır |
| `RedundantCastTests` | Dönüştüren cast'lerin raporlanmaması, struct kopyası, overload seçimi, expression tree |
| `UnusedUsingDirectiveTests` | CS8019, örtük using varsayımından bağımsızlık, `global using`, başlık yorumu, `#if` |
| `RedundantParenthesesTests` | Desteklenen konumlar, korunan öncelik parantezleri, boolean kurallarıyla sabit nokta |
| `RuleInteractionTests` | Sekiz kuralın aynı kaynakta birlikte çalışması, determinizm (tr-TR dahil), idempotans; kasıtlı bozuk kurallarla silme ve açma düzenlemelerinin geri alınması |

Her yeni kural için pozitif, negatif, güvenli düzeltme, güvensiz düzeltme ve regresyon (idempotans, determinizm, satır sonu, seçili düzeltme) testleri vardır. Gerçek sayılar: [13_TEST_REPORT.md](13_TEST_REPORT.md).

---

## 11. Hocanın sorabileceği sorular

**S1. Beş yeni kural eklerken motoru yeniden mi yazdın?**
Hayır. Motorun adımları aynı: işaretle, ön koşulu güncel modelde yeniden denetle, uygula, doğrula, gerekirse geri al. Yalnızca "düzeltme" kavramını `CodeEdit` kaydıyla genişlettim; artık bir düğüm silinebiliyor ya da birkaç deyime açılabiliyor. Dosya: `Refactoring/CodeEdit.cs`, `CSharpRefactoringEngine.ApplyEdit`.

**S2. Bu Açık/Kapalı prensibine uygun mu? Arayüzü değiştirmişsin.**
Yeni **kural** eklemek OCP'ye uygundur: beş sınıf ve beş kayıt satırı. Yeni bir **düzenleme türü** (silme, açma) ise motorun yeteneğidir ve bir kez motorda yapılması gerekir; bunu saklamıyorum. Eski üç kural `RefactoringRuleBase` sayesinde hiç değişmedi.

**S3. Bir değişkenin kullanılmadığını nasıl anlıyorsun? Adını metinde mi arıyorsun?**
Hayır, metin araması yok. `GetDeclaredSymbol` ile değişkenin sembolünü alıyorum, sonra aynı adı taşıyan her tanımlayıcıya `GetSymbolInfo` soruyorum. Başka bir metottaki aynı adlı değişken ya da bir alan farklı semboldür, karışmaz.

**S4. `var x = Hesapla();` kullanılmıyorsa neden silmiyorsun?**
Çünkü satırı silmek `Hesapla()` çağrısını da siler. Çağrının yan etkisi olabilir, exception fırlatabilir. Aracın bunu bilmesi mümkün değil; bu yüzden bulguyu `InitializerHasSideEffects` gerekçesiyle raporlar ve kodu bırakır.

**S5. `using var` tanımı kullanılmıyorsa?**
Silinmez (`ResourceLifetime`). `using` bildirimi kapsam sonunda `Dispose` çağırır; değişken hiç okunmasa bile nesnenin yaşam süresini o yönetir.

**S6. "If dalı her zaman çıkıyor" kararını kim veriyor?**
Derleyici. `SemanticModel.AnalyzeControlFlow` deyimin sonuna ulaşılıp ulaşılamadığını (`EndPointIsReachable`) söyler. İç içe if, try/catch, döngü gibi yolları ben hesaplamıyorum.

**S7. RF002 ile RF009 aynı if-else'i iki kez raporlar mı?**
Hayır. Dalları yalnızca `return true/false` olan biçim RF002'nindir; `RedundantElseRule.IsMatch` onu dışarıda bırakır.

**S8. Else bloğunu dışarı taşımak değişken kapsamını bozmaz mı?**
Bozabilir, bu yüzden denetleniyor. Blokta tanımlanan bir ad üyenin başka bir yerinde de geçiyorsa düzeltme yapılmaz (`NameConflictInScope`). Örnek: blokta `int count` tanımlı, `if`'ten sonraki kod ise `count` adlı **alanı** kullanıyor. Taşıma yapılsaydı o kullanım yerel değişkene bağlanırdı ve kod yine derlenirdi; derleyici bunu yakalamazdı.

**S9. Türler aynıysa cast'i kaldırmak her zaman güvenli değil mi?**
Değil. İki örnek: bir `struct` üzerinde `((Counter)c).Next()` kopyayı değiştirir, cast kalkarsa asıl değişkeni değiştirir. İkincisi, `(string)$"..."` overload seçimini etkileyebilir. İkisi de `CastChangesMeaning` gerekçesiyle bırakılır.

**S10. Kullanılmayan using'i nasıl buluyorsun?**
Derleyicinin CS8019 tanısıyla. Kendi sezgim yok; extension metot ve LINQ sorgusu gibi "görünmeyen" kullanımları derleyici zaten hesaba katar.

**S11. Tek dosya analizi bu kuralda ne risk taşıyor?**
İki risk var ve ikisi de ele alındı. Birincisi: analiz örtük `global using`'ler varsayar; kullanıcının projesinde olmayabilir. Bu yüzden dosyayı o varsayım **olmadan** derleyip öyle karar veriyorum. İkincisi: `global using` diğer dosyalara da hizmet eder; onu hiç kaldırmıyorum (`AffectsOtherFiles`).

**S12. `(a * b) + c` içindeki parantezi neden raporlamıyorsun? O da gereksiz.**
Teknik olarak evet, ama önceliği görünür kılan bir okunabilirlik tercihidir. Kural yalnızca tartışmasız durumları raporlar: çift parantez, tek bir adı saran parantez ve ifadenin tamamını saran parantez.

**S13. Parantezi kaldırınca işlem önceliğinin değişmediğinden nasıl eminsin?**
İki katman var. Kural, başka bir operatörün işleneni olan parantezlere dokunmaz. Ayrıca motor düzeltilmiş kodu metne çevirip yeniden ayrıştırır ve ağacın birebir aynı olmasını ister; değilse adımı geri alır.

**S14. Kurallar birbirinin işini bozup sonsuz döngüye girer mi?**
Girmez. "Tümünü uygula" en fazla `MaxFixedPointPasses` geçiş yapar. Ayrıca kuralların birbirinin çıktısını koku saymadığı testle doğrulanır: `Negate`'in ürettiği `!(a && b)` parantezini RF012 raporlamaz. Sonucu ikinci kez işlemek hiçbir şeyi değiştirmez (idempotans testi).

**S15. Yeni kurallar için veritabanında ya da arayüzde ne değişti?**
Veritabanında hiçbir şey; şema dilden ve kuraldan bağımsızdır (`RuleId` bir metin sütunudur). Arayüzde bileşen değişmedi; kural listesi API'den gelir. Yalnızca `en` ve `tr` çeviri dosyalarına beş kuralın ve altı yeni gerekçe kodunun metinleri eklendi.

**S16. Bu düzeltmelerden sonra programın aynı davrandığını kanıtladın mı?**
Hayır, ve öyle söylemiyorum. Kullanıcı kodu hiçbir zaman çalıştırılmaz. İddia şudur: ön koşullar anlamsal modelle denetlendi, düzeltme öncesi ve sonrası bağlanan semboller karşılaştırıldı, kod hâlâ hatasız derleniyor. Doğrulanamayan her durumda düzeltme yapılmaz.

---

## 12. Bilinen sınırlar

- **RF008** yalnızca hiç anılmayan değişkenleri bulur. Atanıp hiç okunmayan ("yalnızca yazılan") değişkenler raporlanmaz; atamaları da kaldırmak gerekirdi.
- **RF008/RF011 silmeleri** motorun anlam karşılaştırmasıyla değil, kuralın ön koşulları ve derleme denetimiyle korunur (bölüm 2'deki not).
- **RF009** `else if` zincirlerini, parantezsiz `else`'i ve tek satırlık if-else'i düzeltmez; yalnızca raporlar.
- **RF009 isim denetimi** bilerek kabadır: ad üyenin herhangi bir yerinde geçiyorsa (çakışma olmayacak olsa bile) düzeltme yapılmaz.
- **RF011** dosya örtük using'lere güveniyorsa (kendi `using System;` satırı yoksa) hiçbir yönerge hakkında karar vermez.
- **RF012** öncelik parantezlerini, çok satırlı parantezleri ve `return(x);` biçimini raporlamaz.
- Hepsi için: analiz tek dosyadır; başka dosyalardaki kullanım görülmez (yerel değişken ve parantez kuralları bundan etkilenmez, `using` kuralı yukarıdaki önlemleri alır).

---

## Hocaya nasıl anlatırım?

"İlk yedi kurala beş kural daha ekledim; araç artık on iki kokuyu buluyor ve sekizini otomatik düzeltiyor. Eklerken analizciye, servislere ve veritabanına dokunmadım: her kural ayrı bir sınıf ve DI'da tek satır. Motoru yeniden yazmadım; yalnızca 'düzeltme' kavramını `CodeEdit` ile genişlettim, çünkü yeni kurallar bir satırı silebiliyor ya da bir if-else'i birkaç deyime açabiliyor. Her kural kararını derleyiciye sorarak veriyor: kullanılmayan değişkeni sembol başvurularıyla, gereksiz else'i kontrol akışı analiziyle, gereksiz cast'i tür ve dönüşüm bilgisiyle, kullanılmayan using'i derleyicinin kendi CS8019 tanısıyla buluyor. En önemli kısım düzeltmediği durumlar: başlangıç değeri bir metot çağıran değişkeni silmiyor, `using var` tanımına dokunmuyor, struct kopyalayan cast'i bırakıyor, `global using`'i kaldırmıyor, isim çakışması doğuracak else bloğunu açmıyor. Bu durumlarda bulguyu gerekçesiyle gösteriyor ve kodu olduğu gibi bırakıyor."
