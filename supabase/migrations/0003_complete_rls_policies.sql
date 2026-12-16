-- MAstry™ Complete Row-Level Security (RLS) Policies for Hosted Supabase PostgreSQL
-- Covers all remaining 59 public tables with role-scoped, (select auth.uid())-cached policies.

CREATE SCHEMA IF NOT EXISTS private;

-- Private SECURITY DEFINER membership helpers (prevents recursive RLS evaluation)
CREATE OR REPLACE FUNCTION private.rls_is_org_member(target_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.organization_members om
        WHERE om.organization_id = target_org_id
          AND om.user_id = (select auth.uid())
          AND om.status = 'active'
    );
$$;

CREATE OR REPLACE FUNCTION private.rls_is_community_member(target_community_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.community_members cm
        WHERE cm.community_id = target_community_id
          AND cm.user_id = (select auth.uid())
    );
$$;

CREATE OR REPLACE FUNCTION private.rls_is_dm_member(target_conversation_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.direct_conversation_members dcm
        WHERE dcm.conversation_id = target_conversation_id
          AND dcm.user_id = (select auth.uid())
    );
$$;

REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated;
REVOKE EXECUTE ON FUNCTION private.rls_is_org_member(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION private.rls_is_community_member(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION private.rls_is_dm_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.rls_is_org_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.rls_is_community_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.rls_is_dm_member(uuid) TO authenticated;

-- 1. Direct user-owned tables
DROP POLICY IF EXISTS educations_self ON public.educations;
CREATE POLICY educations_self ON public.educations FOR ALL TO authenticated
    USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS experiences_self ON public.experiences;
CREATE POLICY experiences_self ON public.experiences FOR ALL TO authenticated
    USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS projects_self ON public.projects;
CREATE POLICY projects_self ON public.projects FOR ALL TO authenticated
    USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS certifications_self ON public.certifications;
CREATE POLICY certifications_self ON public.certifications FOR ALL TO authenticated
    USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS user_skills_self ON public.user_skills;
CREATE POLICY user_skills_self ON public.user_skills FOR ALL TO authenticated
    USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS saved_jobs_self ON public.saved_jobs;
CREATE POLICY saved_jobs_self ON public.saved_jobs FOR ALL TO authenticated
    USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS job_matches_self ON public.job_matches;
CREATE POLICY job_matches_self ON public.job_matches FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS mock_interview_sessions_self ON public.mock_interview_sessions;
CREATE POLICY mock_interview_sessions_self ON public.mock_interview_sessions FOR ALL TO authenticated
    USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS notification_preferences_self ON public.notification_preferences;
CREATE POLICY notification_preferences_self ON public.notification_preferences FOR ALL TO authenticated
    USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS user_consents_self_select ON public.user_consents;
CREATE POLICY user_consents_self_select ON public.user_consents FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS user_consents_self_insert ON public.user_consents;
CREATE POLICY user_consents_self_insert ON public.user_consents FOR INSERT TO authenticated
    WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS user_roles_self_select ON public.user_roles;
CREATE POLICY user_roles_self_select ON public.user_roles FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS user_sessions_metadata_self_select ON public.user_sessions_metadata;
CREATE POLICY user_sessions_metadata_self_select ON public.user_sessions_metadata FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS email_verifications_deny_client ON public.email_verifications;
CREATE POLICY email_verifications_deny_client ON public.email_verifications FOR SELECT TO authenticated
    USING (false);

DROP POLICY IF EXISTS support_tickets_self_select ON public.support_tickets;
CREATE POLICY support_tickets_self_select ON public.support_tickets FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS support_tickets_self_insert ON public.support_tickets;
CREATE POLICY support_tickets_self_insert ON public.support_tickets FOR INSERT TO authenticated
    WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS payments_self_select ON public.payments;
CREATE POLICY payments_self_select ON public.payments FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS subscriptions_self_or_org ON public.subscriptions;
CREATE POLICY subscriptions_self_or_org ON public.subscriptions FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id OR (organization_id IS NOT NULL AND (select private.rls_is_org_member(organization_id))));

DROP POLICY IF EXISTS invoices_self_select ON public.invoices;
CREATE POLICY invoices_self_select ON public.invoices FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.payments p WHERE p.id = invoices.payment_id AND p.user_id = (select auth.uid())));

DROP POLICY IF EXISTS audit_logs_self_select ON public.audit_logs;
CREATE POLICY audit_logs_self_select ON public.audit_logs FOR SELECT TO authenticated
    USING ((select auth.uid()) = actor_user_id);

-- 2. Public catalog & reference tables
DROP POLICY IF EXISTS plans_public_read ON public.plans;
CREATE POLICY plans_public_read ON public.plans FOR SELECT TO anon, authenticated
    USING (active = true);

DROP POLICY IF EXISTS opportunities_public_read ON public.opportunities;
CREATE POLICY opportunities_public_read ON public.opportunities FOR SELECT TO anon, authenticated
    USING (published = true);

DROP POLICY IF EXISTS skills_public_read ON public.skills;
CREATE POLICY skills_public_read ON public.skills FOR SELECT TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS roles_authenticated_read ON public.roles;
CREATE POLICY roles_authenticated_read ON public.roles FOR SELECT TO authenticated
    USING (true);

DROP POLICY IF EXISTS institutions_public_read ON public.institutions;
CREATE POLICY institutions_public_read ON public.institutions FOR SELECT TO anon, authenticated
    USING (verified = true);

DROP POLICY IF EXISTS job_sources_authenticated_read ON public.job_sources;
CREATE POLICY job_sources_authenticated_read ON public.job_sources FOR SELECT TO authenticated
    USING (sync_enabled = true);

-- 3. Resume sub-tables
DROP POLICY IF EXISTS resume_facts_self ON public.resume_facts;
CREATE POLICY resume_facts_self ON public.resume_facts FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM public.resumes r WHERE r.id = resume_facts.resume_id AND r.user_id = (select auth.uid())))
    WITH CHECK (EXISTS (SELECT 1 FROM public.resumes r WHERE r.id = resume_facts.resume_id AND r.user_id = (select auth.uid())));

DROP POLICY IF EXISTS resume_analysis_self ON public.resume_analysis;
CREATE POLICY resume_analysis_self ON public.resume_analysis FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM public.resumes r WHERE r.id = resume_analysis.resume_id AND r.user_id = (select auth.uid())))
    WITH CHECK (EXISTS (SELECT 1 FROM public.resumes r WHERE r.id = resume_analysis.resume_id AND r.user_id = (select auth.uid())));

DROP POLICY IF EXISTS resume_version_facts_self ON public.resume_version_facts;
CREATE POLICY resume_version_facts_self ON public.resume_version_facts FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.resume_versions rv WHERE rv.id = resume_version_facts.resume_version_id AND rv.user_id = (select auth.uid())));

-- 4. AI Agent sub-tables
DROP POLICY IF EXISTS agent_approvals_self_select ON public.agent_approvals;
CREATE POLICY agent_approvals_self_select ON public.agent_approvals FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS agent_approvals_self_update ON public.agent_approvals;
CREATE POLICY agent_approvals_self_update ON public.agent_approvals FOR UPDATE TO authenticated
    USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS agent_steps_self_select ON public.agent_steps;
CREATE POLICY agent_steps_self_select ON public.agent_steps FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.agent_runs ar WHERE ar.id = agent_steps.run_id AND ar.user_id = (select auth.uid())));

DROP POLICY IF EXISTS agent_tool_executions_self_select ON public.agent_tool_executions;
CREATE POLICY agent_tool_executions_self_select ON public.agent_tool_executions FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.agent_runs ar WHERE ar.id = agent_tool_executions.run_id AND ar.user_id = (select auth.uid())));

-- 5. Jobs sub-tables
DROP POLICY IF EXISTS job_locations_read ON public.job_locations;
CREATE POLICY job_locations_read ON public.job_locations FOR SELECT TO anon, authenticated
    USING (EXISTS (
        SELECT 1 FROM public.jobs j
        WHERE j.id = job_locations.job_id
          AND ((j.status = 'published' AND j.verification_status = 'verified') OR (select private.rls_is_org_member(j.organization_id)))
    ));

DROP POLICY IF EXISTS job_skills_read ON public.job_skills;
CREATE POLICY job_skills_read ON public.job_skills FOR SELECT TO anon, authenticated
    USING (EXISTS (
        SELECT 1 FROM public.jobs j
        WHERE j.id = job_skills.job_id
          AND ((j.status = 'published' AND j.verification_status = 'verified') OR (select private.rls_is_org_member(j.organization_id)))
    ));

DROP POLICY IF EXISTS job_status_history_org_read ON public.job_status_history;
CREATE POLICY job_status_history_org_read ON public.job_status_history FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.jobs j
        WHERE j.id = job_status_history.job_id AND (select private.rls_is_org_member(j.organization_id))
    ));

DROP POLICY IF EXISTS job_verifications_org_read ON public.job_verifications;
CREATE POLICY job_verifications_org_read ON public.job_verifications FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.jobs j
        WHERE j.id = job_verifications.job_id AND (select private.rls_is_org_member(j.organization_id))
    ));

-- 6. Application & Recruiter workflow tables
DROP POLICY IF EXISTS application_answers_read ON public.application_answers;
CREATE POLICY application_answers_read ON public.application_answers FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.applications a
        WHERE a.id = application_answers.application_id
          AND (a.user_id = (select auth.uid()) OR (select private.rls_is_org_member(a.organization_id)))
    ));

DROP POLICY IF EXISTS application_consents_read ON public.application_consents;
CREATE POLICY application_consents_read ON public.application_consents FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id OR EXISTS (
        SELECT 1 FROM public.applications a
        WHERE a.id = application_consents.application_id AND (select private.rls_is_org_member(a.organization_id))
    ));

DROP POLICY IF EXISTS application_events_read ON public.application_events;
CREATE POLICY application_events_read ON public.application_events FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.applications a
        WHERE a.id = application_events.application_id
          AND (a.user_id = (select auth.uid()) OR (select private.rls_is_org_member(a.organization_id)))
    ));

DROP POLICY IF EXISTS integration_submissions_read ON public.integration_submissions;
CREATE POLICY integration_submissions_read ON public.integration_submissions FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.applications a
        WHERE a.id = integration_submissions.application_id
          AND (a.user_id = (select auth.uid()) OR (select private.rls_is_org_member(a.organization_id)))
    ));

DROP POLICY IF EXISTS recruiter_interviews_read ON public.recruiter_interviews;
CREATE POLICY recruiter_interviews_read ON public.recruiter_interviews FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.applications a
        WHERE a.id = recruiter_interviews.application_id
          AND (a.user_id = (select auth.uid()) OR (select private.rls_is_org_member(a.organization_id)))
    ));

DROP POLICY IF EXISTS interview_participants_read ON public.interview_participants;
CREATE POLICY interview_participants_read ON public.interview_participants FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id OR EXISTS (
        SELECT 1 FROM public.recruiter_interviews ri
        JOIN public.applications a ON a.id = ri.application_id
        WHERE ri.id = interview_participants.interview_id AND (select private.rls_is_org_member(a.organization_id))
    ));

-- Recruiter-only internal notes & pipeline events (never visible to candidates)
DROP POLICY IF EXISTS candidate_notes_org_only ON public.candidate_notes;
CREATE POLICY candidate_notes_org_only ON public.candidate_notes FOR ALL TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.applications a
        WHERE a.id = candidate_notes.application_id AND (select private.rls_is_org_member(a.organization_id))
    ))
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.applications a
        WHERE a.id = candidate_notes.application_id AND (select private.rls_is_org_member(a.organization_id))
    ));

DROP POLICY IF EXISTS hiring_pipeline_events_org_only ON public.hiring_pipeline_events;
CREATE POLICY hiring_pipeline_events_org_only ON public.hiring_pipeline_events FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.applications a
        WHERE a.id = hiring_pipeline_events.application_id AND (select private.rls_is_org_member(a.organization_id))
    ));

-- 7. Organizations & Campus tables
DROP POLICY IF EXISTS organizations_read ON public.organizations;
CREATE POLICY organizations_read ON public.organizations FOR SELECT TO anon, authenticated
    USING (verification_status = 'verified' OR created_by = (select auth.uid()) OR (select private.rls_is_org_member(id)));

DROP POLICY IF EXISTS organization_members_read ON public.organization_members;
CREATE POLICY organization_members_read ON public.organization_members FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id OR (select private.rls_is_org_member(organization_id)));

DROP POLICY IF EXISTS organization_verifications_read ON public.organization_verifications;
CREATE POLICY organization_verifications_read ON public.organization_verifications FOR SELECT TO authenticated
    USING (submitted_by = (select auth.uid()) OR (select private.rls_is_org_member(organization_id)));

DROP POLICY IF EXISTS institution_members_read ON public.institution_members;
CREATE POLICY institution_members_read ON public.institution_members FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id OR (select private.rls_is_org_member(organization_id)));

DROP POLICY IF EXISTS campus_announcements_read ON public.campus_announcements;
CREATE POLICY campus_announcements_read ON public.campus_announcements FOR SELECT TO authenticated
    USING ((select private.rls_is_org_member(organization_id)) OR EXISTS (
        SELECT 1 FROM public.institution_members im
        WHERE im.organization_id = campus_announcements.organization_id
          AND im.user_id = (select auth.uid())
          AND im.status = 'active'
    ));

DROP POLICY IF EXISTS placement_campaigns_read ON public.placement_campaigns;
CREATE POLICY placement_campaigns_read ON public.placement_campaigns FOR SELECT TO authenticated
    USING ((select private.rls_is_org_member(organization_id)) OR EXISTS (
        SELECT 1 FROM public.institution_members im
        WHERE im.organization_id = placement_campaigns.organization_id
          AND im.user_id = (select auth.uid())
          AND im.status = 'active'
    ));

-- 8. Community & Messaging tables
DROP POLICY IF EXISTS communities_read ON public.communities;
CREATE POLICY communities_read ON public.communities FOR SELECT TO anon, authenticated
    USING (visibility = 'public' OR created_by = (select auth.uid()) OR (select private.rls_is_community_member(id)));

DROP POLICY IF EXISTS community_members_read ON public.community_members;
CREATE POLICY community_members_read ON public.community_members FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id OR (select private.rls_is_community_member(community_id)));

DROP POLICY IF EXISTS community_members_self_join ON public.community_members;
CREATE POLICY community_members_self_join ON public.community_members FOR INSERT TO authenticated
    WITH CHECK ((select auth.uid()) = user_id AND EXISTS (
        SELECT 1 FROM public.communities c WHERE c.id = community_members.community_id AND c.visibility = 'public'
    ));

DROP POLICY IF EXISTS community_members_self_leave ON public.community_members;
CREATE POLICY community_members_self_leave ON public.community_members FOR DELETE TO authenticated
    USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS community_roles_read ON public.community_roles;
CREATE POLICY community_roles_read ON public.community_roles FOR SELECT TO authenticated
    USING ((select private.rls_is_community_member(community_id)));

DROP POLICY IF EXISTS community_channels_read ON public.community_channels;
CREATE POLICY community_channels_read ON public.community_channels FOR SELECT TO anon, authenticated
    USING (EXISTS (
        SELECT 1 FROM public.communities c
        WHERE c.id = community_channels.community_id
          AND (c.visibility = 'public' OR (select private.rls_is_community_member(c.id)))
    ));

DROP POLICY IF EXISTS channel_permissions_read ON public.channel_permissions;
CREATE POLICY channel_permissions_read ON public.channel_permissions FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.community_channels cc
        WHERE cc.id = channel_permissions.channel_id AND (select private.rls_is_community_member(cc.community_id))
    ));

DROP POLICY IF EXISTS community_events_read ON public.community_events;
CREATE POLICY community_events_read ON public.community_events FOR SELECT TO anon, authenticated
    USING (EXISTS (
        SELECT 1 FROM public.communities c
        WHERE c.id = community_events.community_id
          AND (c.visibility = 'public' OR (select private.rls_is_community_member(c.id)))
    ));

DROP POLICY IF EXISTS direct_conversations_read ON public.direct_conversations;
CREATE POLICY direct_conversations_read ON public.direct_conversations FOR SELECT TO authenticated
    USING ((select private.rls_is_dm_member(id)));

DROP POLICY IF EXISTS direct_conversation_members_read ON public.direct_conversation_members;
CREATE POLICY direct_conversation_members_read ON public.direct_conversation_members FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id OR (select private.rls_is_dm_member(conversation_id)));

DROP POLICY IF EXISTS message_reactions_read ON public.message_reactions;
CREATE POLICY message_reactions_read ON public.message_reactions FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id OR EXISTS (SELECT 1 FROM public.messages m WHERE m.id = message_reactions.message_id));
DROP POLICY IF EXISTS message_reactions_self_insert ON public.message_reactions;
CREATE POLICY message_reactions_self_insert ON public.message_reactions FOR INSERT TO authenticated
    WITH CHECK ((select auth.uid()) = user_id AND EXISTS (SELECT 1 FROM public.messages m WHERE m.id = message_reactions.message_id));
DROP POLICY IF EXISTS message_reactions_self_delete ON public.message_reactions;
CREATE POLICY message_reactions_self_delete ON public.message_reactions FOR DELETE TO authenticated
    USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS message_attachments_read ON public.message_attachments;
CREATE POLICY message_attachments_read ON public.message_attachments FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.messages m WHERE m.id = message_attachments.message_id));

DROP POLICY IF EXISTS moderation_reports_self_select ON public.moderation_reports;
CREATE POLICY moderation_reports_self_select ON public.moderation_reports FOR SELECT TO authenticated
    USING ((select auth.uid()) = reporter_id);
DROP POLICY IF EXISTS moderation_reports_self_insert ON public.moderation_reports;
CREATE POLICY moderation_reports_self_insert ON public.moderation_reports FOR INSERT TO authenticated
    WITH CHECK ((select auth.uid()) = reporter_id);
