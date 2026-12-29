-- What signing in needs: a PIN on a tablet, and the codes for somebody who lost the phone with their second step
SET lock_timeout = '5s';

ALTER TABLE sessions
  ADD COLUMN pos_device_id UUID,
  ADD CONSTRAINT sessions_pos_device_id_fkey FOREIGN KEY (pos_device_id) REFERENCES pos_devices (id) ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX sessions_pos_device_id_idx ON sessions (pos_device_id);

ALTER TABLE users ADD COLUMN recovery_code_hashes CHAR(64)[] NOT NULL DEFAULT ARRAY[]::CHAR(64)[];
