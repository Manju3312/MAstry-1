# MAstry™ — Product Requirements Document (PRD)

**Brand:** MAstry™  
**Tagline:** LEARN • SKILL • APPLY • GET HIRED  
**Initial Market:** India  
**Personas:** College Students & Fresh Graduates, Recruiters & Employer Organizations, Institution Placement Cells (TPOs), Platform Administrators.

## 1. Core Value Proposition
MAstry unifies verified career discovery, fact-preserving AI resume tailoring, explicit human-approved AI job preparation, application tracking, peer & college communities, recruiter ATS workflows, and institutional placement management in one platform.

## 2. Functional Modules Delivered
1. **Public Marketing Site (`/`, `/about`, `/how-it-works`, `/features`, `/ai-career-agent`, `/jobs`, `/opportunities`, `/communities`, `/for-employers`, `/for-colleges`, `/pricing`, `/contact`, `/faq`, `/blog`, `/resources`, `/careers`, `/privacy`, `/terms`, `/cookie-policy`, `/community-guidelines`, `/help`)** with SEO `sitemap.xml` and `robots.txt`.
2. **Authentication & Onboarding (`/login`, `/signup`, `/verify-email`, `/forgot-password`, `/reset-password`, `/onboarding`)** with DPDP consent capture and minor/guardian safeguards.
3. **Student Workspace (`/dashboard/...`)** covering recommended verified jobs, saved opportunities, profile management, Resume Center (default PDF/DOCX/TXT upload, builder, ATS keyword analyzer, job-specific version comparison), LangGraph AI Career Agent with mandatory human approval gate, Application Tracker with immutable status history, AI Mock Interviews, Career Growth roadmap & skills matrix, and Privacy/Security settings.
4. **Community & Messaging (`/community/...`, `/messages/...`)** with public/private/college servers, channels, reactions, moderation reports, events, and 1:1 direct threads.
5. **Recruiter & Company Portal (`/recruiter/...`)** with admin-gated verification, requisition lifecycle, applicant dossier & screening answers, pipeline movement, interview scheduling, notes, team collaboration, and analytics.
6. **Campus / Institution Portal (`/campus/...`)** with student invitations, explicit DPDP consent enforcement before exposing student details, placement campaigns, announcements, and cohort analytics.
7. **Admin Governance Portal (`/admin/...`)** with organization/job verification queues, user status moderation, report resolution, subscription ledger inspection, and immutable audit logs.
8. **Monetization (`/pricing`, `/api/v1/billing/*`)** supporting MAstry Free, MAstry Pro, MAstry Recruit, and MAstry Campus with server-side Razorpay order & HMAC webhook verification.
