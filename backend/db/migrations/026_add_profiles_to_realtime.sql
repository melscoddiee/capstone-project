-- Enable Supabase Realtime for the profiles table so pending users can be
-- notified the instant their approval status changes, replacing periodic
-- polling of the profile row (which was a major source of PostgREST egress).
--
-- Security: Realtime honours Row Level Security. Migration 011 already defines
-- "Profiles are readable by owner" (using id = auth.uid()), so each client can
-- only receive changes to its OWN profile row. Frontend subscriptions must also
-- filter on `id=eq.<user_id>` to keep egress minimal.
--
-- The default REPLICA IDENTITY (primary key) is sufficient here: UPDATE events
-- deliver the full new row, and the `id` filter uses the primary key.

do $$
begin
    begin
        alter publication supabase_realtime add table public.profiles;
    exception
        when duplicate_object then
            null;
    end;
end $$;
