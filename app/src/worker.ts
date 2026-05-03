import { Worker } from "bullmq";
import { bullmqConnection } from "./config/queue";
import redis from "./config/redis";
import db from "./config/db";

const worker = new Worker(
  "tasks",
  async (job) => {
    const { taskId } = job.data;

    await redis.hset(`{task}:${taskId}`, "status", "processing");
    await randomSleep();

    const result = randomResult();

    if (result === "failed") {
      await db.task.update({
        where: { id: taskId },
        data: {
          status: "failed",
        },
      });

      await redis.hset(
        `{task}:${taskId}`,
        "status",
        "failed",
        "updatedAt",
        new Date().toISOString(),
      );

      throw new Error("failed");
    } else {
      await db.task.update({
        where: { id: taskId },
        data: {
          status: "completed",
          result: "successful",
        },
      });

      await redis.hset(
        `{task}:${taskId}`,
        "status",
        "completed",
        "result",
        "successful",
        "updatedAt",
        new Date().toISOString(),
      );
    }
  },
  {
    connection: bullmqConnection,
    prefix: "{bull}",
  },
);

function randomSleep() {
  return new Promise((resolve) =>
    setTimeout(resolve, Math.random() * 1000 + 1000),
  );
}

function randomResult() {
  if (Math.random() < 0.1) {
    return "failed";
  }
  return "successful";
}

worker.on("completed", (job) => console.log(`Job ${job.id} completed`));
worker.on("failed", (job, err) => console.log(`Job ${job?.id} failed`, err));

export default worker;
