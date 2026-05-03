import { randomUUID } from "crypto";
import { Task } from "../types/task";
import redis from "../config/redis";
import taskQueue from "../config/queue";
import db from "../config/db";

const tasksKey = "{task}:recent";
const maxTasks = 50;
const oneDay = 86400;

export async function createTask(input: string): Promise<Task> {
  const now = Date.now();
  const task: Task = {
    id: randomUUID(),
    input,
    status: "pending",
    createdAt: new Date(now),
  };

  await db.task.create({
    data: {
      id: task.id,
      input: task.input,
      status: task.status,
      createdAt: task.createdAt,
    },
  });

  await redis
    .pipeline()
    .hset(`{task}:${task.id}`, {
      id: task.id,
      input: task.input,
      status: task.status,
      createdAt: task.createdAt,
    })
    .expire(`{task}:${task.id}`, oneDay)
    .zadd(tasksKey, now, task.id)
    // 0 = smallest(can be negative length too), negative = counting backward
    // remove 0 ~ -51 left -50 ~ -1
    .zremrangebyrank(tasksKey, 0, -(maxTasks + 1))
    .exec();

  // add task to queue from redis
  await taskQueue.add("process", { taskId: task.id });

  return task;
}

export async function getRecentTask() {
  const ids = await redis.zrevrange(tasksKey, 0, maxTasks - 1);
  if (ids.length === 0) return [];

  const pipeline = redis.pipeline();
  ids.forEach((id) => {
    pipeline.hgetall(`{task}:${id}`);
  });
  const result = await pipeline.exec();

  return result?.map((x) => x[1] as Task).filter(Boolean) ?? [];
}
