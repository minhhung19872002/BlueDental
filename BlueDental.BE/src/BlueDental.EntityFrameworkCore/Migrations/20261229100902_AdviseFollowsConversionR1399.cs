using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BlueDental.Migrations
{
    /// <summary>
    /// "Chuyển đổi dịch vụ" now carries the consulting line along (BA 2026-12-29,
    /// R-1399): the new slip line keeps the old line's <c>SourceAdviseId</c> and the
    /// Phiếu tư vấn line takes the converted service, price, discount and teeth.
    /// Before, the new line was cut loose, so the advise kept the wrong price and,
    /// being Converted, could neither be edited nor deleted. This walks every
    /// existing conversion chain (old line → <c>ReplacedId</c> → … → the live line
    /// on the same slip), links the chain to its advise and copies the live line's
    /// figures onto it. A chain whose live end was deleted is left alone.
    /// No model change; Down is a no-op (the stale prices are not worth restoring).
    /// </summary>
    public partial class AdviseFollowsConversionR1399 : Migration
    {
        private const string Chains = """
            WITH RECURSIVE chain AS (
                SELECT s."SourceAdviseId" AS advise_id, s."TreatmentPlanId" AS plan_id,
                       s."Id" AS line_id, s."Status" AS status, s."ReplacedId" AS next_id, 0 AS depth
                FROM bd_treatment_services s
                JOIN bd_patient_advises a ON a."Id" = s."SourceAdviseId"
                WHERE NOT s."IsDeleted" AND s."Status" = 5
                  AND NOT a."IsDeleted" AND a."Status" = 3
                  AND a."TreatmentPlanId" = s."TreatmentPlanId"
                UNION ALL
                SELECT c.advise_id, c.plan_id, n."Id", n."Status", n."ReplacedId", c.depth + 1
                FROM chain c
                JOIN bd_treatment_services n
                  ON n."Id" = c.next_id AND n."TreatmentPlanId" = c.plan_id AND NOT n."IsDeleted"
                WHERE c.status = 5 AND c.depth < 50
            )
            """;

        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // 1. Link every line of a chain to the advise it started from.
            migrationBuilder.Sql(Chains + """
                UPDATE bd_treatment_services t
                SET "SourceAdviseId" = c.advise_id
                FROM chain c
                WHERE t."Id" = c.line_id AND c.depth > 0 AND t."SourceAdviseId" IS NULL;
                """);

            // 2. The advise follows the live end of its chain.
            migrationBuilder.Sql(Chains + """
                UPDATE bd_patient_advises a
                SET "ServiceId" = l."ServiceId",
                    "ServiceName" = l."ServiceName",
                    "ServiceUnit" = l."ServiceUnit",
                    "ServiceCode" = l."ServiceCode",
                    "OriginalPrice" = l."OriginalPrice",
                    "Price" = l."Price",
                    "Quantity" = l."Quantity",
                    "DiscountType" = l."DiscountType",
                    "DiscountValue" = l."DiscountValue",
                    "VoucherDiscountAmount" = NULL,
                    "Teeth" = l."Teeth",
                    "LastModificationTime" = now(),
                    "ConcurrencyStamp" = replace(gen_random_uuid()::text, '-', '')
                FROM chain c
                JOIN bd_treatment_services l ON l."Id" = c.line_id
                WHERE a."Id" = c.advise_id AND c.depth > 0 AND c.status <> 5;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
        }
    }
}
