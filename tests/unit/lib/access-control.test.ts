import { describe, expect, it } from "vitest";
import {
  canAccessAbility,
  canAccessPageByRoles,
  type UserRole,
} from "@/lib/access-control";

const LOGIN_ROLES: UserRole[] = [
  "rootmaster",
  "admin",
  "coord_geral",
  "coord_regional",
  "presidente",
];

describe("consultas públicas", () => {
  it.each(LOGIN_ROLES)("fica disponível no menu e na rota para %s", (role) => {
    expect(canAccessAbility(role, "viewPublicQueries")).toBe(true);
    expect(canAccessPageByRoles(role, "/respostas")).toBe(true);
    expect(canAccessPageByRoles(role, "/respostas/regional")).toBe(true);
    expect(canAccessPageByRoles(role, "/respostas/centro")).toBe(true);
  });
});
