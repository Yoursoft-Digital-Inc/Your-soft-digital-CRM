import api from "@/lib/axios";
import { queryClient, sharedKeys } from "@/lib/query-client";
import { extractApiArray } from "@/types/api";

export interface TaskEntity {
    id: string | number;
    [key: string]: unknown;
}

export async function getTasks(params?: Record<string, unknown>): Promise<TaskEntity[]> {
    const response = await api.get("/tasks", { params });
    return extractApiArray<TaskEntity>(response.data);
}

/** The first 200 tasks, shared through the query cache so the dashboard and the
 * nav badge count make one request between them. */
export function getSharedTaskList(): Promise<TaskEntity[]> {
    return queryClient.fetchQuery({ queryKey: sharedKeys.taskList, queryFn: () => getTasks({ limit: 200 }) });
}

/** Any task change makes the shared list stale. */
export function forgetSharedTaskList(): void {
    queryClient.removeQueries({ queryKey: sharedKeys.taskList });
}

export async function getKanbanTasks(): Promise<unknown> {
    const response = await api.get("/tasks/kanban");
    return response.data?.data || response.data;
}

export async function createTask(data: Record<string, unknown>): Promise<TaskEntity> {
    const response = await api.post("/tasks", data);
    forgetSharedTaskList();
    return response.data?.data || response.data;
}

export async function updateTask(id: string | number, data: Record<string, unknown>): Promise<TaskEntity> {
    const response = await api.put(`/tasks/${id}`, data);
    forgetSharedTaskList();
    return response.data?.data || response.data;
}

export async function deleteTask(id: string | number): Promise<void> {
    await api.delete(`/tasks/${id}`);
    forgetSharedTaskList();
}

export async function updateTaskStatus(id: string | number, status: string): Promise<TaskEntity> {
    const response = await api.patch(`/tasks/${id}/status`, { status });
    forgetSharedTaskList();
    return response.data?.data || response.data;
}
