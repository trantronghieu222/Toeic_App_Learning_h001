'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button, Input, Select } from '@/shared/ui';
import { maxAudioBytes } from './constants';
import type { AudioVersion } from './types';

export function UploadAudio({ versions }: { versions: AudioVersion[] }) {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [pending, start] = useTransition();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        const file = data.get('audio');
        if (
          !(file instanceof File) ||
          !file.size ||
          file.size > maxAudioBytes
        ) {
          setMessage('Chọn tệp MP3 hoặc WAV tối đa 20 MiB.');
          return;
        }
        setMessage('');
        start(async () => {
          try {
            const response = await fetch('/api/admin/listening', {
              method: 'POST',
              body: data,
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) {
              setMessage(result.error ?? 'Không tải được audio.');
              return;
            }
            form.reset();
            setMessage('Đã tạo phiên bản audio mới.');
            router.refresh();
          } catch {
            setMessage('Mất kết nối. Kiểm tra danh sách trước khi thử lại.');
          }
        });
      }}
    >
      <fieldset className="course-editor" disabled={pending}>
        <legend>Tải audio hoặc tạo phiên bản thay thế</legend>
        <Input
          id="listening-upload"
          name="audio"
          label="Tệp MP3 hoặc WAV PCM (tối đa 20 MiB)"
          type="file"
          accept=".mp3,.wav,audio/mpeg,audio/wav"
          required
        />
        <Select
          id="listening-previous"
          name="previous"
          label="Phiên bản trước nếu thay thế"
        >
          <option value="">Tạo audio mới</option>
          {versions
            .filter((v) => v.latest)
            .map((v) => (
              <option key={v.id} value={v.id}>
                {v.publisher} · v{v.version} · {v.id}
              </option>
            ))}
        </Select>
        <Input
          id="listening-publisher"
          name="publisher"
          label="Tác giả hoặc nhà xuất bản"
          maxLength={180}
          required
        />
        <Input
          id="listening-rights"
          name="rights"
          label="Giấy phép hoặc căn cứ cấp quyền"
          maxLength={180}
          required
        />
        <Input
          id="listening-credit"
          name="credit"
          label="Ghi công"
          maxLength={500}
          required
        />
        <Button type="submit">{pending ? 'Đang tải…' : 'Tải lên'}</Button>
      </fieldset>
      <p role="status">{message}</p>
    </form>
  );
}
