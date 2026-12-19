-- store_inventory_store (store_id, scraped_at) had 0 scans from 2026-05-22 to
-- 2026-12-19 (report.yml dbsize) and is 120 MB, the largest index in the
-- database. Every reader of store_inventory filters by csc first, which
-- store_inventory_csc_store covers. Recreate it from 20260609000001_init.sql
-- if a store-first query ever needs it.
drop index if exists store_inventory_store;
