import { test } from "@playwright/test";

import { loginAndPersistState } from "../fixtures/auth";

test("authenticate once and persist storage state", async ({ page }) => {
  await loginAndPersistState(page);
});
