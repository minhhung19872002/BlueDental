using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BlueDental.Migrations
{
    /// <summary>
    /// F-101: one receipt pays several slips of a patient, so each receipt line
    /// names its slip — every existing line takes its receipt's slip. Vouchers
    /// gain "Cơ sở tính giảm giá"; every existing one keeps today's behaviour,
    /// Số tiền còn lại (1). Receipt codes are not touched: old THANHTOAN-… stay.
    /// </summary>
    public partial class MultiSlipReceiptsF101 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<short>(
                name: "DiscountBasis",
                table: "bd_vouchers",
                type: "smallint",
                nullable: false,
                defaultValue: (short)1);

            migrationBuilder.AddColumn<Guid>(
                name: "TreatmentPlanId",
                table: "bd_patient_payment_lines",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_bd_patient_payment_lines_TreatmentPlanId",
                table: "bd_patient_payment_lines",
                column: "TreatmentPlanId");

            migrationBuilder.Sql("""
                UPDATE bd_patient_payment_lines l
                SET "TreatmentPlanId" = p."TreatmentPlanId"
                FROM bd_patient_payments p
                WHERE l."PatientPaymentId" = p."Id"
                  AND l."TreatmentPlanId" IS NULL
                  AND p."TreatmentPlanId" IS NOT NULL;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_bd_patient_payment_lines_TreatmentPlanId",
                table: "bd_patient_payment_lines");

            migrationBuilder.DropColumn(
                name: "DiscountBasis",
                table: "bd_vouchers");

            migrationBuilder.DropColumn(
                name: "TreatmentPlanId",
                table: "bd_patient_payment_lines");
        }
    }
}
