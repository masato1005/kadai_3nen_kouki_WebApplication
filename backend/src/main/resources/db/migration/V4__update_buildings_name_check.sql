-- 既存のCHECK制約を削除
ALTER TABLE buildings
DROP CONSTRAINT ck_buildings_name;

-- 新しいCHECK制約を追加
ALTER TABLE buildings
ADD CONSTRAINT ck_buildings_name
CHECK (
    name IN (
        '1号館',
        '2号館',
        '3号館',
        '4号館',
        '5号館',
        'その他'
    )
);