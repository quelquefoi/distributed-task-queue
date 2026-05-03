import Redis, { Cluster } from "ioredis";

const useCluster = process.env.REDIS_CLUSTER === "true";
const host = process.env.REDIS_HOST ?? "localhost";
const port = parseInt(process.env.REDIS_PORT ?? "6379", 10);
const password = process.env.REDIS_PASSWORD;

const redis = useCluster
  ? new Cluster([{ host, port }], { redisOptions: { password } })
  : new Redis({ host, port, password });

export default redis;
