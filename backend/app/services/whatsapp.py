import re
from urllib.parse import quote

from app.models import Enquiry, EnquiryItem, Seller


def normalise_phone(phone: str) -> str:
    digits = re.sub(r"\D", "", phone or "")
    if len(digits) == 10:
        return "91" + digits
    return digits


def build_enquiry_message(enquiry: Enquiry, seller: Seller, items: list[EnquiryItem]) -> str:
    lines = [
        f"Hello {seller.business_name},",
        f"I found you on MinuteWay and sent enquiry {enquiry.number}.",
        "",
    ]
    for item in items:
        variant = f" ({item.variant})" if item.variant else ""
        lines.append(f"- {item.product_name}{variant} x {item.quantity} {item.unit}")
    if enquiry.message:
        lines.extend(["", enquiry.message])
    lines.extend(
        [
            "",
            "This is an enquiry, not an order. Please confirm price, availability and delivery.",
            f"Ref: {enquiry.number}",
        ]
    )
    return "\n".join(lines)


def build_whatsapp_link(phone: str, message: str) -> str:
    number = normalise_phone(phone)
    if not number:
        return ""
    return f"https://wa.me/{number}?text={quote(message)}"
