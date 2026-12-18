from datetime import timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import Enquiry, Seller


def recompute_seller_stats(db: Session, seller: Seller) -> None:
    base = db.query(Enquiry).filter(Enquiry.seller_id == seller.id, Enquiry.status != "spam")
    total = base.count()
    responded = base.filter(Enquiry.responded_at.isnot(None)).count()
    seller.total_enquiries = total
    seller.response_rate = round((responded / total) * 100, 1) if total else 0.0

    rows = base.filter(Enquiry.responded_at.isnot(None)).all()
    if rows:
        minutes = []
        for row in rows:
            if row.responded_at and row.created_at:
                created = row.created_at
                responded_at = row.responded_at
                if created.tzinfo is None:
                    created = created.replace(tzinfo=timezone.utc)
                if responded_at.tzinfo is None:
                    responded_at = responded_at.replace(tzinfo=timezone.utc)
                minutes.append(max(0.0, (responded_at - created).total_seconds() / 60))
        seller.avg_response_minutes = round(sum(minutes) / len(minutes), 1) if minutes else 0.0
    else:
        seller.avg_response_minutes = 0.0
