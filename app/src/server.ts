import "dotenv/config";
import app from "./app";
import "./worker";

const PORT = process.env.PORT ?? "8089";
const port = parseInt(PORT, 10);
if (isNaN(port)) throw new Error(`Invalid PORT: ${PORT}`);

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
