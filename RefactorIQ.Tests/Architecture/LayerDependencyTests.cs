using System.Reflection;
using Microsoft.AspNetCore.Mvc;
using RefactorIQ.Business.Interfaces;
using RefactorIQ.Common.Errors;
using RefactorIQ.Data;
using RefactorIQ.DataAccess.Interfaces;
using RefactorIQ.Languages.CSharp;

namespace RefactorIQ.Tests.Architecture;

/// <summary>
/// The dependency rules of the layered architecture, checked on the compiled assemblies.
/// A forbidden "using" somewhere in the code makes one of these tests fail - the layers are not just folder names.
/// </summary>
[Trait("Category", "Architecture")]
public class LayerDependencyTests
{
    private const string Roslyn = "Microsoft.CodeAnalysis";
    private const string EfCore = "Microsoft.EntityFrameworkCore";
    private const string Npgsql = "Npgsql";
    private const string AspNetCore = "Microsoft.AspNetCore";

    private static readonly Dictionary<string, Assembly> Assemblies = new()
    {
        ["Common"] = typeof(AppException).Assembly,
        ["Data"] = typeof(RefactorDbContext).Assembly,
        ["DataAccess"] = typeof(IUnitOfWork).Assembly,
        ["Business"] = typeof(ILanguageRegistry).Assembly,
        ["Languages.CSharp"] = typeof(CSharpLanguageServiceCollectionExtensions).Assembly,
        ["WebApi"] = typeof(Program).Assembly
    };

    public static TheoryData<string, string[]> ForbiddenReferences => new()
    {
        { "Common", ["RefactorIQ.Data", "RefactorIQ.DataAccess", "RefactorIQ.Business", "RefactorIQ.Languages.CSharp", "RefactorIQ.WebApi", Roslyn, EfCore, Npgsql, AspNetCore] },
        { "Data", ["RefactorIQ.DataAccess", "RefactorIQ.Business", "RefactorIQ.Languages.CSharp", "RefactorIQ.WebApi", Roslyn, AspNetCore] },
        { "DataAccess", ["RefactorIQ.Business", "RefactorIQ.Languages.CSharp", "RefactorIQ.WebApi", Roslyn, Npgsql, AspNetCore] },
        { "Business", ["RefactorIQ.Data", "RefactorIQ.Languages.CSharp", "RefactorIQ.WebApi", Roslyn, EfCore, Npgsql, AspNetCore] },
        { "Languages.CSharp", ["RefactorIQ.Data", "RefactorIQ.DataAccess", "RefactorIQ.Business", "RefactorIQ.WebApi", EfCore, Npgsql, AspNetCore] },
        { "WebApi", [Roslyn, Npgsql] }
    };

    [Theory]
    [MemberData(nameof(ForbiddenReferences))]
    public void Layer_does_not_reference_what_it_must_not_know(string layer, string[] forbidden)
    {
        var references = ReferencesOf(Assemblies[layer]);

        var violations = references.Where(reference => forbidden.Any(prefix => Matches(reference, prefix))).ToList();

        Assert.True(violations.Count == 0, $"{layer} references {string.Join(", ", violations)}");
    }

    [Fact]
    public void Common_depends_on_nothing_but_the_base_class_library()
    {
        var references = ReferencesOf(Assemblies["Common"]);

        Assert.All(references, reference => Assert.StartsWith("System.", reference, StringComparison.Ordinal));
    }

    [Fact]
    public void Roslyn_is_known_to_the_csharp_language_module_only()
    {
        var layersThatKnowRoslyn = Assemblies
            .Where(pair => ReferencesOf(pair.Value).Any(reference => Matches(reference, Roslyn)))
            .Select(pair => pair.Key);

        Assert.Equal(["Languages.CSharp"], layersThatKnowRoslyn);
    }

    [Fact]
    public void Project_references_form_the_agreed_chain_without_cycles()
    {
        string[] Projects(string layer) =>
            ReferencesOf(Assemblies[layer])
                .Where(reference => reference.StartsWith("RefactorIQ.", StringComparison.Ordinal))
                .Order(StringComparer.Ordinal)
                .ToArray();

        Assert.Empty(Projects("Common"));
        Assert.Equal(["RefactorIQ.Common"], Projects("Data"));
        Assert.Equal(["RefactorIQ.Common", "RefactorIQ.Data"], Projects("DataAccess"));
        Assert.Equal(["RefactorIQ.Common", "RefactorIQ.DataAccess"], Projects("Business"));
        Assert.Equal(["RefactorIQ.Common"], Projects("Languages.CSharp"));
    }

    [Fact]
    public void Controllers_depend_only_on_business_interfaces()
    {
        var controllers = ControllerTypes();

        Assert.Equal(6, controllers.Count);
        foreach (var controller in controllers)
        {
            var parameters = controller.GetConstructors().Single().GetParameters();
            Assert.NotEmpty(parameters);
            Assert.All(parameters, parameter =>
            {
                Assert.True(parameter.ParameterType.IsInterface, $"{controller.Name} takes the concrete type {parameter.ParameterType.Name}");
                Assert.Equal("RefactorIQ.Business.Interfaces", parameter.ParameterType.Namespace);
            });
        }
    }

    [Fact]
    public void Controllers_never_accept_or_return_database_entities()
    {
        var actions = ControllerTypes()
            .SelectMany(controller => controller.GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly))
            .ToList();

        Assert.True(actions.Count >= 15);
        Assert.All(actions, action => Assert.False(MentionsEntity(action.ReturnType), $"{action.DeclaringType!.Name}.{action.Name} returns an entity"));
        Assert.All(
            actions.SelectMany(action => action.GetParameters()),
            parameter => Assert.False(MentionsEntity(parameter.ParameterType), $"{parameter.Member.Name} accepts an entity"));
    }

    [Fact]
    public void Data_transfer_objects_contain_no_entity_and_no_password_hash()
    {
        var dtoProperties = Assemblies["Common"].GetTypes()
            .Where(type => type.Namespace == "RefactorIQ.Common.Dtos")
            .SelectMany(type => type.GetProperties())
            .ToList();

        Assert.NotEmpty(dtoProperties);
        Assert.All(dtoProperties, property =>
            Assert.False(MentionsEntity(property.PropertyType), $"{property.DeclaringType!.Name}.{property.Name} exposes an entity"));
        Assert.DoesNotContain(dtoProperties, property => property.Name.Contains("PasswordHash", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public void Business_services_receive_abstractions_never_concrete_repositories_or_a_db_context()
    {
        var parameterTypes = Assemblies["Business"].GetTypes()
            .Where(type => type is { IsClass: true, IsAbstract: false, Namespace: "RefactorIQ.Business.Services" })
            .SelectMany(type => type.GetConstructors())
            .SelectMany(constructor => constructor.GetParameters())
            .Select(parameter => parameter.ParameterType)
            .ToList();

        Assert.NotEmpty(parameterTypes);
        Assert.DoesNotContain(parameterTypes, type => type.Namespace == "RefactorIQ.DataAccess.Concrete");
        Assert.All(
            parameterTypes.Where(type => type.Assembly == Assemblies["DataAccess"]),
            type => Assert.True(type.IsInterface, $"{type.Name} is not an interface"));
    }

    [Fact]
    public void Generic_repository_stays_small_and_has_no_bulk_delete()
    {
        var methods = typeof(IGenericRepository<>).GetMethods().Select(method => method.Name).ToList();

        Assert.Equal(7, methods.Count);
        Assert.DoesNotContain(methods, name => name.Contains("All", StringComparison.Ordinal) || name.Contains("Save", StringComparison.Ordinal));
    }

    private static List<Type> ControllerTypes() =>
        Assemblies["WebApi"].GetTypes()
            .Where(type => type.IsSubclassOf(typeof(ControllerBase)))
            .OrderBy(type => type.Name, StringComparer.Ordinal)
            .ToList();

    private static bool MentionsEntity(Type type) =>
        type.Namespace == "RefactorIQ.Common.Entities"
        || (type.IsGenericType && type.GetGenericArguments().Any(MentionsEntity))
        || (type.IsArray && MentionsEntity(type.GetElementType()!));

    private static List<string> ReferencesOf(Assembly assembly) =>
        assembly.GetReferencedAssemblies().Select(reference => reference.Name!).ToList();

    private static bool Matches(string reference, string prefix) =>
        reference == prefix || reference.StartsWith(prefix + ".", StringComparison.Ordinal);
}
