import { describe, expect, it } from "vitest";
import { hideSecrets } from "./secret-text";

describe("hideSecrets", () => {
  it.each([
    ["fatal: could not read https://me:hunter2@git.acme.test/x.git", "fatal: could not read https://[hidden]@git.acme.test/x.git"],
    ["dial postgres://app:s3cret@db:5432/main failed", "dial postgres://[hidden]@db:5432/main failed"],
    ["error: password=hunter2 rejected", "error: password=[hidden] rejected"],
    ["PGPASSWORD=hunter2 psql", "PGPASSWORD=[hidden] psql"],
    ['PASSWORD="alpha beta gamma" run', 'PASSWORD="[hidden]" run'],
    ["run --password 'alpha beta gamma'", "run --password '[hidden]'"],
    ["mysql --password hunter2 -h db", "mysql --password [hidden] -h db"],
    ['{"client_secret": "hunter2", "a": 1}', '{"client_secret": "[hidden]", "a": 1}'],
    ["AUTH_TOKEN=abc123 npm publish", "AUTH_TOKEN=[hidden] npm publish"],
    ["curl -H 'Authorization: Bearer abc.def' x", "curl -H 'Authorization: Bearer [hidden]' x"],
    ["sent Bearer abcdef123456 twice", "sent Bearer [hidden] twice"],
    ["bad jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.c2lnbmF0dXJl", "bad jwt [hidden]"],
  ])("hides the secret in %s", (text, shown) => expect(hideSecrets(text)).toBe(shown));
  it.each([
    "SyntaxError: Unexpected token: }", "git@github.com:acme/web.git", "ssh://git@github.com/acme/web", "PWD=/Users/x/web", "see https://acme.test/a:b", "the bearer authentication failed", "commit 0123456789abcdef0123456789abcdef01234567",
  ])("leaves %s", (text) => expect(hideSecrets(text)).toBe(text));
  it("stays quick on a very long line", () => {
    const from = performance.now();
    for (const part of ["a", "a.", "password", "://a", "eyJ", "bearer ", "--a"]) hideSecrets(part.repeat(100_000));
    expect(performance.now() - from).toBeLessThan(2000);
  });
});
