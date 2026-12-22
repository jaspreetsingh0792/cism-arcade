import { SCENE_EXAMS } from './scene-exams.js';

export function sceneStatus(exam, access, ready) {
  if (!SCENE_EXAMS.includes(exam)) return 'hidden';
  if (!ready && access.status === 'guest') return 'loading';
  return access.status;
}

// Only the mounted sample survives an identity or entitlement change.
// Pending requests retain their original session and fail stillAllowed.
export function sceneSessionFor(previous, owner, status, id) {
  if (status === 'hidden') return null;
  if (previous?.owner === owner && previous?.status === status) return previous;
  if (id && previous?.scene?.free === true && previous.scene.id === id) {
    return { owner, status, rows: previous.rows.filter(s => s.free === true),
      scene: previous.scene, control: previous.control };
  }
  return { owner, status, rows: null, scene: null, control: null };
}

// Supabase attaches the current signed-in session to both calls. Fetch only
// the selected body, never a bank, and never cache a body between plays.
export async function readScenes(client, exam, status, id = '') {
  if (!SCENE_EXAMS.includes(exam) || status === 'hidden') throw Error('pass_required');
  if (status === 'dev') {
    if (!['localhost','127.0.0.1','[::1]'].includes(globalThis.location?.hostname)) throw Error('pass_required');
    const response = await fetch(new URL(`../data/scenes/${exam}.json`, import.meta.url), { cache: 'no-store' });
    if (!response.ok) throw Error('local_data');
    const data = await response.json();
    return {
      rows: data.map(({ id, title, domain, topic, free }) => ({ id, title, domain, topic, free: free === true })),
      scene: id ? data.find(s => s.id === id) || null : undefined
    };
  }
  if (!client?.rpc) throw Error('unavailable');
  const canSeeAll = status === 'active';
  const list = await client.rpc('list_scenes', { p_exam: exam });
  if (list.error) throw list.error;
  const rows = (Array.isArray(list.data) ? list.data : [])
    .map(({ id, title, domain, topic, free }) => ({ id, title, domain, topic, free: free === true }))
    .filter(row => canSeeAll || row.free);
  if (!id) return { rows };
  if (!rows.some(row => row.id === id)) return { rows, scene: null };
  const result = await client.rpc('get_scene', { p_exam: exam, p_id: id });
  if (result.error) throw result.error;
  if (!canSeeAll && result.data?.free !== true) throw Error('pass_required');
  return { rows, scene: result.data };
}
