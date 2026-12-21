# InsureCore API Documentation

Base URL: `http://localhost:4000/api/v1`
Full OpenAPI 3.0 specification: [openapi.yaml](openapi.yaml)
Postman Collection: [InsureCore.postman_collection.json](InsureCore.postman_collection.json)

## Response Envelope
Every endpoint returns a consistent JSON envelope with an `X-Request-Id` correlation header:
```json
{
  "success": true,
  "data": {}
}
```
Errors return safe messages without stack traces:
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request payload",
    "requestId": "..."
  }
}
```

## Core Modules
- `/auth/*`: Register, Login, Refresh (with rotation & revocation), Logout, Me
- `/products/*`: Catalog, Coverages, Exclusions, Rule Versions
- `/customers/*`: Customer directory (scoped to Agent)
- `/quotes/*`: Server-side calculation, Underwriter review, Policy issuance
- `/policies/*`: Policy details, Version history, Endorsements, Renewals
- `/claims/*`: Submission, Completeness check, Assessment, Atomic approval, Appeals
- `/settlements/*`: Finance queue, Idempotent payout, Reconciliation
- `/documents/*`: Secure upload & authorized download
- `/webhooks/payment-sandbox`: HMAC-SHA256 verified callbacks
