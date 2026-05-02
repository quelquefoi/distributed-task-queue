export interface Task {
  id: string;
  input: string;
  status: TaskStatus;
  createdAt: string;
  updatedAt?: string;
  result?: string;
  error?: string;
}

export type TaskStatus = "pending" | "processing" | "completed" | "failed";
