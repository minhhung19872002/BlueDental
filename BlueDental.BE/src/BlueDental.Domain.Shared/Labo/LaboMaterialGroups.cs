namespace BlueDental.Labo;

/// <summary>
/// The groups of "Dịch vụ Labo" (BA P1011, renamed P1311): each a Dịch vụ of
/// the Phiếu yêu cầu — one Dịch vụ, then any of its Vật liệu, no "Trên implant".
/// Every group listed is one the branch added, marked <see cref="Added"/> in the
/// taxonomy row's <c>SubGroup</c>. The three fixed groups of P1011 (Toàn sứ,
/// Hợp kim, Phục hình khác trên implant) were dropped by the BA (R-1340): they
/// are no longer seeded, and migration RemoveFixedLaboServicesR1340 deleted the
/// empty ones and turned any holding materials into ordinary added Dịch vụ.
///
/// Groups made before P1011 stay in the database — orders of the old form
/// still name their materials — but neither the catalog nor the slip lists them.
/// </summary>
public static class LaboMaterialGroups
{
    /// <summary>
    /// A Dịch vụ the branch added on the Dịch vụ Labo tab (P1311). The server
    /// stamps it on create, so it is how the tab tells such a group from one
    /// made before P1011.
    /// </summary>
    public const string Added = "DICH_VU";
}
