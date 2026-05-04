import { Router, Request, Response, NextFunction } from "express";
import { createTask, getRecentTask } from "../services/taskService";
import { Task } from "../types/task";

const router = Router();

router.post("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { input } = req.body;

    if (typeof input !== "string" || input.trim() === "") {
      return res.status(400).json({ error: "input is not valid" });
    }

    const task = await createTask(input);
    console.log(task);

    res.status(201).json(task);
  } catch (err) {
    next(err);
  }
});

router.get("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const tasks: Task[] = await getRecentTask();
    res.status(200).send({ tasks });
  } catch (err) {
    next(err);
  }
});

export default router;
