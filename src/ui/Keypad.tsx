const DIGITS_1_TO_9 = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

interface KeypadProps {
  onDigit: (digit: string) => void;
  onBackspace: () => void;
}

/** 体温を入れる数字のキー（0〜9 と、1 文字消す ←） */
export function Keypad({ onDigit, onBackspace }: KeypadProps) {
  return (
    <div className="keypad">
      {DIGITS_1_TO_9.map((digit) => (
        <button key={digit} type="button" className="key" onClick={() => onDigit(digit)}>
          {digit}
        </button>
      ))}
      <button type="button" className="key key-quiet" aria-label="1 文字消す" onClick={onBackspace}>
        ←
      </button>
      <button type="button" className="key" onClick={() => onDigit('0')}>
        0
      </button>
    </div>
  );
}
