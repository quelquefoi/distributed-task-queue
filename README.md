# FSE Part B

## Architecture Overview

```
app.br.tsaochun.com (HTTPS)
└── Global External HTTPS Load Balancer
    └── Backend Service
        ├── GKE: block-river-asia (asia-east1) ──┐
        └── GKE: block-river-us1 (us-central1) ──┤
                                                 │
                                                 ├── Cloud SQL HA (asia-east1)
                                                 └── Memorystore Redis Cluster (asia-east1)
Failover (when all GKE backends are unhealthy):
└── Cloud DNS primary-backup routing policy
    └── Failover LB → GCS Bucket (static failover page)
```

---

## Q1: Can you full-stack?

### Form and Task Submission

The frontend (`public/index.html`) is a single-page Vue.js app (loaded via CDN, no build step required). It contains:

- A textarea form that accepts free-text input and submits it as the argument of an async task via `POST /tasks`
- A table that displays the status of recent tasks, polled from Redis cache every 2 seconds via `GET /tasks`
- Each row shows: task index, created time, status (`pending` / `processing` / `completed` / `failed`), input, handled time, and result

### Task Queue and Background Worker

- Queue: BullMQ backed by Redis
- On `POST /tasks`: a task record is created in PostgreSQL and Redis, then a job is enqueued to BullMQ
- A background worker (`worker.ts`) runs in the same process as the web server and consumes jobs from the queue
- The worker simulates async processing with a random delay (1–2 seconds), then randomly resolves the job as `completed` (90%) or `failed` (10%)

### PostgreSQL — All Handled Tasks

- Every task is written to PostgreSQL at creation time with status `pending`
- The worker updates the record to `completed` or `failed` upon completion
- Schema managed via Prisma ORM with migration history in `prisma/migrations/`

### Redis Cache — Latest 50 Tasks

- Each task is stored as a Redis hash (`{task}:<id>`) with a 24-hour TTL
- Task IDs are tracked in a sorted set (`{task}:recent`) ordered by creation timestamp
- `ZREMRANGEBYRANK` keeps only the latest 50 entries after each insert
- `GET /tasks` reads from this cache — no PostgreSQL query on the read path

### Bonus: Docker and docker-compose

The entire environment is containerized:

| Service   | Description                                   |
| --------- | --------------------------------------------- |
| `db`      | PostgreSQL 16 (official image)                |
| `redis`   | Redis 7 (official image)                      |
| `migrate` | Runs `prisma migrate deploy` once, then exits |
| `app`     | Node.js app + worker                          |

`app` depends on `migrate` with `condition: service_completed_successfully`, ensuring the database schema is applied before the app starts. Persistent data is stored in named Docker volumes (`postgres_data`, `redis_data`).

To run locally:

```bash
docker-compose up --build
```

---

## Q2: Scale out, not scale up

### Two Kubernetes Clusters in Different Regions

| Cluster            | Region      | Location |
| ------------------ | ----------- | -------- |
| `block-river-asia` | asia-east1  | Taiwan   |
| `block-river-us1`  | us-central1 | US       |

Both clusters run the same application image pulled from GCP Artifact Registry. K8s definition files are saved in the `k8s/` directory:

- `k8s/app.yaml` — Deployment and Service for the web app (applied to both clusters)
- `k8s/migrate.yaml` — One-off Job to run database migrations (applied to `block-river-asia` only, as both clusters share the same Cloud SQL instance)

### Geo-routing — Clients Routed to Nearest Endpoint

GCP's Global External HTTPS Load Balancer uses **anycast** — both GKE backends share a single global IP address. GCP's network automatically routes each client's request to the geographically nearest healthy backend with no additional DNS configuration required.

### Failover — One Endpoint Offline

The global LB runs health checks against `GET /health` on each pod. When one cluster becomes unhealthy, the LB stops sending traffic to it and all requests are served by the remaining cluster. Clients experience no interruption.

### Failover — All Endpoints Offline

Cloud DNS primary-backup routing policy is bound to a GCP health check
that probes the global LB:

- Primary: Global LB IP → GKE clusters
- Backup: failover LB IP → GCS bucket (static failover page)

When the health check fails (all backends unhealthy), DNS automatically returns the backup IP for `app.br.tsaochun.com`.

### Why Scale Out, Not Scale Up

Scaling out (horizontal) means adding more instances. Scaling up (vertical) means replacing an instance with a larger one.

For this service, scaling out is preferred for the following reasons:

- **No single point of failure** — multiple instances mean one failure does not take down the service. A scaled-up single instance is still a single point of failure.
- **No downtime to scale** — Kubernetes rolling updates add or remove pods with zero service interruption. Vertical scaling requires restarting the instance.
- **Cost efficiency** — smaller instances cost less per resource unit. You scale out when traffic rises and back in when it drops, paying only for what you use.
- **Stateless design** — the Express app holds no local state (all state is in Redis and PostgreSQL), making it safe to run any number of replicas simultaneously without coordination.
- **No hard ceiling** — the largest machine type sets a fixed limit on vertical scaling. Horizontal scaling can continue by adding nodes to the cluster.

### Bonus: Redis in Cluster Configuration

Redis is provisioned as **GCP Memorystore for Redis Cluster** (not a standalone instance):

- Version: 7.0
- Shards: 3, with 1 replica per shard (total 6 nodes)
- Total memory: 4.2 GB (3.36 GB writable)
- Node type: `redis-shared-core-nano`
- Connected via **Private Service Connect (PSC)** — no public IP exposure

With 3 shards, data is distributed across shards for horizontal read/write throughput. Each shard has 1 replica, providing automatic failover if a primary node goes down — the replica is promoted without manual intervention.

The application connects using `ioredis.Cluster` (enabled via `REDIS_CLUSTER=true` environment variable). All Redis keys use hash tags (`{task}`, `{bull}`) to ensure related keys are routed to the same slot and BullMQ operates correctly in cluster mode.

Both GKE clusters (asia-east1 and us-central1) connect to the same Redis Cluster instance over GCP's global VPC internal network.

### Bonus: PostgreSQL High Availability

Cloud SQL is configured with **Regional High Availability**:

- Version: PostgreSQL 18
- Machine: `db-f1-micro` (1 vCPU, 628 MB RAM)
- Storage: 10 GB HDD
- Availability: **Multi-zone (High Availability)** — a standby instance is maintained in a different zone. If the primary zone fails, Cloud SQL automatically promotes the standby with no manual intervention required.
- Connected via **Private Service Access (PSA)** — accessible only within the VPC
- Automatic daily backups with **point-in-time recovery (PITR)** enabled

Connection requires `sslmode=no-verify` — Cloud SQL enforces SSL by default
on private IP, even within the VPC. Full certificate verification
(`verify-full`) is the production-grade choice but out of scope here.

This eliminates PostgreSQL as a single point of failure at the zone level.

---

## CI/CD

Automated via Bitbucket Pipelines on push to `main`:

1. **CI** — Runs unit tests with Jest
2. **CD — Build** — Builds Docker image and pushes to GCP Artifact Registry (`asia-east1-docker.pkg.dev`)
3. **CD — Deploy**:
   - `block-river-asia`: applies migration Job → waits for completion → deletes Job → applies Deployment → rolling restart → waits for rollout
   - `block-river-us1`: applies Deployment → rolling restart → waits for rollout
   - Syncs `failover/` and `static/` to GCS buckets

Database credentials are generated at deploy time from Bitbucket secret variables and applied as a Kubernetes Secret — not stored in the repository.

---

## Repository Structure

```
.
├── app/
│   ├── src/
│   │   ├── config/
│   │   │   ├── db.ts               # Prisma client (PostgreSQL)
│   │   │   ├── queue.ts            # BullMQ queue + Redis connection
│   │   │   └── redis.ts            # ioredis client (supports cluster mode)
│   │   ├── routes/
│   │   │   └── tasks.ts            # GET /tasks, POST /tasks
│   │   ├── services/
│   │   │   └── taskService.ts      # Task creation and Redis cache logic
│   │   ├── types/
│   │   │   └── task.ts             # Task type definition
│   │   ├── app.ts                  # Express app setup
│   │   ├── server.ts               # Entry point + worker bootstrap
│   │   ├── server.test.ts          # Jest unit tests
│   │   └── worker.ts               # BullMQ worker
│   ├── prisma/
│   │   ├── schema.prisma           # Database schema
│   │   └── migrations/             # Migration history
│   ├── public/
│   │   └── index.html              # Frontend (Vue.js CDN)
│   ├── Dockerfile
│   └── package.json
├── k8s/
│   ├── app.yaml                    # Deployment + Service (both clusters)
│   └── migrate.yaml                # One-off migration Job (asia cluster only)
├── failover/
│   └── index.html                  # Failover page (hosted on GCS bucket)
├── static/
│   ├── hi.js
│   ├── heart.svg
│   └── explaination.txt
├── docker-compose.yml
├── bitbucket-pipelines.yml
├── .gitignore
└── README.md
```
