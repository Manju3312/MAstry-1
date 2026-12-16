# MAstry™ — Complete Screen Inventory

## 1. Public Marketing Website (`23` routes + SEO endpoints)
- `/` — Homepage (Announcement bar, Hero + search, AI Career Agent preview, live stats, featured jobs, workflow, resume intelligence, community, recruiter, campus, pricing/FAQ/CTA/footer)
- `/about` — Brand story, mission, vision, principles, ecosystem, contact link
- `/how-it-works` — `LEARN → SKILL → DISCOVER → TAILOR → APPLY → GET HIRED`
- `/features` — All 9 core product capabilities
- `/ai-career-agent` — Controlled human-in-the-loop AI agent workflow
- `/jobs` — Public job search, filters, verified indicators, pagination
- `/jobs/[slug]` — Job detail, skills, eligibility, AI match preview, apply CTA
- `/opportunities` — Internships, hackathons, competitions, scholarships, fellowships, workshops, campus drives
- `/communities` — Public community discovery
- `/for-employers` — Employer landing page (`Start Hiring`)
- `/for-colleges` — Institution landing page
- `/pricing` — MAstry Free, Pro, Recruit, Campus plans
- `/contact`, `/faq`, `/blog`, `/blog/[slug]`, `/resources`, `/careers`, `/privacy`, `/terms`, `/cookie-policy`, `/community-guidelines`, `/help`
- `/sitemap.xml`, `/robots.txt`

## 2. Authentication & Onboarding (`6` routes)
- `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`, `/onboarding`

## 3. Student Application (`23` routes)
- `/dashboard`
- `/dashboard/jobs`, `/dashboard/jobs/[id]`, `/dashboard/opportunities`, `/dashboard/saved-jobs`
- `/dashboard/profile`, `/dashboard/profile/edit`
- `/dashboard/resume`, `/dashboard/resume/upload`, `/dashboard/resume/builder`, `/dashboard/resume/analyzer`, `/dashboard/resume/versions`
- `/dashboard/ai-agent`, `/dashboard/ai-agent/activity`, `/dashboard/ai-agent/runs/[id]`
- `/dashboard/applications`, `/dashboard/applications/[id]`
- `/dashboard/interviews`, `/dashboard/interviews/results`
- `/dashboard/growth`, `/dashboard/growth/roadmap`, `/dashboard/growth/skills`
- `/dashboard/notifications`, `/dashboard/settings`, `/dashboard/settings/privacy`, `/dashboard/settings/security`

## 4. Community & Direct Messaging (`10` routes)
- `/community`, `/community/explore`, `/community/create`
- `/community/[communityId]`, `/community/[communityId]/[channelSlug]`, `/community/[communityId]/members`, `/community/[communityId]/events`, `/community/[communityId]/settings`
- `/messages`, `/messages/[conversationId]`

## 5. Recruiter & Company Portal (`16` routes)
- `/recruiter/dashboard`, `/recruiter/onboarding`, `/recruiter/company`, `/recruiter/company/verification`
- `/recruiter/jobs`, `/recruiter/jobs/create`, `/recruiter/jobs/[id]`, `/recruiter/jobs/[id]/edit`, `/recruiter/jobs/[id]/applicants`
- `/recruiter/applicants`, `/recruiter/candidates/[id]`, `/recruiter/pipeline`, `/recruiter/interviews`, `/recruiter/analytics`, `/recruiter/team`, `/recruiter/settings`

## 6. Institution / Campus Portal (`8` routes)
- `/campus/dashboard`, `/campus/students`, `/campus/students/[id]`, `/campus/opportunities`, `/campus/placements`, `/campus/reports`, `/campus/community`, `/campus/settings`

## 7. Platform Admin (`11` routes)
- `/admin`, `/admin/users`, `/admin/organizations`, `/admin/verification`, `/admin/jobs`, `/admin/communities`, `/admin/reports`, `/admin/moderation`, `/admin/audit-logs`, `/admin/subscriptions`, `/admin/settings`
