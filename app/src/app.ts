import express, { Request, Response, NextFunction } from "express";
import os from "os";
import path from "path";
import fs from "fs";
import tasksRouter from "./routes/tasks";

const app = express();

// middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader(
    "Strict-Transport-Security",
    "max-age=31536000; includeSubDomains; preload",
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Security-Policy", "frame-ancestors 'none'");
  next();
});

app.disable("x-powered-by");
app.use(express.json());
app.use(express.static("public"));

// logger
app.use((req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();
  res.on("finish", () => {
    const ip =
      req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "-";
    console.log(
      `[${new Date().toISOString()}] ${req.method} ${req.url} ${res.statusCode} ${Date.now() - start}ms ip=${ip}`,
    );
  });
  next();
});

// routes
app.get("/info", (req: Request, res: Response) => {
  res.json({ hostname: os.hostname() });
});

app.get("/health", (req: Request, res: Response) => {
  res.status(200).send("OK");
});

app.use("/tasks", tasksRouter);

// 404
app.use((req: Request, res: Response) => {
  res.status(404).send("Not Found");
});

// error handler
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error(err.stack);
  res.status(500).send("Internal Server Error");
});

export default app;
