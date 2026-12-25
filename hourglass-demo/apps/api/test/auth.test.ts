import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { app, createTestStaff, loginAs } from "./helpers.js";

describe("auth", () => {
  let email: string;
  let password: string;

  beforeAll(async () => {
    const h = await createTestStaff("H");
    email = h.email;
    password = h.password;
  });

  it("logs in with correct credentials and exposes only safe fields", async () => {
    const res = await request(app).post("/api/auth/login").send({ email, password });
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe(email);
    expect(res.body.data).not.toHaveProperty("passwordHash");
  });

  it("gives the same generic error for a wrong password and an unknown email", async () => {
    const wrongPassword = await request(app).post("/api/auth/login").send({ email, password: "nope" });
    const unknownEmail = await request(app).post("/api/auth/login").send({ email: "nobody@demo.invalid", password: "nope" });
    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.error.message).toBe(unknownEmail.body.error.message);
  });

  it("logout revokes the session so a later request is unauthorized", async () => {
    const { agent, csrfToken } = await loginAs(email, password);
    const me = await agent.get("/api/auth/me");
    expect(me.status).toBe(200);

    const logout = await agent.post("/api/auth/logout").set("x-csrf-token", csrfToken);
    expect(logout.status).toBe(200);

    const meAfter = await agent.get("/api/auth/me");
    expect(meAfter.status).toBe(401);
  });

  it("switching demo persona ends the previous session (old cookie can't be replayed)", async () => {
    const m = await createTestStaff("M");

    const loginRes = await request(app).post("/api/auth/login").send({ email, password });
    const loginCookies = loginRes.headers["set-cookie"] as unknown as string[];
    const oldSessionCookie = loginCookies.find((c) => c.startsWith("hg_session="))!.split(";")[0];

    const switched = await request(app)
      .post("/api/auth/demo-session")
      .set("Cookie", oldSessionCookie)
      .send({ personaEmail: m.email });
    expect(switched.status).toBe(200);
    expect(switched.body.data.roleCode).toBe("M");

    // The previous session token (captured before switching) must now be rejected.
    const directReplay = await request(app).get("/api/auth/me").set("Cookie", oldSessionCookie);
    expect(directReplay.status).toBe(401);
  });
});
