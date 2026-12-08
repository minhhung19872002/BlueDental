using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BlueDental.Migrations
{
    /// <inheritdoc />
    public partial class InvoiceRequestOptionalReceiptR1379 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<Guid>(
                name: "PatientPaymentId",
                table: "bd_invoice_requests",
                type: "uuid",
                nullable: true,
                oldClrType: typeof(Guid),
                oldType: "uuid");

            migrationBuilder.AddColumn<Guid>(
                name: "InvoiceRequestId",
                table: "bd_electronic_invoices",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_bd_electronic_invoices_InvoiceRequestId",
                table: "bd_electronic_invoices",
                column: "InvoiceRequestId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_bd_electronic_invoices_InvoiceRequestId",
                table: "bd_electronic_invoices");

            migrationBuilder.DropColumn(
                name: "InvoiceRequestId",
                table: "bd_electronic_invoices");

            migrationBuilder.AlterColumn<Guid>(
                name: "PatientPaymentId",
                table: "bd_invoice_requests",
                type: "uuid",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"),
                oldClrType: typeof(Guid),
                oldType: "uuid",
                oldNullable: true);
        }
    }
}
