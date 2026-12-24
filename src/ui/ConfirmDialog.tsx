import { BottomSheet } from './BottomSheet';

export interface ConfirmAction {
  label: string;
  kind?: 'primary' | 'danger' | 'quiet';
  /** 窓を開いたときに、このボタンに焦点を移す（「やめる」に付ける） */
  initialFocus?: boolean;
  onPress: () => void;
}

interface ConfirmDialogProps {
  message: string;
  /** 並べる順のボタン */
  actions: ConfirmAction[];
  /** Escape を押したとき、外側を押したとき（「やめる」と同じ） */
  onCancel: () => void;
}

const KIND_CLASS = { primary: 'btn btn-primary', danger: 'btn btn-danger', quiet: 'btn btn-quiet' } as const;

/** 確かめの窓（C1〜C3）。文と、答えのボタンを出す */
export function ConfirmDialog({ message, actions, onCancel }: ConfirmDialogProps) {
  return (
    <BottomSheet label="確かめ" hideTitle centered onClose={onCancel}>
      <p className="confirm-message">{message}</p>
      <div className="confirm-actions">
        {actions.map((action) => (
          <button
            key={action.label}
            type="button"
            className={action.kind ? KIND_CLASS[action.kind] : 'btn'}
            autoFocus={action.initialFocus}
            onClick={action.onPress}
          >
            {action.label}
          </button>
        ))}
      </div>
    </BottomSheet>
  );
}

interface ConfirmDeleteProps {
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** 消す前の確かめ（C1、C2）。うっかり消さないように、焦点は「やめる」に移る */
export function ConfirmDelete({ message, onConfirm, onCancel }: ConfirmDeleteProps) {
  return (
    <ConfirmDialog
      message={message}
      onCancel={onCancel}
      actions={[
        { label: 'やめる', kind: 'quiet', initialFocus: true, onPress: onCancel },
        { label: '消す', kind: 'danger', onPress: onConfirm },
      ]}
    />
  );
}
