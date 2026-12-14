using BlueDental.CustomerCare;
using Shouldly;
using Xunit;

namespace BlueDental.Application.Tests.CustomerCare;

/// <summary>Nội dung điều trị on the CSKH board (R-1388).</summary>
public class CareTreatmentContentTests
{
    private static readonly Guid Patient = Guid.NewGuid();
    private static readonly Guid Branch = Guid.NewGuid();

    private static CareTreatmentContent.StageNote Stage(
        string day, string? note, int minute = 0, Guid? patient = null, Guid? branch = null) =>
        new(patient ?? Patient, branch ?? Branch, DateOnly.Parse(day),
            new DateTime(2026, 1, 1, 8, minute, 0, DateTimeKind.Utc), note);

    [Fact]
    public void Lines_Drop_Bullets_Blanks_And_Placeholder_Dashes()
    {
        CareTreatmentContent.Lines("- Lấy cao răng\r\n\n  – Trám 36 \n---\n• Hẹn tái khám")
            .ShouldBe(["Lấy cao răng", "Trám 36", "Hẹn tái khám"]);
        CareTreatmentContent.Lines(null).ShouldBeEmpty();
    }

    [Fact]
    public void Last_Day_Joins_Every_Stage_Of_That_Day_In_Written_Order()
    {
        var stages = new[]
        {
            Stage("2026-12-01", "- Khám tổng quát"),
            Stage("2026-12-05", "- Nhổ 48", minute: 30),
            Stage("2026-12-05", "- Lấy cao răng\n- Đánh bóng", minute: 10),
        };

        CareTreatmentContent.LastDayLines(stages, Patient, Branch, DateOnly.Parse("2026-12-10"))
            .ShouldBe(["Lấy cao răng", "Đánh bóng", "Nhổ 48"]);
    }

    [Fact]
    public void Days_After_The_Row_Date_Blank_Days_And_Other_Patients_Or_Branches_Do_Not_Count()
    {
        var stages = new[]
        {
            Stage("2026-12-01", "- Khám tổng quát"),
            Stage("2026-12-03", "  \n---"),
            Stage("2026-12-04", "- Bệnh nhân khác", patient: Guid.NewGuid()),
            Stage("2026-12-04", "- Chi nhánh khác", branch: Guid.NewGuid()),
            Stage("2026-12-09", "- Sau ngày của dòng"),
        };

        CareTreatmentContent.LastDayLines(stages, Patient, Branch, DateOnly.Parse("2026-12-08"))
            .ShouldBe(["Khám tổng quát"]);
    }

    [Theory]
    [InlineData(CareType.AfterTreatment)]
    [InlineData(CareType.AppointmentReminder)]
    [InlineData(CareType.UndatedRebook)]
    [InlineData(CareType.NoService)]
    [InlineData(CareType.MissedAppointment)]
    [InlineData(CareType.CancelledAppointment)]
    public void Excel_Of_The_Six_Tabs_Has_The_Column_Right_After_Bac_Si_Dieu_Tri(CareType type)
    {
        var headers = CareExportColumns.For(type).Select(c => c.Header).ToList();
        headers.IndexOf("Nội dung điều trị").ShouldBe(headers.IndexOf("Bác sĩ điều trị") + 1);

        var column = CareExportColumns.For(type).Single(c => c.Header == "Nội dung điều trị");
        column.Value(new CareRecordDto { TreatmentContent = ["Lấy cao răng", "Trám 36"] })
            .ShouldBe("- Lấy cao răng\n- Trám 36");
    }

    [Theory]
    [InlineData(CareType.Birthday)]
    [InlineData(CareType.Periodic)]
    [InlineData(CareType.Special)]
    [InlineData(CareType.Complaint)]
    public void Other_Tabs_Keep_Their_Excel(CareType type)
    {
        CareExportColumns.For(type).ShouldNotContain(c => c.Header == "Nội dung điều trị");
    }

    [Fact]
    public void A_Patient_Never_Treated_Has_No_Content()
    {
        CareTreatmentContent.LastDayLines([], Patient, Branch, DateOnly.Parse("2026-12-08")).ShouldBeEmpty();
    }
}
