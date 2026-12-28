using System;
using BlueDental.PatientManagement;
using Volo.Abp;
using Xunit;

namespace BlueDental.Domain.Tests.PatientManagement;

/// <summary>Mẫu trình tự phẫu thuật/ thủ thuật (R-1397): named lines of the TRÌNH TỰ cell, shared by every branch.</summary>
public class MedicalRecordProcedureStepTemplateTests
{
    [Fact]
    public void The_Name_Is_Kept_Trimmed_And_The_Lines_In_Order()
    {
        var template = MedicalRecordProcedureStepTemplate.Create(
            Guid.NewGuid(), "  Nhổ răng khôn  ", ["Gây tê", "Rạch vạt", "Khâu"]);

        Assert.Equal("Nhổ răng khôn", template.Name);
        Assert.Equal(new[] { "Gây tê", "Rạch vạt", "Khâu" }, template.Lines);
    }

    [Fact]
    public void Empty_Lines_At_The_End_Are_Dropped_But_Those_In_Between_Are_Kept()
    {
        var template = MedicalRecordProcedureStepTemplate.Create(
            Guid.NewGuid(), "Cấy ghép", ["Bước 1", "", "  Bước 3  ", "", "   ", null]);

        Assert.Equal(new[] { "Bước 1", "", "  Bước 3" }, template.Lines);
    }

    [Fact]
    public void A_Line_Break_Inside_A_Line_Becomes_A_Space()
    {
        var template = MedicalRecordProcedureStepTemplate.Create(Guid.NewGuid(), "Mẫu", ["a\r\nb"]);

        Assert.Equal(new[] { "a  b" }, template.Lines);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void A_Template_Needs_A_Name(string? name)
    {
        var error = Assert.Throws<BusinessException>(() =>
            MedicalRecordProcedureStepTemplate.Create(Guid.NewGuid(), name, ["Gây tê"]));
        Assert.Equal(BlueDentalDomainErrorCodes.PatientManagement.ProcedureStepTemplateNameInvalid, error.Code);
    }

    [Fact]
    public void A_Name_Over_The_Limit_Is_Refused_But_The_Limit_Itself_Is_Fine()
    {
        MedicalRecordProcedureStepTemplate.Create(
            Guid.NewGuid(), new string('a', MedicalRecordProcedureStepTemplate.MaxNameLength), ["x"]);

        Assert.Throws<BusinessException>(() => MedicalRecordProcedureStepTemplate.Create(
            Guid.NewGuid(), new string('a', MedicalRecordProcedureStepTemplate.MaxNameLength + 1), ["x"]));
    }

    [Fact]
    public void A_Template_With_Nothing_Written_Is_Refused()
    {
        foreach (var lines in new string?[]?[] { null, [], ["", "  ", null] })
        {
            var error = Assert.Throws<BusinessException>(() =>
                MedicalRecordProcedureStepTemplate.Create(Guid.NewGuid(), "Trống", lines));
            Assert.Equal(BlueDentalDomainErrorCodes.PatientManagement.ProcedureStepTemplateEmpty, error.Code);
        }
    }

    [Fact]
    public void Too_Many_Or_Too_Long_Lines_Are_Refused()
    {
        var many = new string?[MedicalRecordProcedureStepTemplate.MaxLines + 1];
        Array.Fill(many, "x");
        var tooMany = Assert.Throws<BusinessException>(() =>
            MedicalRecordProcedureStepTemplate.Create(Guid.NewGuid(), "Dài", many));
        Assert.Equal(BlueDentalDomainErrorCodes.PatientManagement.ProcedureStepTemplateTooLong, tooMany.Code);

        Assert.Throws<BusinessException>(() => MedicalRecordProcedureStepTemplate.Create(
            Guid.NewGuid(), "Dài", [new string('x', MedicalRecordProcedureStepTemplate.MaxLineLength + 1)]));

        MedicalRecordProcedureStepTemplate.Create(
            Guid.NewGuid(), "Vừa", [new string('x', MedicalRecordProcedureStepTemplate.MaxLineLength)]);
    }

    [Fact]
    public void An_Update_Replaces_Name_And_Lines_And_A_Refused_One_Changes_Nothing()
    {
        var template = MedicalRecordProcedureStepTemplate.Create(Guid.NewGuid(), "Răng 36", ["a", "b"]);

        Assert.Throws<BusinessException>(() => template.Update("Răng 46", []));
        Assert.Throws<BusinessException>(() => template.Update(" ", ["c"]));
        Assert.Equal("Răng 36", template.Name);
        Assert.Equal(new[] { "a", "b" }, template.Lines);

        template.Update("Răng 46", ["c"]);
        Assert.Equal("Răng 46", template.Name);
        Assert.Equal(new[] { "c" }, template.Lines);
    }
}
