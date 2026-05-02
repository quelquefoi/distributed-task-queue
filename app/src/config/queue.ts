import { Queue } from "bullmq";
// import redis from "./redis";
import Redis from "ioredis";

export const bullmqConnection = new Redis({
  host: process.env.REDIS_HOST ?? "localhost",
  port: parseInt(process.env.REDIS_PORT ?? "6379"),
  maxRetriesPerRequest: null,
});

const taskQueue = new Queue("tasks", {
  connection: bullmqConnection,
});

export default taskQueue;
