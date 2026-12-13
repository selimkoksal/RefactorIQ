# 14 — Hocanın Referans Projesiyle Karşılaştırma

## Bu doküman ne işe yarar?

Derste SOLID anlatılırken kullanılan referans proje (`LibrayManagementApi`) ile RefactorIQ'yu yan yana koyar: hangi **kavramı** oradan öğrenip kendi kodumuzda nerede uyguladığımızı ve hangi uygulamayı hangi gerekçeyle farklı yaptığımızı gösterir. Hoca "bunu benim örneğimden mi aldınız, neden böyle değiştirdiniz?" diye sorduğunda cevap buradadır.

## 1. Temel ilke: kavram alındı, kod alınmadı

- Referans deponun bir lisansı yoktur. Lisanssız koddan kopyalamak doğru olmadığı için **tek bir kaynak dosyası bile kopyalanmadı**; depo, projemizin içine de eklenmedi.
- Alınan şey kavramlardır: katmanların ayrılması, arayüz (interface) + somut sınıf ayrımı, genel depo (Generic Repository), yapıcı metot enjeksiyonu (constructor injection), `DbContext`/`DbSet`.
- Bütün sınıflar, arayüzler ve tablolar RefactorIQ'nun kendi alanı (analiz, bulgu, öneri, denetim kaydı) için baştan yazıldı. Bu kural proje talimatlarında da yazılıdır (`CLAUDE.md`, "Prohibited practices").

> **Kaynak notu.** Referans proje hakkındaki bilgiler, proje başlamadan önce yapılan incelemeye dayanır ve `docs/IMPLEMENTATION_PLAN.md` dosyasının 2. bölümünde ("Hocanın reposundan alınan kavramlar") kayıtlıdır. Aşağıda "hocanın örneğinde" diye anlatılanlar o incelemenin özetidir; RefactorIQ tarafındaki her dosya adı ise bu depodaki gerçek koddan doğrulanmıştır.

Yaklaşımımız şudur: **hocanın örneği kavramı öğretir; biz aynı kavramı, kendi projemizin gereksinimi neyse o gerekçeyle genişlettik.** Örnek proje bir ders örneğidir ve kavramı en kısa yoldan göstermek için sade tutulmuştur; bizim projemizde kimlik doğrulama, sahiplik denetimi ve eşzamanlı işlem güvenliği gibi ek gereksinimler olduğu için bazı noktalarda bir adım daha atmak gerekti.

## 2. Referans projede görülen yapı

ASP.NET Core Web API · .NET 8 · Entity Framework Core 9.0.0 · SQL Server · `Common/Model` · `Data` (DbContext) · `DataAccess/Interfaces` + `DataAccess/Concrete` · `IGenericRepository<T>` / `GenericRepository<T>` · yapıcı metot enjeksiyonu · `AddScoped` · `DbSet` · LINQ ve lambda ifadeleri · async/await · Data Annotations · Swagger · controller sınıfları.

Ayrıca `FileName.cs` içinde yorum satırına alınmış bir yapılandırma örneği vardır (JWT Bearer, `IJwtManager`/`JwtManager`, Swagger yetkilendirmesi, CORS, Npgsql). Yorum satırındaki kod çalışan bir özellik sayılmadı; ama hocanın bu konuları da beklediğinin işareti olarak değerlendirildi.

## 3. Alınan kavramlar ve bizdeki yerleri

| Kavram | Hocanın örneğinde | RefactorIQ'da nerede | Nasıl genişlettik |
|---|---|---|---|
| `Interfaces` / `Concrete` klasör ayrımı | `DataAccess/Interfaces`, `DataAccess/Concrete` | `RefactorIQ.DataAccess/Interfaces/`, `RefactorIQ.DataAccess/Concrete/` | Aynı ayrım Business'ta da var: `RefactorIQ.Business/Interfaces/` ve `Services/` |
| Genel depo | `IGenericRepository<T>`, `GenericRepository<T>` | `IGenericRepository<TEntity>`, `GenericRepository<TEntity>` | Yedi metoda indirildi; özel sorgular için `IUserRepository`, `IAnalysisRepository` gibi türetilmiş arayüzler eklendi |
| Açık-generic kayıt | `AddScoped` ile `IGenericRepository<>` → `GenericRepository<>` | `DataAccessServiceCollectionExtensions.AddDataAccess` | Kayıt, katmanın kendi `Add…()` uzantı metodunda; `Program.cs` yalnızca onu çağırır |
| Yapıcı metot enjeksiyonu | Controller yapıcısında depo alınır | Her sınıfta; örn. `AnalysesController(ICodeAnalysisService, IAnalysisHistoryService)` | Controller depo değil **servis arayüzü** alır; servis de depo **arayüzü** alır |
| `DbContext` kaydı | `AddDbContext` | `DataServiceCollectionExtensions.AddRefactorIqData` | `AddDbContextFactory` kullanılır: hem istek başına (Scoped) `RefactorDbContext`'i hem de denetim kaydının kullandığı fabrikayı kaydeder |
| `DbContext` + `DbSet` | `LibManagementContext` | `RefactorIQ.Data/RefactorDbContext.cs` (beş `DbSet`) | Eşleme, varlık başına bir `IEntityTypeConfiguration` sınıfında (Fluent API) |
| Varlıkların Common'da durması | `Common/Model` | `RefactorIQ.Common/Entities/` | Business katmanı EF Core'a hiç başvurmadan varlıkları kullanabilir |
| LINQ, lambda, async/await | Depo metotlarında | Örn. `AnalysisRepository.GetSummariesAsync` | Her async metot `CancellationToken` taşır |
| Swagger | Var | `Program.cs` → `AddSwaggerGen` | JWT için "bearer" güvenlik tanımı eklendi |

Bu kavramların iki somut örneği:

`RefactorIQ.DataAccess/Interfaces/IGenericRepository.cs` (devamında `Update` ve `Remove` gelir):

```csharp
public interface IGenericRepository<TEntity>
    where TEntity : BaseEntity
{
    Task<TEntity?> GetByIdAsync(int id, CancellationToken cancellationToken);

    Task<IReadOnlyList<TEntity>> ListAsync(Expression<Func<TEntity, bool>> predicate, CancellationToken cancellationToken);

    Task<bool> AnyAsync(Expression<Func<TEntity, bool>> predicate, CancellationToken cancellationToken);

    Task<int> CountAsync(Expression<Func<TEntity, bool>> predicate, CancellationToken cancellationToken);

    void Add(TEntity entity);
```

`RefactorIQ.DataAccess/DataAccessServiceCollectionExtensions.cs`:

```csharp
        services.AddScoped(typeof(IGenericRepository<>), typeof(GenericRepository<>));
        services.AddScoped<IUserRepository, UserRepository>();
        services.AddScoped<IAnalysisRepository, AnalysisRepository>();
        services.AddScoped<ICodeSmellRepository, CodeSmellRepository>();
        services.AddScoped<IRefactoringSuggestionRepository, RefactoringSuggestionRepository>();
        services.AddScoped<IAuditLogRepository, AuditLogRepository>();
        services.AddScoped<IUnitOfWork, UnitOfWork>();
```

İlk satır hocanın örneğindeki açık-generic kaydın aynısıdır: `IGenericRepository<Herhangi>` istendiğinde `GenericRepository<Herhangi>` verilir. Depo deseninin ayrıntısı: [04_REPOSITORY_PATTERN.md](04_REPOSITORY_PATTERN.md), kayıtlar ve ömürler: [05_DEPENDENCY_INJECTION.md](05_DEPENDENCY_INJECTION.md).

## 4. Bilinçli olarak farklı yapılanlar

| Hocanın örneğindeki uygulama | Neden farklı yaptık | Bizde ne var | Kodda nerede |
|---|---|---|---|
| Controller doğrudan depoyu çağırır (Business katmanı yok) | Ders notlarında Business katmanı açıkça var. Ayrıca sahiplik denetimi, sürüm denetimi, analiz sınırları gibi iş kuralları controller'a yazılırsa her uç noktada tekrarlanır ve unutulur | Controller yalnızca HTTP'yi çevirir; kural Business servisindedir | `AnalysesController` → `ICodeAnalysisService`; test: `LayerDependencyTests.Controllers_depend_only_on_business_interfaces` |
| Varlık sınıfı API modeli olarak kullanılır | Varlık dışarı verilirse `PasswordHash` gibi alanlar sızabilir ve tablo değişince API sözleşmesi de değişir | Varlıklar API'den hiç çıkmaz; elle yazılmış eşleyicilerle DTO'ya çevrilir | `RefactorIQ.Common/Dtos/`, `AnalysisMapper`; test: `Controllers_never_accept_or_return_database_entities` |
| Parola düz metin saklanır | Veritabanını gören herkes parolaları görür; güvenlik açısından kabul edilemez | Tuzlanmış, yinelemeli özet: `PasswordHasher<User>` | `AuthService.RegisterAsync`, `AuthService.LoginAsync` |
| 16 metotlu depo arayüzü ve `DeleteAll` | Arayüz Ayrımı (ISP): kullanılmayan metot, sürdürülmesi gereken ve yanlışlıkla çağrılabilecek metottur; `DeleteAll` bir tabloyu tek çağrıyla boşaltır | Yedi metot: `GetByIdAsync`, `ListAsync`, `AnyAsync`, `CountAsync`, `Add`, `Update`, `Remove`. Toplu silme yok | `IGenericRepository.cs` |
| Her depo metodunda `SaveChanges` | Bir iş işlemi birden çok tabloya yazıyorsa (analiz + bulgular + öneriler) yarıda kalan kayıt oluşabilir | Depolar kaydetmez; iş işlemi sonunda bir kez `IUnitOfWork.SaveChangesAsync` çağrılır = tek transaction | `UnitOfWork.cs`; test: `SourceRuleTests.Repositories_leave_saving_to_the_unit_of_work` |
| BÜYÜK HARFLİ sınıf adları (`BOOK`, `USERS`) | Standart C# adlandırması PascalCase ve tekil varlık adıdır | `User`, `Analysis`, `CodeSmell`, `RefactoringSuggestion`, `AuditLog` | `RefactorIQ.Common/Entities/` |
| Varlık üzerinde Data Annotations | Varlık sınıfına EF özniteliği koymak Common projesini EF Core'a bağlar | Varlıklar sade sınıf (POCO); eşleme Fluent API ile Data katmanında | `RefactorIQ.Data/Configurations/` |
| SQL Server | Ödev PostgreSQL istiyor | PostgreSQL 18, Npgsql sağlayıcısı | `DataServiceCollectionExtensions.cs` (`UseNpgsql`) |
| .NET 8, EF Core 9.0.0 | Güncel uzun süreli destek (LTS) sürümü tercih edildi | .NET 10, EF Core 10 | `global.json`, `Directory.Packages.props` |

Üç dürüstlük notu:

1. **Tek bilinçli istisna.** `AuditLogRepository.AppendAsync` kendi kısa ömürlü `DbContext`'inde `SaveChangesAsync` çağırır. Nedeni, denetim kaydının, anlattığı iş işlemi geri alınsa (rollback) bile kalması gerekmesidir. Bu istisna gizli değildir; yukarıdaki mimari testi onu adıyla hariç tutar.
2. **Data Annotations tamamen yok değil.** İstek DTO'larında girdi doğrulaması için `[Required]`, `[RegularExpression]` gibi öznitelikler kullanılır (örn. `RefactorRequest`). Kaçındığımız şey, *varlıklar* üzerindeki EF eşleme öznitelikleridir.
3. **Varlıklar hocanın örneğindeki gibi Common'dadır.** Bu noktada örnekten ayrılmadık; ayrı bir "Domain" projesi açmak yerine aynı yerleşimi koruduk.

## 5. Yorum satırındaki örnekte geçen konuların bizdeki karşılığı

| `FileName.cs` içinde (yorum satırında) | RefactorIQ'da çalışan karşılığı |
|---|---|
| JWT Bearer doğrulaması | `Program.cs` → `AddJwtBearer` (issuer, audience, süre ve imza anahtarı doğrulanır) |
| `IJwtManager` / `JwtManager` | `ITokenService` (Business'ta arayüz) / `JwtTokenService` (WebApi'de uygulama) |
| Swagger'da yetkilendirme | `AddSwaggerGen` içindeki "bearer" güvenlik tanımı |
| CORS | `DevClient` politikası; yalnızca geliştirme modunda, yalnızca `http://localhost:5173` için |
| Npgsql yapılandırması | `AddRefactorIqData` → `UseNpgsql` |

Buradaki fark da aynı ilkeyi izler: belirteç (token) üretimi bir HTTP ayrıntısı olduğu için WebApi'de durur, ama giriş senaryosu Business'tadır ve yalnızca `ITokenService` soyutlamasını tanır. Ayrıntı: [09_SECURITY.md](09_SECURITY.md).

## 6. Hocanın örneğinde olmayıp ders notlarında olan, bizim eklediklerimiz

- **Business katmanı** — `RefactorIQ.Business`: her kullanım senaryosu bir servis (`CodeAnalysisService`, `RefactoringService`, `AuthService` …).
- **Unit of Work** — `IUnitOfWork`: veritabanına özgü hataları (eşzamanlılık çakışması, benzersizlik ihlali) uygulamanın kendi istisnasına çevirir; Business hiçbir EF Core tipi görmez.
- **Dil modülü** — `RefactorIQ.Languages.CSharp`: Roslyn'i tanıyan tek proje.
- **Mimari testleri** — `RefactorIQ.Tests/Architecture/`: katman kuralları derlenmiş assembly'ler üzerinde denetlenir; katmanlar yalnızca klasör adı değildir.
- **Yetkilendirme ve kayıt** — roller (`User`/`Admin`), sahiplik denetimi (`OwnedAnalysisReader`), denetim kaydı (`AuditLogService`).

Bu eklemelerin gerekçeleri tek tek [17_DESIGN_DECISIONS.md](17_DESIGN_DECISIONS.md) içinde, SOLID ile ilişkisi [06_SOLID.md](06_SOLID.md) içindedir.

## Hocaya nasıl anlatırım?

"Hocam, sizin örnek projenizden kod almadık; depo lisanssız olduğu için yalnızca kavramları aldık. `Interfaces`/`Concrete` ayrımı, `IGenericRepository<T>`, açık-generic `AddScoped` kaydı, yapıcı metot enjeksiyonu ve varlıkların Common'da durması sizin örneğinizdeki gibidir; `RefactorIQ.DataAccess` klasörünü açarsanız aynı yapıyı görürsünüz. Ders notlarında Business katmanı olduğu için controller ile depo arasına servisleri koyduk; böylece sahiplik ve sürüm denetimi gibi kurallar tek yerde duruyor. Depo arayüzünü yedi metoda indirdik ve `SaveChanges` çağrısını Unit of Work'e taşıdık, çünkü bir analiz kaydı üç tabloya birden yazılıyor ve bunun tek transaction olması gerekiyor. Varlıkları API'den dışarı vermiyoruz, parolaları da özetleyerek saklıyoruz; bunlar örneğinizin eksiği değil, bizim projemizin kimlik doğrulama gereksiniminin sonucu."
