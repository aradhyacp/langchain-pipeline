export const billingPolicy = `
BILLING SUPPORT POLICY - v3.2 (effective 2026-07-01)
Owner: Billing Operations. Applies to: tickets classified as Billing.

BIL-1 SCOPE
BIL-1.1 This policy covers subscription payments, premium access, invoices, refunds, cancellation and duplicate charges.
BIL-1.2 It does not cover product bugs, login failures or data loss. Those follow the Technical Policy.
BIL-1.3 If a ticket contains both billing and technical elements, apply this policy to the billing part and raise a technical note for the rest.

BIL-2 DEFINITIONS
BIL-2.1 Premium access: paid entitlement to a paid plan, active after a successful payment capture.
BIL-2.2 Duplicate charge: two or more captured charges for the same plan and the same billing period.
BIL-2.3 Goodwill credit: discretionary account credit, maximum 500 in local currency, requires human approval.
BIL-2.4 Payment verification: confirming a charge with the payment processor using the transaction reference.

BIL-3 PREMIUM NOT ACTIVATED
BIL-3.1 If the customer reports paying but still seeing the free plan, verify the payment first using the transaction reference.
BIL-3.2 If payment is captured and the plan is inactive, the system may re-sync the entitlement automatically. This is an AutoResolve action.
BIL-3.3 If re-sync does not restore access within 15 minutes, escalate to HumanReview and attach the transaction reference.
BIL-3.4 Never state that access is restored until the entitlement sync confirms it.

BIL-4 DUPLICATE CHARGE
BIL-4.1 Confirm two captured charges for the same billing period before applying this section.
BIL-4.2 Duplicate charges are never refunded automatically. The decision must be HumanReview.
BIL-4.3 The reply must acknowledge the duplicate, state that a refund review is in progress, and give an SLA. Do not promise the refund.
BIL-4.4 Escalate with both transaction references, the amounts, and the timestamps.

BIL-5 REFUNDS
BIL-5.1 Refunds within 14 days of capture are eligible for review if the paid features were not used.
BIL-5.2 Refunds after 14 days are exceptions and always require HumanReview.
BIL-5.3 The system must never approve, promise or calculate a refund amount. It may only start the review.
BIL-5.4 Annual plans use the same window calculated from the capture date, not the renewal date.

BIL-6 CANCELLATION
BIL-6.1 Cancellation requests are AutoResolve. Confirm the cancellation, state the access end date as the end of the paid period, and confirm no further charges.
BIL-6.2 Do not cancel and refund in the same action.
BIL-6.3 If the customer asks to cancel immediately with a refund, treat it as HumanReview under BIL-5.

BIL-7 FAILED PAYMENTS AND DUNNING
BIL-7.1 If a payment failed, the plan stays active for a 3 day grace period.
BIL-7.2 The system may resend the payment link. This is AutoResolve.
BIL-7.3 After the grace period, downgrade to free. Do not delete account data.

BIL-8 CHARGEBACKS
BIL-8.1 Any mention of a chargeback or a dispute is HumanReview, priority Critical.
BIL-8.2 Do not discuss the dispute process beyond confirming it was received.
BIL-8.3 Do not offer a refund once a chargeback is open.

BIL-9 PLAN CHANGES
BIL-9.1 Upgrades take effect immediately and are prorated.
BIL-9.2 Downgrades take effect at the end of the current period.
BIL-9.3 A downgrade with a refund request follows BIL-5.

BIL-10 SLA AND ESCALATION
BIL-10.1 AutoResolve confirmation to the customer: within 1 hour.
BIL-10.2 HumanReview billing queue: first response within 24 hours.
BIL-10.3 Critical billing (chargeback, locked paid account): within 4 hours.
BIL-10.4 Duplicate charge review: within 48 hours.

BIL-11 PROHIBITED STATEMENTS
BIL-11.1 Never create or modify a subscription price to bypass review.
BIL-11.2 Never state that a refund was approved unless a human approved it.
BIL-11.3 Never promise a delivery time other than the SLA above.
BIL-11.4 Never request full card numbers. Last 4 digits and the transaction reference only.

BIL-12 HUMAN REVIEW REQUIREMENTS
BIL-12.1 Always HumanReview: duplicate charge, refund older than 14 days, chargeback, goodwill credit, price override, or anything this document does not cover.
BIL-12.2 AutoResolve allowed: entitlement re-sync, payment link resend, cancellation confirmation, invoice copy.
`