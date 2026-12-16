-- Adds provenance to emergency_contacts and the first records.
ALTER TABLE emergency_contacts
    ADD COLUMN source varchar(200),
    ADD COLUMN is_verified boolean NOT NULL DEFAULT false,
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- 112 is confirmed by the Ministry of Home Affairs (112.gov.in). The ECL numbers
-- come from the earlier Firestore data; no official source confirms them as
-- emergency lines, so they stay unverified.
INSERT INTO emergency_contacts (name, department, phone, contact_type, source, is_verified) VALUES
    ('National emergency number (police, fire, ambulance)', 'Government of India', '112', 'national', 'https://112.gov.in', true),
    ('ECL main number', 'Eastern Coalfields Limited', '(0341) 2520052', 'ecl', 'Earlier Firestore data', false),
    ('ECL main number (second line)', 'Eastern Coalfields Limited', '(0341) 2520053', 'ecl', 'Earlier Firestore data', false),
    ('ECL alternate support number', 'Eastern Coalfields Limited', '(0341) 2520414', 'ecl', 'Earlier Firestore data', false);
