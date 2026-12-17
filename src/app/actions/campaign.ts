"use server";

import { z } from "zod";
import { approvePlan, rejectPlan } from "@/domain/plans";
import { approvePost, deletePost, editPost, reopenPost } from "@/domain/posts";
import { planApprovalSchema, taskSchema, TASK_STATUSES, type PlanApproval, type TaskInput, type TaskStatus } from "@/domain/schemas";
import { createTask, deleteTask, setTaskStatus, updateTask } from "@/domain/tasks";
import { runAction } from "@/lib/action";

const id = z.string().min(1);

export async function approvePlanAction(input: PlanApproval) {
  return runAction(input, { schema: planApprovalSchema, run: (data, member) => approvePlan(data, member.id) });
}

export async function rejectPlanAction(planId: string) {
  return runAction(planId, { schema: id, run: (data, member) => rejectPlan(data, member.id) });
}

export async function createTaskAction(eventId: string, input: TaskInput) {
  return runAction(
    { eventId, input },
    { schema: z.object({ eventId: id, input: taskSchema }), run: (data, member) => createTask(data.eventId, data.input, member.id) },
  );
}

export async function updateTaskAction(taskId: string, input: TaskInput) {
  return runAction(
    { taskId, input },
    { schema: z.object({ taskId: id, input: taskSchema }), run: (data) => updateTask(data.taskId, data.input) },
  );
}

export async function setTaskStatusAction(taskId: string, status: TaskStatus) {
  return runAction(
    { taskId, status },
    {
      schema: z.object({ taskId: id, status: z.enum(TASK_STATUSES) }),
      run: (data, member) => setTaskStatus(data.taskId, data.status, member.id),
    },
  );
}

export async function deleteTaskAction(taskId: string) {
  return runAction(taskId, { schema: id, run: (data, member) => deleteTask(data, member.id) });
}

export async function editPostAction(postId: string, content: string) {
  return runAction(
    { postId, content },
    { schema: z.object({ postId: id, content: z.string() }), run: (data, member) => editPost(data.postId, data.content, member.id) },
  );
}

export async function approvePostAction(postId: string, versionId: string) {
  return runAction(
    { postId, versionId },
    { schema: z.object({ postId: id, versionId: id }), run: (data, member) => approvePost(data.postId, data.versionId, member.id) },
  );
}

export async function reopenPostAction(postId: string) {
  return runAction(postId, { schema: id, run: (data, member) => reopenPost(data, member.id) });
}

export async function deletePostAction(postId: string) {
  return runAction(postId, { schema: id, run: (data, member) => deletePost(data, member.id) });
}
