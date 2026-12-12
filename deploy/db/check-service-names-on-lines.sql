-- =====================================================================
-- BlueDental — KIỂM TRA (CHỈ ĐỌC): tên / ĐVT / mã dịch vụ mà dòng phiếu điều
-- trị và dòng tư vấn đang hiển thị.
--
-- Bối cảnh (R-1385, chủ dự án 2026-12-12): dòng phiếu và dòng tư vấn giữ
-- snapshot tên + ĐVT + mã dịch vụ lúc bán; đổi tên / xoá dịch vụ trong Danh
-- mục sau đó không đổi dòng cũ. Migration ServiceSnapshotR1385 chép tên đang có
-- trong Danh mục vào mọi dòng cũ.
--
-- Script này không ghi gì (READ ONLY + ROLLBACK) và chạy được cả TRƯỚC
-- migration (chưa có cột snapshot: tên lấy từ Danh mục) lẫn SAU (lấy snapshot,
-- dòng không có snapshot thì lấy Danh mục — đúng như ứng dụng đọc). deploy.sh
-- chạy nó trước và sau deploy rồi so: "GIONG HET" = mọi dòng cũ vẫn hiện đúng
-- tên / ĐVT / mã như trước, backfill không lệch dòng nào. Chỉ in số đếm + mã
-- băm, không có dữ liệu bệnh nhân.
--
-- Chạy tay:
--   docker compose exec -T postgres psql -U <user> -d <db> < check-service-names-on-lines.sql
-- =====================================================================
\set ON_ERROR_STOP on
\pset pager off

BEGIN TRANSACTION READ ONLY;

-- to_jsonb(l) ->> 'ServiceName' là NULL khi cột chưa có (trước migration).
WITH shown AS (
    SELECT 'slip_lines' AS lines,
           l."Id",
           (to_jsonb(l) ->> 'ServiceName') IS NULL AS from_catalog,
           to_jsonb(l) ->> 'ServiceName' AS snap_name,
           to_jsonb(l) ->> 'ServiceUnit' AS snap_unit,
           to_jsonb(l) ->> 'ServiceCode' AS snap_code,
           c."Name" AS cat_name, c."Unit" AS cat_unit, c."Code" AS cat_code
    FROM bd_treatment_services l
    LEFT JOIN bd_catalog_entries c ON c."Id" = l."ServiceId"
    UNION ALL
    SELECT 'advise_lines',
           l."Id",
           (to_jsonb(l) ->> 'ServiceName') IS NULL,
           to_jsonb(l) ->> 'ServiceName',
           to_jsonb(l) ->> 'ServiceUnit',
           to_jsonb(l) ->> 'ServiceCode',
           c."Name", c."Unit", c."Code"
    FROM bd_patient_advises l
    LEFT JOIN bd_catalog_entries c ON c."Id" = l."ServiceId"
), resolved AS (
    SELECT lines, "Id",
           COALESCE(NULLIF(BTRIM(CASE WHEN from_catalog THEN cat_name ELSE snap_name END), ''), '') AS name,
           COALESCE(NULLIF(BTRIM(CASE WHEN from_catalog THEN cat_unit ELSE snap_unit END), ''), '') AS unit,
           COALESCE(NULLIF(BTRIM(CASE WHEN from_catalog THEN cat_code ELSE snap_code END), ''), '') AS code
    FROM shown
)
SELECT lines,
       count(*)                                  AS total,
       count(*) FILTER (WHERE name = '')         AS without_name,
       md5(COALESCE(string_agg("Id"::text || '|' || name || '|' || unit || '|' || code, E'\n' ORDER BY "Id"), '')) AS shown_hash
FROM resolved
GROUP BY lines
ORDER BY lines;

ROLLBACK;
