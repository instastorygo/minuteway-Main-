# MinuteWay

**Discover. Connect. Trust.**

MinuteWay is a greenfield, full-stack **B2B + B2C discovery and commerce platform**. Buyers find local shops, wholesalers, manufacturers and artisans, build a basket across multiple sellers, and send one structured enquiry. When a seller enables orders on their MinuteWay website, buyers can also check out there, and sellers fulfil and track the order. Sellers keep control of the quotation, payment and fulfilment.

This repository is a clean rebuild. It does **not** reuse the previous MinuteWay frontend, backend, database schema or demo data.

---

## What MinuteWay is — and is not

**Is**

- A discovery layer for products, catalogues, shops, wholesalers, manufacturers, distributors, artisans and service providers.
- A structured B2B/B2C enquiry system with per-seller splitting, idempotency and a canonical record.
- An enquiry lifecycle: delivered, viewed, contacted, quotation sent, negotiation, converted externally, closed or cancelled.
- Seller-website commerce: product stock, guest checkout, COD or manual payment, order status, courier tracking and an enquiry-to-order handoff.
- A seller workspace: catalogue, enquiry inbox, quotations, orders, inventory, verification, optional MinuteWay website, website sync, API keys, webhooks, WhatsApp handoff and apps.
- A developer marketplace foundation with reviewed apps, scoped permissions, OAuth clients and webhooks.
- An admin console for verification, reports, listing moderation, categories, enquiries, integrations and audit.

**Is not**

- A marketplace payment processor, escrow service or merchant of record. Orders and payment happen on the seller's own website.
- A guarantee of any transaction completed outside MinuteWay.
- A WhatsApp clone. WhatsApp is a **handoff channel**, not the system of record.
- A fake integration demo. Website connections, API keys and webhook delivery records are real persisted objects.

> MinuteWay owns discovery, the enquiry record, and the seller-website storefront. The seller owns the order, where money is captured, and fulfilment.

---

## Architecture

```
┌──────────────────────────────┐        ┌────────────────────────────────────┐
│ React + Vite + TypeScript    │        │ FastAPI + SQLAlchemy 2              │
│ Customer / Seller / Admin /  │  HTTP  │ Auth · Enquiries · Catalogues       │
│ Developer experiences        │◄──────►│ Trust · Apps · Webhooks · Audit     │
└──────────────────────────────┘        └──────────────┬─────────────────────┘
                                                       │
                       ┌───────────────────────────────┼─────────────────────────────┐
                       │                               │                             │
              ┌────────▼────────┐            ┌─────────▼─────────┐          ┌────────▼────────┐
              │ PostgreSQL      │            │ Redis (optional)  │          │ S3 / local disk │
              │ SQLite in dev   │            │ notifications     │          │ uploads         │
              └─────────────────┘            │ webhook queue     │          └─────────────────┘
                                             └───────────────────┘
```

### Backend

- **FastAPI** with versioned `/api/v1` routes.
- **SQLAlchemy 2** models, **Alembic** migrations.
- **SQLite** for zero-setup development, **PostgreSQL** for production.
- **Argon2** password hashing, JWT in an HttpOnly cookie, CSRF double-submit token.
- Role-aware dependencies: `customer`, `seller`, `developer`, `admin`.
- Rate limiting for auth and enquiry endpoints.
- Upload validation and size limits; local disk by default, S3 adapter hooks available.
- Notification queue: in-process by default, Redis/RQ ready.
- Webhook delivery records with HMAC-SHA256 signing contract.

### Frontend

- **React 18 + TypeScript + Vite**.
- Separate experiences for public discovery, customer account, seller workspace, admin console and developer workspace.
- Design system built on deep navy, teal, warm white, light grey and amber; responsive layouts; accessible forms and states.
- Basket persists locally and groups items by seller before checkout.
- No UI component library dependency; the design system lives in `src/styles.css`.

---

## Feature map

### Customer

- Home with categories, featured products, verified sellers and network stats.
- Product discovery and a separate business directory for shops, suppliers and manufacturers.
- Search and discovery with category, city, price, product type, business type, verified-only and sort filters.
- Product detail with variants, MOQ, indicative retail/wholesale price, seller trust and report flow.
- Seller profile with business type, catalogues, products, response history, WhatsApp handoff and a link to the seller's website when published.
- Browsable catalogue pages with the seller's ordered product selection.
- Multi-seller enquiry basket. One checkout creates **one enquiry per seller** under a shared submission ID.
- B2B and B2C enquiry types, business requirements, company and GSTIN fields.
- Idempotent submission key, so a refresh or retry does not duplicate enquiries.
- Customer account: enquiry list, detail, lifecycle timeline, quotation, message thread, cancellation, WhatsApp handoff, order history and a link to the seller's website.
- Seller-website cart, guest checkout, public order tracking page and enquiry-to-checkout handoff.
- Saved products and saved businesses with inline removal.
- App marketplace discovery.

### Seller

- Onboarding and public business profile.
- Product CRUD with variants, MOQ, retail/wholesale pricing, stock status and images.
- Catalogue management with ordered product membership.
- Enquiry inbox scoped to the seller only. Track delivered, viewed, contacted, negotiation, converted, closed and spam.
- Quotation builder with tax, shipping, validity and line items.
- Two-way message thread per enquiry and full activity history.
- WhatsApp click-to-chat handoff or Cloud API readiness, with an explicit "handoff, not delivery" contract.
- Verification submission with GSTIN/PAN and proof uploads.
- Website Studio: create a free MinuteWay storefront (`/site/:slug`) or connect an existing website URL. Edit branding, homepage, SEO, contact details, publish/unpublish and preview before publishing. Toggle website orders on or off.
- Orders: filter, confirm, pack, ship, deliver, cancel or return. Record courier, tracking number, tracking URL, payment status and internal notes.
- Inventory: enable stock tracking per product, set quantity, quick-adjust stock and inspect movement history.
- Integrations: website connections, product sync, website leads, revocable API keys (shown once), signed webhooks and delivery records.
- API-key-authenticated endpoints to upsert products by external ID and ingest website leads idempotently.
- Installed apps are visible from Website Studio, with a direct route to the app marketplace.
- App installation with explicit scopes.
- Analytics: product counts, enquiry volume, response rate and top products.

### Developer

- Enable developer access.
- Create and edit apps as drafts.
- Submit apps for review with explicit permission scopes.
- Approved apps can create OAuth clients (client ID and secret shown once).
- Installation counts and seller installation list.

### Admin

- Platform stats and moderation queues.
- Seller directory with suspend/reactivate, plan and sponsorship controls.
- Verification queue with approve/reject and reason.
- Reports queue with resolve/dismiss.
- Listing moderation with approve/remove and sponsorship.
- Category management with activation, ordering and slugs.
- Enquiry monitoring across the full lifecycle.
- Integration monitoring for sync status, mapped products and leads.
- App review: approve, reject, suspend.
- Audit log of moderation and account actions.

---

## Trust and safety model

- **Verification** confirms business identity only. It is not a payment guarantee.
- **Reports**: three open product reports automatically move a listing to `under_review`; five open seller reports auto-suspend the shop.
- **Moderation** is explicit: an admin can restore or remove a listing with a recorded reason.
- **Audit log** captures actor, action, target, metadata, IP and timestamp.
- **Seller isolation** is enforced at query level: a seller can only read or mutate their own products, enquiries, catalogues and integrations. Cross-tenant enquiry access returns 404.
- **Category integrity** is enforced by admin-only CRUD; deactivation hides a category without breaking existing product links.
- **Integration safety** uses hashed API keys, `X-API-Key` auth, per-seller scoping and idempotent external IDs.
- **No marketplace payment risk**: MinuteWay never collects card data or holds funds. Seller-website orders use COD or manual payment confirmation in this build.

---

## Quick start (local)

### Prerequisites

- Python 3.12+
- Node.js 20+
- npm 10+

### 1. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
alembic upgrade head
python -m scripts.seed_demo
uvicorn app.main:app --reload --port 8000
```

API docs: <http://localhost:8000/docs>

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

App: <http://localhost:5173>

Vite proxies `/api` and `/uploads` to `http://localhost:8000`.

### Demo accounts

All demo passwords are `MinuteWay123!` unless `DEMO_PASSWORD` is set.

| Role | Email |
| --- | --- |
| Admin | `admin@minuteway.dev` |
| Buyer | `buyer@minuteway.dev` |
| Seller | `weave@minuteway.dev` |
| Seller | `clay@minuteway.dev` |
| Seller | `pack@minuteway.dev` |
| Seller | `retail@minuteway.dev` |
| Developer | `dev@minuteway.dev` |

Demo data includes fifteen categories, eight products, variants, SVG product images, a published catalogue, verified sellers, one pending verification, two published seller websites and an approved reference app. Sellers span retail, wholesale, manufacturer and artisan business types.

---

## Docker Compose

```bash
cp backend/.env.example backend/.env
docker compose up --build
```

- Frontend: <http://localhost:8080>
- API: <http://localhost:8000>
- PostgreSQL: internal `db:5432`

Set `SEED_DEMO=true` in `backend/.env` to seed demo data on first boot. The backend entrypoint runs `alembic upgrade head` before starting.

---

## Tests

### Backend

```bash
cd backend
source .venv/bin/activate
pytest
```

Covered flows:

- registration, login, session, CSRF, password change
- seller product CRUD, catalogue visibility and stable slugs, tenant isolation
- public search filters, nearby discovery, featured and stats
- business-directory filters by category and seller type
- multi-seller enquiry split, idempotency, seller inbox isolation and cross-tenant 404
- B2B/B2C enquiry types, lifecycle transitions and activity history
- quotation, messages, WhatsApp connection and handoff, cancellation
- verification approval, report-driven moderation, admin restore
- admin category management and discovery filtering
- API-key product sync and lead ingestion idempotency
- app review, install scope enforcement, audit log
- admin stats, plan/sponsorship and seller suspension
- seller website draft/publish/unpublish, public visibility, external mode, slug uniqueness and tenant isolation
- published website links in customer enquiry detail and seller profile

### Frontend

```bash
cd frontend
npm test
npm run build
```

The frontend test covers basket grouping by seller and subtotal calculation. The production build runs `tsc --noEmit` first.

---

## API surface (summary)

| Area | Routes |
| --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `PATCH /auth/me`, `POST /auth/change-password` |
| Public discovery | `GET /products`, `GET /products/{id}`, `GET /sellers`, `GET /sellers/{slug}`, `GET /sellers/{slug}/products`, `GET /sellers/{slug}/catalogues`, `GET /categories`, `GET /discovery/nearby`, `GET /discovery/featured`, `GET /discovery/stats` |
| Enquiries | `POST /enquiries`, `GET /enquiries`, `GET /enquiries/{id}`, `POST /enquiries/{id}/cancel`, `POST /enquiries/{id}/messages`, `GET /enquiries/{id}/whatsapp` |
| Integrations API | `POST /integrations/v1/products/sync`, `POST /integrations/v1/leads`, `GET /integrations/v1/me` (all `X-API-Key`) |
| Seller website | `GET/POST/PATCH/DELETE /seller/website`, `GET /seller/website/slug-available`, `POST /seller/website/publish`, `POST /seller/website/unpublish`, `GET /seller/website/preview` |
| Public website | `GET /public/sites/{slug}`, `POST /public/sites/{slug}/orders`, `GET /public/orders/{token}` |
| Seller commerce | `GET/PATCH /seller/inventory`, `GET /seller/inventory/movements`, `GET /seller/orders`, `PATCH /seller/orders/{id}` |
| Customer orders | `GET /account/orders` |
| Saved | `GET/POST/DELETE /account/saved/products`, `GET/POST/DELETE /account/saved/sellers` |
| Reports | `POST /reports` |
| Seller | `POST/GET/PATCH /seller/profile`, product CRUD, variants, images, catalogues, analytics, notifications |
| Seller enquiries | `GET /seller/enquiries`, `GET /seller/enquiries/{id}`, `POST /seller/enquiries/{id}/status`, `POST /seller/enquiries/{id}/quote`, `POST /seller/enquiries/{id}/messages` |
| Seller trust | `GET/POST /seller/verification`, integrations, API keys, webhooks, WhatsApp connection, integration leads, app install/uninstall |
| Developer | `POST /developer/enable`, `GET/POST/PATCH /developer/apps`, submit, OAuth clients, installations |
| Admin | `GET /admin/stats`, users, sellers, plans/sponsorship, verifications, reports, products moderation, categories, enquiries, integrations, apps review, audit logs |
| Uploads | `POST /uploads?folder=products|logos|banners|proofs|apps` |

Full interactive documentation is generated by FastAPI at `/docs`.

---

## Data model (high level)

- `users` — role-aware accounts.
- `sellers` — business profile, seller type, verification state, response stats, plan/sponsorship, WhatsApp and website.
- `seller_websites` — optional one-per-seller storefront: mode, slug, theme, homepage, SEO, contact details, publish state and `accept_orders`.
- `categories` — reference taxonomy.
- `products`, `product_variants`, `product_images` — catalogue.
- `catalogues`, `catalogue_items` — ordered collections.
- `enquiries`, `enquiry_items` — canonical request record with type, buyer type, requirements and price snapshots.
- `enquiry_events` — append-only lifecycle timeline for buyer and seller actions.
- `quotations`, `quotation_items` — seller response.
- `enquiry_messages` — thread.
- `orders`, `order_items`, `order_events` — seller-website orders, line snapshots and fulfilment timeline.
- `inventory_movements` — stock changes with reason, order link and actor.
- `enquiry_handoffs` — single-use, expiring tokens that pre-fill checkout from an enquiry.
- `notifications`, `saved_products`, `saved_sellers`.
- `reports`, `verification_requests`, `audit_logs`.
- `apps`, `app_installations`, `oauth_clients`.
- `api_keys`, `webhook_endpoints`, `webhook_deliveries`.
- `integration_connections`, `integration_product_maps`, `integration_leads`.
- `whatsapp_connections`, `whatsapp_handoffs`.

Money is stored as integer **paise** throughout. The UI formats INR.

---

## Configuration

Backend environment variables are documented in [`backend/.env.example`](backend/.env.example). Important ones:

| Variable | Purpose |
| --- | --- |
| `SECRET_KEY` | JWT signing key. Change in production. |
| `DATABASE_URL` | SQLAlchemy URL. SQLite or PostgreSQL. |
| `CORS_ORIGINS` | Comma-separated frontend origins. |
| `COOKIE_SECURE` | Set `true` behind HTTPS. |
| `UPLOAD_DIR` | Local upload directory. |
| `REDIS_URL` | Optional Redis connection for queue mode. |
| `S3_*` | Optional S3-compatible storage. |
| `SMTP_*` | Optional email delivery. |
| `RATE_LIMIT_ENABLED` | Enable auth/enquiry throttling. |

Frontend environment variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | `/api/v1` | API base URL. Use a full URL if the frontend is hosted separately. |

---

## Security notes

- Passwords use Argon2.
- Sessions use an HttpOnly, SameSite=Lax cookie. Mutating cookie-authenticated requests require the `X-CSRF-Token` header matching the readable CSRF cookie.
- Login and enquiry endpoints are rate limited.
- Uploads are size-checked and content-type checked; use object storage and antivirus scanning in production.
- Seller queries are scoped by `seller_id`; admin routes require the `admin` role.
- Integration API keys are stored as SHA-256 hashes, shown once, and scoped to one seller. `X-API-Key` requests are exempt from browser CSRF because they carry no ambient cookie auth.
- Product sync and lead ingestion are idempotent by `(seller, external_id)`.
- Verification is manual and audit-logged.
- This build deliberately does **not** store payment credentials, card data or bank details. Online gateway collection is not wired; sellers confirm payment manually.

---

## Deliberate boundaries and next steps

This build focuses on the discovery, enquiry, seller, trust, admin and developer-marketplace foundations. The following are intentionally out of scope for this iteration:

- Live gateway payment capture (Razorpay/UPI), escrow, payouts or automated refunds. COD and manual payment confirmation work.
- Automated courier allocation. Courier name, tracking number and URL are recorded manually.
- Full OAuth authorization-code exchange endpoints for third-party apps (client registration is present; token exchange is the next step).
- Live WhatsApp Cloud API message sending. Click-to-chat handoff works today; Cloud API mode records credentials/readiness but does not send messages.
- Automatic WooCommerce/Shopify pull sync. The push API and external-ID mapping are implemented; vendor-specific connectors are the next step.
- Real email/SMS delivery credentials. The notification pipeline is implemented; providers are configuration-driven.
- Marketplace billing for paid apps.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the reasoning behind these boundaries.
