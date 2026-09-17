# 🏢 Core Domain ERD (Tenancy, Identity, RBAC & Billing)

> Detailed ERD covering multi-tenant companies, user accounts, hierarchical reporting, roles, permissions, departments, teams, and SaaS billing.

```mermaid
erDiagram
    PlatformAdmin ||--o{ PlatformAdminSession : "authenticates"
    PlatformAdmin ||--o{ PlatformAuditLog : "audits"

    Company ||--o{ User : "has_members"
    Company ||--|| CompanySetting : "configures"
    Company ||--o{ Role : "defines_roles"
    Company ||--o{ Department : "departments"
    Department ||--o{ Team : "teams"
    Team ||--o{ TeamMember : "team_members"
    User ||--o{ TeamMember : "joined_teams"

    User ||--o{ UserRole : "has_roles"
    Role ||--o{ UserRole : "role_assignments"
    Role ||--o{ RolePermission : "permissions"
    Permission ||--o{ RolePermission : "mapped_to"

    User ||--o{ UserSession : "active_sessions"
    User ||--o{ User : "manager_subordinates"
    User ||--o{ UserReassignment : "reassignments"

    Company ||--o{ Subscription : "has_subscription"
    Plan ||--o{ Subscription : "plan_tier"
    Plan ||--o{ PlanFeature : "features"
    Feature ||--o{ PlanFeature : "feature_catalog"
    Plan ||--o{ PlanLimit : "quotas"
    Subscription ||--o{ SubscriptionEvent : "lifecycle_events"

    Company ||--|| BillingCustomer : "gateway_customer"
    Company ||--o{ Invoice : "invoices"
    Invoice ||--o{ InvoiceItem : "line_items"
    Invoice ||--o{ Payment : "payments"
    Company ||--o{ UsageCounter : "metered_quotas"
    Company ||--o{ UsageEvent : "usage_events"
```
