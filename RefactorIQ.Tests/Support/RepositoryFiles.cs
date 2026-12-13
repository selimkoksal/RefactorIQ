namespace RefactorIQ.Tests.Support;

/// <summary>Finds the source files of the production projects, for tests that check rules on the source text.</summary>
internal static class RepositoryFiles
{
    public static readonly string Root = FindRoot();

    public static readonly string[] ProductionProjects =
    [
        "RefactorIQ.Common", "RefactorIQ.Data", "RefactorIQ.DataAccess", "RefactorIQ.Business",
        "RefactorIQ.Languages.CSharp", "RefactorIQ.WebApi"
    ];

    /// <summary>Hand-written C# files of a project (no build output, no generated migrations).</summary>
    public static IReadOnlyList<(string Path, string Text)> SourcesOf(params string[] projects) =>
        projects
            .SelectMany(project => Directory.EnumerateFiles(Path.Combine(Root, project), "*.cs", SearchOption.AllDirectories))
            .Where(path => !IsGenerated(path))
            .OrderBy(path => path, StringComparer.Ordinal)
            .Select(path => (Path.GetRelativePath(Root, path), File.ReadAllText(path)))
            .ToList();

    private static bool IsGenerated(string path)
    {
        var separator = Path.DirectorySeparatorChar;
        return path.Contains($"{separator}bin{separator}", StringComparison.Ordinal)
            || path.Contains($"{separator}obj{separator}", StringComparison.Ordinal)
            || path.Contains($"{separator}Migrations{separator}", StringComparison.Ordinal);
    }

    private static string FindRoot()
    {
        var directory = new DirectoryInfo(AppContext.BaseDirectory);
        while (directory is not null && !File.Exists(Path.Combine(directory.FullName, "RefactorIQ.sln")))
        {
            directory = directory.Parent;
        }

        return directory?.FullName ?? throw new InvalidOperationException("RefactorIQ.sln was not found above the test output folder.");
    }
}
