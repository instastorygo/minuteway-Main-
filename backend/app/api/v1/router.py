from fastapi import APIRouter

from app.api.v1 import (
    admin,
    auth,
    commerce_public,
    developer,
    enquiries,
    external_orders,
    integrations_api,
    public,
    requirements,
    seller_apps,
    seller_commerce,
    seller_core,
    seller_enquiries,
    seller_trust,
    seller_website,
    trust_public,
    uploads,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(commerce_public.router)
api_router.include_router(external_orders.router)
api_router.include_router(public.router)
api_router.include_router(enquiries.router)
api_router.include_router(requirements.router)
api_router.include_router(seller_core.router)
api_router.include_router(seller_apps.router)
api_router.include_router(seller_commerce.router)
api_router.include_router(seller_enquiries.router)
api_router.include_router(seller_trust.router)
api_router.include_router(seller_website.router)
api_router.include_router(trust_public.router)
api_router.include_router(developer.router)
api_router.include_router(admin.router)
api_router.include_router(integrations_api.router)
api_router.include_router(uploads.router)
