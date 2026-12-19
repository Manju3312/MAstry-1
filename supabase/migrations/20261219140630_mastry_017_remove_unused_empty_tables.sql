-- Retire empty tables that have no current application, FK, view, or function consumers.
-- Each table is rechecked at execution time. RESTRICT protects unexpected new dependencies.

DO $cleanup$
DECLARE
    table_name text;
    row_count bigint;
    table_oid oid;
BEGIN
    FOREACH table_name IN ARRAY ARRAY[
        'user_sessions_metadata',
        'job_locations',
        'resume_version_facts',
        'integration_submissions',
        'community_roles',
        'message_attachments',
        'interview_participants',
        'hiring_pipeline_events'
    ] LOOP
        table_oid := to_regclass(format('public.%I', table_name));
        IF table_oid IS NULL THEN
            RAISE EXCEPTION 'Expected cleanup table public.% does not exist; aborting.', table_name;
        END IF;

        EXECUTE format('SELECT count(*) FROM public.%I', table_name) INTO row_count;
        IF row_count <> 0 THEN
            RAISE EXCEPTION 'public.% contains % rows; refusing to drop it.', table_name, row_count;
        END IF;

        IF EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE contype = 'f' AND confrelid = table_oid
        ) THEN
            RAISE EXCEPTION 'public.% has incoming foreign-key dependencies; refusing to drop it.', table_name;
        END IF;

        IF EXISTS (
            SELECT 1 FROM pg_proc p
            WHERE p.prosrc ILIKE '%' || table_name || '%'
        ) THEN
            RAISE EXCEPTION 'A database routine references public.%; refusing to drop it.', table_name;
        END IF;
    END LOOP;
END
$cleanup$;

DROP TABLE public.user_sessions_metadata RESTRICT;
DROP TABLE public.job_locations RESTRICT;
DROP TABLE public.resume_version_facts RESTRICT;
DROP TABLE public.integration_submissions RESTRICT;
DROP TABLE public.community_roles RESTRICT;
DROP TABLE public.message_attachments RESTRICT;
DROP TABLE public.interview_participants RESTRICT;
DROP TABLE public.hiring_pipeline_events RESTRICT;
