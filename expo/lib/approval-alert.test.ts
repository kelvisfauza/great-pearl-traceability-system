import { expect, test } from "bun:test";

import { approvalAlert, waitingTotal } from "./approval-alert";

test("rings when the app first sees requests waiting", () => {
  expect(approvalAlert(null, 3)).toBe("3 requests are waiting for your approval");
  expect(approvalAlert(null, 1)).toBe("1 request is waiting for your approval");
});

test("stays quiet when nothing is waiting", () => {
  expect(approvalAlert(null, 0)).toBeNull();
  expect(approvalAlert(2, 0)).toBeNull();
});

test("rings again only when the number waiting goes up", () => {
  expect(approvalAlert(2, 3)).toBe("3 requests are waiting for your approval");
  expect(approvalAlert(3, 3)).toBeNull();
  expect(approvalAlert(3, 2)).toBeNull();
  expect(approvalAlert(0, 1)).toBe("1 request is waiting for your approval");
});

test("adds up every approval queue", () => {
  expect(waitingTotal([{ count: 4 }, { count: 2 }, { count: 0 }])).toBe(6);
  expect(waitingTotal([])).toBe(0);
});
