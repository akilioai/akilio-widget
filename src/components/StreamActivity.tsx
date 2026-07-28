import AkilioMark from "../logos/AkilioMark";
import type { AkilioResolvedCopy } from '../lib/copy';

function StreamActivity({
                          copy,
                          label,
                        }: {
  copy: AkilioResolvedCopy;
  label?: string;
}) {
  return (
    <div
      className='akilio-message-row akilio-message-row--assistant akilio-stream-activity'
      role='status'
      aria-live='polite'
      aria-atomic='true'
    >
      <span className='akilio-stream-activity-icon' aria-hidden='true'>
        <AkilioMark style={{ width: '20px', height: '20px' }} />
      </span>
      <div className='akilio-stream-activity-content'>
        <span key={label} className='akilio-stream-activity-label'>
          {label || copy.loading}
        </span>
        <span className='akilio-stream-activity-pulse' aria-hidden='true' />
      </div>
    </div>
  );
}

export default StreamActivity;
