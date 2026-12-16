import { test } from "node:test";
import assert from "node:assert/strict";
import { sameOrigin } from "../../src/shared/lib/same-origin";
test("browser host comparison supports Next internal hostname and rejects cross-site origin", () => {
  assert.equal(
    sameOrigin(
      new Request("http://localhost:3300/", {
        headers: { host: "127.0.0.1:3300", origin: "http://127.0.0.1:3300" },
      }),
    ),
    true,
  );
  assert.equal(
    sameOrigin(
      new Request("http://localhost/", {
        headers: {
          host: "localhost",
          origin: "https://evil.example",
          "x-forwarded-host": "evil.example",
        },
      }),
    ),
    false,
  );
  assert.equal(sameOrigin(new Request("http://localhost/")), false);
});
