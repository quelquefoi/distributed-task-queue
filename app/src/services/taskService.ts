import { randomUUID } from "crypto";
import { Task } from "../types/task";

export async function createTask(input: string): Promise<Task> {
  const now = Date.now();
  const task: Task = {
    id: randomUUID(),
    input,
    status: "pending",
    createdAt: new Date(now).toISOString(),
  };

  return task;
}

export async function getRecentTask() {}
