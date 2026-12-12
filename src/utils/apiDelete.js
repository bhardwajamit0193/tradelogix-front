/**
 * Sends a DELETE and throws if the record wasn't deleted, with a message that is safe to show. Server
 * errors (5xx) get a plain message, as theirs can contain raw database queries.
 */
export async function apiDelete(url, token) {
  let res;
  try {
    res = await fetch(url, {
      method: 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } catch {
    throw new Error('Could not reach the server. Please check your connection and try again.');
  }

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(res.status < 500 && body.message ? String(body.message) : 'Could not delete this item. Please try again.');
  }
  // Some routes answer 200 with success: false when nothing was deleted
  if (body.success === false || body.data?.success === false) {
    throw new Error('This item could not be deleted. It may already have been removed.');
  }
  return body;
}

/** Runs deleteOne for each id in turn, continuing past failures so one bad record doesn't stop the rest */
export async function deleteEach(ids, deleteOne) {
  const deleted = [];
  const failed = [];
  let firstError = '';
  for (const id of ids) {
    try {
      await deleteOne(id);
      deleted.push(id);
    } catch (err) {
      failed.push(id);
      firstError = firstError || err.message;
    }
  }
  return { deleted, failed, firstError };
}
