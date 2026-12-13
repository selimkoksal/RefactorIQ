# 04 — Repository deseni ve Unit of Work

## Bu doküman ne işe yarar?

`RefactorIQ.DataAccess` projesindeki her arayüzü ve sınıfı tek tek açıklar: generic repository'nin yedi metodu, tabloya özel repository'ler, `IUnitOfWork` ve kuralın tek istisnası olan `AuditLogRepository`. Hoca "SaveChanges nerede?", "bu metodu kim çağırıyor?" ya da "generic repository neden bu kadar küçük?" diye sorduğunda kod üzerinden yanıt verebilmeniz için yazılmıştır. Tabloların kendisi [03_DATABASE.md](03_DATABASE.md), bu sınıfların kapsayıcıya nasıl kaydedildiği [05_DEPENDENCY_INJECTION.md](05_DEPENDENCY_INJECTION.md) dokümanındadır.

## 1. Repository nedir, neden var?

**Repository (depo) deseni**, veriye erişen kodu iş kurallarından ayıran bir ara katmandır. İş katmanı "kullanıcıyı ada göre bul" der; bunun LINQ ile mi, hangi `Include` ile mi, hangi sırayla mı yapıldığını bilmez. Bu projede somut kazançları şunlardır:

- **İş katmanı EF Core'u tanımaz.** `RefactorIQ.Business` servisleri yalnızca `RefactorIQ.DataAccess/Interfaces` altındaki arayüzleri görür. `Business` derlemesinin EF Core'a, Npgsql'e ve `RefactorIQ.Data`'ya başvurmadığını `RefactorIQ.Tests/Architecture/LayerDependencyTests.cs` denetler; aynı dosyadaki `Business_services_receive_abstractions_never_concrete_repositories_or_a_db_context` testi servis kurucularının (constructor) somut repository ya da `DbContext` almadığını doğrular.
- **Sorgular tek yerde durur.** "Bir analiz ancak sahibine gösterilir" gibi bir kural her serviste yeniden yazılmaz; sorgunun kendisi `AnalysisRepository.GetOwnedWithDetailsAsync` içindedir.
- **Denetleyiciler (controller) veritabanına hiç dokunmaz.** Zincir şöyledir: denetleyici → servis arayüzü → repository arayüzü → `RefactorDbContext` → PostgreSQL.

## 2. Klasör düzeni: `Interfaces` ve `Concrete`

```text
RefactorIQ.DataAccess/
├── Interfaces/   IGenericRepository, IUserRepository, IAnalysisRepository, ICodeSmellRepository,
│                 IRefactoringSuggestionRepository, IAuditLogRepository, IUnitOfWork
├── Concrete/     GenericRepository, UserRepository, AnalysisRepository, CodeSmellRepository,
│                 RefactoringSuggestionRepository, AuditLogRepository, UnitOfWork
└── DataAccessServiceCollectionExtensions.cs
```

`Interfaces` klasörü sözleşmeleri (ne yapılır), `Concrete` klasörü EF Core ile yazılmış gerçekleştirimleri (nasıl yapılır) tutar. Bu ayrım hocanın derste gösterdiği örnek projedeki `DataAccess/Interfaces` – `DataAccess/Concrete` düzeniyle aynı fikre dayanır. `docs/IMPLEMENTATION_PLAN.md` hangi kavramların o örnekten alındığını (bu klasör düzeni, `IGenericRepository<T>`, açık generic kayıt, kurucu enjeksiyonu), hangilerinin bilerek alınmadığını (her metotta `SaveChanges`, `DeleteAll` türü toplu silme metotları, denetleyicinin repository'yi doğrudan çağırması) kaydeder; kod kopyalanmamıştır. Ayrıntılı karşılaştırma [14_TEACHER_COMPARISON.md](14_TEACHER_COMPARISON.md) dokümanındadır.

## 3. `IGenericRepository<TEntity>`: yedi metot

Her tabloda yinelenen temel işlemler tek bir generic arayüzde toplanır. `where TEntity : BaseEntity` kısıtı sayesinde arayüz yalnızca `Id` ve `CreatedAtUtc` taşıyan varlıklarla kullanılabilir. Önce okuma tarafı:

`RefactorIQ.DataAccess/Interfaces/IGenericRepository.cs`
```csharp
public interface IGenericRepository<TEntity>
    where TEntity : BaseEntity
{
    Task<TEntity?> GetByIdAsync(int id, CancellationToken cancellationToken);

    Task<IReadOnlyList<TEntity>> ListAsync(Expression<Func<TEntity, bool>> predicate, CancellationToken cancellationToken);

    Task<bool> AnyAsync(Expression<Func<TEntity, bool>> predicate, CancellationToken cancellationToken);

    Task<int> CountAsync(Expression<Func<TEntity, bool>> predicate, CancellationToken cancellationToken);
```

1. **`GetByIdAsync`** — Birincil anahtara göre tek kayıt getirir; yoksa `null` döner (dönüş tipi `TEntity?`). İstisna fırlatmaz; "bulunamadı" kararını servis verir.
2. **`ListAsync`** — Koşula uyan kayıtları `Id` sırasıyla getirir. Sıralamanın sabit olması, aynı sorgunun her zaman aynı sırada sonuç vermesi içindir.
3. **`AnyAsync`** — "Bu koşula uyan en az bir kayıt var mı?" Satırları getirmez; veritabanında `EXISTS` sorgusuna dönüşür.
4. **`CountAsync`** — Koşula uyan kayıt sayısı; sayma veritabanında yapılır.

Parametre tipine dikkat edin: `Func<TEntity, bool>` değil, `Expression<Func<TEntity, bool>>`. **İfade ağacı (expression tree)**, lambda'yı çalıştırılacak kod olarak değil, incelenebilir bir veri yapısı olarak taşır; EF Core onu SQL'in `WHERE` kısmına çevirir. Düz `Func` olsaydı bütün tablo belleğe çekilip süzme C# tarafında yapılırdı.

Yazma tarafı:

`RefactorIQ.DataAccess/Interfaces/IGenericRepository.cs`
```csharp
    void Add(TEntity entity);

    /// <summary>
    /// Only for an entity that this DbContext did not load (detached). Entities read through a repository are
    /// tracked: a service changes them and calls <see cref="IUnitOfWork.SaveChangesAsync"/>, nothing else.
    /// </summary>
    void Update(TEntity entity);

    void Remove(TEntity entity);
}
```

5. **`Add`** — Yeni varlığı "eklenecek" olarak işaretler. Veritabanına henüz hiçbir şey gitmez.
6. **`Update`** — Yalnızca bu `DbContext`'in yüklemediği (kopuk / detached) bir varlık içindir. Repository'den okunan varlıklar zaten **izlenir (change tracking)**: servis özelliği değiştirir, EF Core farkı kendisi bulur.
7. **`Remove`** — Varlığı "silinecek" olarak işaretler.

Üç yazma metodunun dönüş tipi `void`'dir ve `Async` değildir, çünkü veritabanıyla konuşmazlar; yalnızca `DbContext`'in bellekteki değişiklik listesini düzenlerler. Arayüzde bilerek **olmayan** iki şey vardır: kaydetme metodu ve toplu silme metodu. `LayerDependencyTests.Generic_repository_stays_small_and_has_no_bulk_delete` testi metot sayısının yedi kaldığını ve adında `All` ya da `Save` geçen metot bulunmadığını denetler. Arayüzün küçük tutulması **arayüz ayrımı ilkesi (Interface Segregation)** gereğidir; bkz. [06_SOLID.md](06_SOLID.md).

## 4. `GenericRepository<TEntity>`

Yedi metodun tek gerçekleştirimi bütün varlıklar için ortaktır:

`RefactorIQ.DataAccess/Concrete/GenericRepository.cs`
```csharp
public class GenericRepository<TEntity>(RefactorDbContext context) : IGenericRepository<TEntity>
    where TEntity : BaseEntity
{
    protected RefactorDbContext Context { get; } = context;

    protected DbSet<TEntity> Set => Context.Set<TEntity>();

    public async Task<TEntity?> GetByIdAsync(int id, CancellationToken cancellationToken) =>
        await Set.FindAsync([id], cancellationToken);

    public async Task<IReadOnlyList<TEntity>> ListAsync(Expression<Func<TEntity, bool>> predicate, CancellationToken cancellationToken) =>
        await Set.Where(predicate).OrderBy(entity => entity.Id).ToListAsync(cancellationToken);
```

- `Context.Set<TEntity>()` ilgili tablonun `DbSet`'ini verir; sınıfı generic yapan satır budur.
- `Context` ve `Set` `protected`'tır: türeyen özel repository'ler kendi sorgularını yazarken kullanır, dışarıdan görünmez.
- `FindAsync` önce `DbContext`'in bellekte izlediği varlıklara bakar, orada yoksa veritabanına gider.
- Geri kalan metotlar tek satırdır: `Set.AnyAsync`, `Set.CountAsync`, `Set.Add`, `Set.Update`, `Set.Remove`.
- Her asenkron metot `CancellationToken` alır ve EF Core'a iletir; istemci isteği yarıda keserse sorgu da iptal edilir.

## 5. Tabloya özel repository'ler

Her özel arayüz generic arayüzü **devralır** ve yalnızca o tabloya özgü sorguları ekler; her özel sınıf da `GenericRepository<T>`'den türer. Örneğin `UserRepository`'nin tamamı tek metottur: `GenericRepository<User>`'dan yedi metodu devralır, `FindByLoginAsync`'i ekler.

| Arayüz → sınıf | Eklediği metot | Ne yapar |
|---|---|---|
| `IUserRepository` → `UserRepository` | `FindByLoginAsync` | Normalize edilmiş kullanıcı adına **ya da** e-postaya göre kullanıcıyı bulur (giriş için) |
| `IAnalysisRepository` → `AnalysisRepository` | `GetOwnedWithDetailsAsync` | Analizi bulguları ve önerileriyle yükler; sahiplik koşulu (`UserId`) sorgunun içindedir, başkasının analizi için `null` döner. Varlık izlenir, yani servis değiştirip kaydedebilir |
| | `GetSummariesAsync` | Geçmiş listesinin bir sayfası, en yeni önce. Yalnızca gereken sütunlar seçilir (projeksiyon); büyük kaynak kod sütunları liste için yüklenmez |
| `ICodeSmellRepository` → `CodeSmellRepository` | `ListByAnalysisAsync` | Bir analizin bulguları; önem derecesi, kural ve "otomatik düzeltilebilir mi" süzgeçleriyle |
| | `CountBySeverityAsync`, `CountByRuleAsync` | Pano (dashboard) dağılımları; gruplama ve sayma veritabanında (`GROUP BY`) yapılır |
| `IRefactoringSuggestionRepository` → `RefactoringSuggestionRepository` | `CountAppliedAsync` | Kullanıcının uygulanmış düzeltme sayısı |
| `IAuditLogRepository` → `AuditLogRepository` | `AppendAsync`, `GetPageAsync` | Generic arayüzü **devralmaz** (bkz. bölüm 7) |

`AnalysisRepository` içinde bilmeniz gereken ayrıntılar:

- `GetOwnedWithDetailsAsync`, `Include` / `ThenInclude` ile ilişkili kayıtları da getirir ve bulguları `(SpanStart, SpanLength, RuleId)` sırasıyla yükler. `AsSplitQuery()` tek dev birleştirme (join) yerine ayrı sorgular çalıştırır.
- `GetSummariesAsync`, `AsNoTracking()` kullanır: salt okunur liste için değişiklik izlemeye gerek yoktur. Sayfa boyutu `Math.Clamp` ile en çok 100'e sınırlanır.
- Arama metni SQL'e **parametre** olarak gider (`EF.Functions.Like`); kullanıcının yazdığı `%` ve `_` karakterleri `EscapeLike` ile kaçışlanır. Buradaki `string.Replace` yalnızca arama metnine uygulanır, analiz edilen kaynak koda değil.
- Yalnızca sağlayıcıdan bağımsız EF Core API'leri kullanılır (PostgreSQL'e özgü `ILike` yoktur); `DataAccess` projesi bu sayede Npgsql'e başvurmaz.

## 6. `SaveChanges` neden repository'de yok? `IUnitOfWork`

Repository'ler yalnızca *hazırlar*, kaydetmez. Kaydetme tek bir yerde yapılır:

`RefactorIQ.DataAccess/Interfaces/IUnitOfWork.cs` tek metot tanımlar: `Task<int> SaveChangesAsync(CancellationToken cancellationToken)`.

**İş birimi (Unit of Work)**, bir iş operasyonunda yapılan bütün değişiklikleri tek seferde kaydeden nesnedir. Kural: **bir iş operasyonu = bir `SaveChangesAsync` = bir veritabanı işlemi (transaction)**. Örnek: `CodeAnalysisService.CreateAsync` bir `Analysis`, ona bağlı `CodeSmell` ve `RefactoringSuggestion` nesnelerini oluşturur, `analyses.Add(analysis)` der ve bir kez `unitOfWork.SaveChangesAsync` çağırır. EF Core bekleyen bütün değişiklikleri tek işlemde yazar: ya hepsi yazılır ya hiçbiri. Her repository metodu kendi başına kaydetseydi, analiz yazılıp bulguları yazılamadan hata oluşabilir ve yarım kayıt kalabilirdi.

Bu neden çalışır? Repository'ler ve `UnitOfWork` aynı HTTP isteğinde **aynı** `RefactorDbContext` örneğini alır (hepsi Scoped kayıtlıdır; bkz. [05_DEPENDENCY_INJECTION.md](05_DEPENDENCY_INJECTION.md)). Repository'nin işaretlediği değişikliği `UnitOfWork` aynı bağlam üzerinden görür ve kaydeder.

`UnitOfWork`'ün ikinci görevi çeviridir: veritabanına özgü hataları uygulamanın kendi istisnasına dönüştürür.

`RefactorIQ.DataAccess/Concrete/UnitOfWork.cs`
```csharp
        try
        {
            // SaveChanges wraps all pending changes in one transaction: everything is written or nothing is.
            return await context.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            // The row version (xmin) no longer matches: another request changed or deleted the row first.
            throw new ConcurrencyConflictException();
        }
        catch (DbUpdateException exception) when (exception.InnerException is DbException { SqlState: UniqueViolationSqlState })
        {
            // Two requests tried to create the same unique value at the same moment; one of them loses.
            throw new ConcurrencyConflictException();
        }
```

- **Eşzamanlılık çakışması:** satır sürümü (`xmin`) tutmuyorsa EF Core `DbUpdateConcurrencyException` fırlatır.
- **Benzersizlik ihlali:** iki istek aynı anda aynı kullanıcı adını kaydetmeye çalışırsa veritabanı birini reddeder. `23505`, "unique constraint violated" için standart SQL durum kodudur ve PostgreSQL'e özgü bir tipten değil, ADO.NET'in ortak `DbException` sınıfından okunur.

İkisi de `ConcurrencyConflictException` (`RefactorIQ.Common/Errors/AppExceptions.cs`) olur; `GlobalExceptionHandler` onu HTTP 409'a çevirir. Böylece iş katmanı EF Core'un ya da PostgreSQL'in istisna tiplerini hiç görmez. Kuralın kendisi de testle korunur: `SourceRuleTests.Repositories_leave_saving_to_the_unit_of_work`, `Concrete` klasöründeki dosyalarda (`UnitOfWork.cs` ve `AuditLogRepository.cs` dışında) `SaveChanges` sözcüğünün geçmediğini denetler.

## 7. Kuralın tek istisnası: `AuditLogRepository`

Denetim kaydı (audit log) iki bakımdan farklıdır.

**Arayüzü ayrıdır.** `IAuditLogRepository`, `IGenericRepository<AuditLog>`'u devralmaz; yalnızca `AppendAsync` ve `GetPageAsync` sunar. Denetim izi güncellenememeli ve silinememelidir; generic arayüzü devralsaydı `Update` ve `Remove` de gelirdi.

**Kendi bağlamını açar ve kendisi kaydeder.**

`RefactorIQ.DataAccess/Concrete/AuditLogRepository.cs`
```csharp
    public async Task AppendAsync(AuditLog entry, CancellationToken cancellationToken)
    {
        // A context of its own: the entry is committed independently of the request's unit of work.
        await using var context = await contextFactory.CreateDbContextAsync(cancellationToken);
        context.AuditLogs.Add(entry);
        await context.SaveChangesAsync(cancellationToken);
    }
```

Sınıf, isteğin `RefactorDbContext`'ini değil `IDbContextFactory<RefactorDbContext>`'i alır ve her yazmada kısa ömürlü, ayrı bir bağlam oluşturur. Nedeni şudur: başarısız bir giriş denemesi ya da başkasının analizine erişim girişimi tam da iş operasyonunun *başarısız olduğu* durumlardır. Kayıt isteğin iş birimine bağlı olsaydı operasyon geri alınınca o da kaybolurdu; oysa en çok bu kayıtlara ihtiyaç vardır. Ayrı bağlam ayrıca isteğin bağlamında bekleyen yarım değişiklikleri yanlışlıkla kaydetme riskini de ortadan kaldırır. `GetPageAsync` da aynı fabrikayı kullanır ve sayfa boyutunu en çok 200'e sınırlar.

## 8. Dürüst notlar

**Servisler generic arayüzü değil, özel arayüzleri enjekte eder.** `AuthService` `IUserRepository`, `CodeAnalysisService` `IAnalysisRepository` alır. Özel arayüzler generic arayüzü devraldığı için yedi metot yine kullanılabilir. `IGenericRepository<>` kapsayıcıya açık generic olarak da kayıtlıdır, ama bugün hiçbir üretim sınıfı onu doğrudan istemez; o kayıt, özel sorgusu olmayan yeni bir varlığın ayrı bir repository sınıfı yazılmadan kullanılabilmesi içindir.

**Yedi metottan ikisinin üretim kodunda çağıranı yoktur.** Gerçek kullanım şöyledir:

| Metot | Üretimde çağıran |
|---|---|
| `GetByIdAsync` | `AuthService.GetCurrentUserAsync` |
| `AnyAsync` | `AuthService.RegisterAsync`, `DemoAccountSeeder`, `OwnedAnalysisReader.GetAsync` |
| `CountAsync` | `DashboardService.GetAsync` |
| `Add` | `AuthService.RegisterAsync`, `DemoAccountSeeder`, `CodeAnalysisService.CreateAsync` |
| `Remove` | `AnalysisHistoryService.DeleteAsync` |
| `Update` | **Yok** |
| `ListAsync` | **Yok** |

`Update`'e gerek kalmamasının nedeni tasarımın kendisidir: servisler varlığı repository'den okur, izlenen nesneyi değiştirir ve yalnızca `SaveChangesAsync` çağırır (örneğin `RefactoringService.UndoAsync` analizin, bulguların ve önerilerin birçok alanını değiştirir ama hiç `Update` çağırmaz). `ListAsync`'in yerini ise sıralama, süzme ve sayfalama yapan özel sorgular almıştır. İkisi yine de sözleşmenin parçasıdır, çünkü generic repository "bir varlık için temel işlemlerin tam kümesi"dir: özel sorgusu olmayan bir varlık yalnızca bu yedi metotla kullanılabilmelidir ve kopuk bir varlığı güncellemenin tanımlı bir yolu olmalıdır. İkisi de ölü kod değildir; gerçek PostgreSQL üzerinde `RepositoryTests.Generic_repository_reads_updates_and_removes_entities` testiyle sınanır. Hoca sorarsa doğru yanıt budur: "Bu iki metodu şu an hiçbir servis çağırmıyor; sözleşmeyi tam tutmak için varlar ve testleri var."

## 9. Repository testleri nasıl çalışır?

`RefactorIQ.Tests/Integration/RepositoryTests.cs` sahte nesne (mock) ya da bellek içi sağlayıcı kullanmaz; her test gerçek PostgreSQL'deki `refactoriq_test` veritabanına gider.

- Sınıf `[Collection(IntegrationFixture.CollectionName)]` ile ortak `IntegrationFixture`'ı alır; bu sınıf koşunun başında test şemasını migration'larla yeniden kurar (bkz. [03_DATABASE.md](03_DATABASE.md), bölüm 10).
- Testler repository'leri elle kurar: `new GenericRepository<User>(context)`, `new UnitOfWork(context)`. Bağlam `fixture.CreateContext()` ile oluşturulur.
- Doğrulama **ayrı bir bağlamla** yapılır. Aynı bağlamdan okumak, veritabanını değil EF Core'un belleğindeki izlenen nesneyi verebilirdi.
- Veritabanı testler arasında sıfırlanmaz; `TestData.NewUser` gibi yardımcılar rastgele adlar üretir, testler birbirinin verisine çarpmaz.

Testlerin kanıtladıkları:

| Test | Kanıtladığı |
|---|---|
| `Repository_changes_reach_the_database_only_through_the_unit_of_work` | `Add`'den sonra satır yoktur; `SaveChangesAsync`'ten sonra vardır |
| `One_save_is_one_transaction_a_failing_row_rolls_everything_back` | Tek bir satır kısıtı ihlal ederse analiz de kullanıcısı da yazılmaz |
| `A_write_based_on_stale_data_is_rejected` | Eski sürümle yazma `ConcurrencyConflictException` ile reddedilir, ilk yazılan değer korunur |
| `Analysis_with_details_is_returned_only_to_its_owner_with_ordered_findings` | Sahiplik süzgeci ve bulguların sırası |
| `Search_ignores_case_and_treats_wildcard_characters_literally` | Arama metni SQL'in parçası olmaz; `%` ve `_` düz karakter sayılır |
| `Audit_log_is_append_only_filtered_and_newest_first` | Denetim kayıtları süzülerek, en yeni önce ve sayfalanarak gelir; arayüzde `Update`, `Remove`, `Delete` ile başlayan metot yoktur |

Son test repository'yi elle kurmaz; gerçek kapsayıcıdan `IAuditLogRepository` ister, yani DI kaydını da sınamış olur. Gerçek koşu sonuçları [13_TEST_REPORT.md](13_TEST_REPORT.md) dokümanındadır.

## Hocaya nasıl anlatırım?

"Veri erişimini `DataAccess` projesinde, `Interfaces` ve `Concrete` klasörleriyle ayırdım. `IGenericRepository<TEntity>` yalnızca yedi temel metot içerir; `DeleteAll` gibi tehlikeli bir metot ve `SaveChanges` bilerek yoktur. Her tablonun özel arayüzü generic olanı devralır ve yalnızca o tabloya özgü sorguları ekler; servisler bu özel arayüzleri kurucudan alır. Repository'ler değişikliği yalnızca hazırlar, kaydetmeyi `IUnitOfWork` yapar: bir iş operasyonu tek `SaveChangesAsync`, yani tek transaction'dır; `UnitOfWork` ayrıca eşzamanlılık ve benzersizlik hatalarını uygulamanın kendi istisnasına çevirir, o da 409 olur. Tek istisna denetim kaydıdır: iş operasyonu geri alınsa bile kalması gerektiği için kendi bağlamını açar ve arayüzünde güncelleme ya da silme yoktur. `Update` ve `ListAsync` metotlarını şu an hiçbir servis çağırmıyor; sözleşmenin tam olması için varlar ve gerçek PostgreSQL üzerinde testleri var."
