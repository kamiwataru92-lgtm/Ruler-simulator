import { useState } from 'react';
import { CROWNS, applyIcon, crownSvg, loadIconChoice, saveIconChoice } from './icons';

interface Props {
  canContinue: boolean;
  onStart: () => void;
  onContinue: () => void;
}

export default function TitleScreen({ canContinue, onStart, onContinue }: Props) {
  const [icon, setIcon] = useState(loadIconChoice);
  const choose = (id: string) => {
    setIcon(id);
    saveIconChoice(id);
    applyIcon(id);
  };
  return (
    <main className="screen title-screen">
      <p className="kicker">歴史のどこかに、あなたの玉座がある</p>
      <h1 className="game-title">王様シミュレーター</h1>
      <p className="lead">
        どの王朝の、どの時代の君主になるかは、実在した君主の人数に比例した確率で決まる。
        在位の年月をどう過ごすかはあなた次第。どう呼ばれるかは、後世次第。
      </p>
      <div className="actions">
        <button type="button" className="primary" onClick={onStart}>
          即位する
        </button>
        {canContinue && (
          <button type="button" onClick={onContinue}>
            続きから
          </button>
        )}
      </div>
      <fieldset className="icon-picker" role="radiogroup" aria-label="アイコン">
        <legend>アイコン</legend>
        {CROWNS.map((c) => (
          <label key={c.id} className={c.id === icon ? 'selected' : undefined}>
            <input type="radio" name="icon" value={c.id} checked={c.id === icon} onChange={() => choose(c.id)} />
            <img src={`data:image/svg+xml,${encodeURIComponent(crownSvg(c.id))}`} alt="" width={48} height={48} />
            <span>{c.label}</span>
          </label>
        ))}
      </fieldset>
    </main>
  );
}
