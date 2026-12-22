using System;
using BlueDental.PatientManagement;
using Volo.Abp;
using Xunit;

namespace BlueDental.Domain.Tests.PatientManagement;

/// <summary>Mẫu lược đồ (R-1395): a named picture shared by every branch.</summary>
public class MedicalRecordDrawingTemplateTests
{
    [Fact]
    public void The_Name_Is_Kept_Trimmed()
    {
        var template = MedicalRecordDrawingTemplate.Create(Guid.NewGuid(), "  Hàm trên  ");

        Assert.Equal("Hàm trên", template.Name);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void A_Template_Needs_A_Name(string? name)
    {
        var error = Assert.Throws<BusinessException>(() => MedicalRecordDrawingTemplate.Create(Guid.NewGuid(), name));
        Assert.Equal(BlueDentalDomainErrorCodes.PatientManagement.DrawingTemplateNameInvalid, error.Code);
    }

    [Fact]
    public void A_Name_Over_The_Limit_Is_Refused_But_The_Limit_Itself_Is_Fine()
    {
        MedicalRecordDrawingTemplate.Create(Guid.NewGuid(), new string('a', MedicalRecordDrawingTemplate.MaxNameLength));

        Assert.Throws<BusinessException>(() =>
            MedicalRecordDrawingTemplate.Create(Guid.NewGuid(), new string('a', MedicalRecordDrawingTemplate.MaxNameLength + 1)));
    }

    [Fact]
    public void A_Refused_Rename_Keeps_The_Old_Name()
    {
        var template = MedicalRecordDrawingTemplate.Create(Guid.NewGuid(), "Răng 36");

        Assert.Throws<BusinessException>(() => template.Rename(" "));
        Assert.Equal("Răng 36", template.Name);

        template.Rename("Răng 46");
        Assert.Equal("Răng 46", template.Name);
    }

    [Fact]
    public void A_Template_Is_Stored_Under_No_Sheet()
    {
        var id = Guid.NewGuid();

        Assert.Equal($"medical-record-drawing-templates/{id:N}.png", MedicalRecordDrawingTemplate.BlobNameOf(id));
    }

    [Fact]
    public void Each_New_Picture_Gets_A_New_Version_And_Keeps_The_Name()
    {
        var template = MedicalRecordDrawingTemplate.Create(Guid.NewGuid(), "Răng 36");
        Assert.Equal(0, template.PictureVersion);

        template.PictureReplaced().PictureReplaced();

        Assert.Equal(2, template.PictureVersion);
        Assert.Equal("Răng 36", template.Name);
    }
}
