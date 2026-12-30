-- A look keeps the first page that belongs to it, so that going back brings both back
SET lock_timeout = '5s';

ALTER TABLE themes ADD COLUMN sections JSONB;

-- The office offers up to 50 %, as for tax
ALTER TABLE restaurants DROP CONSTRAINT ck_service_charge, ADD CONSTRAINT ck_service_charge CHECK (service_charge_bps BETWEEN 0 AND 5000);
