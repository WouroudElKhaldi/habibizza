-- The waiter sees who called and which guests have no phone, and the till lists the parties of a day
SET lock_timeout = '5s';

ALTER TABLE table_guests ADD COLUMN by_staff BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE service_requests ADD COLUMN guest_id UUID, ADD CONSTRAINT service_requests_guest_id_fkey FOREIGN KEY (guest_id) REFERENCES table_guests (id) ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX service_requests_guest_id_idx ON service_requests (guest_id);
CREATE INDEX table_sessions_closed_at_idx ON table_sessions (closed_at);
