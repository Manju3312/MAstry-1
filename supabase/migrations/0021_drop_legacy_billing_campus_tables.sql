-- Drop retired billing/plans/Razorpay and campus/TPO tables after removing all
-- backend routes, ORM models, seeding, and AI tools that referenced them.
-- Guard against unexpected rows (other than the 4 seeded plans) or incoming FKs.

DO $cleanup$
DECLARE
    tbl text;
    row_count bigint;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'invoices',
        'payments',
        'subscriptions',
        'campus_announcements',
        'placement_campaigns',
        'institution_members'
    ] LOOP
        IF to_regclass(format('public.%I', tbl)) IS NULL THEN
            CONTINUE;
        END IF;
        EXECUTE format('SELECT count(*) FROM public.%I', tbl) INTO row_count;
        IF row_count <> 0 THEN
            RAISE EXCEPTION 'public.% contains % rows; refusing to drop it.', tbl, row_count;
        END IF;
    END LOOP;
END
$cleanup$;

DROP TABLE IF EXISTS public.invoices RESTRICT;
DROP TABLE IF EXISTS public.payments RESTRICT;
DROP TABLE IF EXISTS public.subscriptions RESTRICT;
DROP TABLE IF EXISTS public.plans RESTRICT;
DROP TABLE IF EXISTS public.campus_announcements RESTRICT;
DROP TABLE IF EXISTS public.placement_campaigns RESTRICT;
DROP TABLE IF EXISTS public.institution_members RESTRICT;
