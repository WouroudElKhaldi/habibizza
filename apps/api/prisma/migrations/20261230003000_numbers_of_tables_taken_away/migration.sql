SET lock_timeout = '5s';

-- A table that was taken away stays for the history of its parties, but its number is free again.
DROP INDEX dining_tables_branch_id_number_key;
CREATE UNIQUE INDEX uq_table_number ON dining_tables (branch_id, number) WHERE is_active;
CREATE INDEX dining_tables_branch_id_idx ON dining_tables (branch_id);
