# Deployment Guide

## 1. Production Prerequisites

- Docker and Docker Compose;
- MySQL 8.4 or a managed MySQL-compatible database;
- a TLS reverse proxy or load balancer;
- strong unique JWT secrets;
- DNS and CORS configuration;
- encrypted backup storage;
- log collection and monitoring.

## 2. Environment

Set values for:

- `MYSQL_PASSWORD`
- `MYSQL_ROOT_PASSWORD`
- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`
- `CORS_ORIGIN`

Do not use the example passwords in production.

## 3. Build and Start

```powershell
docker compose build
docker compose up -d
```

Migrations must be applied with a controlled migration job before traffic:

```powershell
docker compose run --rm backend npm.cmd run prisma:deploy --workspace=backend
```

The container command above assumes `npm.cmd` is available in the Windows host only. In Linux containers use `npm run prisma:deploy --workspace=backend`.

## 4. Health Checks

- liveness: `/api/v1/health`
- readiness: `/api/v1/ready`

Do not route traffic until readiness succeeds.

## 5. TLS and Reverse Proxy

Terminate TLS at the external proxy. Forward `X-Forwarded-Proto`, `X-Forwarded-For`, and host headers. Restrict CORS to the frontend origin.

## 6. Database Migration Procedure

1. back up the database;
2. run migrations in one controlled process;
3. verify migration status;
4. start or update backend instances;
5. verify readiness;
6. run smoke tests;
7. keep the previous deployment available for rollback.

Prisma migrations must be backward-compatible where possible.

## 7. Backup Strategy

- full database backup daily;
- point-in-time recovery if supported;
- backup retention at least 30 days;
- encrypted off-site copies;
- quarterly restore drills;
- object-storage backups for uploaded documents.

Before deleting tenant data, apply the documented retention and anonymization policy.

## 8. Monitoring

Monitor:

- API availability;
- readiness failures;
- HTTP 5xx rate;
- database connection failures;
- migration status;
- authentication failures;
- payment and order mutation failures;
- disk and memory usage;
- backup freshness.

Structured logs include correlation IDs and redact credentials.

## 9. Error Tracking

Production should send exception events to an approved provider. Configure an adapter only after provider and data-retention decisions are approved. The provider must exclude passwords, payment secrets, and personal data.

## 10. Rollback

1. stop new traffic;
2. restore application images;
3. run forward repair migrations only if rollback is impossible;
4. restore database from the latest verified backup;
5. verify tenant isolation and payment integrity;
6. communicate impact through the operational channel.
