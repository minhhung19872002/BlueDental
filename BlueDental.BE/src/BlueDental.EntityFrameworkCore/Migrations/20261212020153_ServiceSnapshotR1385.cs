using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BlueDental.Migrations
{
    /// <inheritdoc />
    public partial class ServiceSnapshotR1385 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ServiceCode",
                table: "bd_treatment_services",
                type: "character varying(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ServiceName",
                table: "bd_treatment_services",
                type: "character varying(300)",
                maxLength: 300,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ServiceUnit",
                table: "bd_treatment_services",
                type: "character varying(50)",
                maxLength: 50,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ServiceCode",
                table: "bd_patient_advises",
                type: "character varying(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ServiceName",
                table: "bd_patient_advises",
                type: "character varying(300)",
                maxLength: 300,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ServiceUnit",
                table: "bd_patient_advises",
                type: "character varying(50)",
                maxLength: 50,
                nullable: true);

            // Every line written so far takes the service's name, ĐVT and code as
            // Danh mục has them today, deleted services included (the old names
            // were never recorded, so today's are the best there is). A blank
            // ĐVT/code stays null, as ServiceSnapshot keeps it. A line whose
            // service is missing from the catalog altogether (or nameless) stays null and
            // keeps reading the catalog, i.e. its code, as before.
            foreach (var table in new[] { "bd_treatment_services", "bd_patient_advises" })
            {
                migrationBuilder.Sql($"""
                    UPDATE {table} AS l
                    SET "ServiceName" = c."Name",
                        "ServiceUnit" = CASE WHEN BTRIM(c."Unit") = '' THEN NULL ELSE c."Unit" END,
                        "ServiceCode" = CASE WHEN BTRIM(c."Code") = '' THEN NULL ELSE c."Code" END
                    FROM bd_catalog_entries AS c
                    WHERE c."Id" = l."ServiceId"
                      AND BTRIM(c."Name") <> ''
                      AND l."ServiceName" IS NULL;
                    """);
            }
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ServiceCode",
                table: "bd_treatment_services");

            migrationBuilder.DropColumn(
                name: "ServiceName",
                table: "bd_treatment_services");

            migrationBuilder.DropColumn(
                name: "ServiceUnit",
                table: "bd_treatment_services");

            migrationBuilder.DropColumn(
                name: "ServiceCode",
                table: "bd_patient_advises");

            migrationBuilder.DropColumn(
                name: "ServiceName",
                table: "bd_patient_advises");

            migrationBuilder.DropColumn(
                name: "ServiceUnit",
                table: "bd_patient_advises");
        }
    }
}
