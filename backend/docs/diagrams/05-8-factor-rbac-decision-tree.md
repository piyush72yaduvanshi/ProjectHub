# 🛡️ DIA-05: 8-Factor RBAC Permission Evaluation Engine

> **Multi-dimensional authorization flow evaluating Role, Tenant, Project, Hierarchy, Overrides, Ownership, Action, and State.**

---

```mermaid
flowchart TD
    Start(["Incoming HTTP Request"]) --> F1{"Factor 1: Company Isolation<br/>Is request.companyId matching resource.companyId?"}

    F1 -->|No| DenyCrossTenant["❌ 403 Forbidden: Tenant Mismatch"]
    F1 -->|Yes| F2{"Factor 2: Platform Super-Admin?<br/>Is user.isPlatformAdmin == true?"}

    F2 -->|Yes| AllowPlatform["✅ 200 Allow: Super-Admin Bypass"]
    F2 -->|No| F3{"Factor 3: Role Base Permission<br/>Does user's Role have required permission string?"}

    F3 -->|No| DenyNoRole["❌ 403 Forbidden: Role Lacks Base Permission"]
    F3 -->|Yes| F4{"Factor 4: Project Context Required?<br/>Is this a project-scoped resource?"}

    F4 -->|No| AllowGlobal["✅ 200 Allow: Organization-Level Action Allowed"]
    F4 -->|Yes| F5{"Factor 5: Project Membership<br/>Is user a member of this Project?"}

    F5 -->|No| CheckHierarchy{"Factor 6: Manager Tree<br/>Is any team member reporting to user via managerId?"}
    CheckHierarchy -->|Yes| AllowHierarchy["✅ 200 Allow: Manager Escalation View"]
    CheckHierarchy -->|No| DenyNoMember["❌ 403 Forbidden: Not a Project Member"]

    F5 -->|Yes| F7{"Factor 7: Resource Ownership or Assignment<br/>Is user assigned to this Section, Screen or Task?"}

    F7 -->|No| DenyScope["❌ 403 Forbidden: Resource Scoped to Another Member"]
    F7 -->|Yes| F8{"Factor 8: Resource Lifecycle State<br/>Is resource LOCKED or PUBLISHED?"}

    F8 -->|Locked - Needs EditRequest| DenyLocked["❌ 423 Locked: Document is Published. Submit EditRequest."]
    F8 -->|Active or Open| AllowAction["✅ 200 Allow: Mutation Permitted"]
```
