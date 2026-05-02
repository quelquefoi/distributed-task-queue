import { Queue } from "bullmq";
import redis from "./redis";

const taskQueue = new Queue("tasks", {
  connection: redis,
});

export default taskQueue;
