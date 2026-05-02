import { randomUUID } from "crypto";
import { Task } from "../types/task";
import redis from "../config/redis";

const tasksKey = "recentTasks";
const maxTasks = 50;
const oneDay = 86400;

export async function createTask(input: string): Promise<Task> {
  const now = Date.now();
  const task: Task = {
    id: randomUUID(),
    input,
    status: "pending",
    createdAt: new Date(now).toISOString(),
  };

  await redis
    .pipeline()
    .hset(`task:${task.id}`, {
      id: task.id,
      input: task.input,
      status: task.status,
      createdAt: task.createdAt,
    })
    .expire(`task:${task.id}`, oneDay)
    .zadd(tasksKey, now, task.id)
    // 0 = smallest(can be negative length too), negative = counting backward
    // remove 0 ~ -51 left -50 ~ -1
    .zremrangebyrank(tasksKey, 0, -(maxTasks + 1))
    .exec();

  return task;
}

export async function getRecentTask() {}
