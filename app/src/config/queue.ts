import { Queue } from "bullmq";
import Redis, { Cluster } from "ioredis";

const useCluster = process.env.REDIS_CLUSTER === "true";
const host = process.env.REDIS_HOST ?? "localhost";
const port = parseInt(process.env.REDIS_PORT ?? "6379", 10);
const password = process.env.REDIS_PASSWORD;

export const bullmqConnection = useCluster
  ? new Cluster([{ host, port }], {
      redisOptions: {
        password,
        maxRetriesPerRequest: null,
      },
    })
  : new Redis({
      host,
      port,
      password,
      maxRetriesPerRequest: null,
    });

const taskQueue = new Queue("tasks", {
  connection: bullmqConnection,
  prefix: "{bull}",
});

export default taskQueue;
