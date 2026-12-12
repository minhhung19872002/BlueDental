using System;
using System.Linq;
using BlueDental.TreatmentManagement;
using BlueDental.TreatmentManagement.Values;
using Shouldly;
using Volo.Abp;
using Xunit;

namespace BlueDental.Domain.Tests.TreatmentManagement;

/// <summary>
/// Ghi chú — the remark column of Lịch sử điều trị (owner, 2026-10-19), kept
/// apart from the treatment content — plus the in-place doctor edit and the
/// lock once Hoàn thành is ticked (owner 2026-12-12, R-1386).
/// </summary>
public class TreatmentStageRemarkTests
{
    private readonly Guid _staffId = Guid.NewGuid();

    private TreatmentStage Stage() =>
        TreatmentStage.Add(
            Guid.NewGuid(),
            Guid.NewGuid(),
            Guid.NewGuid(),
            Guid.NewGuid(),
            Guid.NewGuid(),
            Guid.NewGuid(),
            1,
            "Niềng răng",
            _staffId,
            note: "Gắn mắc cài",
            teeth: new[] { 11, 12 }.Select(code => new ToothSelection(code, selected: true)));

    [Fact]
    public void A_remark_is_stored_apart_from_the_treatment_content()
    {
        var stage = Stage();

        stage.SetRemark("  BN hẹn tái khám sau 2 tuần  ");

        stage.Remark.ShouldBe("BN hẹn tái khám sau 2 tuần");
        stage.Note.ShouldBe("Gắn mắc cài");
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void A_blank_remark_clears_it(string? blank)
    {
        var stage = Stage().SetRemark("có ghi chú");

        stage.SetRemark(blank);

        stage.Remark.ShouldBeNull();
    }

    [Fact]
    public void A_finished_stage_refuses_content_doctors_and_remark()
    {
        // Owner 2026-12-12 (R-1386): "Hoàn thành thì không cho sửa nội dung điều
        // trị, bác sĩ, phụ tá, ghi chú" — admin included, the domain decides.
        var stage = Stage().SetRemark("trước");
        stage.Complete();

        Should.Throw<BusinessException>(() => stage.SetRemark("sau"))
            .Code.ShouldBe(BlueDentalDomainErrorCodes.TreatmentManagement.StageCompletedLocked);
        Should.Throw<BusinessException>(() => stage.SetNote("sau"))
            .Code.ShouldBe(BlueDentalDomainErrorCodes.TreatmentManagement.StageCompletedLocked);
        Should.Throw<BusinessException>(() => stage.SetStaff(Guid.NewGuid(), null, null))
            .Code.ShouldBe(BlueDentalDomainErrorCodes.TreatmentManagement.StageCompletedLocked);

        stage.Remark.ShouldBe("trước");
        stage.Note.ShouldBe("Gắn mắc cài");
        stage.StaffId.ShouldBe(_staffId);
    }

    [Fact]
    public void Un_ticking_Hoan_thanh_opens_them_again()
    {
        var stage = Stage();
        stage.Complete();
        stage.Revert();
        var doctor = Guid.NewGuid();

        stage.SetNote("sửa lại").SetRemark("bổ sung").SetStaff(doctor, null, null);

        stage.Note.ShouldBe("sửa lại");
        stage.Remark.ShouldBe("bổ sung");
        stage.StaffId.ShouldBe(doctor);
    }

    [Fact]
    public void Staff_are_set_and_cleared_together()
    {
        var stage = Stage();
        var doctor = Guid.NewGuid();
        var assisting = Guid.NewGuid();
        var assistant = Guid.NewGuid();

        stage.SetStaff(doctor, assisting, assistant);
        stage.StaffId.ShouldBe(doctor);
        stage.SecondStaffId.ShouldBe(assisting);
        stage.SubStaffId.ShouldBe(assistant);

        stage.SetStaff(doctor, null, Guid.Empty);
        stage.SecondStaffId.ShouldBeNull();
        stage.SubStaffId.ShouldBeNull();
    }

    [Fact]
    public void A_stage_keeps_a_doctor()
    {
        Should.Throw<ArgumentException>(() => Stage().SetStaff(Guid.Empty, null, null));
    }

    [Fact]
    public void A_continued_stage_still_takes_its_doctors()
    {
        var stage = Stage();
        stage.ContinueAs(Guid.NewGuid(), 2, _staffId, "lần 2", null, null, null);
        var doctor = Guid.NewGuid();

        stage.SetStaff(doctor, null, null);

        stage.StaffId.ShouldBe(doctor);
    }

    [Fact]
    public void A_continued_stage_still_takes_a_remark()
    {
        // BA 2026-11-02 "Cho phép chỉnh sửa hết": history rows too, logged instead.
        var stage = Stage();
        stage.ContinueAs(Guid.NewGuid(), 2, _staffId, "lần 2", null, null, null);

        stage.SetRemark("bổ sung");

        stage.Remark.ShouldBe("bổ sung");
    }

    [Fact]
    public void The_treatment_content_stays_open_on_continued_rows()
    {
        var continued = Stage();
        continued.ContinueAs(Guid.NewGuid(), 2, _staffId, "lần 2", null, null, null);
        continued.SetNote("Sửa dòng lịch sử");
        continued.Note.ShouldBe("Sửa dòng lịch sử");

        continued.SetNote("  ");
        continued.Note.ShouldBeNull();
    }

    [Fact]
    public void A_remark_is_capped()
    {
        var stage = Stage();

        stage.SetRemark(new string('a', TreatmentStage.RemarkMaxLength));
        Should.Throw<ArgumentException>(
            () => stage.SetRemark(new string('a', TreatmentStage.RemarkMaxLength + 1)));
    }
}
