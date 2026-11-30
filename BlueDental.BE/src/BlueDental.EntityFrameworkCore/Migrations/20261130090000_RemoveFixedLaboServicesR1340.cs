using BlueDental.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BlueDental.Migrations
{
    /// <summary>
    /// SQL only, no change to the model (R-1340): the BA dropped the three fixed
    /// Dịch vụ Labo of P1011 — Toàn sứ, Hợp kim, Phục hình khác trên implant.
    /// A fixed group that ever held a Vật liệu (even one deleted since) becomes an
    /// ordinary Dịch vụ the branch added, so old Phiếu Labo keep its name and an
    /// admin can rename or delete it like any other; an empty one is soft-deleted.
    /// The server no longer seeds them, so they do not come back.
    /// </summary>
    [DbContext(typeof(BlueDentalDbContext))]
    [Migration("20261130090000_RemoveFixedLaboServicesR1340")]
    public partial class RemoveFixedLaboServicesR1340 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                UPDATE bd_taxonomies t
                SET "IsSystem" = false, "SubGroup" = 'DICH_VU'
                WHERE t."Group" = 'labo_material'
                  AND t."IsSystem" = true
                  AND t."SubGroup" IN ('TOAN_SU', 'HOP_KIM', 'KHAC_TREN_IMPLANT')
                  AND EXISTS (SELECT 1 FROM bd_labo_materials m WHERE m."TaxonomyId" = t."Id");

                UPDATE bd_taxonomies t
                SET "IsDeleted" = true, "DeletionTime" = now()
                WHERE t."Group" = 'labo_material'
                  AND t."IsSystem" = true
                  AND t."SubGroup" IN ('TOAN_SU', 'HOP_KIM', 'KHAC_TREN_IMPLANT')
                  AND t."IsDeleted" = false;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // One way: the groups are gone by the BA's decision, and the deleted
            // rows stay in the table should anyone need them.
        }
    }
}
