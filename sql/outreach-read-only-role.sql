-- Read-only role Royal Roll Call uses to read Royals Outreach attendance (OUTREACH_DATABASE_URL).
-- Run on the Royals Outreach database as its owner. The password is set separately and lives only in .env.

CREATE ROLE royal_roll_call_ro WITH LOGIN PASSWORD '<set-a-strong-password>';

GRANT CONNECT ON DATABASE neondb TO royal_roll_call_ro;
GRANT USAGE ON SCHEMA public TO royal_roll_call_ro;

GRANT SELECT ON
  club_data,
  student_club_membership,
  club_member_groups,
  student_club_group_assignment,
  club_events,
  club_event_times,
  club_event_groups,
  club_event_attendance
TO royal_roll_call_ro;
