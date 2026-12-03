using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BlueDental.Migrations
{
    /// <summary>
    /// A treatment slip may sit in several live bộ hồ sơ (BA, 2026-11-30, R-1344):
    /// the filtered unique index that kept it to one becomes a plain index. No
    /// data changes. Down fails if a slip is by then in two live sets.
    /// </summary>
    public partial class MedicalRecordSetPlanManySetsR1344 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_bd_medical_record_set_plans_TreatmentPlanId",
                table: "bd_medical_record_set_plans");

            migrationBuilder.CreateIndex(
                name: "IX_bd_medical_record_set_plans_TreatmentPlanId",
                table: "bd_medical_record_set_plans",
                column: "TreatmentPlanId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_bd_medical_record_set_plans_TreatmentPlanId",
                table: "bd_medical_record_set_plans");

            migrationBuilder.CreateIndex(
                name: "IX_bd_medical_record_set_plans_TreatmentPlanId",
                table: "bd_medical_record_set_plans",
                column: "TreatmentPlanId",
                unique: true,
                filter: "\"Released\" = false");
        }
    }
}
