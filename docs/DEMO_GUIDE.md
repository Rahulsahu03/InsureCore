# InsureCore Live Demo Guide

1. **Landing Page (`/`)**: Showcase 5 insurance products, coverage matrix, and FAQs.
2. **Quote Generation (`/quote`)**: Sign in as `policyholder@insurecore.demo` (`InsureCore123!`), calculate a server-side premium, and submit for underwriting.
3. **Underwriting (`/dashboard/quotes`)**: Sign in as `underwriter@insurecore.demo`, approve the quote, then issue the policy.
4. **Policy Versioning (`/dashboard/policies`)**: Request an endorsement or renew a policy to observe immutable `PolicyVersion` creation.
5. **Claims & Atomic Settlement (`/dashboard/claims` & `/dashboard/settlements`)**: Submit a claim, approve it as `claims@insurecore.demo`, and execute the idempotent sandbox payout as `finance@insurecore.demo`.
6. **Analytics & Governance (`/dashboard/analytics` & `/dashboard/admin`)**: Inspect FastAPI advisory anomaly indicators and the immutable `AuditLog`.
