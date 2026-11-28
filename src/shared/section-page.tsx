import { EmptyState } from './ui';

export function SectionPage({
  section,
}: {
  section: { title: string; description: string };
}) {
  return (
    <>
      <h1>{section.title}</h1>
      <p>{section.description}</p>
      <EmptyState
        title="Chưa có nội dung"
        description="Tính năng này sẽ được kết nối ở giai đoạn triển khai tiếp theo."
      />
    </>
  );
}
