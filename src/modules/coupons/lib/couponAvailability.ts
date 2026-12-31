/**
 * The backend switched coupons off for now: `POST /api/Coupons` returns 400, while
 * list, view, edit, delete and toggle still work (sell price guide §5, ADR-0041).
 * Still paused in the backend docs on 2026-12-31 (`Coupon.TemporarilyUnavailable`).
 * Set to `true` once the backend accepts new coupons again; nothing else changes.
 */
export const IS_COUPON_CREATION_AVAILABLE: boolean = false;
