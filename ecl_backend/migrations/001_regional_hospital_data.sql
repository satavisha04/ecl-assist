-- Extends hospitals so it can hold regional facilities from several sources.
-- Additive: no existing value is changed and no row is removed.

-- Rows that exist now get source = the file they came from and is_listed = false
-- (kept, but not shown publicly). Rows added later default to listed.
ALTER TABLE hospitals
    ADD COLUMN district varchar(80),
    ADD COLUMN state varchar(80),
    ADD COLUMN pincode varchar(6) CHECK (pincode ~ '^[1-9][0-9]{5}$'),
    ADD COLUMN latitude double precision CHECK (latitude BETWEEN -90 AND 90),
    ADD COLUMN longitude double precision CHECK (longitude BETWEEN -180 AND 180),
    ADD COLUMN facility_type varchar(40),
    ADD COLUMN ownership varchar(40),
    ADD COLUMN source varchar(60) NOT NULL DEFAULT 'wib-hospitals-all.csv',
    ADD COLUMN source_record_id varchar(100),
    ADD COLUMN source_note text,
    ADD COLUMN is_verified boolean NOT NULL DEFAULT false,
    ADD COLUMN is_listed boolean NOT NULL DEFAULT false;

ALTER TABLE hospitals
    ALTER COLUMN source SET DEFAULT 'admin',
    ALTER COLUMN is_listed SET DEFAULT true,
    ADD CONSTRAINT hospitals_coordinates_check CHECK ((latitude IS NULL) = (longitude IS NULL)),
    ADD CONSTRAINT hospitals_source_record_key UNIQUE (source, source_record_id);

-- Unknown values are stored as NULL instead of a misleading 0 or 'available'.
ALTER TABLE hospitals
    ALTER COLUMN address DROP NOT NULL,
    ALTER COLUMN total_beds DROP NOT NULL,
    ALTER COLUMN total_beds DROP DEFAULT,
    ALTER COLUMN available_beds DROP NOT NULL,
    ALTER COLUMN available_beds DROP DEFAULT,
    ALTER COLUMN status DROP NOT NULL,
    ALTER COLUMN status DROP DEFAULT;

CREATE INDEX idx_hospitals_district_type ON hospitals (district, facility_type) WHERE is_listed;
CREATE INDEX idx_hospitals_coordinates ON hospitals (latitude, longitude) WHERE is_listed;
