using System.Linq;
using System.Reflection;
using BlueDental.Permissions;
using BlueDental.PatientManagement;
using Microsoft.AspNetCore.Authorization;
using Shouldly;
using Volo.Abp.Application.Services;
using Xunit;

namespace BlueDental.Application.Tests.PatientManagement;

/// <summary>
/// Mẫu lược đồ (R-1395): anyone who reads Bệnh án picks a template; only the
/// holder of "Quản lý mẫu lược đồ" (admin by default) saves, renames or deletes one.
/// </summary>
public class MedicalRecordDrawingTemplateAppServiceContractTests
{
    [Fact]
    public void Service_Implements_Its_Interface()
    {
        typeof(IMedicalRecordDrawingTemplateAppService).IsAssignableFrom(typeof(MedicalRecordDrawingTemplateAppService)).ShouldBeTrue();
        typeof(ApplicationService).IsAssignableFrom(typeof(MedicalRecordDrawingTemplateAppService)).ShouldBeTrue();
    }

    [Fact]
    public void No_Public_Method_Outside_The_Interface()
    {
        typeof(MedicalRecordDrawingTemplateAppService)
            .GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly)
            .Select(m => m.Name)
            .Distinct()
            .ShouldBeSubsetOf(typeof(IMedicalRecordDrawingTemplateAppService).GetMethods().Select(m => m.Name));
    }

    [Theory]
    [InlineData("GetListAsync", BlueDentalAbilityPermissions.PatientMedicalRecord.Read)]
    [InlineData("GetImageAsync", BlueDentalAbilityPermissions.PatientMedicalRecord.Read)]
    [InlineData("CreateAsync", BlueDentalAbilityPermissions.PatientMedicalRecord.Manage)]
    [InlineData("RenameAsync", BlueDentalAbilityPermissions.PatientMedicalRecord.Manage)]
    [InlineData("ReplaceImageAsync", BlueDentalAbilityPermissions.PatientMedicalRecord.Manage)]
    [InlineData("DeleteAsync", BlueDentalAbilityPermissions.PatientMedicalRecord.Manage)]
    [InlineData("ReorderAsync", BlueDentalAbilityPermissions.PatientMedicalRecord.Manage)]
    public void Each_Method_Names_Its_Leaf(string method, string permission)
    {
        typeof(MedicalRecordDrawingTemplateAppService).GetMethods().Single(m => m.Name == method)
            .GetCustomAttribute<AuthorizeAttribute>()!.Policy.ShouldBe(permission);
    }

    [Fact]
    public void The_Manage_Leaf_Sits_Under_Patient_Medical_Record()
    {
        BlueDentalAbilityPermissions.PatientMedicalRecord.Manage.ShouldBe("BlueDental.patientMedicalRecord.manage");
        BlueDentalAbilities.Catalog["patientMedicalRecord"].ShouldContain(BlueDentalAbilities.Actions.Manage);
    }
}
