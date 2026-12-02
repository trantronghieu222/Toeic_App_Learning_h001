import { GraduationCap } from 'lucide-react';
import { requirePage } from '@/features/auth/server';
import { courseCatalog, courseEditorial } from '@/features/courses/data';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { Button, Input } from '@/shared/ui';
import { Pagination } from '@/features/vocabulary/display';
import { pageNumber, value, type Search } from '@/features/vocabulary/params';

export const metadata = { title: 'Khóa học' };
const pageSize = 24;

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const { client, account } = await requirePage();
  const search = await searchParams;
  const page = pageNumber(search);
  const level = value(search, 'level', 80);
  const goal = Number(value(search, 'goal', 3));
  const score =
    Number.isInteger(goal) && goal >= 10 && goal <= 990 && goal % 5 === 0
      ? goal
      : undefined;
  const mine = value(search, 'mine') === '1';
  const [courses, editorial] = await Promise.all([
    courseCatalog(client, {
      level_filter: level,
      goal_filter: score,
      mine,
      page_offset: (page - 1) * pageSize,
    }),
    account.roles.some((role) => ['editor', 'reviewer', 'admin'].includes(role))
      ? courseEditorial(client)
      : null,
  ]);
  return (
    <LearnerPage
      title="Khóa từ vựng TOEIC"
      description="Chọn khóa và ghi danh để học từ vựng theo từng bài."
    >
      <nav className="learner-actions" aria-label="Danh mục khóa học">
        <StudyLink href="/courses">Tất cả khóa học</StudyLink>
        <StudyLink href="/courses?mine=1">Khóa học của tôi</StudyLink>
        {(editorial?.data?.editor ||
          editorial?.data?.reviewer ||
          editorial?.data?.admin) && (
          <StudyLink href="/courses/editorial">Quản trị khóa học</StudyLink>
        )}
      </nav>
      <Panel title={mine ? 'Khóa học của tôi' : 'Danh mục khóa học'}>
        <form
          action="/courses"
          className="vocab-filters"
          aria-label="Lọc khóa học"
        >
          {mine && <input type="hidden" name="mine" value="1" />}
          <Input
            id="course-level"
            label="Trình độ"
            name="level"
            defaultValue={level}
            maxLength={80}
          />
          <Input
            id="course-goal"
            label="Điểm mục tiêu TOEIC"
            name="goal"
            type="number"
            min={10}
            max={990}
            step={5}
            defaultValue={score}
          />
          <Button type="submit">Lọc khóa học</Button>
        </form>
        {courses.error ? (
          <LoadFailure />
        ) : (
          <>
            {courses.data.length ? (
              <ul className="catalog-grid catalog-course">
                {courses.data.slice(0, pageSize).map((course) => (
                  <li className="course-entry" key={course.id}>
                    <a
                      className="course-card-link"
                      href={'/courses/' + course.id}
                    >
                      <div className="catalog-cover" aria-hidden="true">
                        <GraduationCap size={39} strokeWidth={1.5} />
                      </div>
                      <h3>{course.title}</h3>
                      <p>
                        {course.is_demo && 'Demo · '}
                        {course.level}
                        {course.goal_score &&
                          ` · Mục tiêu ${course.goal_score}`}
                        {course.duration_minutes &&
                          ` · ${course.duration_minutes} phút`}
                        {course.archived && ' · Đã lưu trữ'}
                      </p>
                      <p>{course.summary}</p>
                      <strong aria-hidden="true">
                        {course.enrolled
                          ? 'Mở khóa đã ghi danh →'
                          : 'Xem khóa và ghi danh →'}
                      </strong>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p>
                {mine
                  ? 'Bạn chưa ghi danh khóa học.'
                  : 'Chưa có khóa học đã xuất bản phù hợp.'}
              </p>
            )}
            <Pagination
              base="/courses"
              query={{
                mine: mine ? '1' : '',
                level,
                goal: String(score ?? ''),
              }}
              page={page}
              hasNext={page < 1000 && courses.data.length > pageSize}
            />
          </>
        )}
      </Panel>
    </LearnerPage>
  );
}
