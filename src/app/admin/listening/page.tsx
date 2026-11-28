import { requirePage } from '@/features/auth/server';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { UploadAudio } from '@/features/listening/admin-form';
import { ListeningPlayer } from '@/features/listening/player';
import type { AudioVersion } from '@/features/listening/types';

export const metadata = { title: 'Quản lý audio Listening' };

export default async function Page() {
  const { client } = await requirePage('admin');
  const result = await client.rpc('admin_listening_audio');
  const versions = (result.data as AudioVersion[] | null) ?? [];
  return (
    <LearnerPage
      title="Quản lý audio Listening"
      description="Tải tệp riêng tư, nghe thử và tạo phiên bản thay thế."
    >
      <div>
        <StudyLink href="/admin">Về quản trị</StudyLink>
      </div>
      <Panel title="Tải audio">
        <UploadAudio versions={versions} />
      </Panel>
      <Panel title="Phiên bản audio">
        {result.error ? (
          <LoadFailure />
        ) : versions.length ? (
          <ul className="learner-list">
            {versions.map((v) => (
              <li key={v.id}>
                <h3>
                  {v.publisher} · v{v.version} {v.latest ? '· Mới nhất' : ''}
                </h3>
                <p>
                  {v.mime_type} · {Math.ceil(v.size_bytes / 1024)} KiB ·{' '}
                  {(v.duration_ms / 1000).toFixed(1)} giây
                </p>
                <p>
                  {v.license} · {v.attribution}
                </p>
                <p>
                  Mã media: <code>{v.id}</code>
                </p>
                <details>
                  <summary>Checksum và phiên bản trước</summary>
                  <p>
                    SHA-256: <code>{v.sha256}</code>
                  </p>
                  {v.prior && (
                    <p>
                      Thay thế: <code>{v.prior}</code>
                    </p>
                  )}
                </details>
                <ListeningPlayer
                  src={'/api/admin/listening/' + v.id}
                  source="preview"
                />
              </li>
            ))}
          </ul>
        ) : (
          <p>Chưa có tệp audio.</p>
        )}
      </Panel>
    </LearnerPage>
  );
}
