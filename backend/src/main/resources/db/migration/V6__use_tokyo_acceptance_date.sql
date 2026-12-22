-- Use the same transaction timestamp and timezone as registration's academic-year calculation.
-- CURRENT_TIMESTAMP stays fixed throughout the transaction, including across April 1 midnight.
ALTER TABLE lost_items
    ALTER COLUMN created_day SET DEFAULT ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Tokyo')::date);
