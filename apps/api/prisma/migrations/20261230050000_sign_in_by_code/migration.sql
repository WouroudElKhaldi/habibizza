-- Customers sign in with a code from a letter, and delete their account with one (ADR-029)
SET lock_timeout = '5s';

ALTER TYPE "VerificationPurpose" ADD VALUE 'SIGN_IN';
ALTER TYPE "VerificationPurpose" ADD VALUE 'DELETE_ACCOUNT';
