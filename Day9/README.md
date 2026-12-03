# Day 9: Browser-to-server networking and HTTP debugging

Stockroom is a small inventory manager that flags stock at or below its reorder
threshold and submits supplier replenishment requests. The browser UI and API
run on separate local ports to make the browser's cross-origin request path
observable.

## Setup

Requires Node.js 18 or newer; there are no external packages.

```powershell
cd Day9
npm test
npm start
```

Open [http://localhost:4173](http://localhost:4173). The browser app runs on
port `4173`; the API listens on port `3000`. These fixed local ports keep the
browser's API origin and the API's CORS allowlist in sync. This is an in-memory
demo and resets on restart. If PowerShell blocks the `npm` script, use
`npm.cmd test` and `npm.cmd start`.

## Request path to investigate

1. The browser resolves `localhost` to a loopback address. No public DNS lookup
   is needed for this local exercise. A deployed app would resolve its public
   hostname through DNS.
2. The browser opens a TCP connection to `localhost:3000` (the transport
   handshake is SYN, SYN-ACK, ACK). Because the UI uses port `4173` and the API
   port `3000`, they are different origins even though the hostname matches.
3. This demo uses plain `http://`, so **there is no TLS handshake or encryption
   here**. A deployed `https://` request negotiates TLS after TCP; certificate
   validation and encryption happen before HTTP data is exchanged.
4. Loading inventory sends `GET /api/inventory`, which returns `200 OK`.
   Clicking **Replenish** sends JSON via `POST /api/replenishments`. Since JSON
   `Content-Type` is not a CORS-safelisted content type, the browser first
   sends an `OPTIONS` preflight. The API permits only the configured UI origin
   and returns the CORS method/header permissions.
5. In browser DevTools → Network, inspect `OPTIONS`, then `POST`, the HTTP
   status, response JSON, `X-Request-Id`, and `Retry-After`. Server logs use the
   same request ID to correlate the request.

### HTTP status guide

| Status | Meaning in this demo |
| --- | --- |
| `200 OK` | Inventory was returned successfully. |
| `204 No Content` | The CORS preflight was accepted; no response body is needed. |
| `201 Created` | A replenishment request was accepted by the available supplier. |
| `400` / `422` | The request body is malformed or its SKU/quantity is invalid. |
| `503 Service Unavailable` | The API is reachable, but the selected supplier is temporarily unavailable. |

## Reproduced failure and diagnosis

Click **Replenish** on the Mechanical keyboard row (SKU `KB-104`). That item's
simulated supplier, Northstar Supply, is unavailable. The browser receives
`503 Service Unavailable` with JSON code `supplier_unavailable` and
`Retry-After: 30`; the UI displays the API request ID and explains the
diagnosis. The captured run is in
[`evidence/verification.txt`](evidence/verification.txt).

This is an HTTP/application-level failure, not a network-path failure: the
browser passed preflight, connected to the API, read the 503 response and its
body, and exposed the response headers. A DNS failure, TCP connection refusal,
TLS/certificate error, or failed CORS check would instead prevent JavaScript
from reading this HTTP response. In those cases, inspect the browser Network
and Console panels; a CORS message alone does not prove that the API is down.
The response's `Retry-After` suggests when to retry, but a real client should
also use bounded backoff and an idempotency strategy before retrying orders.

## Decisions and limitations

- The API uses Node's built-in HTTP server, so setup stays dependency-free.
- Separate origins intentionally exercise CORS; the API reflects no arbitrary
  origin and allows only the configured local UI origin.
- `available <= threshold` triggers replenishment. The sample supplier outage
  is deterministic for repeatable debugging; Clearview orders return
  `201 Created`.
- Plain HTTP, in-memory inventory, and simulated supplier responses are for
  local learning only. Production needs HTTPS, durable data, authentication,
  supplier timeouts/retries, and carefully scoped CORS.
