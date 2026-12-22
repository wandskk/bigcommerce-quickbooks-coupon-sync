import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import OrderTable from "@/components/shared/order/orderTable";
import type { DashboardRow, RetryAction } from "@/lib/types/dashboard.types";

const row: DashboardRow = {
  orderId: 101,
  status: "waiting_document",
  statusLabel: "Waiting for document",
  couponCodes: "SAVE10",
  attempts: 1,
  document: null,
  updatedAt: "2026-12-22 08:20 UTC",
  updatedAtIso: "2026-12-22T08:20:00.000Z",
  reason: null,
  canRetry: true,
};

const render = (rows: DashboardRow[], retry?: RetryAction) =>
  renderToStaticMarkup(createElement(OrderTable, { rows, retry }));

describe("OrderTable", () => {
  it("has no Action column without a retry action", () => {
    const html = render([row]);

    expect(html).not.toContain("Action");
    expect(html).not.toContain("<form");
  });

  it("names the order in the button of each row that can be tried", () => {
    const html = render([row, { ...row, orderId: 102, canRetry: false }], async () => {});

    expect(html).toContain('aria-label="Try order 101 now"');
    expect(html).not.toContain("Try order 102 now");
  });

  it("keeps the row header and the column names used on small screens", () => {
    const html = render([row]);

    expect(html).toMatch(/<th role="rowheader" scope="row" data-label="Order"[^>]*>101<\/th>/);
    expect(html).toContain('data-label="Coupons"');
  });

  it("hides the status symbol from screen readers", () => {
    expect(render([row])).toMatch(/<span aria-hidden="true">◐<\/span>Waiting for document/);
  });
});
