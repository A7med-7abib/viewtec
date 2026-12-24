export interface WorkspaceDataChangedEvent {
  entity: string;
  action: string;
  id?: number | string | null;
  actor_id?: number | string | null;
  occurred_at?: string;
}

export interface UserPermissionsChangedEvent {
  user_id: number | string;
  reason:
    | "permissions_updated"
    | "account_updated"
    | "account_deactivated"
    | "account_activated"
    | "account_archived"
    | string;
  occurred_at?: string;
}

type WorkspaceDataListener = (event: WorkspaceDataChangedEvent) => void;

const workspaceDataListeners = new Set<WorkspaceDataListener>();

export function subscribeToWorkspaceDataChanged(
  listener: WorkspaceDataListener
): () => void {
  workspaceDataListeners.add(listener);
  return () => {
    workspaceDataListeners.delete(listener);
  };
}

export function emitWorkspaceDataChanged(event: WorkspaceDataChangedEvent): void {
  workspaceDataListeners.forEach((listener) => {
    try {
      listener(event);
    } catch {
      // Isolate listener errors
    }
  });
}
