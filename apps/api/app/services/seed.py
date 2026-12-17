from __future__ import annotations

from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session
from app.core.security import hash_password
from app.models.entities import (
    Community,
    CommunityChannel,
    CommunityEvent,
    CommunityMember,
    Institution,
    InstitutionMember,
    Job,
    JobSkill,
    JobSource,
    Message,
    Opportunity,
    Organization,
    OrganizationMember,
    Plan,
    PlacementCampaign,
    Profile,
    Resume,
    ResumeFact,
    Role,
    Skill,
    StudentProfile,
    UserRole,
    UserSkill,
)

DEMO_PASSWORD = "Demo@12345"


def bootstrap_system_catalog(db: Session) -> dict[str, Role]:
    """Ensure baseline RBAC roles, subscription plans, and default job source exist (zero fake users/jobs)."""
    role_map: dict[str, Role] = {}
    for rname, desc in [
        ("student", "Student / job seeker"),
        ("recruiter", "Verified company recruiter"),
        ("employer_admin", "Employer workspace administrator"),
        ("institution_admin", "College / TPO administrator"),
        ("admin", "MAstry platform administrator"),
    ]:
        row = db.query(Role).filter_by(name=rname).first()
        if not row:
            row = Role(name=rname, description=desc)
            db.add(row)
            db.flush()
        role_map[rname] = row

    plans = [
        ("mastry-free", "MAstry Free", "student", 0, "monthly", ["Career profile & verified job discovery", "Default resume upload & basic tracker", "Public community participation"]),
        ("mastry-pro", "MAstry Pro", "student", 499, "monthly", ["Higher AI Career Agent limits", "Unlimited job-tailored resume versions", "AI mock interviews & growth roadmap"]),
        ("mastry-recruit", "MAstry Recruit", "employer", 4999, "monthly", ["Verified job posting packages", "Full applicant pipeline & interview scheduling", "Company branding & hiring analytics"]),
        ("mastry-campus", "MAstry Campus", "institution", 14999, "monthly", ["Placement dashboards & drive management", "Institutional student verification & consent", "Private college communities & reports"]),
    ]
    for code, name, aud, price, cycle, feats in plans:
        if not db.query(Plan).filter_by(code=code).first():
            db.add(Plan(code=code, name=name, audience=aud, price_inr=price, billing_cycle=cycle, features_json=feats, active=True))

    if not db.query(JobSource).filter_by(name="MAstry Native Employer").first():
        db.add(JobSource(name="MAstry Native Employer", source_type="native", sync_enabled=True))

    db.commit()
    return role_map


def seed_platform_data(db: Session) -> None:
    """Populate optional test/demo records ONLY when DEMO_SEED=true."""
    role_map = bootstrap_system_catalog(db)

    # 3. Demo Users
    demo_users: dict[str, Profile] = {}
    for email, full_name, acc_type, rname in [
        ("student@mastry.in", "Aarav Sharma (Demo Student)", "student", "student"),
        ("recruiter@mastry.in", "Ananya Rao (Demo Recruiter)", "recruiter", "recruiter"),
        ("tpo@mastry.in", "Dr. Karthik (Demo TPO)", "institution", "institution_admin"),
        ("admin@mastry.in", "MAstry Platform Admin", "admin", "admin"),
    ]:
        u = db.query(Profile).filter_by(email=email).first()
        if not u:
            u = Profile(
                email=email,
                password_hash=hash_password(DEMO_PASSWORD),
                full_name=full_name,
                account_type=acc_type,
                email_verified=True,
                status="active",
            )
            db.add(u)
            db.flush()
        if not db.query(UserRole).filter_by(user_id=u.id, role_id=role_map[rname].id).first():
            db.add(UserRole(user_id=u.id, role_id=role_map[rname].id, status="active"))
        demo_users[rname] = u

    # 4. Institution + Student Profile + Skills + Default Resume
    inst = db.query(Institution).filter_by(slug="hyderabad-institute-demo").first()
    if not inst:
        inst = Institution(name="Hyderabad Institute of Technology (Demo)", slug="hyderabad-institute-demo", city="Hyderabad", state="Telangana", verified=True)
        db.add(inst)
        db.flush()

    student = demo_users["student"]
    if not db.get(StudentProfile, student.id):
        db.add(StudentProfile(
            user_id=student.id,
            institution_id=inst.id,
            college_name=inst.name,
            headline="B.Tech CSE (AI/ML) · Python, FastAPI & React Builder",
            degree="B.Tech",
            branch="Computer Science (AI/ML)",
            current_year="Final Year",
            graduation_year=2027,
            cgpa=8.2,
            preferred_roles=["AI Engineer Intern", "Python Developer", "Frontend Engineer"],
            preferred_locations=["Hyderabad", "Bengaluru", "Remote"],
            work_arrangement="hybrid",
            onboarding_completed=True,
            onboarding_step=4,
            social_links={"github": "https://github.com/mastry-demo", "linkedin": "https://linkedin.com/in/mastry-demo"},
        ))

    for sname, cat in [("Python", "Backend"), ("FastAPI", "Backend"), ("Machine Learning", "AI"), ("LangGraph", "AI"), ("SQL", "Data"), ("PostgreSQL", "Data"), ("React", "Frontend"), ("TypeScript", "Frontend")]:
        sk = db.query(Skill).filter_by(name=sname).first()
        if not sk:
            sk = Skill(name=sname, category=cat)
            db.add(sk)
            db.flush()
        if not db.query(UserSkill).filter_by(user_id=student.id, skill_id=sk.id).first():
            db.add(UserSkill(user_id=student.id, skill_id=sk.id, proficiency="advanced"))

    if not db.query(Resume).filter_by(user_id=student.id).first():
        raw_resume = (
            "Aarav Sharma\n"
            "B.Tech CSE (AI/ML) | Hyderabad, Telangana | student@mastry.in\n\n"
            "SUMMARY\n"
            "Computer Science undergraduate building full-stack React/TypeScript web apps and Python/FastAPI AI workflows.\n\n"
            "SKILLS\n"
            "Python, FastAPI, Machine Learning, LangGraph, SQL, PostgreSQL, React, TypeScript, Git\n\n"
            "PROJECTS\n"
            "- AI Resume Matcher: Built a FastAPI + PostgreSQL job-matching and ATS compatibility engine.\n"
            "- Campus Career Portal: Developed a Next.js App Router dashboard with role-based workspaces.\n\n"
            "EDUCATION\n"
            "B.Tech in Computer Science (AI/ML), Hyderabad Institute of Technology (Class of 2027, CGPA 8.2)"
        )
        res = Resume(
            user_id=student.id,
            title="Master Default Resume (CSE AI/ML)",
            file_name="Aarav_Sharma_Default_Resume.txt",
            file_type="text/plain",
            file_size_bytes=len(raw_resume.encode("utf-8")),
            storage_path="seed/Aarav_Sharma_Default_Resume.txt",
            raw_text=raw_resume,
            is_default=True,
            parsed_status="parsed",
        )
        db.add(res)
        db.flush()
        for sk_name in ["Python", "FastAPI", "Machine Learning", "LangGraph", "SQL", "React", "TypeScript"]:
            db.add(ResumeFact(resume_id=res.id, fact_type="skill", fact_text=sk_name))

    # 5. Verified Organizations
    def ensure_org(slug: str, kind: str, name: str, legal: str, city: str, state: str, industry: str, owner: Profile, role_name: str) -> Organization:
        org = db.query(Organization).filter_by(slug=slug).first()
        if not org:
            org = Organization(
                kind=kind,
                name=name,
                legal_name=legal,
                slug=slug,
                website=f"https://{slug}.example",
                official_email=f"hr@{slug}.example",
                industry=industry,
                company_size="51-200",
                city=city,
                state=state,
                description=f"Demonstration verified {kind} profile for {name}.",
                verification_status="verified",
                created_by=owner.id,
            )
            db.add(org)
            db.flush()
        if not db.query(OrganizationMember).filter_by(organization_id=org.id, user_id=owner.id).first():
            db.add(OrganizationMember(organization_id=org.id, user_id=owner.id, role=role_name, status="active"))
        return org

    emp_org = ensure_org("mastry-labs-demo", "employer", "MAstry Labs (Demo)", "MAstry Labs Pvt Ltd", "Hyderabad", "Telangana", "AI & Software", demo_users["recruiter"], "recruiter")
    tpo_org = ensure_org("hit-campus-demo", "institution", "HIT Campus Placement Cell (Demo)", "Hyderabad Institute of Technology", "Hyderabad", "Telangana", "Higher Education", demo_users["institution_admin"], "institution_admin")

    if not db.query(InstitutionMember).filter_by(organization_id=tpo_org.id, user_id=student.id).first():
        db.add(InstitutionMember(organization_id=tpo_org.id, user_id=student.id, student_roll="23HITCSE042", status="accepted", consent_granted=True))

    if not db.query(PlacementCampaign).filter_by(organization_id=tpo_org.id).first():
        db.add(PlacementCampaign(organization_id=tpo_org.id, title="2027 Batch AI & Full-Stack Placement Drive", role_title="AI Engineer Intern", eligible_branches=["CSE", "IT", "AI/ML"], min_cgpa=7.0, graduation_year=2027, drive_date=datetime.now(timezone.utc) + timedelta(days=25), status="open"))

    # 6. Job Sources & Seeded Verified Jobs
    src = db.query(JobSource).filter_by(name="MAstry Native Employer").first()
    if not src:
        src = JobSource(name="MAstry Native Employer", source_type="native", sync_enabled=True)
        db.add(src)
        db.flush()

    seed_jobs = [
        ("AI Engineer Intern (Demo)", "ai-engineer-intern-demo", "Build LangGraph workflows, Python FastAPI services, and PostgreSQL/pgvector retrieval pipelines. [Demonstration seed record]", "internship", "hybrid", "Hyderabad", "Telangana", 18000, 30000, ["Python", "FastAPI", "Machine Learning", "LangGraph", "PostgreSQL"]),
        ("Full-Stack React & Python Intern (Demo)", "fullstack-react-python-intern-demo", "Develop responsive Next.js TypeScript interfaces and FastAPI REST endpoints. [Demonstration seed record]", "internship", "remote", "Bengaluru", "Karnataka", 20000, 35000, ["React", "TypeScript", "Python", "FastAPI", "SQL"]),
        ("Junior Data & AI Analyst (Demo)", "junior-data-ai-analyst-demo", "Analyze product telemetry using SQL, PostgreSQL, and Python notebooks. [Demonstration seed record]", "fresher", "hybrid", "Hyderabad", "Telangana", 450000, 700000, ["SQL", "PostgreSQL", "Python", "Machine Learning"]),
        ("Frontend Product Engineer (Demo)", "frontend-product-engineer-demo", "Craft accessible SaaS dashboards with Next.js App Router, Tailwind CSS, and TypeScript. [Demonstration seed record]", "full_time", "onsite", "Pune", "Maharashtra", 600000, 950000, ["React", "TypeScript", "Next.js", "Tailwind"]),
    ]
    for title, slug, desc, emp_type, mode, city, state, smin, smax, skills in seed_jobs:
        if not db.query(Job).filter_by(slug=slug).first():
            j = Job(
                organization_id=emp_org.id,
                source_id=src.id,
                created_by=demo_users["recruiter"].id,
                title=title,
                slug=slug,
                description=desc,
                responsibilities="Collaborate with engineers, write tested code, and deliver verified product milestones.",
                education_criteria="B.Tech / B.E. / MCA (2026–2028 batches)",
                employment_type=emp_type,
                work_mode=mode,
                city=city,
                state=state,
                salary_min=smin,
                salary_max=smax,
                graduation_years=[2026, 2027, 2028],
                eligibility_rules={"min_cgpa": 6.5},
                deadline_at=datetime.now(timezone.utc) + timedelta(days=45),
                status="published",
                verification_status="verified",
            )
            db.add(j)
            db.flush()
            for sk_name in skills:
                db.add(JobSkill(job_id=j.id, skill_name=sk_name, is_required=True))

    # 7. Opportunities
    for title, slug, cat, org_name, mode, loc, desc in [
        ("MAstry India AI Buildathon 2027 (Demo)", "mastry-ai-buildathon-2027", "hackathon", "MAstry Community", "online", "Pan-India", "48-hour student AI agent & full-stack engineering hackathon."),
        ("National Campus Placement Readiness Challenge (Demo)", "campus-readiness-challenge", "competition", "MAstry Campus Network", "online", "Pan-India", "Aptitude, DSA, and system design challenge for 2027 graduates."),
        ("Women in AI & Systems Fellowship (Demo)", "women-in-ai-fellowship", "fellowship", "MAstry Foundation", "hybrid", "Hyderabad / Remote", "Mentorship fellowship for final-year engineering students."),
    ]:
        if not db.query(Opportunity).filter_by(slug=slug).first():
            db.add(Opportunity(title=title, slug=slug, category=cat, organizer=org_name, mode=mode, location=loc, deadline_at=datetime.now(timezone.utc) + timedelta(days=30), description=desc, published=True))

    # 8. Communities, Channels & Initial Message
    comm = db.query(Community).filter_by(slug="ai-builders-india").first()
    if not comm:
        comm = Community(name="AI & Full-Stack Builders India", slug="ai-builders-india", description="Peer community for LangGraph, Python, Next.js projects and placement prep.", category="Technology", visibility="public", created_by=student.id)
        db.add(comm)
        db.flush()
        owner_membership = db.query(CommunityMember).filter_by(
            community_id=comm.id,
            user_id=student.id,
        ).first()
        if not owner_membership:
            db.add(CommunityMember(community_id=comm.id, user_id=student.id, role_name="owner"))
        ch1 = CommunityChannel(community_id=comm.id, name="general", slug="general", channel_type="text", description="General career & engineering chat")
        ch2 = CommunityChannel(community_id=comm.id, name="resume-reviews", slug="resume-reviews", channel_type="study_group", description="Share ATS scores & resume tips")
        ch3 = CommunityChannel(community_id=comm.id, name="announcements", slug="announcements", channel_type="announcement", description="Weekly challenges & hiring updates")
        db.add_all([ch1, ch2, ch3])
        db.flush()
        db.add(Message(channel_id=ch1.id, sender_id=student.id, body="Welcome to MAstry Community! Share your AI Career Agent builds, resume tips, or interview questions here."))
        db.add(CommunityEvent(community_id=comm.id, title="Weekly Resume & LangGraph Office Hours", description="Live peer review session.", starts_at=datetime.now(timezone.utc) + timedelta(days=5), location="Online", created_by=student.id))

    db.commit()
