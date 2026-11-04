import { describe, it, expect } from "vitest";
import { isAllowedMutationOrigin } from "./mutation-origin";

const managed = {
  protocol: "https",
  host: "internal-host.manus.space",
  corporate: false,
};
describe("authenticated mutation origins behind the deployment proxy", () => {
  it("accepts only exact official aliases when the proxy rewrites Host", () => {
    for (const origin of [
      "https://ambientfich.co",
      "https://www.ambientfich.co",
      "https://ambientfich-7cdehgqy.manus.space",
      "https://startcampus-dcape-fca.manus.space",
    ]) {
      expect(isAllowedMutationOrigin({ ...managed, origin })).toBe(true);
    }
  });
  it("preserves direct same-origin development and corporate installations", () => {
    expect(
      isAllowedMutationOrigin({
        corporate: true,
        protocol: "http",
        host: "localhost:3000",
        origin: "http://localhost:3000",
      })
    ).toBe(true);
    expect(
      isAllowedMutationOrigin({
        ...managed,
        corporate: true,
        publicBaseUrl: "https://stand.startcampus.pt/app",
        origin: "https://stand.startcampus.pt",
      })
    ).toBe(true);
  });
  it("never trusts arbitrary hosting subdomains or deceptive origins", () => {
    for (const origin of [
      "https://attacker.manus.space",
      "https://ambientfich.co.evil.test",
      "http://ambientfich.co",
      "https://ambientfich.co:8443",
      "null",
      "https://ambientfich.co@evil.test",
      "https://ambientfich.co/path",
      "https://ambientfich.co#x",
      "https://ambientfich.co?x",
      "https://evil.test, https://ambientfich.co",
    ]) {
      expect(isAllowedMutationOrigin({ ...managed, origin })).toBe(false);
    }
  });
  it("does not add managed-project origins to the corporate deployment", () => {
    expect(
      isAllowedMutationOrigin({
        ...managed,
        corporate: true,
        publicBaseUrl: "https://stand.startcampus.pt",
        origin: "https://ambientfich.co",
      })
    ).toBe(false);
  });
  it("ignores invalid corporate base configuration", () => {
    expect(
      isAllowedMutationOrigin({
        ...managed,
        corporate: true,
        publicBaseUrl: "not-a-url",
        origin: "https://evil.test",
      })
    ).toBe(false);
    expect(
      isAllowedMutationOrigin({
        ...managed,
        corporate: true,
        publicBaseUrl: "https://user:password@evil.test",
        origin: "https://evil.test",
      })
    ).toBe(false);
  });
});
