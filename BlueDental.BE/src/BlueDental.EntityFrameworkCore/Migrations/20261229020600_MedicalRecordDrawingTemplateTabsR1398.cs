using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BlueDental.Migrations
{
    /// <inheritdoc />
    public partial class MedicalRecordDrawingTemplateTabsR1398 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "Ordering",
                table: "bd_medical_record_drawing_templates",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "Side",
                table: "bd_medical_record_drawing_templates",
                type: "integer",
                nullable: false,
                defaultValue: 1);

            // R-1398: every template saved so far is "Trái" (Side 1, the default above) and keeps
            // the place it had — newest first, then by name — numbered 1, 2, 3… from the top.
            migrationBuilder.Sql("""
                UPDATE bd_medical_record_drawing_templates AS t
                SET "Ordering" = r.position
                FROM (
                    SELECT "Id", ROW_NUMBER() OVER (ORDER BY "CreationTime" DESC, "Name") AS position
                    FROM bd_medical_record_drawing_templates
                    WHERE NOT "IsDeleted"
                ) AS r
                WHERE t."Id" = r."Id";
                """);

            migrationBuilder.CreateIndex(
                name: "IX_bd_medical_record_drawing_templates_Side_Ordering",
                table: "bd_medical_record_drawing_templates",
                columns: new[] { "Side", "Ordering" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_bd_medical_record_drawing_templates_Side_Ordering",
                table: "bd_medical_record_drawing_templates");

            migrationBuilder.DropColumn(
                name: "Ordering",
                table: "bd_medical_record_drawing_templates");

            migrationBuilder.DropColumn(
                name: "Side",
                table: "bd_medical_record_drawing_templates");
        }
    }
}
