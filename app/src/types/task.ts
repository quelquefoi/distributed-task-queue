export interface Task {
  id: string;
  input: string;
  status: TaskStatus;
  createdAt: Date;
  updatedAt?: Date;
  result?: string;
}

export type TaskStatus = "pending" | "processing" | "completed" | "failed";
