import { BookOpen, Captions, Headphones, Target } from 'lucide-react';

export function LearningArt() {
  return (
    <div className="learning-art" aria-hidden="true">
      <div className="art-orbit" />
      <div className="art-main">
        <Target size={50} strokeWidth={1.45} />
      </div>
      <div className="art-float art-word">
        <Captions size={25} />
      </div>
      <div className="art-float art-audio">
        <Headphones size={23} />
      </div>
      <div className="art-float art-book">
        <BookOpen size={23} />
      </div>
    </div>
  );
}
