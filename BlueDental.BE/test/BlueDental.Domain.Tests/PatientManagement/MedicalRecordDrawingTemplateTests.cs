using System;
using System.Collections.Generic;
using System.Linq;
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

    // ── Tabs "Trái" / "Phải" and the dragged order (R-1398) ──

    [Fact]
    public void A_Template_Is_Left_Unless_Told_Otherwise()
    {
        Assert.Equal(DrawingTemplateSide.Left, MedicalRecordDrawingTemplate.Create(Guid.NewGuid(), "A").Side);
        Assert.Equal(DrawingTemplateSide.Right, MedicalRecordDrawingTemplate.Create(Guid.NewGuid(), "B", DrawingTemplateSide.Right).Side);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(3)]
    [InlineData(-1)]
    public void A_Side_Other_Than_Left_Or_Right_Is_Refused(int side)
    {
        var error = Assert.Throws<BusinessException>(() =>
            MedicalRecordDrawingTemplate.Create(Guid.NewGuid(), "A", (DrawingTemplateSide)side));
        Assert.Equal(BlueDentalDomainErrorCodes.PatientManagement.DrawingTemplateSideInvalid, error.Code);

        var template = MedicalRecordDrawingTemplate.Create(Guid.NewGuid(), "B", DrawingTemplateSide.Right);
        Assert.Throws<BusinessException>(() => template.MoveToSide((DrawingTemplateSide)side));
        Assert.Equal(DrawingTemplateSide.Right, template.Side);
    }

    [Fact]
    public void A_New_Template_Goes_On_Top_And_The_Rest_Shift_Down()
    {
        var tab = Numbered("A", "B", "C");
        var newcomer = MedicalRecordDrawingTemplate.Create(Guid.NewGuid(), "N");

        var changed = MedicalRecordDrawingTemplate.Place(newcomer, tab, 1);

        Assert.Equal(["N", "A", "B", "C"], InOrder(tab.Append(newcomer)));
        Assert.Equal(4, changed.Count);
    }

    [Theory]
    [InlineData(0, 3, new[] { "B", "C", "A", "D" })]
    [InlineData(3, 1, new[] { "D", "A", "B", "C" })]
    [InlineData(1, 2, new[] { "A", "B", "C", "D" })]
    public void A_Dragged_Template_Takes_The_Place_It_Was_Dropped_On(int from, int to, string[] expected)
    {
        var tab = Numbered("A", "B", "C", "D");

        MedicalRecordDrawingTemplate.Place(tab[from], tab, to);

        Assert.Equal(expected, InOrder(tab));
    }

    [Fact]
    public void Only_The_Templates_Whose_Place_Changed_Are_Written()
    {
        var tab = Numbered("A", "B", "C", "D");

        var changed = MedicalRecordDrawingTemplate.Place(tab[2], tab, 2);

        Assert.Equal(["C", "B"], changed.Select(x => x.Name));
        Assert.Empty(MedicalRecordDrawingTemplate.Place(tab[0], tab, 1));
    }

    [Theory]
    [InlineData(-5, new[] { "C", "A", "B" })]
    [InlineData(0, new[] { "C", "A", "B" })]
    [InlineData(99, new[] { "A", "B", "C" })]
    public void A_Place_Off_The_Ends_Is_Held_To_The_Tab(int position, string[] expected)
    {
        var tab = Numbered("A", "B", "C");

        MedicalRecordDrawingTemplate.Place(tab[2], tab, position);

        Assert.Equal(expected, InOrder(tab));
    }

    [Fact]
    public void Gaps_Left_By_Deleted_Templates_Are_Closed()
    {
        var tab = Numbered("A", "B", "C", "D");
        tab.RemoveAt(1);

        MedicalRecordDrawingTemplate.Place(tab[2], tab, 1);

        Assert.Equal(["D", "A", "C"], InOrder(tab));
        Assert.Equal([1, 2, 3], tab.Select(x => x.Ordering).Order());
    }

    [Fact]
    public void The_Other_Tab_Is_Never_Renumbered()
    {
        var left = Numbered("A", "B");
        var right = MedicalRecordDrawingTemplate.Create(Guid.NewGuid(), "R", DrawingTemplateSide.Right);
        MedicalRecordDrawingTemplate.Place(right, [right], 1);

        var changed = MedicalRecordDrawingTemplate.Place(left[1], left.Append(right), 1);

        Assert.DoesNotContain(right, changed);
        Assert.Equal(1, right.Ordering);
        Assert.Equal(["B", "A"], InOrder(left));
    }

    [Fact]
    public void A_Template_Moved_To_The_Other_Tab_Goes_On_Top_There()
    {
        var left = Numbered("A", "B");
        var right = Numbered("X", "Y");
        foreach (var template in right) template.MoveToSide(DrawingTemplateSide.Right);

        MedicalRecordDrawingTemplate.Place(left[1].MoveToSide(DrawingTemplateSide.Right), right, 1);

        Assert.Equal(DrawingTemplateSide.Right, left[1].Side);
        Assert.Equal(["B", "X", "Y"], InOrder(right.Append(left[1])));
    }

    /// <summary>A tab of templates numbered 1, 2, 3… in the order given.</summary>
    private static List<MedicalRecordDrawingTemplate> Numbered(params string[] names)
    {
        var tab = new List<MedicalRecordDrawingTemplate>();
        foreach (var name in names)
        {
            var template = MedicalRecordDrawingTemplate.Create(Guid.NewGuid(), name);
            tab.Add(template);
            MedicalRecordDrawingTemplate.Place(template, tab, tab.Count);
        }

        return tab;
    }

    private static string[] InOrder(IEnumerable<MedicalRecordDrawingTemplate> templates) =>
        templates.OrderBy(x => x.Ordering).Select(x => x.Name).ToArray();
}
