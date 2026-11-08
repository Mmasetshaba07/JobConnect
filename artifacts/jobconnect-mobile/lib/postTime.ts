export function formatPostTime(post: { id: string; createdAt?: string; posted: string }) {
  const legacyTime = /^user-(\d+)$/.exec(post.id)?.[1];
  const date = post.createdAt ? new Date(post.createdAt) : legacyTime ? new Date(Number(legacyTime)) : undefined;
  return date && Number.isFinite(date.getTime())
    ? date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : post.posted;
}
