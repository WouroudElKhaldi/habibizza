-- What a payment company has instead of our amount, until somebody has sent it back
SET lock_timeout = '5s';

ALTER TABLE payments ADD COLUMN received_minor BIGINT, ADD COLUMN received_currency VARCHAR(10);
ALTER TABLE payments ADD CONSTRAINT ck_payment_received CHECK ((received_minor IS NULL) = (received_currency IS NULL));
