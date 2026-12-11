-- =====================================================================
-- BlueDental — KIỂM TRA (CHỈ ĐỌC): dịch vụ đã xoá trong Danh mục mà phiếu
-- điều trị / tư vấn cũ vẫn đang dùng.
--
-- Bối cảnh (BA 2026-12-11): Danh mục > Dịch vụ cho xoá cả dịch vụ đã dùng.
-- Xoá là xoá mềm (IsDeleted = true): KHÔNG đổi dòng phiếu cũ nào — dòng phiếu
-- và dòng tư vấn chỉ giữ ServiceId và giá đã chốt, tên đọc từ Danh mục. Bản
-- này đọc cả dịch vụ đã xoá khi đặt tên cho dòng cũ, nên KHÔNG cần script
-- sửa dữ liệu, KHÔNG có migration.
--
-- Script này không ghi gì (giao dịch READ ONLY + ROLLBACK). Dùng để:
--   * trước deploy: xem có dịch vụ đã xoá (từ trước R-749) đang nằm trên
--     phiếu cũ không — các dòng này trước đây hiện tên trống;
--   * sau deploy: số dòng phải y như trước (dữ liệu không đổi), và mở một
--     phiếu trong danh sách để thấy tên dịch vụ hiện lại.
--
-- Chạy:
--   docker compose exec -T postgres psql -U <user> -d <db> < check-deleted-services-in-use.sql
-- =====================================================================
\set ON_ERROR_STOP on
\pset pager off

BEGIN TRANSACTION READ ONLY;

-- 1. Tổng quan: bao nhiêu dịch vụ đã xoá còn được dùng, ở đâu
SELECT
    (SELECT count(*) FROM bd_catalog_entries c
      WHERE c."Group" = 'care_service' AND c."IsDeleted") AS deleted_services,
    (SELECT count(*) FROM bd_treatment_services s
      JOIN bd_catalog_entries c ON c."Id" = s."ServiceId"
      WHERE c."IsDeleted") AS slip_lines_of_deleted_services,
    (SELECT count(*) FROM bd_patient_advises a
      JOIN bd_catalog_entries c ON c."Id" = a."ServiceId"
      WHERE c."IsDeleted") AS advise_lines_of_deleted_services,
    (SELECT count(*) FROM bd_treatment_services s
      WHERE NOT EXISTS (SELECT 1 FROM bd_catalog_entries c WHERE c."Id" = s."ServiceId")) AS slip_lines_without_catalog_row;

-- 2. Từng dịch vụ đã xoá còn trên phiếu / tư vấn (không có dữ liệu bệnh nhân)
SELECT
    c."Code"                                   AS service_code,
    c."Name"                                   AS service_name,
    c."DeletionTime"                           AS deleted_at,
    (SELECT count(*) FROM bd_treatment_services s WHERE s."ServiceId" = c."Id") AS slip_lines,
    (SELECT count(*) FROM bd_patient_advises a WHERE a."ServiceId" = c."Id")    AS advise_lines
FROM bd_catalog_entries c
WHERE c."Group" = 'care_service'
  AND c."IsDeleted"
  AND (EXISTS (SELECT 1 FROM bd_treatment_services s WHERE s."ServiceId" = c."Id")
       OR EXISTS (SELECT 1 FROM bd_patient_advises a WHERE a."ServiceId" = c."Id"))
ORDER BY c."DeletionTime" DESC NULLS LAST
LIMIT 200;

-- 3. Vài phiếu để mở kiểm tra bằng mắt sau deploy (mã phiếu + id, không tên khách)
SELECT DISTINCT ON (p."Id")
    p."Code" AS slip_code,
    p."Id"   AS slip_id,
    p."PatientId" AS patient_id,
    c."Name" AS deleted_service_on_it
FROM bd_treatment_services s
JOIN bd_catalog_entries c ON c."Id" = s."ServiceId" AND c."IsDeleted"
JOIN bd_treatment_plans p ON p."Id" = s."TreatmentPlanId"
ORDER BY p."Id"
LIMIT 10;

ROLLBACK;
