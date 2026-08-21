export const technicalPolicy = `
TECHNICAL SUPPORT POLICY - v2.4 (effective 2026-06-15)
Owner: Platform Support. Applies to: tickets classified as Technical.

TEC-1 SCOPE
TEC-1.1 This policy covers crashes, errors, login failures, performance, integrations and customer data issues.
TEC-1.2 It does not cover billing. Those follow the Billing Policy.
TEC-1.3 A report that says only that something does not work is insufficient. Request reproduction details before escalation.

TEC-2 DEFINITIONS
TEC-2.1 Severity S1: total outage, data loss, or a security incident.
TEC-2.2 Severity S2: a core feature broken for one customer with no workaround.
TEC-2.3 Severity S3: a core feature broken with a workaround.
TEC-2.4 Severity S4: cosmetic issue, question, or feature request.
TEC-2.5 Reproduction details: steps taken, expected result, actual result, timestamp, browser or client version, error message or screenshot.

TEC-3 ACCOUNT ACCESS
TEC-3.1 A password reset link is AutoResolve. Send it and state that it expires in 30 minutes.
TEC-3.2 If the reset link fails twice, use HumanReview for identity verification.
TEC-3.3 Never ask for the customer password. Never reset an account over an unverified channel.
TEC-3.4 A locked account on an active paid plan is at least High priority.

TEC-4 CRASHES AND ERRORS
TEC-4.1 Request reproduction details when they are missing. This is AutoResolve.
TEC-4.2 If details are complete and the crash is repeatable, use HumanReview and attach a bug report.
TEC-4.3 Reference a known incident by its incident ID only when the customer timestamp matches.
TEC-4.4 Do not estimate a fix time. Use the SLA table only.

TEC-5 DATA LOSS OR CORRUPTION
TEC-5.1 Any report of lost or corrupted customer data is S1 and HumanReview immediately.
TEC-5.2 Instruct the customer to stop editing the affected records.
TEC-5.3 Do not promise recovery. State that the data team is investigating.

TEC-6 PERFORMANCE
TEC-6.1 Slow performance with a workaround is S3.
TEC-6.2 Request region, device and the time the problem occurred.
TEC-6.3 A platform-wide slowdown confirmed by the status page is S2 with an incident reference.

TEC-7 INTEGRATIONS AND API
TEC-7.1 Authentication errors: check that the key was created after the last rotation. AutoResolve with instructions.
TEC-7.2 Rate limit errors: explain the limits and retry guidance. AutoResolve.
TEC-7.3 Server errors persisting over 30 minutes: HumanReview with request IDs.
TEC-7.4 Never ask for a full API key. A masked prefix only.

TEC-8 BROWSER AND DEVICE
TEC-8.1 Unsupported browser: provide the supported list. AutoResolve.
TEC-8.2 Cache or extension issues: provide standard troubleshooting. AutoResolve.
TEC-8.3 If troubleshooting fails after one round, use HumanReview.

TEC-9 SECURITY
TEC-9.1 Suspected breach, unauthorized access or leaked credentials is S1 and HumanReview.
TEC-9.2 Instruct the customer to rotate credentials immediately.
TEC-9.3 Do not speculate about the cause. Do not confirm a breach before the security team does.

TEC-10 SLA AND ESCALATION
TEC-10.1 S1 first response within 1 hour.
TEC-10.2 S2 first response within 4 hours.
TEC-10.3 S3 first response within 24 hours.
TEC-10.4 S4 first response within 48 hours.
TEC-10.5 Bug reports reach the engineering backlog within 2 business days.

TEC-11 PROHIBITED STATEMENTS
TEC-11.1 Never claim a bug is fixed without release confirmation.
TEC-11.2 Never request passwords, full API keys, or full card numbers.
TEC-11.3 Never promise a delivery date for a fix.
TEC-11.4 Never blame a third party without evidence.

TEC-12 HUMAN REVIEW REQUIREMENTS
TEC-12.1 Always HumanReview: S1, data loss, security, repeatable crashes with details, integrations failing over 30 minutes, identity verification.
TEC-12.2 AutoResolve allowed: password reset link, supported browser guidance, cache troubleshooting, rate limit guidance, reproduction detail request.
`