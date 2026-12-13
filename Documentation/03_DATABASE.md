# 03 — Veritabanı: PostgreSQL, EF Core ve migration'lar

## Bu doküman ne işe yarar?

RefactorIQ'nun verisinin hangi tablolarda, hangi kurallarla saklandığını ve bu şemanın koddan nasıl üretildiğini anlatır. Hoca `RefactorIQ.Data` projesini ya da pgAdmin'i açtığında her tabloyu, her ilişkiyi, her indeksi ve "çalışan uygulama neden şemayı değiştiremez?" sorusunu açıklayabilmeniz için yazılmıştır. Veriye *kimin* eriştiği [04_REPOSITORY_PATTERN.md](04_REPOSITORY_PATTERN.md), nesnelerin nasıl birbirine bağlandığı [05_DEPENDENCY_INJECTION.md](05_DEPENDENCY_INJECTION.md) dokümanındadır.

## 1. Neden PostgreSQL, Npgsql nedir?

PostgreSQL bu projede bir tercih değil, ödev şartıdır; `CLAUDE.md` de bunu kural olarak yazar: SQLite, SQL Server ya da EF Core'un bellek içi sağlayıcısı (InMemory) kullanılmaz, testler dahil. Şart olmasının yanında kod PostgreSQL'e özgü üç özellikten gerçekten yararlanır: her satırda hazır bulunan `xmin` sistem sütunu (iyimser eşzamanlılık), `jsonb` sütun tipi ve rol tabanlı yetkilendirme (çalışan uygulamanın şemayı değiştirememesi).

**Npgsql**, .NET'in PostgreSQL ile konuşmasını sağlayan veri sağlayıcısıdır (ADO.NET data provider). **`Npgsql.EntityFrameworkCore.PostgreSQL`** paketi ise onun EF Core eklentisidir: LINQ sorgularını PostgreSQL SQL'ine çevirir ve C# tiplerini PostgreSQL tiplerine eşler. Sürümler `Directory.Packages.props` içinde tek yerde sabitlenmiştir (EF Core 10.0.16, Npgsql sağlayıcısı 10.0.4).

Üretim projeleri arasında bu pakete yalnızca `RefactorIQ.Data` başvurur (`RefactorIQ.Data/RefactorIQ.Data.csproj`); ayrıca test projesi `RefactorIQ.Tests` de gerçek veritabanını sınamak için ona başvurur. `DataAccess`, `Business` ve `WebApi` derlemelerinin Npgsql'e başvurmadığını `RefactorIQ.Tests/Architecture/LayerDependencyTests.cs` içindeki `Layer_does_not_reference_what_it_must_not_know` testi denetler. Yani "veritabanı ürünü" bilgisi tek projede durur.

## 2. Code First ve `RefactorDbContext`

**Önce kod (Code First)** yaklaşımında tabloları elle SQL yazarak oluşturmayız. Önce C# sınıflarını (varlık / entity) yazarız, EF Core onlardan şemayı üreten *migration* dosyasını çıkarır. Şemanın tek doğruluk kaynağı koddur ve şema değişikliği de kod gibi sürüm denetimine girer.

Varlıklar `RefactorIQ.Common/Entities` klasöründedir: `User`, `Analysis`, `CodeSmell`, `RefactoringSuggestion`, `AuditLog`. Hepsi `BaseEntity` sınıfından türer; bu sınıf yalnızca `Id` ve `CreatedAtUtc` taşır. Varlıklar yalın sınıflardır (POCO): üzerlerinde EF Core özniteliği (attribute) yoktur, bu sayede `Common` projesi hiçbir pakete başvurmaz.

`RefactorIQ.Data/RefactorDbContext.cs` EF Core'un veritabanına açılan kapısıdır. Beş `DbSet` tanımlar: `Users`, `Analyses`, `CodeSmells`, `RefactoringSuggestions`, `AuditLogs`. Bir `DbSet<T>` "bu tablodaki satırların sorgulanabilir kümesi" demektir. Sınıfta sorgu yoktur; sorgular repository'lerdedir. Eşleme kuralları da burada değil, ayrı sınıflardadır:

`RefactorIQ.Data/RefactorDbContext.cs`
```csharp
    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // Each entity has its own IEntityTypeConfiguration class in /Configurations (Fluent API).
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(RefactorDbContext).Assembly);
    }
```

`ApplyConfigurationsFromAssembly`, `Data` derlemesindeki bütün `IEntityTypeConfiguration<T>` sınıflarını bulup uygular. Yeni bir varlık eklendiğinde `DbContext`'e yalnızca bir `DbSet` satırı eklenir; eşleme kendi sınıfında yazılır.

## 3. Fluent API yapılandırmaları

**Fluent API**, tablo adı, sütun uzunluğu, anahtar, indeks ve ilişki gibi eşleme kurallarını C# metot zincirleriyle yazma biçimidir. Her varlığın `RefactorIQ.Data/Configurations` klasöründe kendi sınıfı vardır: `UserConfiguration`, `AnalysisConfiguration`, `CodeSmellConfiguration`, `RefactoringSuggestionConfiguration`, `AuditLogConfiguration`. Böylece her dosyanın değişmek için tek bir nedeni olur ve varlık sınıfları EF Core'dan habersiz kalır.

`RefactorIQ.Data/Configurations/AnalysisConfiguration.cs`
```csharp
        // Optimistic concurrency: PostgreSQL changes the system column "xmin" on every update of a row.
        // EF Core adds "WHERE xmin = <value read earlier>" to UPDATE and DELETE; if another request
        // changed the row in the meantime, nothing is written and the caller receives HTTP 409.
        builder.Property(analysis => analysis.Version).IsRowVersion();

        // A user who still has analyses cannot be deleted by accident.
        builder.HasOne(analysis => analysis.User)
            .WithMany(user => user.Analyses)
            .HasForeignKey(analysis => analysis.UserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(analysis => new { analysis.UserId, analysis.CreatedAtUtc });
```

Bu on iki satırda üç kavram görülür: satır sürümü (`IsRowVersion`), bire-çok ilişki ile silme davranışı (`HasOne … WithMany … OnDelete`) ve bileşik indeks (`HasIndex`). Öteki yapılandırma sınıfları aynı kalıbı izler.

## 4. Tablolar

![Varlık-ilişki diyagramı](diagrams/04-er-diagram.png)

İlişki zinciri: bir `Users` satırının çok `Analyses` satırı, bir analizin çok `CodeSmells` satırı, bir bulgunun çok `RefactoringSuggestions` satırı vardır; ayrıca bir kullanıcının çok `AuditLogs` satırı olabilir. Her tabloda `Id` (`integer`, kimlik sütunu / identity, birincil anahtar) ve `CreatedAtUtc` bulunur; aşağıda yinelenmemiştir. Sütun tiplerinin tamamı `RefactorIQ.Data/Migrations/20261213010107_InitialCreate.cs` dosyasında okunabilir.

### `Users`

| Sütun | Tip | Not |
|---|---|---|
| `UserName`, `NormalizedUserName` | `varchar(50)` | Normalize sütun büyük harfe çevrilmiş kopyadır (`ToUpperInvariant`); benzersizlik onun üzerindedir |
| `Email`, `NormalizedEmail` | `varchar(254)` | Aynı mantık |
| `PasswordHash` | `varchar(500)` | `PasswordHasher<User>` çıktısı; düz parola hiçbir yerde saklanmaz |
| `Role` | `varchar(16)` | `UserRole` enum'ının adı; `CK_Users_Role` denetim kısıtı (check constraint) yalnızca `'User'` ve `'Admin'` kabul eder |
| `IsActive`, `IsDemoAccount` | `boolean` | `IsDemoAccount` yalnızca tohumlanan `admin` ve `demo` hesaplarında doğrudur |
| `LastLoginAtUtc` | `timestamptz`, boş olabilir | |

İndeksler: `IX_Users_NormalizedUserName` ve `IX_Users_NormalizedEmail`, ikisi de **benzersiz** (unique). Aynı anda gelen iki kayıt isteğinden yalnızca biri başarılı olabilir; bunu uygulama kodu değil veritabanı garanti eder.

### `Analyses`

| Sütun | Tip | Not |
|---|---|---|
| `UserId` | `integer` | `Users` tablosuna yabancı anahtar, silme davranışı **Restrict** |
| `FileName` | `varchar(200)` | |
| `Language` | `varchar(32)` | Dil kimliği düz veridir; yeni bir dil şema değişikliği gerektirmez |
| `OriginalCode` | `text`, zorunlu | Gönderilen kaynak; oluşturulduktan sonra hiç değiştirilmez |
| `RefactoredCode` | `text`, boş olabilir | Hiçbir düzeltme uygulanmamışken `NULL` |
| `SourceHash` | `varchar(64)` | Özgün kodun SHA-256 özeti |
| `Status`, `SourceStatus` | `varchar(32)` | `AnalysisStatus` ve `SourceStatus` enum adları |
| `DiagnosticsJson` | `jsonb`, boş olabilir | Derleyicinin hata tanıları (en çok 50); kaynak hatasızsa boş liste `[]` yazılır |
| `LineCount`, `DurationMs` | `integer`, `bigint` | Ölçülen istatistikler |
| `CurrentBatch`, `CleanupApplied`, `FollowUpFixCount` | `integer`, `boolean`, `integer` | Uygula / geri al durumunun kaydı |
| `UpdatedAtUtc` | `timestamptz` | |
| `xmin` | `xid` | PostgreSQL'in sistem sütunu; C# tarafında `Analysis.Version` (bkz. bölüm 6) |

İndeks: `IX_Analyses_UserId_CreatedAtUtc` (bileşik). Geçmiş sayfası "bu kullanıcının analizleri, en yeni önce" sorgusunu çalıştırır; indeks tam bu sorguya göre seçilmiştir.

### `CodeSmells`

| Sütun | Tip | Not |
|---|---|---|
| `AnalysisId` | `integer` | `Analyses` tablosuna yabancı anahtar, silme davranışı **Cascade** |
| `RuleId`, `RuleName` | `varchar(16)`, `varchar(100)` | Örneğin `RF001` |
| `Category`, `Severity`, `Status` | `varchar` | `RuleCategory`, `Severity`, `SmellStatus` enum adları |
| `Description` | `varchar(1000)` | İngilizce açıklama; arayüz çeviriyi kural kimliğine göre yapar |
| `MessageArgsJson` | `jsonb`, zorunlu | İleti parametreleri |
| `StartLine`, `StartColumn`, `EndLine`, `EndColumn` | `integer` | Kullanıcıya gösterilen 1 tabanlı konum |
| `SpanStart`, `SpanLength` | `integer` | Özgün koddaki 0 tabanlı karakter aralığı |
| `Snippet` | `varchar(500)` | |
| `IsAutoFixable`, `NotFixableReason` | `boolean`, `varchar(64)` boş olabilir | Otomatik düzeltme sunulmuyorsa nedeninin kodu |

İndeks: `IX_CodeSmells_AnalysisId_RuleId_SpanStart_SpanLength`, **benzersiz**. Bir kural aynı kod parçasını bir analizde yalnızca bir kez raporlayabilir. Bu indeks aynı zamanda "bir analizin bulguları" sorgusunu hızlandırır, çünkü ilk sütunu `AnalysisId`'dir.

### `RefactoringSuggestions`

| Sütun | Tip | Not |
|---|---|---|
| `CodeSmellId` | `integer` | `CodeSmells` tablosuna yabancı anahtar, silme davranışı **Cascade** |
| `Kind` | `varchar(16)` | `SuggestionKind`: `Automatic` ya da `Manual` |
| `Description` | `varchar(1000)` | |
| `OriginalSnippet`, `SuggestedSnippet` | `varchar(500)`, `varchar(2000)`, boş olabilir | |
| `AppliedStatus`, `ValidationStatus` | `varchar(16)` | `RefactoringStatus` ve `ValidationStatus` enum adları |
| `FailureReason` | `varchar(64)`, boş olabilir | Motor düzeltmeyi reddettiyse neden kodu |
| `AppliedBatch`, `AppliedAtUtc` | boş olabilir | Hangi uygulama adımında uygulandığı; geri alma en son adımı geri çevirir |

İndeks: `IX_RefactoringSuggestions_CodeSmellId` (EF Core'un yabancı anahtar için kendiliğinden eklediği indeks).

### `AuditLogs`

| Sütun | Tip | Not |
|---|---|---|
| `UserId` | `integer`, boş olabilir | `Users` tablosuna yabancı anahtar, silme davranışı **SetNull** |
| `UserName` | `varchar(254)` | Yazıldığı andaki ad kopyalanır; kullanıcı silinse de kayıt okunabilir kalır |
| `Action` | `varchar(32)` | `AuditAction` enum adı (`LoginFailed`, `RefactoringApplied` …) |
| `EntityType`, `EntityId` | `varchar(64)`, `integer` | Olayın ilgili olduğu kayıt; yabancı anahtar **değildir**, silinen analizin izi de kalır |
| `Success`, `Message`, `IpAddress`, `TraceId` | | Parola, belirteç (token) ya da kaynak kod hiçbir zaman yazılmaz |

İndeksler: `IX_AuditLogs_CreatedAtUtc`, `IX_AuditLogs_Action`, `IX_AuditLogs_UserId`.

Altıncı tablo olan `__EFMigrationsHistory` EF Core'a aittir: hangi migration'ların uygulandığını tutar.

### Silme davranışları neden farklı?

| İlişki | Davranış | Gerekçe |
|---|---|---|
| `Users` → `Analyses` | Restrict | Analizi olan bir kullanıcı yanlışlıkla silinemez (uygulamada kullanıcı silme işlemi zaten yoktur; kural veritabanı düzeyinde güvencedir) |
| `Analyses` → `CodeSmells` → `RefactoringSuggestions` | Cascade | Bulgular ve öneriler analizin parçasıdır; analiz silinince anlamları kalmaz |
| `Users` → `AuditLogs` | SetNull | Denetim kaydı kullanıcıdan uzun yaşar; bağ kopar, kayıt kalır |

Üçü de `RefactorIQ.Tests/Integration/DatabaseSchemaTests.cs` içinde gerçek PostgreSQL üzerinde sınanır (`Deleting_an_analysis_removes_its_findings_and_suggestions`, `A_user_who_owns_analyses_cannot_be_deleted`, `Audit_entries_survive_the_deletion_of_their_user`).

## 5. Üç ortak karar: metin enum, UTC, `jsonb`

**Enum'lar metin olarak saklanır.** Bütün enum sütunlarında `HasConversion<string>()` vardır. Sayı saklansaydı enum'a araya yeni bir değer eklemek eski satırların anlamını sessizce değiştirirdi; ayrıca pgAdmin'de `2` yerine `Admin` görmek sunumda çok daha anlaşılırdır.

`RefactorIQ.Data/Configurations/UserConfiguration.cs`
```csharp
        // Enums are stored as readable text, not as numbers that silently change meaning when reordered.
        builder.Property(user => user.Role).HasConversion<string>().HasMaxLength(16);

        // Uniqueness is enforced by the database, so two simultaneous registrations cannot both succeed.
        builder.HasIndex(user => user.NormalizedUserName).IsUnique();
        builder.HasIndex(user => user.NormalizedEmail).IsUnique();
```

**Zaman her yerde UTC'dir.** Bütün tarih sütunları `timestamp with time zone` tipindedir ve özellik adları `Utc` ile biter. Npgsql bu sütuna türü UTC olmayan (`DateTimeKind.Local`) bir `DateTime` yazmayı reddeder; `DatabaseSchemaTests.A_local_time_cannot_be_stored_by_accident` testi bunu gösterir. Üretim kodunda yerel saat kullanılmadığını da `SourceRuleTests.Time_is_always_utc` denetler.

**İki sütun `jsonb` tipindedir:** `Analyses.DiagnosticsJson` ve `CodeSmells.MessageArgsJson`. Şekli kurala göre değişen küçük verileri (ileti parametreleri, tanı listesi) ayrı tablolara bölmek yerine JSON olarak saklarız. C# tarafında bunlar düz `string` özelliklerdir; dönüştürmeyi `RefactorIQ.Business/Mapping/AnalysisMapper.cs` yapar. `jsonb` geçersiz JSON'u kabul etmez. Dürüst not: bugünkü kodda bu sütunların *içinde* arama yapan bir sorgu yoktur.

## 6. İyimser eşzamanlılık: `xmin` ve 409

Sorun şudur: aynı analiz iki sekmede açık. Biri "uygula"ya, öbürü "geri al"a basıyor. İkisi de eski durumu okuduysa, sonradan yazan öncekinin yazdığını fark etmeden ezer (kayıp güncelleme / lost update).

**İyimser eşzamanlılık (optimistic concurrency)** satırı kilitlemez; yazarken "okuduğum sürüm hâlâ geçerli mi?" diye sorar. PostgreSQL her satırda `xmin` adlı bir sistem sütunu tutar ve satır her güncellendiğinde değeri değişir. Bu, tabloya bizim eklediğimiz bir sütun değildir; `Analysis.Version` özelliği `IsRowVersion()` ile ona eşlenmiştir. Akış:

1. İstemci analizi okur; yanıttaki DTO `Version` değerini taşır.
2. Uygula, geri al ve sil istekleri bu değeri geri gönderir (`RefactorRequest.ExpectedVersion`, `UndoRequest.ExpectedVersion`, silmede `version` sorgu parametresi).
3. `OwnedAnalysisReader.EnsureVersion` gelen değeri satırdaki değerle karşılaştırır; farklıysa `ConcurrencyConflictException` fırlatır.
4. İki istek tam aynı anda gelirse ikinci güvence devreye girer: EF Core `UPDATE`/`DELETE` cümlesine `WHERE xmin = <okunan değer>` ekler. Satır değişmişse hiçbir şey yazılmaz, EF Core `DbUpdateConcurrencyException` fırlatır, `UnitOfWork.SaveChangesAsync` bunu yine `ConcurrencyConflictException`'a çevirir.
5. `GlobalExceptionHandler` bu istisnayı **HTTP 409 Conflict** ve `concurrency.conflict` koduyla yanıtlar.

409'un anlamı "sunucu bozuldu" değil, "sen okuduktan sonra kayıt değişti; yeniden yükle ve tekrar dene"dir. `RefactoringService.ApplyAsync` içinde kaydetmeden hemen önce `analysis.UpdatedAtUtc` alanının güncellenmesinin nedeni de budur: analiz satırına dokunulunca sürüm denetimi, ona bağlı bulgu ve öneri değişikliklerini de kapsar. Sınayan test: `RepositoryTests.A_write_based_on_stale_data_is_rejected`.

## 7. Migration'lar

**Migration**, şemayı bir sürümden ötekine taşıyan C# dosyasıdır: `Up` metodu değişikliği uygular, `Down` geri alır. Projede tek migration vardır: `20261213010107_InitialCreate`. Yanındaki `RefactorDbContextModelSnapshot.cs` modelin son hâlinin fotoğrafıdır; yeni migration, kod ile bu fotoğraf arasındaki farktan üretilir.

Yeni migration eklemek (önce varlığı ve yapılandırmasını değiştirirsiniz):

```powershell
dotnet tool restore
dotnet ef migrations add <Ad> --project RefactorIQ.Data --startup-project RefactorIQ.Data
```

`dotnet-ef` aracı `dotnet-tools.json` içinde sabitlenmiş yerel bir araçtır. Komut `RefactorIQ.Data/DesignTimeDbContextFactory.cs` sınıfını kullanır. Migration *üretmek* için veritabanına bağlanmak gerekmez; bu yüzden o sınıftaki varsayılan bağlantı bilgisinde parola yoktur (gerekirse `REFACTORIQ_MIGRATOR_CONNECTION` ortam değişkeniyle verilir). Uygulanmış bir migration dosyası sonradan elle düzenlenmez; yeni bir migration eklenir.

### `--migrate` kipi ve "yalnızca denetle" kuralı

Migration'ları **uygulamak** ayrı bir iştir ve ayrı bir rolle yapılır. `RefactorIQ.WebApi/Program.cs`, DI kapsayıcısını kurmadan önce komut satırına bakar: `--migrate` varsa `StartupTasks.MigrateAsync` çağrılır ve süreç biter. Bu metot `ConnectionStrings:Migrator` bağlantısını (şema sahibi rol) okur ve işi `DatabaseMigrator`'a verir:

`RefactorIQ.Data/DatabaseMigrator.cs`
```csharp
    public static async Task<IReadOnlyList<string>> MigrateAsync(string migratorConnectionString, CancellationToken cancellationToken)
    {
        await using var context = CreateContext(migratorConnectionString);
        var pending = (await context.Database.GetPendingMigrationsAsync(cancellationToken)).ToList();
        await context.Database.MigrateAsync(cancellationToken);
        return pending;
    }
```

`Scripts\Start.ps1` her başlatmada API'yi önce bu kiple çalıştırır ("Checking database migrations"), `Scripts\Setup.ps1` de kurulumun sonunda aynısını yapar (`-SkipMigrations` verilmediyse). Elle çalıştırmak için: `dotnet run --project RefactorIQ.WebApi -- --migrate`.

Normal açılışta ise `StartupTasks.PrepareDatabaseAsync` yalnızca **sorar**: `DatabaseMigrator.GetPendingMigrationsAsync` bekleyen migration döndürürse kritik bir günlük satırı yazılır ve uygulama başlamaz. Neden kendisi uygulamıyor? Çünkü çalışan uygulamanın rolü (`refactoriq_app`) tablo oluşturamaz, değiştiremez, silemez. Uygulamada bir açık bulunsa bile saldırganın eline şemayı değiştirme yetkisi geçmez. Eski şemayla çalışıp yarı yolda hata vermek yerine hiç başlamamak da bilinçli bir seçimdir. Aynı metot, kullanıcı gizli ayarlarında (User Secrets) tohum parolaları tanımlıysa `IDemoAccountSeeder` ile demo hesaplarını da oluşturur.

## 8. Ayrı küme, üç rol, en az yetki

Bu makinede kullanıcının başka işler için kullandığı bir PostgreSQL kümesi (port 5432) vardır; RefactorIQ ona **hiç dokunmaz**. `Scripts\Setup.ps1` kendi kümesini oluşturur:

- Veri dizini `%LOCALAPPDATA%\RefactorIQ\pgdata`, port **5433**, `listen_addresses = 'localhost'` (ağdan erişilemez), kimlik doğrulama `scram-sha-256`.
- PostgreSQL 18'in çalıştırılabilir dosyaları yeniden kullanılır; yalnızca veri dizini bize aittir.
- `Scripts/RefactorIQ.Common.ps1` içindeki `Assert-OwnCluster` işlevi veri dizini beklenen klasörün dışındaysa ya da port 5432 ise betiği durdurur. `Scripts\Stop.ps1` de yalnızca bu kümeyi kapatır.

Rolleri ve veritabanlarını `Scripts/sql/01-roles-and-databases.sql` oluşturur:

| Rol | Yetkisi | Nerede kullanılır |
|---|---|---|
| `refactoriq_migrator` | `refactoriq` veritabanının ve `public` şemasının sahibi; tablo oluşturur ve değiştirir | Yalnızca `--migrate` kipi |
| `refactoriq_app` | Tablolarda `SELECT`, `INSERT`, `UPDATE`, `DELETE`; şemada yalnızca kullanım hakkı | Çalışan uygulama |
| `refactoriq_test` | Yalnızca `refactoriq_test` veritabanının sahibi | Testler |

Üçü de `NOSUPERUSER NOCREATEDB NOCREATEROLE` olarak tanımlıdır. Betik ayrıca `REVOKE ALL ON DATABASE … FROM PUBLIC` ile "her rol her veritabanına bağlanabilir" varsayılanını kapatır ve bağlanma hakkını rol rol verir: test rolü gerçek veritabanına, uygulama rolleri test veritabanına bağlanamaz.

`Scripts/sql/02-main-database-privileges.sql`
```sql
ALTER SCHEMA public OWNER TO refactoriq_migrator;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO refactoriq_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO refactoriq_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO refactoriq_app;
```

Aynı dosyadaki `ALTER DEFAULT PRIVILEGES` satırları, ileride migration'ların oluşturacağı tabloların da aynı hakları kendiliğinden almasını sağlar. Buna **en az yetki ilkesi (principle of least privilege)** denir: her rol yalnızca işinin gerektirdiğini yapabilir. Kanıtı `RefactorIQ.Tests/Integration/DatabaseRoleTests.cs` dosyasındadır: uygulama rolüyle `CREATE TABLE` denenir ve PostgreSQL'in "yetki yetersiz" hatası beklenir.

Parolalar: üç rolün parolasını ve kümenin yönetici parolasını `Setup.ps1` rastgele üretir. Rol parolaları yalnızca .NET User Secrets içindeki bağlantı cümlelerinde (`ConnectionStrings:Default`, `:Migrator`, `:Test`) durur ve `psql`'e ortam değişkeniyle aktarılır (SQL dosyasındaki `\getenv` satırları). Yönetici parolası depo dışında, o Windows kullanıcısına özel şifrelenmiş bir dosyada tutulur ve uygulamaya hiç verilmez. `RefactorIQ.WebApi/appsettings.json` içindeki bağlantı cümleleri boştur.

## 9. Sunumda veriye bakmak (parolayı ekrana yazdırmadan)

Parola ekranda hiç görünmemelidir. Aşağıdaki komutlar parolayı gizli ayarlardan okuyup doğrudan `psql`'in ortam değişkenine koyar. Betik dosyası oturumun hata ayarlarını değiştirdiği için **yeni bir PowerShell penceresi** açın, depo köküne gidin ve küme çalışıyor olsun (`Scripts\Start.ps1`):

```powershell
. .\Scripts\RefactorIQ.Common.ps1
$connection = (Read-Secrets)['ConnectionStrings:Default']
$env:PGPASSWORD = Get-ConnectionStringValue $connection 'Password'
& (Join-Path (Get-PgBin) 'psql.exe') -h localhost -p 5433 -U refactoriq_app -d refactoriq
Remove-Item Env:PGPASSWORD
```

`psql` içinde işe yarayan komutlar (`\q` ile çıkılır):

```sql
\dt
\d "Analyses"
SELECT "Id", "UserName", "Role", "IsDemoAccount" FROM "Users" ORDER BY "Id";
SELECT "Id", "FileName", "Status", "SourceStatus", xmin FROM "Analyses" ORDER BY "Id" DESC LIMIT 5;
SELECT "RuleId", "Severity", "Status", "StartLine" FROM "CodeSmells" ORDER BY "Id" DESC LIMIT 10;
SELECT * FROM "__EFMigrationsHistory";
```

Tablo ve sütun adları **çift tırnak içinde** yazılmalıdır: EF Core adları büyük-küçük harfli oluşturur, PostgreSQL ise tırnaksız adları küçük harfe çevirir. Güzel bir gösteri: arayüzde bir düzeltme uygulayın, sonra ikinci sorguyu yeniden çalıştırın; `xmin` değerinin değiştiğini görürsünüz.

**pgAdmin 4**, PostgreSQL 18 kurulumuyla birlikte gelir. Yeni sunucu kaydında: *Host* `localhost`, *Port* `5433`, *Maintenance database* `refactoriq`, *Username* `refactoriq_app`. Parolayı ekrana yazdırmadan panoya almak için yukarıdaki ilk iki satırdan sonra `Get-ConnectionStringValue $connection 'Password' | Set-Clipboard` çalıştırın ve pgAdmin'in (maskeli) parola kutusuna yapıştırın; ardından panoya başka bir şey kopyalayın. Tablolar *Databases → refactoriq → Schemas → public → Tables* altındadır. `refactoriq_app` satır değiştirebilen bir roldür: sunumda ızgarada hücre düzenlemeyin, yalnızca bakın.

## 10. Test veritabanı ve "yanlış veritabanını silme" korumaları

Bütünleşme testleri (integration tests) sahte bir sağlayıcıyla değil, gerçek PostgreSQL üzerindeki `refactoriq_test` veritabanıyla çalışır. `RefactorIQ.Tests/Integration/Support/IntegrationFixture.cs` koşunun başında şemayı düşürür (`DROP SCHEMA … CASCADE`), `DatabaseMigrator.MigrateAsync` ile migration'ları boş veritabanına uygular ve gerçek uygulamayı bu veritabanına bağlı olarak bellekte başlatır. Böylece "migration temiz bir veritabanına uygulanabiliyor mu?" sorusu her koşuda yeniden yanıtlanır.

Şema düşürmek yıkıcı bir işlemdir; yanlış veritabanında çalışmaması için üst üste dört engel vardır:

1. **Ad denetimi.** `TestDatabaseGuard.EnsureTestDatabaseName`, adı `_test` ile bitmeyen her veritabanını reddeder.
2. **Sunucuya sorma.** `TestDatabaseGuard.EnsureConnectedToTestDatabaseAsync` yapılandırmaya güvenmez; açık bağlantıda `SELECT current_database()` çalıştırıp aynı denetimi yineler.
3. **Rol engeli.** Testlerin kullandığı `refactoriq_test` rolü `refactoriq` veritabanına bağlanamaz bile (`DatabaseRoleTests.Test_role_cannot_connect_to_the_application_database`).
4. **SQL içi denetim.** Uçtan uca testlerden önce `Scripts\Test.ps1` tarafından çalıştırılan `Scripts/sql/20-reset-test-schema.sql`, kendi içinde veritabanı adını bir kez daha denetler.

`RefactorIQ.Tests/Integration/Support/TestDatabaseGuard.cs`
```csharp
    public static void EnsureTestDatabaseName(string? databaseName)
    {
        if (databaseName is null || !databaseName.EndsWith(RequiredSuffix, StringComparison.Ordinal))
        {
            throw new InvalidOperationException(
                $"Refusing to run destructive test set-up against database '{databaseName}'. The name must end with '{RequiredSuffix}'.");
        }
    }
```

Ters yönde de koruma vardır: `Scripts\ResetDemoData.ps1` yalnızca adı `refactoriq` olan veritabanında ve 5433 portunda çalışır, yalnızca `IsDemoAccount` işaretli hesapların analizlerini siler, önce neyin silineceğini gösterir ve `RESET` yazılmasını bekler; `Scripts/sql/10-reset-demo-data.sql` aynı ad denetimini işlemin (transaction) içinde yineler. Test sonuçları için [13_TEST_REPORT.md](13_TEST_REPORT.md), bilinen sınırlar için [18_KNOWN_LIMITATIONS.md](18_KNOWN_LIMITATIONS.md) dokümanına bakın (örneğin küme `C` yerel ayarıyla kurulduğu için geçmiş araması yalnızca ASCII harflerde büyük-küçük harf duyarsızdır).

## Hocaya nasıl anlatırım?

"Veritabanı PostgreSQL 18; şemayı elle değil Code First ile ürettim: varlıklar `Common/Entities` içinde yalın sınıflar, eşleme kuralları `Data/Configurations` altında her varlık için ayrı bir Fluent API sınıfı. Beş tablom var; kullanıcıdan analize Restrict, analizden bulgulara ve önerilere Cascade, denetim kayıtlarına SetNull silme davranışı tanımladım ve her birinin gerekçesi var. Aynı analize iki istek aynı anda yazarsa PostgreSQL'in `xmin` sütunu sayesinde ikincisi 409 alır, veri ezilmez. Şemayı yalnızca `refactoriq_migrator` rolü `--migrate` kipinde değiştirir; çalışan uygulama `refactoriq_app` rolüyle bağlanır, tablo oluşturamaz ve açılışta yalnızca bekleyen migration var mı diye bakar. Testler gerçek PostgreSQL'de ayrı bir veritabanında koşar ve şemayı düşürmeden önce veritabanı adını hem yapılandırmadan hem sunucudan doğrular."
