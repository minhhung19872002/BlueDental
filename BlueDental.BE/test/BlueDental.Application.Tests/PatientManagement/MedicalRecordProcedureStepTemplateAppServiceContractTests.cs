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
/// Mẫu trình tự phẫu thuật/ thủ thuật (R-1397): anyone who reads Bệnh án fills a sheet from one; only the
/// holder of patientMedicalRecord.manage (admin by default) saves, updates or deletes one.
/// </summary>
public class MedicalRecordProcedureStepTemplateAppServiceContractTests
{
    [Fact]
    public void Service_Implements_Its_Interface()
    {
        typeof(IMedicalRecordProcedureStepTemplateAppService).IsAssignableFrom(typeof(MedicalRecordProcedureStepTemplateAppService)).ShouldBeTrue();
        typeof(ApplicationService).IsAssignableFrom(typeof(MedicalRecordProcedureStepTemplateAppService)).ShouldBeTrue();
    }

    [Fact]
    public void No_Public_Method_Outside_The_Interface()
    {
        typeof(MedicalRecordProcedureStepTemplateAppService)
            .GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly)
            .Select(m => m.Name)
            .Distinct()
            .ShouldBeSubsetOf(typeof(IMedicalRecordProcedureStepTemplateAppService).GetMethods().Select(m => m.Name));
    }

    [Theory]
    [InlineData("GetListAsync", BlueDentalAbilityPermissions.PatientMedicalRecord.Read)]
    [InlineData("CreateAsync", BlueDentalAbilityPermissions.PatientMedicalRecord.Manage)]
    [InlineData("UpdateAsync", BlueDentalAbilityPermissions.PatientMedicalRecord.Manage)]
    [InlineData("DeleteAsync", BlueDentalAbilityPermissions.PatientMedicalRecord.Manage)]
    public void Each_Method_Names_Its_Leaf(string method, string permission)
    {
        typeof(MedicalRecordProcedureStepTemplateAppService).GetMethods().Single(m => m.Name == method)
            .GetCustomAttribute<AuthorizeAttribute>()!.Policy.ShouldBe(permission);
    }

    [Fact]
    public void The_Manage_Leaf_Sits_Under_Patient_Medical_Record()
    {
        BlueDentalAbilityPermissions.PatientMedicalRecord.Manage.ShouldBe("BlueDental.patientMedicalRecord.manage");
        BlueDentalAbilities.Catalog["patientMedicalRecord"].ShouldContain(BlueDentalAbilities.Actions.Manage);
    }
}
