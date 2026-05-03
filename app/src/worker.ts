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

    const task = await redis.hgetall(`{task}:${taskId}`);

    if (result === "failed") {
      await redis.hset(
        `{task}:${taskId}`,
        "status",
        "failed",
        "updatedAt",
        new Date().toISOString(),
      );

      await db.task.create({
        data: {
          id: task.id,
          input: task.input,
          status: "failed",
          createdAt: new Date(task.createdAt),
          updatedAt: new Date(),
        },
      });
      throw new Error("failed");
    } else {
      await redis.hset(
        `{task}:${taskId}`,
        "status",
        "completed",
        "result",
        "successful",
        "updatedAt",
        new Date().toISOString(),
      );

      await db.task.create({
        data: {
          id: task.id,
          input: task.input,
          status: "completed",
          result: "successful",
          createdAt: new Date(task.createdAt),
          updatedAt: new Date(),
        },
      });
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
