jest.mock("./config/queue", () => ({
  default: {
    add: jest.fn(),
  },
}));

jest.mock("./config/db", () => ({
  default: {
    task: {
      create: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
    },
  },
}));

import request from "supertest";
import os from "os";
import app from "./app";

describe("GET /health", () => {
  it("returns 200 OK", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.text).toBe("OK");
  });
});

describe("GET /info", () => {
  it("returns 200 with hostname", async () => {
    const res = await request(app).get("/info");
    expect(res.status).toBe(200);
    expect(res.text).toContain(os.hostname());
  });
});

describe("Security headers", () => {
  it("sets HSTS header", async () => {
    const res = await request(app).get("/health");
    expect(res.headers["strict-transport-security"]).toBe(
      "max-age=31536000; includeSubDomains; preload",
    );
  });

  it("sets X-Content-Type-Options", async () => {
    const res = await request(app).get("/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });
});

describe("GET /nonexistent", () => {
  it("returns 404", async () => {
    const res = await request(app).get("/nonexistent");
    expect(res.status).toBe(404);
  });
});
