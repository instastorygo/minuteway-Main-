from sqlalchemy.orm import Session

from app.models import Product, Report, Seller, User
from app.services import audit
from app.services.notifications import notify_admins

PRODUCT_REPORT_THRESHOLD = 3
SELLER_REPORT_THRESHOLD = 5


def evaluate_report_target(db: Session, report: Report) -> str:
    """Apply deterministic enforcement and return a short action description."""
    if report.target_type == "product":
        product = db.get(Product, report.target_id)
        if not product:
            return "target_missing"
        open_reports = (
            db.query(Report)
            .filter(
                Report.target_type == "product",
                Report.target_id == report.target_id,
                Report.status == "open",
            )
            .count()
        )
        if open_reports >= PRODUCT_REPORT_THRESHOLD and product.status == "active":
            product.status = "under_review"
            audit.record(
                db,
                None,
                "product.auto_under_review",
                "product",
                product.id,
                {"open_reports": open_reports},
            )
            notify_admins(
                db,
                "moderation.product_flagged",
                "Product flagged for review",
                f"{product.name} has {open_reports} open reports.",
                f"/admin/moderation?product={product.id}",
            )
            return "product_under_review"
        return "product_reports_recorded"

    seller = db.get(Seller, report.target_id)
    if not seller:
        return "target_missing"
    open_reports = (
        db.query(Report)
        .filter(
            Report.target_type == "seller",
            Report.target_id == report.target_id,
            Report.status == "open",
        )
        .count()
    )
    if open_reports >= SELLER_REPORT_THRESHOLD and seller.status == "active":
        seller.status = "suspended"
        audit.record(
            db,
            None,
            "seller.auto_suspended",
            "seller",
            seller.id,
            {"open_reports": open_reports},
        )
        notify_admins(
            db,
            "moderation.seller_suspended",
            "Seller auto-suspended",
            f"{seller.business_name} reached {open_reports} open reports.",
            f"/admin/sellers?seller={seller.id}",
        )
        return "seller_suspended"
    return "seller_reports_recorded"
