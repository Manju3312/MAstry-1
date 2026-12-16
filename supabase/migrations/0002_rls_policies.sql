-- MAstry™ Row-Level Security (RLS) Policies for Hosted Supabase PostgreSQL

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE resumes ENABLE ROW LEVEL SECURITY;
ALTER TABLE resume_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

-- Personal records: users can only read/write their own rows
CREATE POLICY profiles_self_select ON profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY profiles_self_update ON profiles FOR UPDATE USING (auth.uid() = id);

CREATE POLICY student_profiles_self ON student_profiles FOR ALL USING (auth.uid() = user_id);
CREATE POLICY resumes_self ON resumes FOR ALL USING (auth.uid() = user_id);
CREATE POLICY resume_versions_self ON resume_versions FOR ALL USING (auth.uid() = user_id);
CREATE POLICY agent_runs_self ON agent_runs FOR ALL USING (auth.uid() = user_id);
CREATE POLICY notifications_self ON notifications FOR ALL USING (auth.uid() = user_id);

-- Applications: candidate owns or verified recruiter of job's organization can view
CREATE POLICY applications_candidate_or_org ON applications
FOR SELECT USING (
    auth.uid() = user_id
    OR EXISTS (
        SELECT 1 FROM organization_members om
        WHERE om.organization_id = applications.organization_id
          AND om.user_id = auth.uid()
          AND om.status = 'active'
    )
);

-- Public jobs are readable only when published and verified
ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY jobs_public_read ON jobs
FOR SELECT USING (
    (status = 'published' AND verification_status = 'verified')
    OR EXISTS (
        SELECT 1 FROM organization_members om
        WHERE om.organization_id = jobs.organization_id
          AND om.user_id = auth.uid()
          AND om.status = 'active'
    )
);

-- Community channel messages: public channels or community member
CREATE POLICY messages_member_read ON messages
FOR SELECT USING (
    EXISTS (
        SELECT 1 FROM community_channels cc
        JOIN communities c ON c.id = cc.community_id
        WHERE cc.id = messages.channel_id
          AND (
              c.visibility = 'public'
              OR EXISTS (
                  SELECT 1 FROM community_members cm
                  WHERE cm.community_id = c.id AND cm.user_id = auth.uid()
              )
          )
    )
    OR EXISTS (
        SELECT 1 FROM direct_conversation_members dcm
        WHERE dcm.conversation_id = messages.conversation_id AND dcm.user_id = auth.uid()
    )
);
