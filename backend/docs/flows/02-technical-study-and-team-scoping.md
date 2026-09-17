# 🌊 FLOW-02: Technical Study & Team Scoping Workflow

> **Step 3 of the 12-Step Lifecycle: Dev Head scoping, feasibility review, and project member assignment.**

---

```mermaid
flowchart TD
    Start(["Project Created (Stage: DRAFT)"]) --> GateCheck{"Gate Check:<br/>Is Quotation ACCEPTED?"}

    GateCheck -->|No| Block["❌ 422 Unprocessable: Cannot start Technical Study without Accepted Quotation"]
    GateCheck -->|Yes| AssignLead["Dev Head claims project<br/>PATCH /api/v1/projects/:id/stage -> TECHNICAL_STUDY"]

    AssignLead --> InitSLA["Initialize Stage SLA Clock<br/>Target: 48 Hours for Technical Scoping"]

    InitSLA --> TeamScoping["Dev Head assigns Project Members & Scopes:<br/>- FE Lead (scope: FRONTEND)<br/>- BE Lead (scope: BACKEND)<br/>- QA Lead (scope: BOTH)<br/>- Designer (scope: OVERVIEW)"]

    TeamScoping --> Feasibility["Technical Team conducts Architecture Review:<br/>1. Tech Stack Selection (PostgreSQL, Fastify, Next.js)<br/>2. Third-Party Integrations (Stripe, Twilio, OpenAI)<br/>3. Data Model Schema Draft<br/>4. Milestones & Sprint Timelines"]

    Feasibility --> Review{"Dev Head Feasibility Signoff"}

    Review -->|Needs Refinement| Feasibility
    Review -->|Approved| TransitionDocs["Advance Project Stage:<br/>TECHNICAL_STUDY -> COLLABORATIVE_DOCUMENTATION<br/>Log ProjectStageHistory<br/>Initialize ProjectDocument Entity"]

    TransitionDocs --> Finish(["Ready for Section Authoring (Step 4)"])
```
