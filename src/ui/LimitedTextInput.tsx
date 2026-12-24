import { useRef, type ChangeEvent, type CompositionEvent } from 'react';

interface LimitedTextInputProps {
  /** 欄の名前（aria-label） */
  label: string;
  value: string;
  /** 入れられる文字数（コードポイント数）の上限 */
  max: number;
  onChange: (value: string) => void;
  placeholder?: string;
  /** 「12 / 40」の形で、入れた文字数を出す */
  showCount?: boolean;
}

/** 文字列を、上限の文字数（コードポイント数）で切る */
export function clipText(value: string, max: number): string {
  const chars = Array.from(value);
  return chars.length > max ? chars.slice(0, max).join('') : value;
}

/**
 * 上限の文字数で入力が止まる 1 行の欄（メモ、呼び名）。
 * 日本語の変換中は切らず、変換が終わったときと、変換でない入力のときに切る。
 */
export function LimitedTextInput({ label, value, max, onChange, placeholder, showCount = false }: LimitedTextInputProps) {
  const composingRef = useRef(false);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const native = event.nativeEvent;
    const composing = composingRef.current || ('isComposing' in native && native.isComposing === true);
    onChange(composing ? event.target.value : clipText(event.target.value, max));
  };

  const handleCompositionEnd = (event: CompositionEvent<HTMLInputElement>) => {
    composingRef.current = false;
    onChange(clipText(event.currentTarget.value, max));
  };

  return (
    <div className="text-field">
      <input
        type="text"
        className="input"
        aria-label={label}
        value={value}
        placeholder={placeholder}
        onChange={handleChange}
        onCompositionStart={() => {
          composingRef.current = true;
        }}
        onCompositionEnd={handleCompositionEnd}
      />
      {showCount && (
        <span className="text-count">
          {Array.from(value).length} / {max}
        </span>
      )}
    </div>
  );
}
