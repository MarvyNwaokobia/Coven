-- The users table was readable by anyone holding the public key, emails and phone numbers included.
-- The app reads it only through the server (service role), which this does not affect.
drop policy if exists "public profiles" on users;
