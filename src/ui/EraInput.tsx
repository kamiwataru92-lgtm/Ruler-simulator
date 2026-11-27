import { useId, useState } from 'react';
import { validateEraName } from '../engine/era';

interface Props {
  suggestion: string;
  current?: string; // 改元のときの今の元号（同じ名前は使えない）
  submitLabel: string;
  onConfirm: (name: string) => void;
}

export default function EraInput({ suggestion, current, submitLabel, onConfirm }: Props) {
  const id = useId();
  const [value, setValue] = useState(suggestion);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const e = validateEraName(value, current);
    setError(e);
    if (e === null) onConfirm(value.trim());
  };

  return (
    <div className="era-input">
      <label htmlFor={id}>元号（漢字1〜4字）</label>
      <input
        id={id}
        type="text"
        value={value}
        maxLength={8}
        autoComplete="off"
        aria-invalid={error !== null}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(e) => {
          setValue(e.target.value);
          if (error) setError(null);
        }}
        onKeyDown={(e) => {
          // 日本語入力の変換確定の Enter では決定しない
          if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) submit();
        }}
      />
      {error && (
        <p id={`${id}-error`} className="era-error" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <button type="button" className="primary" onClick={submit}>
          {submitLabel}
        </button>
      </div>
    </div>
  );
}
