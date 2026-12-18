# MinuteWay architecture

## Product boundary

MinuteWay is a discovery and business-enquiry system. It is not a payment processor, escrow
provider or merchant of record. Three concerns are kept separate:

1. **Discovery** — where a buyer finds products, catalogues and businesses, filtered by category,
   city, product type and seller type (retail shop, wholesale supplier, manufacturer, distributor,
   artisan or service provider).
2. **Enquiry** — the canonical request: B2B/B2C type, items, quantities, variants, contact details,
   business requirements, delivery intent, price snapshot, status and append-only event timeline.
3. **Fulfilment and money** — owned by the seller. The seller may quote and transact on WhatsApp,
   their own website, a MinuteWay shop or another system.

Hosting a checkout page is not the same as holding money. MinuteWay can own the cart, the checkout
decision and the order record without becoming merchant of record or taking on refund and fraud
liability for the seller's bank account.

## Runtime topology

```
Browser
  ├── React SPA (Vite): public, customer, seller, admin, developer
  ├── /api/v1 ── FastAPI: auth, discovery, enquiries, seller, apps, admin, uploads
  └── /uploads ── local disk or object storage

PostgreSQL / SQLite
Redis (optional)
S3-compatible storage (optional)
SMTP (optional)
```

## Multi-seller enquiry flow

```
Buyer basket: A+B (seller 1), C (seller 2)
        │
POST /api/v1/enquiries  (idempotency_key = stable checkout key)
        ├── validate products and sellers are active
        ├── group items by seller
        ├── snapshot unit price + MOQ per line
        ├── create one Enquiry per seller (delivered_to_seller)
        ├── create EnquiryItems and EnquiryEvents
        ├── notify each seller
        └── emit enquiry.created webhooks
        │
Buyer receives one submission with N enquiries
Seller 1 sees only A+B. Seller 2 sees only C.
```

A seller must never see another seller's items, quantities, buyer notes or pricing. A single
cross-seller order row would leak that data and make seller-scoped permissions fragile. A shared
`submission_id` keeps the buyer's checkout grouped without merging seller data.

### Idempotency

The checkout key is generated once per basket and stored in the browser. Retries, refreshes and
double-clicks reuse it. The unique constraint is `(customer_id, seller_id, idempotency_key)`, so a
retry returns the existing enquiries instead of creating duplicates.

### Price snapshots

`enquiry_items` stores `product_name`, `sku`, `variant`, `unit_price_paise`, `moq` and
`line_total_paise` at submission time. Editing a product later does not rewrite history. The
seller's quotation is a separate record with its own lines, tax, shipping and validity.

## Enquiry lifecycle and quotation flow

```
Buyer submits:        submitted → delivered_to_seller
Seller opens:         viewed (viewed_at set)
Seller responds:      contacted
Seller quotes:        quotation_sent + Quotation record (responded_at set)
Negotiation:          negotiation
Off-platform deal:    converted_externally (converted_at set)
Terminal states:      closed, cancelled, spam
```

Every transition writes an `enquiry_events` row with actor, actor role, from/to status and note.
The customer detail and seller detail both render this timeline. There is no payment step; buyer
and seller agree the transaction outside MinuteWay.

## WhatsApp handoff

WhatsApp is a channel, not the system of record. A seller configures a `whatsapp_connections`
row with an authorised number and either `click_to_chat` or `cloud_api` mode.
`GET /enquiries/{id}/whatsapp` uses that number to create a `whatsapp_handoffs` row, builds a
prefilled message from the enquiry snapshot and returns a wa.me link. A click is recorded
separately. Cloud API mode records readiness but does not send messages in this build. The
enquiry, quotation and messages remain on MinuteWay.

## Optional seller websites

A seller can run a shop on MinuteWay without a website. The website is a separate, optional
`store_websites`-style record:

```
sellers (business, verification, products)
  └── seller_websites (optional, one per seller)
        ├── mode=minuteway → public /site/:slug storefront
        └── mode=external  → link to the seller's existing website
```

Website publishing is independent of the seller profile and product catalogue. A draft is
owner-only. Publishing requires either an external URL (external mode) or at least one active
product plus contact details (MinuteWay mode). Unpublishing returns the public URL to `404`.

The public payload contains only the published website, the public seller card and active
products. It never contains customer data, private products, API keys or app credentials.

Buyers reach the website from the seller profile and from the customer enquiry detail. Every
product on the storefront links back to the MinuteWay product page, so the tracked enquiry and
quotation flow remains the system of record. Installed apps are surfaced in Website Studio as
workflow extensions, not as public scripts.

## Trust and moderation

- **Verification**: GSTIN/PAN/proofs → pending → admin approve/reject with reason. The badge is a
  trust signal, not a transaction guarantee.
- **Reports**: three open product reports move a listing to `under_review`; five open seller
  reports auto-suspend the shop. Admins restore or remove with a recorded reason.
- **Seller isolation**: every seller query filters by `seller_id`; mismatched ownership returns
  `404`. Customer enquiries allow the owner or an admin. Admin routes require the `admin` role.
- **Audit**: every moderation and account decision writes an `audit_logs` row with actor, action,
  target, metadata, IP and timestamp.

## App marketplace foundation

```
Developer creates draft app (name, category, website, scopes)
  → submits for review
  → admin approves / rejects / suspends
  → seller installs approved app (scopes must be a subset of approved scopes)
  → installation row created
```

Approved apps can create OAuth clients. The client secret is hashed at rest and shown once. The next
production step is the authorization-code exchange endpoint and token introspection.

Scopes are explicit: `catalogue:read`, `enquiries:read`, `enquiries:write`, `profile:read`,
`webhooks:manage`. A seller install cannot escalate beyond the app's approved scopes.

## Integrations and webhooks

- Website connections are persisted `integration_connections` rows, not fake toggles.
- API keys are shown once, stored as SHA-256 hashes, scoped to one seller and revocable.
- `POST /integrations/v1/products/sync` upserts canonical products by
  `(seller_id, external_id)` and records `integration_product_maps`.
- `POST /integrations/v1/leads` ingests website leads idempotently by `(seller_id, external_id)`.
- The seller's website remains the checkout system. Sync never creates an order or payment.
- Webhooks persist endpoints, event subscriptions and secrets.
- Every delivery records status, attempts, response code and last error.
- Delivery contract: HMAC-SHA256 over the raw body, with `X-MinuteWay-Event` and
  `X-MinuteWay-Signature` headers.

## Data and money conventions

- Money is integer **paise** everywhere.
- `estimated_total_paise` is indicative and snapshot-based.
- `Quotation.total_paise` is the seller's explicit response.
- No card, bank or payout data is stored in this build.

## Security model

- Argon2 password hashing.
- JWT in an HttpOnly cookie; bearer tokens accepted for API clients and tests.
- CSRF double-submit: readable `mw_csrf` cookie plus `X-CSRF-Token` header on unsafe methods.
- API-key requests use `X-API-Key`, carry no ambient cookie auth and are exempt from CSRF.
- Auth and enquiry endpoints are rate limited.
- Uploads are size- and content-type checked.
- Seller and customer resources are ownership-scoped at query level.
- Admin actions are audit-logged.
- `COOKIE_SECURE=true` behind HTTPS.

## Frontend architecture

- `src/lib/api.ts` — fetch wrapper, CSRF, typed errors.
- `src/lib/auth.tsx` — session context, role and seller profile.
- `src/lib/basket.tsx` — persistent basket, seller grouping, checkout key.
- `src/components/Layout.tsx` — public, seller, admin and developer shells plus guards.
- `src/components/ui.tsx` — status badges, empty states, pagination, stats.
- `src/pages/customer` — discovery, product, seller, basket, account.
- `src/pages/seller` — dashboard, products, enquiries, profile, verification, integrations, apps.
- `src/pages/admin` — dashboard, sellers, verifications, reports, moderation, categories, enquiries, integrations, apps, audit.
- `src/pages/admin` — overview, sellers, verification, reports, moderation, apps, audit.
- `src/pages/developer` — app creation, submission, OAuth client creation.
- `src/styles.css` — design tokens and responsive layout.

## Deliberate non-goals for this iteration

- Payment capture and payouts.
- Courier orchestration.
- OAuth token exchange.
- Production email/SMS credentials.
- Paid app billing.

These are boundaries, not omissions. The data model and API surface leave room for them without
coupling MinuteWay to merchant-of-record risk.
