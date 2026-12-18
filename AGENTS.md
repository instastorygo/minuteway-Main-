# MinuteWay repository guide

## What this repo is

Greenfield MinuteWay: a B2B + B2C discovery and business-enquiry platform.
Two applications:

- `backend/` — FastAPI, SQLAlchemy 2, Alembic, SQLite/PostgreSQL.
- `frontend/` — React 18, TypeScript, Vite.

The platform follows an IndiaMART-style split:

- The **MinuteWay marketplace** is discovery and enquiry only. No cart, checkout or payment.
- A seller's **own website** (`/site/:slug`) may take orders, stock, tracking and returns.
- MinuteWay Store websites are built here. External seller websites use the plugin/handoff path.
- Payment is between buyer and seller on the seller's site. Do not add platform escrow or payouts
  without an explicit product decision. Online gateway collection is currently manual/pending.

## Admin dashboard

- Marketplace metrics are sellers, products, enquiries and moderation queues. Do not show cart,
  order or payment metrics for the marketplace itself.
- Commerce metrics are split: seller website orders/GMV from `orders.source = "website"`, and
  supplier referrals/GMV from `external_checkout_referrals`.
- The admin sellers table shows the seller's published `/site/:slug`, or the external
  `seller.website_url` when the seller has no MinuteWay storefront.

## Commands

### Backend

```bash
cd backend
source .venv/bin/activate
alembic upgrade head
python -m scripts.seed_demo
uvicorn app.main:app --reload --port 8000
pytest
```

### Frontend

```bash
cd frontend
npm install
npm run dev
npm test
npm run build
```

### Full stack

```bash
docker compose up --build
```

## Conventions

- Money is integer **paise**. Format only at the UI boundary.
- Enquiries are split **per seller** at creation. Never expose one seller's items to another seller.
- Enquiry lifecycle is `submitted → delivered_to_seller → viewed → contacted → quotation_sent → negotiation → converted_externally`, with `closed`, `cancelled` and `spam` terminal. Write an `EnquiryEvent` for every transition.
- Seller websites are optional and one-per-seller. Drafts are owner-only; public `/site/:slug` only returns published records with active products.
- Website orders require `seller_websites.accept_orders = true`. Order placement is public and guest-capable; logged-in customers get order history.
- Stock is deducted only for products with `track_inventory = true`. Cancelling or returning an order restores stock and writes an `InventoryMovement`.
- Enquiry handoff tokens are single-use and expire after `HANDOFF_TTL_HOURS`. Handoff pre-fills checkout but never moves payment to MinuteWay.
- Public order tracking uses `orders.public_token`, never the internal order id. Customer notes live in `orders.notes`; seller-only notes live in `orders.internal_notes` and must be blanked in every customer-facing response.
- Sellers upload package-ready photos to `orders.package_photos` (max 8). They are public through the tracking payload and rendered on the tracking page.
- Invoices are generated on demand as printable HTML from `/public/orders/{token}/invoice` and `/seller/orders/{id}/invoice`; they are not stored.
- Product responses include `website_slug`, `website_name` and `seller_whatsapp` so the product-page assistant can offer the seller site, WhatsApp and share link without a second lookup.
- Website checkout locks product rows before checking stock so concurrent orders cannot oversell.
- Website publishing never publishes the shop, and the shop never publishes the website automatically.
- Seller types are canonical: `retail_shop`, `wholesale_supplier`, `manufacturer`, `distributor`, `artisan`, `service_provider`, `online_seller`. Use `canonical_seller_type()` and accept legacy aliases at the API boundary.
- Every seller query must filter by `seller_id`; mismatched ownership returns `404`.
- Slugs are stable. On updates, pass `exclude_id` to `unique_slug` so an unchanged name does not mint a new slug.
- Public catalogue counts and products include only `active` products; seller views include every status.
- Customer enquiry access is owner-or-admin.
- Admin routes require the `admin` role and write an audit log entry.
- Price and product details are snapshotted on `enquiry_items`; do not rewrite history.
- Mutating cookie-authenticated requests require `X-CSRF-Token` matching the `mw_csrf` cookie. Requests with `X-API-Key` are exempt.
- Integration product sync and lead ingestion are idempotent by `(seller_id, external_id)`.
- Seller-website orders carry `website_id`; `GET /seller/website/analytics` reports visits, unique visitors, conversions, cancellations and top products. `GET /seller/website/orders/export` is the CSV sync path, and `GET /seller/orders` accepts `source`, `website_id`, date and `updated_since` filters.
- `SellerWebsite.require_login` gates website checkout for signed-out buyers and defaults to true; migration `site004` enables it for existing MinuteWay websites. Storefront visits are recorded through `POST /public/sites/{slug}/visits` with a local `visitor_id`; signed-in visits also store `user_id`.
- Buyer-facing website auth lives at `/site/:slug/login` and creates/uses a customer account. Seller-facing website admin lives at `/site/:slug/admin`; it uses the normal seller session and shows the same analytics/orders as `/seller/orders?source=website`.
- The marketplace stays enquiry-only: `/discover`, `/basket` and product pages create enquiries, never payments or checkout. Checkout exists only on `/site/:slug/checkout`.
- Buyer and seller roles are separate. Buyer enquiry APIs (`POST/GET /enquiries`, buyer detail/handoff/cancel/message) reject seller accounts with 403. Seller accounts are redirected from buyer marketplace pages (`/`, `/discover`, products, sellers, basket, requirements, saved, orders) to `/seller`. The seller dashboard shows incoming `Buyer enquiries`; enquiries created by a seller account are filtered out of the seller inbox and analytics. A seller who wants to buy must use a separate customer account.
- Seller website logins are separate too. `/site/:slug/login` is the customer login, never advertises a seller login, and rejects seller credentials. Sellers open `/site/:slug/admin` from the seller dashboard `Website` page or the storefront `Seller admin` link. The `Buyer login` setting in `seller/Website.tsx` controls `require_login` (customer login required vs guest checkout). Website checkout, site order history and `/account/orders` are customer-only: seller/admin accounts get 403 from the public order APIs and a 'Use a customer account to buy' screen in the checkout UI.
- Website customers manage name, phone and password at `/site/:slug/account` and `/account/profile`. The site account page also lists that seller's order history with tracking links. `GET /public/sites/{slug}/orders` and `GET /account/orders` include guest orders matched by the signed-in customer's email when `customer_user_id` is null.
- App marketplace installs drive storefront behaviour through `App.extension_slots`: `trust-badge` renders trust signals, `order-verification` adds a handover code, `cod-fee` adds a checkout fee, and `warranty-registry` enables warranty registration. `seed_builtin_apps()` seeds approved builtins at startup; product trust identities are backfilled there too.
- Trust records are append-only ledger entries in `trust_records`; product identities are stable by product id. Public verification lives at `/trust/{record_public_id}`, `/trust/product/{product_public_id}` and `/trust/seller/{seller_slug}`. Warranty registration uses the order's public token and requires an active warranty app.
- Migrations `apps001` adds app metadata, extensions, trust and warranty tables; `merge001` merges that branch with `external001`.
- Categories are admin-managed. Deactivate instead of deleting when products may reference them.
- Uploads are validated for content type and size.
- Keep the design system in `frontend/src/styles.css`; avoid adding a UI framework.
- Prefer small focused modules over large utility files.
- Tests should exercise real code paths, not mocks. The backend suite uses a temporary SQLite DB.

## External supplier checkout

MinuteWay can send a buyer to a supplier's own checkout while keeping the discovery and referral
record in MinuteWay. MinuteWay never captures payment for this flow.

- A buyer clicks **Buy from Supplier** on a product page, or a buy button on `/site/:slug`.
  `POST /public/products/{id}/external-checkout` or `POST /public/sites/{slug}/external-checkout`
  creates an `ExternalCheckoutReferral` with a code like `MW-REF-XXXXXXXXXX`.
- The redirect URL keeps the supplier's existing query string and adds `mw_ref`, `mw_source`,
  `mw_product`, `mw_qty`, `mw_variant` and optional `mw_return`. A return URL ending in
  `/external-orders` becomes `/external-orders/{code}`; other return URLs get `?ref={code}`.
- `ProductOut` exposes `checkout_mode` (`external`, `minuteway` or `enquiry`), `checkout_label`
  and `checkout_available`. Resolution order is: website `checkout_url`, external website URL,
  MinuteWay website orders, seller profile `website_url`, otherwise enquiry-only.
- The buyer sees **Redirected to supplier** until the supplier reports an event. A redirect alone
  is never treated as payment or order confirmation.
- Suppliers post `POST /api/v1/external-orders/events` with `X-API-Key`. When
  `X-MinuteWay-Signature` is present it must equal `HMAC-SHA256(raw_body, api_key)`; set
  `REQUIRE_EXTERNAL_ORDER_SIGNATURE=true` in production to reject unsigned events.
- Events are idempotent by `event_id`, or by supplier order + event + timestamp. Supported events:
  `order_confirmed`, `order_paid`, `payment_received`, `order_shipped`, `order_delivered`,
  `order_cancelled`, `order_failed`, `order_updated`.
- The first accepted event creates a MinuteWay `Order` (`source=external`,
  `payment_method=external`) linked to the referral. Later events update the same order. The
  supplier remains the source of truth for payment and fulfilment.
- `GET /public/external-orders/{code}` is the public tracking payload. It exposes no buyer email,
  phone or address. Buyer order history links to `/external-orders/{code}` when
  `OrderOut.external_referral_code` is present.

## Demo accounts

Password: `MinuteWay123!`

- `admin@minuteway.dev`
- `buyer@minuteway.dev`
- `weave@minuteway.dev`, `clay@minuteway.dev`, `pack@minuteway.dev`, `retail@minuteway.dev`
- `dev@minuteway.dev`

## Environment

Copy `backend/.env.example` to `backend/.env` for local work. Key variables:
`SECRET_KEY`, `DATABASE_URL`, `CORS_ORIGINS`, `COOKIE_SECURE`, `UPLOAD_DIR`,
`RATE_LIMIT_ENABLED`, optional `REDIS_URL`, `S3_*`, `SMTP_*`.

## Known boundaries

- No platform payment capture, escrow or payouts. Seller-website orders support COD and manual
  payment confirmation; live Razorpay/UPI collection is not wired yet. External supplier checkout
  is referral tracking only: MinuteWay does not see or capture the supplier's payment.
- No custom domains or drag-and-drop website builder; MinuteWay websites use `/site/:slug`.
- WhatsApp Cloud API mode records readiness but does not send messages; click-to-chat handoff is live.
- Vendor-specific pull sync (WooCommerce/Shopify) is not implemented; the push API is.
- No OAuth authorization-code token exchange yet; client registration exists.
- Email/SMS providers are configuration-driven, not hard-coded.
- Paid app billing is out of scope.

## Local environment note

If the app returns **Bad Gateway**, Docker has usually stopped. Run `scripts/start.sh` to start the daemon, the compose stack, the keepalive and the watchdog. Compose bind-mounts `./data/pgdata` and `./data/uploads`, so database and uploads survive a daemon restart. If the database is empty, restore demo data with `sudo docker compose exec -T backend python -m scripts.seed_demo` (all demo passwords `MinuteWay123!`).

The sandbox runtime has a 20-minute idle timeout (`OH_RUNTIME_IDLE_TIMEOUT_SECONDS=1200`). `scripts/keepalive.sh` creates a no-op reaction event every 10 minutes to keep the runtime alive; `scripts/watchdog.sh` restarts Docker and compose if they stop. A sandbox reset kills all processes, including these scripts. The `~/.bashrc` and `~/.profile` autostart block runs `scripts/start.sh` on the next shell after a reset. For true 24/7 uptime, deploy the app to external hosting instead of relying on the sandbox.

## Theme

The app uses an IndiaMART-inspired B2B marketplace UI defined in `frontend/src/styles.css`: navy `#143c6b`, orange CTA `#f26522`, dark orange hover `#d9541a`, light orange tint `#fff1e8`, app background `#f4f4f4`, text `#212121`. Buttons and cards are rectangular with small radii, and the public header has a top utility strip, search bar and category bar. New seller websites default to navy/orange; existing seller website themes are stored per website and are not overwritten.
