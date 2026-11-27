export function hasLoadFailedForUser(
  failedLoadUserId: string | null | undefined,
  currentUserId: string | null
): boolean {
  return failedLoadUserId !== undefined && failedLoadUserId === currentUserId;
}
