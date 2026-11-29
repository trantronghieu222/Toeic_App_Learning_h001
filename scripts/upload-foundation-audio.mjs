import { createServerClient } from '@supabase/ssr';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const {
  TOEIC_ORIGIN,
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  TOEIC_ADMIN_EMAIL,
  TOEIC_ADMIN_PASSWORD,
} = process.env;
if (
  ![
    TOEIC_ORIGIN,
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    TOEIC_ADMIN_EMAIL,
    TOEIC_ADMIN_PASSWORD,
    process.argv[2],
  ].every(Boolean)
) {
  throw new Error(
    'Provide the app origin, Supabase URL/key, admin login and manifest output path.',
  );
}
const manifestPath = process.argv[2];
const cookie = new Map();
const auth = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  cookies: {
    getAll: () => Array.from(cookie, ([name, value]) => ({ name, value })),
    setAll: (items) =>
      items.forEach(({ name, value }) => cookie.set(name, value)),
  },
});
const { error } = await auth.auth.signInWithPassword({
  email: TOEIC_ADMIN_EMAIL,
  password: TOEIC_ADMIN_PASSWORD,
});
if (error)
  throw new Error(`Supabase admin login failed (${error.code ?? error.name})`);
const session = Array.from(cookie, ([name, value]) => `${name}=${value}`).join(
  '; ',
);
const access = await fetch(TOEIC_ORIGIN + '/api/profile', {
  headers: { cookie: session },
});
if (!access.ok || !(await access.json()).roles.includes('admin'))
  throw new Error('An app admin account is required');
const source = await readFile('content/foundation/listening.txt', 'utf8');
const tracks = new Map();
const counters = new Map();
const trackKey = (part) => {
  const count = (counters.get(part) ?? 0) + 1;
  counters.set(part, count);
  return `${part}-${String(count).padStart(2, '0')}`;
};
for (const group of source.trim().split(/^@/m).filter(Boolean)) {
  const [header, ...lines] = group.trim().split('\n');
  const part = Number(header.split('|')[0]);
  if (part === 2) {
    for (const line of lines) {
      const [stem, a, b, c] = line.split('|');
      const key = trackKey(part);
      const options = [a, b, c];
      const offset = (counters.get(part) + part) % options.length;
      const ordered = options.map(
        (_, i) => options[(i - offset + options.length) % options.length],
      );
      tracks.set(
        key,
        `${stem} ... ${ordered.map((option, i) => `${'ABC'[i]}. ${option}`).join(' ... ')}`,
      );
    }
  } else tracks.set(trackKey(part), lines[0]);
}
let ids = {};
try {
  ids = JSON.parse(await readFile(manifestPath, 'utf8'));
} catch (e) {
  if (e.code !== 'ENOENT') throw e;
}
const temporary = await mkdtemp(join(tmpdir(), 'toeic-foundation-'));
try {
  for (const [track, transcript] of tracks) {
    if (ids[track]) continue;
    const script = join(temporary, 'speech.txt'),
      output = join(temporary, 'speech.mp3');
    await writeFile(script, transcript);
    const voice = Number(track.slice(-2)) % 2 ? 'slt' : 'kal16';
    const run = spawnSync('ffmpeg', [
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      `flite=textfile=${script}:voice=${voice}`,
      '-c:a',
      'libmp3lame',
      '-b:a',
      '48k',
      '-y',
      output,
    ]);
    if (run.status !== 0)
      throw new Error('Audio synthesis failed for ' + track);
    const form = new FormData();
    form.append(
      'audio',
      new Blob([await readFile(output)], { type: 'audio/mpeg' }),
      `practice-${track}.mp3`,
    );
    form.append('publisher', 'TOEIC Flow');
    form.append('rights', 'TOEIC Flow original practice audio');
    form.append('credit', 'Kịch bản TOEIC Flow, giọng tổng hợp Flite');
    const response = await fetch(TOEIC_ORIGIN + '/api/admin/listening', {
      method: 'POST',
      headers: { cookie: session, origin: TOEIC_ORIGIN },
      body: form,
    });
    if (!response.ok)
      throw new Error(`Audio ${track} upload returned HTTP ${response.status}`);
    const { id } = await response.json();
    if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id))
      throw new Error('Upload did not return a media ID');
    ids[track] = id;
    await writeFile(manifestPath, JSON.stringify(ids, null, 2) + '\n', {
      mode: 0o600,
    });
    console.log('Uploaded audio', track);
  }
} finally {
  await rm(temporary, { recursive: true, force: true });
  await auth.auth.signOut({ scope: 'local' });
}
