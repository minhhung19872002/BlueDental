using BlueDental.EntityFrameworkCore;
using BlueDental.Labo;
using Microsoft.EntityFrameworkCore;
using Shouldly;
using Xunit;

namespace BlueDental.EntityFrameworkCore.Tests.Labo;

public class LaboOrderMappingTests
{
    private static BlueDentalDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<BlueDentalDbContext>()
            .UseSqlite("Data Source=:memory:")
            .Options;
        return new BlueDentalDbContext(options);
    }

    [Fact]
    public void LaboOrder_Should_Map_To_bd_labo_orders_Table()
    {
        using var ctx = CreateContext();
        ctx.Model.FindEntityType(typeof(LaboOrder))!
            .GetTableName().ShouldBe("bd_labo_orders");
    }

    [Fact]
    public void LaboOrder_Should_Have_PatientId_And_BranchId()
    {
        using var ctx = CreateContext();
        var entity = ctx.Model.FindEntityType(typeof(LaboOrder))!;
        entity.FindProperty(nameof(LaboOrder.PatientId)).ShouldNotBeNull();
        entity.FindProperty(nameof(LaboOrder.BranchId)).ShouldNotBeNull();
    }

    [Fact]
    public void LaboOrder_Should_Have_Status_Property()
    {
        using var ctx = CreateContext();
        ctx.Model.FindEntityType(typeof(LaboOrder))!
            .FindProperty(nameof(LaboOrder.Status)).ShouldNotBeNull();
    }

    [Fact]
    public void LaboOrder_Should_Have_Unique_Index_On_OrderCode()
    {
        using var ctx = CreateContext();
        var entity = ctx.Model.FindEntityType(typeof(LaboOrder))!;
        entity.GetIndexes().ShouldContain(ix =>
            ix.IsUnique && ix.Properties.Any(p => p.Name == nameof(LaboOrder.OrderCode)));
    }

    /// <summary>
    /// A pre-P2910_03 "Làm tiếp công đoạn" / "Bảo hành" order kept its parent's
    /// code, so the code is unique only among the orders without a parent.
    /// </summary>
    [Fact]
    public void OrderCode_Index_Should_Cover_Only_Root_Orders()
    {
        using var ctx = CreateContext();
        var entity = ctx.Model.FindEntityType(typeof(LaboOrder))!;
        var index = entity.GetIndexes().Single(ix =>
            ix.IsUnique && ix.Properties.Any(p => p.Name == nameof(LaboOrder.OrderCode)));
        index.GetFilter().ShouldBe("\"ParentOrderId\" IS NULL");
    }

    [Fact]
    public void LaboOrder_Should_Map_ParentOrderId_With_An_Index()
    {
        using var ctx = CreateContext();
        var entity = ctx.Model.FindEntityType(typeof(LaboOrder))!;
        entity.FindProperty(nameof(LaboOrder.ParentOrderId)).ShouldNotBeNull();
        entity.GetIndexes().ShouldContain(ix =>
            ix.Properties.Count == 1 && ix.Properties[0].Name == nameof(LaboOrder.ParentOrderId));
    }

    [Fact]
    public void Tooth_Rows_Should_Be_One_Per_Tooth_Of_An_Order()
    {
        using var ctx = CreateContext();
        var entity = ctx.Model.FindEntityType(typeof(LaboOrderTooth))!;
        entity.GetTableName().ShouldBe("bd_labo_order_teeth");
        entity.GetIndexes().ShouldContain(ix => ix.IsUnique
            && ix.Properties.Select(p => p.Name).SequenceEqual(new[] { nameof(LaboOrderTooth.LaboOrderId), nameof(LaboOrderTooth.ToothNumber) }));
    }

    /// <summary>R-1355: a Phiếu yêu cầu with no tooth keeps its Màu răng, Đường hoàn tất and Vật liệu on the order.</summary>
    [Fact]
    public void The_Request_Slip_Spec_Should_Be_Stored_On_The_Order()
    {
        using var ctx = CreateContext();
        var entity = ctx.Model.FindEntityType(typeof(LaboOrder))!;
        entity.FindProperty(nameof(LaboOrder.FinishLineIds)).ShouldNotBeNull();
        var shade = entity.FindNavigation(nameof(LaboOrder.ShadeZones))!.TargetEntityType;
        shade.IsOwned().ShouldBeTrue();
        shade.IsMappedToJson().ShouldBeTrue();
        var restorations = entity.FindNavigation(nameof(LaboOrder.Restorations))!;
        restorations.IsCollection.ShouldBeTrue();
        restorations.TargetEntityType.IsMappedToJson().ShouldBeTrue();
    }

    [Fact]
    public void Rounds_Should_Be_Numbered_Once_Per_Order()
    {
        using var ctx = CreateContext();
        var entity = ctx.Model.FindEntityType(typeof(LaboOrderRound))!;
        entity.GetTableName().ShouldBe("bd_labo_order_rounds");
        entity.GetIndexes().ShouldContain(ix => ix.IsUnique
            && ix.Properties.Select(p => p.Name).SequenceEqual(new[] { nameof(LaboOrderRound.LaboOrderId), nameof(LaboOrderRound.RoundNo) }));
    }
}
