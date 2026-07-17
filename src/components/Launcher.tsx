import { SparklesIcon } from './Icons'

export function Launcher({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button id="akilio-launcher" type="button" className="akilio-launcher" onClick={onClick}>
      <span>
        <SparklesIcon />
      </span>
      <strong>{label}</strong>
    </button>
  )
}
