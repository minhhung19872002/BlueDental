using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BlueDental.Migrations
{
    /// <inheritdoc />
    public partial class LaboOrderSlipWarrantyR1358 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "SlipManufacturerSerial",
                table: "bd_labo_orders",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "SlipWarrantyActivatedAt",
                table: "bd_labo_orders",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "SlipWarrantyActivatedById",
                table: "bd_labo_orders",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "SlipWarrantyCardCode",
                table: "bd_labo_orders",
                type: "character varying(50)",
                maxLength: 50,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "SlipWarrantyConditions",
                table: "bd_labo_orders",
                type: "character varying(1000)",
                maxLength: 1000,
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "SlipWarrantyEndDate",
                table: "bd_labo_orders",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "SlipWarrantyMonths",
                table: "bd_labo_orders",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "SlipWarrantyStartDate",
                table: "bd_labo_orders",
                type: "date",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "SlipManufacturerSerial",
                table: "bd_labo_orders");

            migrationBuilder.DropColumn(
                name: "SlipWarrantyActivatedAt",
                table: "bd_labo_orders");

            migrationBuilder.DropColumn(
                name: "SlipWarrantyActivatedById",
                table: "bd_labo_orders");

            migrationBuilder.DropColumn(
                name: "SlipWarrantyCardCode",
                table: "bd_labo_orders");

            migrationBuilder.DropColumn(
                name: "SlipWarrantyConditions",
                table: "bd_labo_orders");

            migrationBuilder.DropColumn(
                name: "SlipWarrantyEndDate",
                table: "bd_labo_orders");

            migrationBuilder.DropColumn(
                name: "SlipWarrantyMonths",
                table: "bd_labo_orders");

            migrationBuilder.DropColumn(
                name: "SlipWarrantyStartDate",
                table: "bd_labo_orders");
        }
    }
}
