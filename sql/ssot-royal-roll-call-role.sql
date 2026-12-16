-- Royal Roll Call's login on the HSE-SSOT database.
--
-- Run this once in the Neon SQL editor for the SSOT project, signed in as the database
-- owner (neondb_owner). Replace CHANGE_ME with a long random password first, then put
--   postgresql://royal_roll_call:<password>@<ssot host>/<ssot db>?sslmode=require
-- into Royal Roll Call's SSOT_DATABASE_URL.
--
-- The grants match the royals_outreach role exactly: read the roster and the school admin
-- list, add students and reactivate them, and log each change to student_changes.

CREATE ROLE royal_roll_call WITH LOGIN PASSWORD 'CHANGE_ME';

GRANT CONNECT ON DATABASE neondb TO royal_roll_call;
GRANT USAGE ON SCHEMA public TO royal_roll_call;

GRANT SELECT ON roster_uploads, school_admin_data TO royal_roll_call;
GRANT SELECT, INSERT ON student_data, student_changes TO royal_roll_call;
GRANT UPDATE (active) ON student_data TO royal_roll_call;
GRANT USAGE ON SEQUENCE student_changes_id_seq TO royal_roll_call;

-- Added Dec 2026: read the app admins, so emails can use one as their default Reply-To
-- (as Royals Outreach does). On an existing role, run just this line.
GRANT SELECT ON other_app_admin TO royal_roll_call;
