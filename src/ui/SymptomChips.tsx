import { SYMPTOM_LABELS } from '../domain/messages';
import { SYMPTOM_TAGS, type SymptomTag } from '../domain/types';

interface SymptomChipsProps {
  selected: SymptomTag[];
  onChange: (next: SymptomTag[]) => void;
}

/** 症状 7 種。押すたびに付く、外れる */
export function SymptomChips({ selected, onChange }: SymptomChipsProps) {
  const toggle = (tag: SymptomTag) => {
    onChange(selected.includes(tag) ? selected.filter((t) => t !== tag) : [...selected, tag]);
  };
  return (
    <div className="chips" role="group" aria-label="症状">
      {SYMPTOM_TAGS.map((tag) => (
        <button key={tag} type="button" className="chip" aria-pressed={selected.includes(tag)} onClick={() => toggle(tag)}>
          {SYMPTOM_LABELS[tag]}
        </button>
      ))}
    </div>
  );
}
