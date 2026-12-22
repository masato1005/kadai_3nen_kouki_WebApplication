ALTER TABLE lost_items
    ADD COLUMN item_no INTEGER NOT NULL,
    ADD COLUMN academic_year INTEGER NOT NULL;

ALTER TABLE lost_items
    ADD CONSTRAINT uq_lost_items_year_no
    UNIQUE (academic_year, item_no);

ALTER TABLE lost_items
    ADD CONSTRAINT chk_lost_items_item_no
    CHECK (item_no >= 1);