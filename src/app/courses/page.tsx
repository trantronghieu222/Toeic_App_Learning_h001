import { requirePage } from '@/features/auth/server';
import { published } from '@/features/learner/data';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';

export const metadata = { title: 'Khóa học' };

export default async function Page() {
  const { client } = await requirePage();
  const courses = await published(client, 'course').limit(30);
  return (
    <LearnerPage
      title="Khóa học"
      description="Khám phá các khóa TOEIC đã xuất bản."
    >
      <Panel title="Danh mục khóa học">
        {courses.error ? (
          <LoadFailure />
        ) : courses.data.length ? (
          <ul className="learner-list">
            {courses.data.map((course) => (
              <li key={course.id}>
                <StudyLink href={`/courses/${course.id}`}>
                  {course.title}
                </StudyLink>
              </li>
            ))}
          </ul>
        ) : (
          <p>Chưa có khóa học đã xuất bản.</p>
        )}
      </Panel>
    </LearnerPage>
  );
}
