"""Calcolo delle date delle voci ricorrenti."""
from calendar import monthrange
from datetime import date, timedelta

STEP_DAYS = {"daily": 1, "weekly": 7, "biweekly": 14}
STEP_MONTHS = {"monthly": 1, "bimonthly": 2, "quarterly": 3, "halfyearly": 6, "yearly": 12}


def add_months(start: date, months: int) -> date:
    """Stesso giorno N mesi dopo; il 31 diventa l'ultimo giorno nei mesi più corti."""
    y, m = divmod(start.year * 12 + start.month - 1 + months, 12)
    return date(y, m + 1, min(start.day, monthrange(y, m + 1)[1]))


def occurrences(start: date, recur: str, until: date | None, a: date, b: date) -> list[date]:
    """Date della voce comprese tra a e b (estremi inclusi)."""
    if until:
        b = min(b, until)
    if recur == "none":
        return [start] if a <= start <= b else []
    out = []
    if recur in STEP_DAYS:
        step = STEP_DAYS[recur]
        n = max(0, -(-(a - start).days // step))
        d = start + timedelta(days=n * step)
        while d <= b:
            out.append(d)
            d += timedelta(days=step)
        return out
    step = STEP_MONTHS[recur]
    gap = (a.year - start.year) * 12 + a.month - start.month
    n = max(0, gap // step)
    while (d := add_months(start, n * step)) <= b:
        if d >= a:
            out.append(d)
        n += 1
    return out
