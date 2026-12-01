using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BlueDental.Migrations
{
    /// <inheritdoc />
    public partial class LaboOrderRequestSpecR1355 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<List<Guid>>(
                name: "FinishLineIds",
                table: "bd_labo_orders",
                type: "uuid[]",
                nullable: false,
                // Every order written before R-1355 kept its Đường hoàn tất on the teeth only.
                defaultValueSql: "'{}'");

            migrationBuilder.AddColumn<string>(
                name: "Restorations",
                table: "bd_labo_orders",
                type: "jsonb",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ShadeZones",
                table: "bd_labo_orders",
                type: "jsonb",
                nullable: true);

            // A Phiếu yêu cầu copied one spec onto every tooth, so its lowest
            // tooth holds the slip's Vật liệu, Màu răng and Đường hoàn tất.
            migrationBuilder.Sql("""
                UPDATE bd_labo_orders o
                SET "ShadeZones" = t."ShadeZones",
                    "FinishLineIds" = t."FinishLineIds",
                    "Restorations" = t."Restorations"
                FROM (
                    SELECT DISTINCT ON ("LaboOrderId")
                        "LaboOrderId", "ShadeZones", "FinishLineIds", "Restorations"
                    FROM bd_labo_order_teeth
                    ORDER BY "LaboOrderId", "ToothNumber"
                ) t
                WHERE t."LaboOrderId" = o."Id" AND o."Layout" = 2;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "FinishLineIds",
                table: "bd_labo_orders");

            migrationBuilder.DropColumn(
                name: "Restorations",
                table: "bd_labo_orders");

            migrationBuilder.DropColumn(
                name: "ShadeZones",
                table: "bd_labo_orders");
        }
    }
}
