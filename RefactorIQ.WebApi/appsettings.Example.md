# Local configuration (secrets)

`appsettings.json` contains **no secrets** - the empty values below are filled from
.NET User Secrets (or environment variables). `Scripts/Setup.ps1` generates random values and
stores them for you. To set them by hand:

```powershell
dotnet user-secrets set "ConnectionStrings:Default"  "Host=localhost;Port=5433;Database=refactoriq;Username=refactoriq_app;Password=<app password>" --project RefactorIQ.WebApi
dotnet user-secrets set "ConnectionStrings:Migrator" "Host=localhost;Port=5433;Database=refactoriq;Username=refactoriq_migrator;Password=<migrator password>" --project RefactorIQ.WebApi
dotnet user-secrets set "ConnectionStrings:Test"     "Host=localhost;Port=5433;Database=refactoriq_test;Username=refactoriq_test;Password=<test password>" --project RefactorIQ.WebApi
dotnet user-secrets set "Jwt:SigningKey"             "<at least 32 random characters>" --project RefactorIQ.WebApi
dotnet user-secrets set "Seed:AdminPassword"         "<password of the demo admin>" --project RefactorIQ.WebApi
dotnet user-secrets set "Seed:DemoPassword"          "<password of the demo user>" --project RefactorIQ.WebApi
```

Environment variables work as well (`ConnectionStrings__Default`, `Jwt__SigningKey`, ...).
Never put real values into `appsettings*.json`, the repository, logs or chat.
