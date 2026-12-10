import { describe, expect, it } from "vitest";
import { DEMO_PHONES, isDemoAccount } from "../demo-clear";
import { EXTRA_OPERATORS, EXTRA_OWNERS } from "../fleet-extra";
import { MORE_OPERATORS } from "../operators-extra";
import { PENDING_USERS } from "../pending";
import { ADMINS, COMPANIES, OPERATORS, OWNERS } from "../people";

const phones = ["99112233", "77112233"];

const account = (over: Partial<Parameters<typeof isDemoAccount>[0]> = {}) => ({
  phone: "99112233",
  email: null,
  passwordHash: null,
  oauthCount: 0,
  ...over,
});

describe("isDemoAccount", () => {
  it("accepts a seeded account that holds a fixture phone", () => {
    expect(isDemoAccount(account(), phones)).toBe(true);
  });

  it("rejects an account whose phone no fixture hands out", () => {
    expect(isDemoAccount(account({ phone: "88009900" }), phones)).toBe(false);
  });

  it("rejects an account with no phone at all", () => {
    expect(isDemoAccount(account({ phone: null }), phones)).toBe(false);
  });

  // The three ways an account proves it belongs to a real person. Each one on
  // its own keeps the account, because the cost of a wrong delete is somebody's
  // live account and all of its history.
  it("keeps an account that has a social sign-in", () => {
    expect(isDemoAccount(account({ oauthCount: 1 }), phones)).toBe(false);
  });

  it("keeps an account that has an email", () => {
    expect(isDemoAccount(account({ email: "someone@example.com" }), phones)).toBe(false);
  });

  it("keeps a staff account that has a password", () => {
    expect(isDemoAccount(account({ passwordHash: "argon2id$…" }), phones)).toBe(false);
  });
});

describe("DEMO_PHONES", () => {
  it("covers every persona the pipeline creates", () => {
    // A fixture list that is seeded but missing here would survive the clear
    // and then collide on its unique phone number the next time the seed ran.
    const lists = [
      OWNERS,
      EXTRA_OWNERS,
      OPERATORS,
      EXTRA_OPERATORS,
      MORE_OPERATORS,
      COMPANIES,
      ADMINS,
      PENDING_USERS,
    ];

    for (const list of lists) {
      for (const person of list) {
        expect(DEMO_PHONES).toContain(person.phone);
      }
    }

    expect(DEMO_PHONES.length).toBe(lists.reduce((n, l) => n + l.length, 0));
  });

  it("hands out no number twice", () => {
    expect(new Set(DEMO_PHONES).size).toBe(DEMO_PHONES.length);
  });
});
