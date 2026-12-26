-- CreateTable
CREATE TABLE "sprint_capacity" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "sprintId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "availableMinutes" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sprint_capacity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_client_resources" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "clientId" UUID NOT NULL,
    "fileId" UUID NOT NULL,
    "sharedById" UUID NOT NULL,
    "label" VARCHAR(160) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_client_resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_client_meetings" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "clientId" UUID NOT NULL,
    "createdById" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "agenda" VARCHAR(2000) NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "joinUrl" VARCHAR(1000),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "project_client_meetings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sprint_capacity_member_key" ON "sprint_capacity"("companyId", "projectId", "sprintId", "userId");

-- CreateIndex
CREATE INDEX "client_resource_scope_idx" ON "project_client_resources"("companyId", "projectId", "clientId", "revokedAt");

-- CreateIndex
CREATE INDEX "client_meeting_scope_idx" ON "project_client_meetings"("companyId", "projectId", "clientId", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "clients_tenant_identity_key" ON "clients"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "files_tenant_identity_key" ON "file_assets"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "sprints_tenant_project_identity_key" ON "project_sprints"("companyId", "projectId", "id");

-- AddForeignKey
ALTER TABLE "sprint_capacity" ADD CONSTRAINT "sprint_capacity_companyId_projectId_sprintId_fkey" FOREIGN KEY ("companyId", "projectId", "sprintId") REFERENCES "project_sprints"("companyId", "projectId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sprint_capacity" ADD CONSTRAINT "sprint_capacity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_client_resources" ADD CONSTRAINT "project_client_resources_companyId_projectId_fkey" FOREIGN KEY ("companyId", "projectId") REFERENCES "projects"("companyId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_client_resources" ADD CONSTRAINT "project_client_resources_companyId_clientId_fkey" FOREIGN KEY ("companyId", "clientId") REFERENCES "clients"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_client_resources" ADD CONSTRAINT "project_client_resources_companyId_fileId_fkey" FOREIGN KEY ("companyId", "fileId") REFERENCES "file_assets"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_client_meetings" ADD CONSTRAINT "project_client_meetings_companyId_projectId_fkey" FOREIGN KEY ("companyId", "projectId") REFERENCES "projects"("companyId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_client_meetings" ADD CONSTRAINT "project_client_meetings_companyId_clientId_fkey" FOREIGN KEY ("companyId", "clientId") REFERENCES "clients"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "sprint_capacity" ADD CONSTRAINT "sprint_capacity_minutes_range" CHECK ("availableMinutes" BETWEEN 0 AND 43200);
ALTER TABLE "project_client_meetings" ADD CONSTRAINT "client_meeting_positive_interval" CHECK ("endsAt" > "startsAt" AND "endsAt" - "startsAt" <= interval '24 hours');
CREATE UNIQUE INDEX "client_resource_active_share" ON "project_client_resources"("companyId","projectId","clientId","fileId") WHERE "revokedAt" IS NULL;
