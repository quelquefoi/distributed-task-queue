# FSE Part A

## Architecture Overview

```
app.br.tsaochun.com (HTTPS)
└── Layer 1 LB
├── Backend 1: VM Instance Group (Node.js / Express)
│ ├── instance-1
│ └── instance-2
└── Backend 2: static.br.tsaochun.com → GCS Bucket (image / script)
failover.br.tsaochun.com (HTTPS)
└── Layer 2 LB
└── GCS Bucket (failover page)
```

## Components

### Web App

- Runtime: Node.js + Express (TypeScript)
- Each instance displays its own hostname to demonstrate load balancing
- Endpoints: `GET /` (main page), `GET /health` (health check)
- Auto-starts on system boot via systemd

### Load Balancer

- **Layer 1** (`app.br.tsaochun.com`): HTTPS load balancer with two backends — VM instance group (uses `/health` for health checks) and static assets GCS bucket
- **Layer 2** (`failover.br.tsaochun.com`): HTTPS load balancer backed by a GCS bucket, serves the failover page when all VM instances are unhealthy

### SSL

- Google-managed SSL certificates on all three domains:
  - `app.br.tsaochun.com`
  - `failover.br.tsaochun.com`
  - `static.br.tsaochun.com`

### Failover Page

- Hosted on GCS bucket
- Served via `failover.br.tsaochun.com` when the VM instance group is down

### Static Assets

- Hosted on a separate GCS bucket at `static.br.tsaochun.com`
- Proper `Cache-Control` and `X-*` headers configured
- See [explanation](./static/explaination.txt) for why a separate subdomain is used

### Security

- All domains enforce HTTPS (HTTP redirects to HTTPS at load balancer level)
- HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Content-Security-Policy` applied on all domains via GCP load balancer response headers
- App server additionally sets the same security headers at the application level

### IAM

- An additional GCP account is provisioned with the following roles:
  - `Compute Instance Admin (v1)` — full access to compute instances
  - `Compute Viewer` — read-only access to load balancer settings
  - `DNS Reader` — read-only access to DNS settings
  - `Storage Object Viewer` + `Storage Bucket Viewer (Beta)` — read-only access to GCS buckets
- The service account key is excluded from this repository for security reasons and will be provided separately via email.

## Repository Structure

```
.
├── app/
│   ├── views/
│   │   └── index.html        # Main page template
│   └── server.ts             # Express app
├── failover/
│   └── index.html            # Failover page (hosted on GCS bucket)
├── static/
│   ├── hi.js
│   ├── heart.svg
│   └── explaination.txt      # Explanation for static subdomain
├── iam/                      # Service account key (excluded from repo, provided via email)
├── .gitignore
├── package.json
├── tsconfig.json
└── README.md
```
