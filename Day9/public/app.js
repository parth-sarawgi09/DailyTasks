const API_ORIGIN = "http://localhost:3000";
const rows = document.querySelector("#inventory-rows");
const notice = document.querySelector("#notice");
const trace = document.querySelector("#request-trace");
const traceStatus = document.querySelector("#trace-status");
let inventory = [];

function setTrace(message, status, kind = "") {
  trace.textContent = message;
  traceStatus.textContent = status;
  traceStatus.className = `trace-status ${kind}`;
}

function setNotice(message, kind) {
  notice.textContent = message;
  notice.className = `notice ${kind}`;
  notice.hidden = false;
}

function renderInventory() {
  document.querySelector("#tracked-count").textContent = inventory.length;
  document.querySelector("#low-count").textContent = inventory.filter(
    (item) => item.needsReorder,
  ).length;
  document.querySelector("#item-total").textContent = `${inventory.length} items`;

  rows.replaceChildren();
  for (const item of inventory) {
    const row = document.createElement("tr");
    const status = item.needsReorder
      ? '<span class="status-pill low"><span></span> Low stock</span>'
      : '<span class="status-pill healthy"><span></span> In stock</span>';
    const action = item.needsReorder
      ? `<button class="order-button" data-sku="${item.sku}" type="button">Replenish <span aria-hidden="true">→</span></button>`
      : '<span class="no-action">—</span>';
    row.innerHTML = `
      <td><span class="product-icon">${item.name.startsWith("Mechanical") ? "⌨" : item.name.startsWith("1080p") ? "◉" : "▣"}</span><strong>${item.name}</strong></td>
      <td><span class="sku">${item.sku}</span></td>
      <td><span class="${item.needsReorder ? "quantity-low" : ""}">${item.available} units</span></td>
      <td>${item.threshold} units</td>
      <td>${item.supplierName}</td>
      <td>${status}</td>
      <td>${action}</td>`;
    rows.append(row);
  }
}

async function loadInventory() {
  try {
    const response = await fetch(`${API_ORIGIN}/api/inventory`);
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error?.message || `Inventory request failed (${response.status})`);
    }
    inventory = result.data;
    renderInventory();
    setTrace(
      `GET /api/inventory · HTTP ${response.status} · ${response.headers.get("X-Request-Id")}`,
      "CONNECTED",
      "success",
    );
  } catch (error) {
    document.querySelector("#item-total").textContent = "Unavailable";
    rows.innerHTML = '<tr><td class="loading-cell" colspan="7">Inventory could not be loaded.</td></tr>';
    setTrace(
      `No readable API response. Check browser Network/Console for DNS, connection, TLS, or CORS errors. ${error.message}`,
      "NO RESPONSE",
      "failure",
    );
    setNotice("Could not reach inventory. Check the browser Network panel and confirm both local servers are running.", "error");
  }
}

rows.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-sku]");
  if (!button) return;

  const item = inventory.find((entry) => entry.sku === button.dataset.sku);
  const quantity = Math.max(1, item.threshold * 3 - item.available);
  button.disabled = true;
  button.textContent = "Sending…";
  notice.hidden = true;

  try {
    const response = await fetch(`${API_ORIGIN}/api/replenishments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sku: item.sku, quantity }),
    });
    const result = await response.json();
    const requestId = response.headers.get("X-Request-Id");

    if (response.status === 503) {
      const retryAfter = response.headers.get("Retry-After");
      setNotice(
        `HTTP 503 — ${result.error.message}. This is an API/supplier failure, not a DNS, TCP/TLS, or CORS failure: the browser received the API's JSON response (request ${requestId}). Retry after ${retryAfter} seconds.`,
        "error",
      );
      setTrace(
        `POST /api/replenishments · HTTP 503 · ${requestId} · supplier_unavailable`,
        "HTTP 503",
        "failure",
      );
      return;
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${result.error?.message || "Request failed"}`);
    }

    setNotice(
      `Replenishment submitted: ${result.data.quantity} units for ${item.name} (${requestId}).`,
      "success-notice",
    );
    setTrace(
      `POST /api/replenishments · HTTP ${response.status} · ${requestId}`,
      "SUBMITTED",
      "success",
    );
  } catch (error) {
    setNotice(
      `No readable API response. Check DNS, connection/TLS, or CORS in DevTools. ${error.message}`,
      "error",
    );
    setTrace("POST /api/replenishments · no readable response", "NETWORK ERROR", "failure");
  } finally {
    button.disabled = false;
    button.innerHTML = 'Replenish <span aria-hidden="true">→</span>';
  }
});

loadInventory();
