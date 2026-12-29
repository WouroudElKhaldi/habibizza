-- In a file of their own: PostgreSQL does not let a new value be used in the same step that adds it.
SET lock_timeout = '5s';

ALTER TYPE "PaymentMethod" ADD VALUE 'WHISH_QR';
ALTER TYPE "ServiceRequestType" ADD VALUE 'CASH';
