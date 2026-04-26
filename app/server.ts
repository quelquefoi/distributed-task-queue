import express, { Request, Response, NextFunction } from "express";
import os from "os";
import path from "path";
import fs from "fs";

const app = express();
const PORT = process.env.PORT ?? "8080";
const port = parseInt(PORT, 10);
if (isNaN(port)) throw new Error(`Invalid PORT: ${PORT}`);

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
const indexTemplate = fs.readFileSync(
  path.join(__dirname, "views/index.html"),
  "utf-8",
);

app.get("/", (req: Request, res: Response) => {
  const index = indexTemplate.replace("{{HOSTNAME}}", os.hostname());
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.send(index);
});

app.get("/health", (req: Request, res: Response) => {
  res.status(200).send("OK");
});

// 404
app.use((req: Request, res: Response) => {
  res.status(404).send("Not Found");
});

// error handler
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error(err.stack);
  res.status(500).send("Internal Server Error");
});

export { app };

if (require.main === module) {
  const server = app.listen(port, "0.0.0.0", () => {
    console.log(`Server listening on 0.0.0.0:${PORT}`);
  });

  process.on("SIGTERM", () => {
    console.log("SIGTERM received, shutting down gracefully...");
    server.close(() => {
      console.log("Server closed.");
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  });
}
