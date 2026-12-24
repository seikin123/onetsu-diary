import { APP_NAME } from '../domain/messages';
import { HomeScreenSteps, NotesList } from '../ui/Guides';

interface OnboardingScreenProps {
  /** 「使い始める」。次に開いたときは、この画面を出さない */
  onStart: () => void;
}

/** S0 はじめての案内。初めて開いたときに 1 回だけ出る */
export function OnboardingScreen({ onStart }: OnboardingScreenProps) {
  return (
    <div className="screen onboarding">
      <div className="mascot" aria-hidden="true" />
      <h1 className="app-title">{APP_NAME}</h1>
      <p className="lead">子どもの熱を記録して、受診で見せる 1 枚にします。</p>

      <section className="card">
        <h2 className="card-title">使う前に</h2>
        <NotesList />
      </section>

      <section className="card">
        <h2 className="card-title">ホーム画面に置くと、すぐ開けます</h2>
        <HomeScreenSteps />
      </section>

      <button type="button" className="btn btn-primary btn-large" onClick={onStart}>
        使い始める
      </button>
    </div>
  );
}
